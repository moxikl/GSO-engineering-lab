import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DAY, hashSecret } from '../src/modules/onboarding/repository.js';
import { emptyAnswers } from '../src/modules/onboarding/contract.js';
import { envelope, harness, validAnswers } from './onboarding-fixture.js';

let h: Awaited<ReturnType<typeof harness>>;
beforeEach(async () => { h = await harness(); });
afterEach(async () => { vi.restoreAllMocks(); await h.close(); });
test('C23 all admin routes require the existing admin session and no-store', async () => {
  for (const endpoint of ['summary', 'responses', `responses/${randomUUID()}/contact`, 'activities', 'funnel']) {
    const r = await h.request(`/api/admin/interests/${endpoint}`); expect(r.status).toBe(401); expect(r.headers.get('cache-control')).toBe('no-store');
  }
  expect((await h.request(`/api/admin/interests/responses/${randomUUID()}`, 'DELETE', { expectedRevision: 1 })).status).toBe(401);
  const admin = await h.admin(); expect((await h.request('/api/admin/interests/summary', 'GET', undefined, admin)).status).toBe(200);
});
test('C24 exact denominators, text-only motives, skip/not-applicable and zero state', async () => {
  const admin = await h.admin(), a = await h.start(), b = await h.start();
  const answer = validAnswers(); answer.topics.choices = ['ai', 'robotics'];
  await h.request('/api/onboarding/v1/response', 'POST', envelope(answer), a.cookie);
  const text = emptyAnswers(); text.motivation = { skip: false, choices: [], text: 'Make friends' };
  await h.request('/api/onboarding/v1/response', 'POST', envelope(text), b.cookie);
  const summary = await h.request('/api/admin/interests/summary', 'GET', undefined, admin).then(r => r.json());
  expect(summary.total).toBe(2);
  expect(summary.distributions[0]).toMatchObject({ answered: 1, skipped: 1, options: [{ value: 'ai', count: 1 }, { value: 'robotics', count: 1 }] });
  expect(summary.distributions[1]).toMatchObject({ answered: 1, textOnly: 1, options: [] });
  expect(summary.details[0].statuses).toEqual([{ status: 'not_applicable', count: 2 }]);
  const empty = await h.request('/api/admin/interests/summary?from=2000-01-01&to=2000-01-02', 'GET', undefined, admin).then(r => r.json()); expect(empty.total).toBe(0);
  expect((await h.request('/api/admin/interests/summary?from=2000-01-01&to=2026-01-01', 'GET', undefined, admin)).status).toBe(400);
});
test('C24 default period includes replies created exactly at UTC midnight', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-05T00:00:00.000Z'));
  const admin = await h.admin(), a = await h.start();
  await h.request('/api/onboarding/v1/response', 'POST', envelope(), a.cookie);
  expect((await h.request('/api/admin/interests/summary', 'GET', undefined, admin).then(r => r.json())).total).toBe(1);
});
test('C25 pagination stable, bounds/cursor, default list excludes contact/name; explicit reveal', async () => {
  const admin = await h.admin();
  for (let i = 0; i < 3; i++) { const a = await h.start(), answers = validAnswers(); answers.contact = { name: 'CANARY-name', channel: 'email', value: 'canary@example.com', permission: true }; await h.request('/api/onboarding/v1/response', 'POST', envelope(answers), a.cookie); }
  const first = await h.request('/api/admin/interests/responses?limit=2', 'GET', undefined, admin).then(r => r.json());
  expect(first.responses).toHaveLength(2); expect(JSON.stringify(first)).not.toMatch(/CANARY-name|canary@example/);
  const second = await h.request(`/api/admin/interests/responses?limit=2&cursor=${first.nextCursor}`, 'GET', undefined, admin).then(r => r.json());
  expect(second.responses).toHaveLength(1); expect(second.responses[0].id).not.toBe(first.responses[0].id); expect(second.nextCursor).toBeNull();
  expect((await h.request('/api/admin/interests/responses?limit=101', 'GET', undefined, admin)).status).toBe(400);
  expect((await h.request('/api/admin/interests/responses?cursor=bad', 'GET', undefined, admin)).status).toBe(400);
  expect(await h.request(`/api/admin/interests/responses/${first.responses[0].id}/contact`, 'GET', undefined, admin).then(r => r.json())).toMatchObject({ contact: { name: 'CANARY-name', value: 'canary@example.com', permissionVersion: 'lab-invitations-v1' } });
});
test('C16 admin deletion is origin/revision guarded, immediately changes totals, revokes old owner/replay', async () => {
  const admin = await h.admin(), a = await h.start(), input = envelope();
  const saved = await h.request('/api/onboarding/v1/response', 'POST', input, a.cookie).then(r => r.json());
  const path = `/api/admin/interests/responses/${saved.id}`;
  expect((await h.request(path, 'DELETE', { expectedRevision: 1 }, admin, undefined, 'https://evil.example')).status).toBe(403);
  expect((await h.request(path, 'DELETE', { expectedRevision: 2 }, admin)).status).toBe(409);
  expect((await h.request(path, 'DELETE', { expectedRevision: 1 }, admin)).status).toBe(200);
  expect((await h.request('/api/admin/interests/summary', 'GET', undefined, admin).then(r => r.json())).total).toBe(0);
  expect((await h.request('/api/onboarding/v1/response', 'POST', input, a.cookie)).status).toBe(401);
});
test('C24 editing changes the updatedAt period, versions/expired replies excluded', async () => {
  const a = await h.start(), start = Date.now();
  await h.request('/api/onboarding/v1/response', 'POST', envelope(), a.cookie);
  const clock = vi.spyOn(Date, 'now').mockReturnValue(start + 2 * DAY);
  const admin = await h.admin();
  await h.request('/api/onboarding/v1/response', 'POST', envelope(validAnswers(), 1), a.cookie);
  const date = new Date(start).toISOString().slice(0, 10);
  expect((await h.request(`/api/admin/interests/summary?from=${date}&to=${date}`, 'GET', undefined, admin).then(r => r.json())).total).toBe(0);
  h.db.prepare('INSERT INTO onboarding_owners VALUES(?,?,?,?)').run('v2', hashSecret('v2', 'seed'), start, start + 200 * DAY);
  clock.mockReturnValue(start + 183 * DAY);
  expect((await h.request('/api/admin/interests/responses', 'GET', undefined, admin)).status).toBe(401); // admin session has expired too
  const freshAdmin = await h.admin();
  expect((await h.request('/api/admin/interests/responses', 'GET', undefined, freshAdmin).then(r => r.json())).responses).toHaveLength(0);
});
test('C26 current visible votes/Going separate from survey period; withdrawals/hides reflected', async () => {
  const admin = await h.admin(), now = new Date().toISOString();
  h.db.prepare('INSERT INTO ideas(title,description,created_at,updated_at) VALUES(?,?,?,?)').run('Robot', 'Public description', now, now);
  h.db.prepare('INSERT INTO idea_votes(idea_id,visitor_id) VALUES(?,?)').run(1, 'independent-public-visitor');
  h.db.prepare('INSERT INTO events(title,description,category,general_location,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('Robot night', 'Public', 'WORKSHOP', 'GSO', now, now);
  h.db.prepare('INSERT INTO event_going VALUES(?,?)').run(1, 'another-independent-public-visitor');
  const path = '/api/admin/interests/activities?from=2000-01-01&to=2000-01-02';
  expect((await h.request(path, 'GET', undefined, admin).then(r => r.json())).activities).toEqual([{ kind: 'event', id: 1, title: 'Robot night', count: 1 }, { kind: 'idea', id: 1, title: 'Robot', count: 1 }]);
  h.db.prepare('DELETE FROM idea_votes').run(); h.db.prepare('DELETE FROM event_going').run(); expect((await h.request(path, 'GET', undefined, admin).then(r => r.json())).activities.map((a: { count: number }) => a.count)).toEqual([0, 0]);
  h.db.prepare('UPDATE ideas SET hidden=1').run(); h.db.prepare('UPDATE events SET hidden=1').run(); expect((await h.request(path, 'GET', undefined, admin).then(r => r.json())).activities).toHaveLength(0);
});
