import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Database } from '../../database/index.js';
import { publicAnswers, type Reply, type StoredAnswers, type Submission } from './contract.js';

export const DAY = 86_400_000;
export class OnboardingError extends Error {
  constructor(public status: number, public code: string, public issues?: { path: string[]; code: string }[]) { super(code); }
}
export function hashSecret(version: string, value: string, domain = 'owner') {
  return createHash('sha256').update(`gso-onboarding:${domain}:${version}:`).update(value).digest('hex');
}
export function transaction<T>(db: Database, action: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try { const value = action(); db.exec('COMMIT'); return value; }
  catch (error) { try { if (db.isTransaction) db.exec('ROLLBACK'); } catch { /* keep the original failure */ } throw error; }
}
export function diagnose(error: unknown, operation: 'session' | 'read' | 'save' | 'delete' | 'link' | 'metrics' | 'summary' | 'responses' | 'contact' | 'activities' | 'funnel' | 'cleanup', version: string) {
  const e = error as { code?: unknown; errcode?: unknown } | null;
  const code = e?.code === 'ERR_SQLITE_ERROR' && typeof e.errcode === 'number' ? e.errcode & 255 : null;
  const cause = e?.code !== 'ERR_SQLITE_ERROR' ? 'APPLICATION' : ({ 5: 'BUSY', 6: 'LOCKED', 10: 'IO', 11: 'CORRUPT', 13: 'FULL', 8: 'READONLY', 14: 'CANTOPEN', 19: 'INTEGRITY' } as Record<number, string>)[code ?? -1] ?? 'SQLITE_UNKNOWN';
  console.error({ operation, version: version === 'v1' ? version : 'unsupported', diagnosticId: randomUUID(), cause, severity: cause === 'BUSY' ? 'warning' : 'error' });
  return cause === 'BUSY';
}
interface Owner { schema_version: string; token_hash: string; expires_at: number }
interface Row { id: string; schema_version: string; token_hash: string; answers_json: string; revision: number; created_at: number; updated_at: number; name: string | null; contact_channel: 'email' | 'discord' | null; contact_value: string | null; permission_at: number | null; expires_at: number }
export interface Filter { version: string; from: number; to: number }
const joins = 'FROM onboarding_responses r JOIN onboarding_owners o USING(schema_version,token_hash)';
const active = 'o.expires_at > ?';
export class OnboardingRepository {
  constructor(public db: Database) {}
  owner(version: string, secret: string): Owner {
    const row = /^[A-Za-z0-9_-]{43}$/.test(secret) ? this.db.prepare('SELECT * FROM onboarding_owners WHERE schema_version=? AND token_hash=? AND expires_at>?').get(version, hashSecret(version, secret), Date.now()) as Owner | undefined : undefined;
    if (!row) throw new OnboardingError(401, 'OWNER_REQUIRED');
    return row;
  }
  start(version: string, previous: string): { secret: string; owner: Owner } {
    if (previous) {
      try { return { secret: previous, owner: this.owner(version, previous) }; }
      catch (error) { if (!(error instanceof OnboardingError)) throw error; }
    }
    const secret = randomBytes(32).toString('base64url');
    const now = Date.now();
    const owner = { schema_version: version, token_hash: hashSecret(version, secret), expires_at: now + 7 * DAY };
    this.db.prepare('INSERT INTO onboarding_owners VALUES(?,?,?,?)').run(version, owner.token_hash, now, owner.expires_at);
    return { secret, owner };
  }
  context(owner: Owner) { return hashSecret(owner.schema_version, owner.token_hash, 'draft'); }
  read(owner: Owner): Reply | null {
    const row = this.db.prepare(`SELECT r.*,o.expires_at ${joins} WHERE r.schema_version=? AND r.token_hash=? AND ${active}`).get(owner.schema_version, owner.token_hash, Date.now()) as Row | undefined;
    return row ? this.reply(row) : null;
  }
  private reply(row: Row): Reply {
    const stored = JSON.parse(row.answers_json) as StoredAnswers;
    const { statuses: _statuses, ...answers } = stored;
    void _statuses;
    return { id: row.id, revision: row.revision, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString(), expiresAt: new Date(row.expires_at).toISOString(), answers: { ...answers, contact: { name: row.name ?? '', channel: row.contact_channel ?? 'email', value: row.contact_value ?? '', permission: Boolean(row.contact_value && row.permission_at !== null) } } };
  }
  save(owner: Owner, input: Submission, finish: () => void) {
    return transaction(this.db, () => {
      const now = Date.now();
      if (!this.db.prepare('SELECT 1 FROM onboarding_owners WHERE schema_version=? AND token_hash=? AND expires_at>?').get(owner.schema_version, owner.token_hash, now)) throw new OnboardingError(401, 'OWNER_REQUIRED');
      const digest = createHash('sha256').update(JSON.stringify({ expectedRevision: input.expectedRevision, answers: input.answers, runId: input.runId ?? null })).digest('hex');
      const previous = this.db.prepare('SELECT * FROM onboarding_submissions WHERE schema_version=? AND token_hash=? AND submission_id=?').get(owner.schema_version, owner.token_hash, input.submissionId) as { digest: string; response_id: string; revision: number; confirmed_at: number } | undefined;
      if (previous) {
        if (previous.digest !== digest) throw new OnboardingError(409, 'SUBMISSION_MISMATCH');
        return { id: previous.response_id, revision: previous.revision, confirmedAt: new Date(previous.confirmed_at).toISOString(), replayed: true };
      }
      const current = this.db.prepare('SELECT id,revision FROM onboarding_responses WHERE schema_version=? AND token_hash=?').get(owner.schema_version, owner.token_hash) as { id: string; revision: number } | undefined;
      if ((current?.revision ?? 0) !== input.expectedRevision) throw new OnboardingError(409, 'REVISION_CONFLICT');
      const id = current?.id ?? randomUUID();
      const revision = (current?.revision ?? 0) + 1;
      const c = input.answers.contact;
      const contact = c.permission && c.value ? c : null;
      const params = [JSON.stringify(publicAnswers(input.answers)), revision, now, c.name || null, contact?.channel ?? null, contact?.value ?? null, contact ? now : null, contact ? 'lab-invitations-v1' : null];
      if (current) this.db.prepare('UPDATE onboarding_responses SET answers_json=?,revision=?,updated_at=?,name=?,contact_channel=?,contact_value=?,permission_at=?,permission_version=? WHERE id=? AND revision=?').run(...params, id, input.expectedRevision);
      else this.db.prepare('INSERT INTO onboarding_responses(answers_json,revision,updated_at,name,contact_channel,contact_value,permission_at,permission_version,id,schema_version,token_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(...params, id, owner.schema_version, owner.token_hash, now);
      this.db.prepare('UPDATE onboarding_owners SET expires_at=? WHERE schema_version=? AND token_hash=?').run(now + 180 * DAY, owner.schema_version, owner.token_hash);
      this.db.prepare('INSERT INTO onboarding_submissions VALUES(?,?,?,?,?,?,?)').run(owner.schema_version, owner.token_hash, input.submissionId, digest, id, revision, now);
      finish();
      return { id, revision, confirmedAt: new Date(now).toISOString(), replayed: false };
    });
  }
  remove(owner: Owner, revision: number) {
    transaction(this.db, () => {
      const current = this.read(owner);
      if (!current) throw new OnboardingError(401, 'OWNER_REQUIRED');
      if (current.revision !== revision) throw new OnboardingError(409, 'REVISION_CONFLICT');
      this.db.prepare('DELETE FROM onboarding_owners WHERE schema_version=? AND token_hash=? AND expires_at>?').run(owner.schema_version, owner.token_hash, Date.now());
    });
  }
  removeAdmin(id: string, revision: number) {
    transaction(this.db, () => {
      const row = this.db.prepare(`SELECT r.schema_version,r.token_hash,r.revision ${joins} WHERE r.id=? AND ${active}`).get(id, Date.now()) as { schema_version: string; token_hash: string; revision: number } | undefined;
      if (!row) throw new OnboardingError(404, 'NOT_FOUND');
      if (row.revision !== revision) throw new OnboardingError(409, 'REVISION_CONFLICT');
      this.db.prepare('DELETE FROM onboarding_owners WHERE schema_version=? AND token_hash=?').run(row.schema_version, row.token_hash);
    });
  }
  summary(f: Filter) {
    const where = `${joins} WHERE r.schema_version=? AND r.updated_at>=? AND r.updated_at<? AND ${active}`;
    const args = [f.version, f.from, f.to, Date.now()];
    const total = (this.db.prepare(`SELECT count(*) AS n ${where}`).get(...args) as { n: number }).n;
    const distributions = (['topics', 'motivation', 'experience', 'format'] as const).map(question => {
      const counts = this.db.prepare(`SELECT json_extract(answers_json,'$.statuses.${question}') AS status,count(*) AS count ${where} GROUP BY status`).all(...args) as { status: string; count: number }[];
      const options = question === 'experience'
        ? this.db.prepare(`SELECT json_extract(answers_json,'$.experience.level') AS value,count(*) AS count ${where} AND json_extract(answers_json,'$.statuses.experience')='answered' GROUP BY value`).all(...args)
        : this.db.prepare(`SELECT j.value,count(*) AS count FROM onboarding_responses r JOIN onboarding_owners o USING(schema_version,token_hash),json_each(r.answers_json,'$.${question}.choices') j WHERE r.schema_version=? AND r.updated_at>=? AND r.updated_at<? AND ${active} GROUP BY j.value`).all(...args);
      const textOnly = question === 'motivation' ? (this.db.prepare(`SELECT count(*) AS n ${where} AND json_extract(answers_json,'$.statuses.motivation')='answered' AND json_array_length(answers_json,'$.motivation.choices')=0`).get(...args) as { n: number }).n : 0;
      return { question, answered: counts.find(c => c.status === 'answered')?.count ?? 0, skipped: counts.find(c => c.status === 'skipped')?.count ?? 0, options: options as { value: string; count: number }[], textOnly };
    });
    const details = ['wish', 'example', 'url'].map(detail => ({ detail, statuses: this.db.prepare(`SELECT json_extract(answers_json,'$.statuses.${detail}') AS status,count(*) AS count ${where} GROUP BY status`).all(...args) as { status: string; count: number }[] }));
    return { total, distributions, details };
  }
  responses(f: Filter, limit: number, cursor?: { updatedAt: number; id: string }) {
    const rows = this.db.prepare(`SELECT r.id,r.revision,r.created_at,r.updated_at,r.answers_json,r.contact_value IS NOT NULL AS has_contact ${joins} WHERE r.schema_version=? AND r.updated_at>=? AND r.updated_at<? AND ${active} ${cursor ? 'AND (r.updated_at < ? OR (r.updated_at = ? AND r.id < ?))' : ''} ORDER BY r.updated_at DESC,r.id DESC LIMIT ?`).all(f.version, f.from, f.to, Date.now(), ...(cursor ? [cursor.updatedAt, cursor.updatedAt, cursor.id] : []), limit + 1) as { id: string; revision: number; created_at: number; updated_at: number; answers_json: string; has_contact: number }[];
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return { responses: page.map(row => ({ id: row.id, revision: row.revision, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString(), answers: JSON.parse(row.answers_json) as StoredAnswers, hasContact: Boolean(row.has_contact) })), nextCursor: rows.length > limit && last ? Buffer.from(JSON.stringify({ updatedAt: last.updated_at, id: last.id })).toString('base64url') : null };
  }
  contact(id: string) {
    const row = this.db.prepare(`SELECT r.name,r.contact_channel AS channel,r.contact_value AS value,r.permission_at AS permissionAt,r.permission_version AS permissionVersion ${joins} WHERE r.id=? AND ${active}`).get(id, Date.now());
    if (!row) throw new OnboardingError(404, 'NOT_FOUND');
    return row;
  }
  activities(limit: number, after: number) {
    const rows = this.db.prepare(`SELECT 'idea' AS kind,i.id,i.title,count(v.visitor_id) AS count FROM ideas i LEFT JOIN idea_votes v ON v.idea_id=i.id WHERE i.hidden=0 GROUP BY i.id UNION ALL SELECT 'event',e.id,e.title,count(g.visitor_id) FROM events e LEFT JOIN event_going g ON g.event_id=e.id WHERE e.hidden=0 GROUP BY e.id ORDER BY kind,id LIMIT ? OFFSET ?`).all(limit + 1, after);
    return { activities: rows.slice(0, limit), nextOffset: rows.length > limit ? after + limit : null };
  }
  cleanup() {
    const result = this.db.prepare('DELETE FROM onboarding_owners WHERE (schema_version,token_hash) IN (SELECT schema_version,token_hash FROM onboarding_owners WHERE expires_at<=? LIMIT 200)').run(Date.now());
    return Number(result.changes) === 200;
  }
}
