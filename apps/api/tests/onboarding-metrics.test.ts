import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openDatabase } from '../src/database/index.js';
import { metricSchema, OnboardingMetrics } from '../src/modules/onboarding/metrics.js';
import { DAY, OnboardingRepository } from '../src/modules/onboarding/repository.js';
import { envelope } from './onboarding-fixture.js';

let db: ReturnType<typeof openDatabase>, metrics: OnboardingMetrics;
beforeEach(() => { db = openDatabase(':memory:'); metrics = new OnboardingMetrics(db); });
afterEach(() => { vi.restoreAllMocks(); db.close(); });
const filter = () => ({ version: 'v1', from: Math.floor(Date.now() / DAY) * DAY - 20 * DAY, to: Math.ceil(Date.now() / DAY) * DAY + DAY });
const count = (type: string) => metrics.funnel(filter()).events.find(e => e.type === type && e.step === 'all')?.count ?? 0;
test('C18 metrics are explicit, strict, independent and missing run does not block save', () => {
  expect(metricSchema.safeParse({ runId: randomUUID(), events: [{ type: 'finish', step: 'all' }] }).success).toBe(false);
  expect(metricSchema.safeParse({ runId: randomUUID(), events: [], owner: 'private' }).success).toBe(false);
  expect(metrics.record('v1', { runId: randomUUID(), events: [] })).toEqual({ accepted: false });
  const repo = new OnboardingRepository(db), owner = repo.start('v1', '').owner;
  expect(repo.save(owner, envelope(undefined, 0, randomUUID()), () => metrics.finish('v1', randomUUID())).revision).toBe(1);
  expect(count('finish')).toBe(0);
  for (const table of ['onboarding_runs', 'onboarding_run_events', 'onboarding_daily']) expect(db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name)).not.toEqual(expect.arrayContaining(['token_hash', 'response_id', 'contact_value', 'visitor_id']));
});
test('C19 exactly 16 allowlisted pairs per run; show/continue/skip and Review deduplicate', () => {
  const runId = randomUUID(), startedAt = Date.now();
  const events = ['topics', 'motivation', 'experience', 'format'].flatMap(step => ['show', 'continue', 'skip'].map(type => ({ step, type })));
  const input = metricSchema.parse({ runId, start: true, startedAt, events: [...events, { step: 'contact', type: 'show' }, { step: 'review', type: 'show' }] });
  metrics.record('v1', input); metrics.record('v1', input); metrics.finish('v1', runId); metrics.finish('v1', runId);
  expect(db.prepare('SELECT * FROM onboarding_run_events').all()).toHaveLength(16);
  expect(metricSchema.safeParse({ runId, events: [{ step: 'review', type: 'skip' }] }).success).toBe(false);
});
test('C20 24h abandonment, late server finish corrects before 7d', () => {
  const start = Date.now(), runId = randomUUID(); metrics.record('v1', { runId, start: true, startedAt: start, events: [] });
  const clock = vi.spyOn(Date, 'now').mockReturnValue(start + DAY - 1); expect(count('abandoned')).toBe(0);
  clock.mockReturnValue(start + DAY); expect(count('abandoned')).toBe(1);
  metrics.finish('v1', runId); expect(count('abandoned')).toBe(0); expect(count('finish')).toBe(1);
});
test('C21 seven-day rollup is restart/retry safe; exact old Start cannot resurrect a compacted run', () => {
  const start = Date.now(), runId = randomUUID(), input = { runId, start: true, startedAt: start, events: [] };
  metrics.record('v1', input);
  vi.spyOn(Date, 'now').mockReturnValue(start + 7 * DAY);
  expect(metrics.compact()).toBe(false); const daily = db.prepare('SELECT * FROM onboarding_daily').all();
  expect(db.prepare('SELECT * FROM onboarding_runs').all()).toHaveLength(0);
  expect(metrics.record('v1', input).accepted).toBe(false); metrics.finish('v1', runId); metrics.compact();
  expect(new OnboardingMetrics(db).funnel(filter()).events.find(e => e.type === 'start')?.count).toBe(1);
  expect(db.prepare('SELECT * FROM onboarding_daily').all()).toEqual(daily);
});
test('C21 failed compaction rolls back counts and raw deletion together', () => {
  const start = Date.now(); metrics.record('v1', { runId: randomUUID(), start: true, startedAt: start, events: [] });
  vi.spyOn(Date, 'now').mockReturnValue(start + 7 * DAY);
  db.exec("CREATE TRIGGER fail_purge BEFORE DELETE ON onboarding_runs BEGIN SELECT RAISE(ABORT,'synthetic failure'); END");
  expect(() => metrics.compact()).toThrow();
  expect(db.prepare('SELECT * FROM onboarding_daily').all()).toHaveLength(0); expect(db.prepare('SELECT * FROM onboarding_runs').all()).toHaveLength(1);
  db.exec('DROP TRIGGER fail_purge'); metrics.compact(); expect(count('start')).toBe(1);
});
test('C22 expiry/purge batches are bounded and independent of response cleanup', () => {
  const repo = new OnboardingRepository(db), start = Date.now();
  const owner = repo.start('v1', '').owner; repo.save(owner, envelope(), () => {});
  vi.spyOn(Date, 'now').mockReturnValue(start + 180 * DAY + 1000);
  expect(repo.read(owner)).toBeNull(); expect(repo.cleanup()).toBe(false);
  for (const table of ['onboarding_owners', 'onboarding_responses', 'onboarding_submissions']) expect(db.prepare(`SELECT * FROM ${table}`).all()).toHaveLength(0);
});
test('C18 start age is checked on new run, dedup works for an existing active run', () => {
  const start = Date.now(), runId = randomUUID(); metrics.record('v1', { runId, start: true, startedAt: start, events: [] });
  vi.spyOn(Date, 'now').mockReturnValue(start + 120000);
  expect(metrics.record('v1', { runId, start: true, startedAt: start, events: [] }).accepted).toBe(true);
  expect(metrics.record('v1', { runId: randomUUID(), start: true, startedAt: start, events: [] }).accepted).toBe(false);
});
test('C22 backlog compaction is chunked; final funnel waits until all relevant runs are compacted', () => {
  const start = Date.now();
  for (let i = 0; i < 401; i++) metrics.record('v1', { runId: randomUUID(), start: true, startedAt: start, events: [] });
  vi.spyOn(Date, 'now').mockReturnValue(start + 7 * DAY);
  expect(() => metrics.funnel(filter())).toThrow('MAINTENANCE_PENDING');
  expect(metrics.compact()).toBe(true); expect(db.prepare('SELECT * FROM onboarding_runs').all()).toHaveLength(201);
  expect(metrics.compact()).toBe(true); expect(metrics.compact()).toBe(false);
  expect(count('start')).toBe(401); expect(count('abandoned')).toBe(401);
});
