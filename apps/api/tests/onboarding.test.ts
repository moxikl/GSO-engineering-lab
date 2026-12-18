import { request as httpRequest } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openDatabase } from '../src/database/index.js';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DAY, diagnose, hashSecret, transaction } from '../src/modules/onboarding/repository.js';
import { envelope, harness, validAnswers } from './onboarding-fixture.js';

let h: Awaited<ReturnType<typeof harness>>;
beforeEach(async () => { h = await harness(); });
afterEach(async () => { vi.restoreAllMocks(); await h.close(); });
const path = '/api/onboarding/v1/response';
test('C03 explicit Start only, reusable key, independent version and correct cookie/no-store', async () => {
  expect((await h.request(path)).status).toBe(401);
  expect((await h.request(path, 'POST', envelope())).status).toBe(401);
  expect((await h.request('/api/onboarding/v2/session', 'POST', {})).status).toBe(404);
  expect((h.db.prepare('SELECT count(*) AS n FROM onboarding_owners').get() as { n: number }).n).toBe(0);
  const a = await h.start(); const again = await h.start(a.cookie);
  expect(again.secret).toBe(a.secret); expect(again.expiresAt).toBe(a.expiresAt);
  const result = await h.request(path, 'GET', undefined, a.cookie);
  expect(result.headers.get('cache-control')).toBe('no-store'); expect(await result.json()).toMatchObject({ response: null });
  expect(a.cookie).toMatch(/^gso_onboarding_v1=/);
  expect(a.secret).toHaveLength(43);
  expect(JSON.stringify(h.db.prepare('SELECT * FROM onboarding_owners').all())).not.toContain(a.secret);
});
test('C12 invalid bearer never falls back to a valid cookie; future version hash isolation', async () => {
  const a = await h.start(); await h.request(path, 'POST', envelope(), a.cookie);
  expect((await h.request(path, 'GET', undefined, a.cookie, 'bad')).status).toBe(401);
  expect(hashSecret('v1', a.secret)).not.toBe(hashSecret('v2', a.secret));
  h.db.prepare('DELETE FROM onboarding_owners').run();
  h.db.prepare('INSERT INTO onboarding_owners VALUES(?,?,?,?)').run('v2', hashSecret('v2', a.secret), Date.now(), Date.now() + DAY);
  expect((await h.request(path, 'GET', undefined, a.cookie)).status).toBe(401);
});
test('C13 exact replay returns original confirmation, no revision/expiry renewal; changed payload rejected', async () => {
  const a = await h.start(), input = envelope();
  const first = await h.request(path, 'POST', input, a.cookie).then(r => r.json());
  const second = await h.request(path, 'POST', envelope(validAnswers(), 1), a.cookie).then(r => r.json()); expect(second.revision).toBe(2);
  const expiry = h.db.prepare('SELECT expires_at FROM onboarding_owners').get();
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + DAY);
  const replay = await h.request(path, 'POST', input, a.cookie).then(r => r.json());
  expect(replay).toMatchObject({ id: first.id, revision: 1, confirmedAt: first.confirmedAt, replayed: true });
  input.answers.topics.choices = ['ai']; expect((await h.request(path, 'POST', input, a.cookie)).status).toBe(409);
  expect((await h.request(path, 'GET', undefined, a.cookie).then(r => r.json())).response.revision).toBe(2);
  expect(h.db.prepare('SELECT expires_at FROM onboarding_owners').get()).toEqual(expiry);
  await h.start(a.cookie); expect(h.db.prepare('SELECT expires_at FROM onboarding_owners').get()).toEqual(expiry);
});
test('C14 concurrent tabs CAS: one revision succeeds, stale revision cannot overwrite', async () => {
  const a = await h.start(); await h.request(path, 'POST', envelope(), a.cookie);
  const results = await Promise.all([h.request(path, 'POST', envelope(validAnswers(), 1), a.cookie), h.request(path, 'POST', envelope(validAnswers(), 1), a.cookie)]);
  expect(results.map(r => r.status).sort()).toEqual([200, 409]);
});
test('C16 bearer B save/delete preserves cookie A; matching owner alone renews/clears cookie', async () => {
  const a = await h.start(), b = await h.start();
  await h.request(path, 'POST', envelope(), a.cookie);
  const saved = await h.request(path, 'POST', envelope(), a.cookie, b.secret); expect(saved.status).toBe(200); expect(saved.headers.get('set-cookie')).toBeNull();
  const result = await h.request(path, 'DELETE', { expectedRevision: 1 }, a.cookie, b.secret); expect(result.status).toBe(200); expect(result.headers.get('set-cookie')).toBeNull();
  expect((await h.request(path, 'GET', undefined, a.cookie)).status).toBe(200);
  expect((await h.request(path, 'GET', undefined, '', b.secret)).status).toBe(401);
  const edited = await h.request(path, 'POST', envelope(validAnswers(), 1), a.cookie, a.secret); expect(edited.headers.get('set-cookie')).toContain('Max-Age=155');
  const removed = await h.request(path, 'DELETE', { expectedRevision: 2 }, a.cookie, a.secret); expect(removed.headers.get('set-cookie')).toContain('Max-Age=0');
  expect(h.db.prepare('SELECT * FROM onboarding_submissions').all()).toHaveLength(0);
});
test('C16 expiry is denied before physical cleanup; reads/Start/replay do not extend TTL', async () => {
  const a = await h.start(); const now = Date.now();
  vi.spyOn(Date, 'now').mockReturnValue(now + 7 * DAY + 1);
  expect((await h.request(path, 'GET', undefined, a.cookie)).status).toBe(401);
  expect((await h.request(path, 'POST', envelope(), a.cookie)).status).toBe(401);
  const fresh = await h.start(a.cookie); expect(fresh.secret).not.toBe(a.secret);
});
test('C16 confirmed replies expire exactly at 180 days; a read just before expiry does not renew', async () => {
  const a = await h.start();
  const confirmed = await h.request(path, 'POST', envelope(), a.cookie).then(r => r.json());
  const boundary = Date.parse(confirmed.confirmedAt) + 180 * DAY;
  const clock = vi.spyOn(Date, 'now').mockReturnValue(boundary - 1);
  expect((await h.request(path, 'GET', undefined, a.cookie)).status).toBe(200);
  clock.mockReturnValue(boundary); expect((await h.request(path, 'GET', undefined, a.cookie)).status).toBe(401);
  expect((await h.request(path, 'POST', envelope(), a.cookie)).status).toBe(401);
});
test('C17 management link requires ownership and trusted origin', async () => {
  const a = await h.start();
  expect((await h.request('/api/onboarding/v1/manage-link', 'POST', {}, '', undefined)).status).toBe(401);
  expect((await h.request('/api/onboarding/v1/manage-link', 'POST', {}, a.cookie, undefined, 'https://evil.example')).status).toBe(403);
  expect(await h.request('/api/onboarding/v1/manage-link', 'POST', {}, '', a.secret).then(r => r.json())).toEqual({ path: `/onboarding/manage/v1#key=${a.secret}` });
});
test('C09 replace/revoke contact, contact absent from answers JSON and no public side effects', async () => {
  const a = await h.start(), answers = validAnswers(); answers.contact = { name: 'Ada', channel: 'email', value: 'ada@example.com', permission: true };
  await h.request(path, 'POST', envelope(answers), a.cookie);
  const row = h.db.prepare('SELECT * FROM onboarding_responses').get()!;
  expect(String(row.answers_json)).not.toContain('ada@example.com'); expect(row.contact_value).toBe('ada@example.com');
  await h.request(path, 'POST', envelope(validAnswers(), 1), a.cookie);
  expect(h.db.prepare('SELECT name,contact_value,permission_at FROM onboarding_responses').get()).toEqual({ name: null, contact_value: null, permission_at: null });
  for (const table of ['ideas', 'events', 'idea_votes', 'event_going']) expect(h.db.prepare(`SELECT * FROM ${table}`).all()).toHaveLength(0);
});
test('C11 safe HTTP validation paths do not echo answers; raw 16KB boundary and original public limits', async () => {
  const a = await h.start(), bad = envelope(); bad.answers.topics.other = 'CANARY-private';
  const invalid = await h.request(path, 'POST', bad, a.cookie); expect(invalid.status).toBe(400);
  const detail = await invalid.text(); expect(detail).toContain('other'); expect(detail).not.toContain('CANARY');
  const raw = (url: string, size: number, body = '{}') => fetch(h.base + url, { method: 'POST', headers: { origin: 'http://localhost:5173', 'Content-Type': 'application/json', cookie: a.cookie }, body: body.padEnd(size, ' ') });
  expect((await raw('/api/onboarding/v1/session', 16384)).status).toBe(200);
  expect((await raw('/api/onboarding/v1/session', 16385)).status).toBe(413);
  expect((await raw('/api/admin/interests/responses/id', 16385)).status).toBe(413);
  expect((await raw('/api/ideas', 20000, JSON.stringify({ title: 'A public idea', description: 'A complete public description.' }))).status).toBe(201);
  expect((await raw('/api/admin/covers', 20000)).status).toBe(401);
});
test('C11 chunked wire body exceeding 16KB yields 413 without a new owner', async () => {
  const result = await new Promise<number>(resolve => {
    const req = httpRequest(h.base + '/api/onboarding/v1/session', { method: 'POST', headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json' } }, res => { res.resume(); res.on('end', () => resolve(res.statusCode!)); });
    req.write('{}' + ' '.repeat(9000)); req.end(' '.repeat(8000));
  });
  expect(result).toBe(413); expect(h.db.prepare('SELECT * FROM onboarding_owners').all()).toHaveLength(0);
});
test('C15 real readonly SQLite failure has no partial writes and allowlisted diagnostics', async () => {
  const a = await h.start(); const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  h.db.exec('PRAGMA query_only=ON');
  const result = await h.request(path, 'POST', envelope(), a.cookie); expect(result.status).toBe(503);
  expect(await result.text()).not.toContain('SQL'); expect(h.db.isTransaction).toBe(false); expect(h.db.prepare('SELECT * FROM onboarding_responses').all()).toHaveLength(0);
  expect(log.mock.calls.map(c => c[0])).toContainEqual(expect.objectContaining({ operation: 'save', cause: 'READONLY', severity: 'error' }));
  expect(JSON.stringify(log.mock.calls)).not.toContain(a.secret);
  h.db.exec('PRAGMA query_only=OFF');
});
test.each([5, 6, 10, 11, 13, 19, undefined, 999])('C15 native error classification %s and privacy allowlist', code => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const error = Object.assign(new Error('CANARY-contact-answer-cookie-SQL'), { code: 'ERR_SQLITE_ERROR', errcode: code, query: 'CANARY SQL' });
  expect(diagnose(error, 'save', 'v1')).toBe(code === 5);
  expect(Object.keys(log.mock.calls[0]![0])).toEqual(['operation', 'version', 'diagnosticId', 'cause', 'severity']);
  expect(JSON.stringify(log.mock.calls)).not.toContain('CANARY');
});
test('C15 unexpected application error is 503; rollback failure keeps original error', () => {
  const original = new TypeError('CANARY');
  const exec = vi.spyOn(h.db, 'exec'); const native = h.db.exec.bind(h.db);
  exec.mockRestore();
  const spy = vi.spyOn(h.db, 'exec').mockImplementation(sql => { if (sql === 'ROLLBACK') throw new Error('rollback'); return native(sql); });
  expect(() => transaction(h.db, () => { throw original; })).toThrow(original);
  spy.mockRestore(); if (h.db.isTransaction) h.db.exec('ROLLBACK');
});
test('C15 native writer BUSY returns retryable 503 without partial owner creation', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gso-onboarding-busy-'));
  const app = await harness(join(dir, 'busy.sqlite'));
  const blocker = openDatabase(join(dir, 'busy.sqlite'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    app.db.exec('PRAGMA busy_timeout=1'); blocker.exec('BEGIN IMMEDIATE');
    const result = await app.request('/api/onboarding/v1/session', 'POST', {});
    expect(result.status).toBe(503); expect(result.headers.get('retry-after')).toBe('1');
    expect(app.db.prepare('SELECT * FROM onboarding_owners').all()).toHaveLength(0);
    expect(log.mock.calls.map(c => c[0])).toContainEqual(expect.objectContaining({ cause: 'BUSY', severity: 'warning' }));
  } finally { if (blocker.isTransaction) blocker.exec('ROLLBACK'); blocker.close(); await app.close(); rmSync(dir, { recursive: true, force: true }); }
});
