import { z } from 'zod';
import type { Database } from '../../database/index.js';
import { DAY, hashSecret, OnboardingError, transaction, type Filter } from './repository.js';

const metricSteps = ['topics', 'motivation', 'experience', 'format', 'contact', 'review'] as const;
export const metricSchema = z.object({ runId: z.uuid(), start: z.boolean().optional(), startedAt: z.number().int().min(0).optional(), events: z.array(z.object({ type: z.enum(['show', 'continue', 'skip']), step: z.enum(metricSteps) }).strict().refine(e => !['contact', 'review'].includes(e.step) || e.type === 'show')).max(14).default([]) }).strict().refine(v => !v.start || v.startedAt !== undefined);
export class OnboardingMetrics {
  constructor(private db: Database) {}
  record(version: string, input: z.infer<typeof metricSchema>) {
    const hash = hashSecret(version, input.runId, 'run');
    const now = Date.now();
    return transaction(this.db, () => {
      if (input.start) {
        const existing = this.db.prepare('SELECT 1 FROM onboarding_runs WHERE schema_version=? AND run_hash=?').get(version, hash);
        // An exact old Start retry stays expired even after physical compaction.
        if (!existing && (input.startedAt! < now - 60_000 || input.startedAt! > now)) return { accepted: false };
        this.db.prepare('INSERT OR IGNORE INTO onboarding_runs VALUES(?,?,?,?)').run(version, hash, input.startedAt!, input.startedAt! + 7 * DAY);
      }
      const run = this.db.prepare('SELECT 1 FROM onboarding_runs WHERE schema_version=? AND run_hash=? AND expires_at>?').get(version, hash, now);
      if (!run) return { accepted: false };
      if (input.start) this.db.prepare("INSERT OR IGNORE INTO onboarding_run_events VALUES(?,?,'start','all')").run(version, hash);
      for (const event of input.events) this.db.prepare('INSERT OR IGNORE INTO onboarding_run_events VALUES(?,?,?,?)').run(version, hash, event.type, event.step);
      return { accepted: true };
    });
  }
  finish(version: string, runId?: string) {
    if (!runId) return;
    this.db.prepare("INSERT OR IGNORE INTO onboarding_run_events SELECT schema_version,run_hash,'finish','all' FROM onboarding_runs WHERE schema_version=? AND run_hash=? AND expires_at>?").run(version, hashSecret(version, runId, 'run'), Date.now());
  }
  compact() {
    return transaction(this.db, () => {
      const runs = this.db.prepare('SELECT * FROM onboarding_runs WHERE expires_at<=? LIMIT 200').all(Date.now()) as { schema_version: string; run_hash: string; started_at: number }[];
      for (const run of runs) {
        const events = this.db.prepare('SELECT event_type,step_id FROM onboarding_run_events WHERE schema_version=? AND run_hash=?').all(run.schema_version, run.run_hash) as { event_type: string; step_id: string }[];
        if (!events.some(e => e.event_type === 'finish')) events.push({ event_type: 'abandoned', step_id: 'all' });
        for (const event of events) this.db.prepare('INSERT INTO onboarding_daily VALUES(?,?,?,?,1) ON CONFLICT(cohort_day,schema_version,event_type,step_id) DO UPDATE SET count=count+1').run(new Date(run.started_at).toISOString().slice(0, 10), run.schema_version, event.event_type, event.step_id);
        this.db.prepare('DELETE FROM onboarding_runs WHERE schema_version=? AND run_hash=?').run(run.schema_version, run.run_hash);
      }
      return runs.length === 200;
    });
  }
  funnel(f: Filter) {
    if (this.db.prepare('SELECT 1 FROM onboarding_runs WHERE schema_version=? AND started_at>=? AND started_at<? AND expires_at<=? LIMIT 1').get(f.version, f.from, f.to, Date.now())) throw new OnboardingError(503, 'MAINTENANCE_PENDING');
    const raw = this.db.prepare(`SELECT e.event_type AS type,e.step_id AS step,count(*) AS count FROM onboarding_runs r JOIN onboarding_run_events e USING(schema_version,run_hash) WHERE r.schema_version=? AND r.started_at>=? AND r.started_at<? GROUP BY type,step`).all(f.version, f.from, f.to) as { type: string; step: string; count: number }[];
    const daily = this.db.prepare('SELECT event_type AS type,step_id AS step,sum(count) AS count FROM onboarding_daily WHERE schema_version=? AND cohort_day>=? AND cohort_day<? GROUP BY type,step').all(f.version, new Date(f.from).toISOString().slice(0, 10), new Date(f.to).toISOString().slice(0, 10)) as typeof raw;
    const abandoned = (this.db.prepare("SELECT count(*) AS n FROM onboarding_runs r WHERE schema_version=? AND started_at>=? AND started_at<? AND started_at<=? AND NOT EXISTS(SELECT 1 FROM onboarding_run_events e WHERE e.schema_version=r.schema_version AND e.run_hash=r.run_hash AND e.event_type='finish')").get(f.version, f.from, f.to, Date.now() - DAY) as { n: number }).n;
    const counts = new Map<string, { type: string; step: string; count: number }>();
    for (const row of [...raw, ...daily, { type: 'abandoned', step: 'all', count: abandoned }]) {
      const key = `${row.type}:${row.step}`;
      counts.set(key, { ...row, count: row.count + (counts.get(key)?.count ?? 0) });
    }
    return { events: [...counts.values()], unit: 'attempts', limitation: 'Attempts, not people. Missing events are possible. Cohorts use UTC start dates; replies use their last update.' };
  }
}
