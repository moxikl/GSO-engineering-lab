import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/database/index.js';
import { emptyAnswers, type Answers } from '../src/modules/onboarding/contract.js';
import { randomUUID } from 'node:crypto';

export function validAnswers(): Answers { const a = emptyAnswers('en'); a.topics = { skip: false, choices: ['robotics'], other: '' }; return a; }
export const envelope = (answers = validAnswers(), expectedRevision = 0, runId?: string) => ({ submissionId: randomUUID(), expectedRevision, answers, ...(runId ? { runId } : {}) });
export async function harness(path = ':memory:') {
  process.env.ADMIN_PASSWORD = 'a-local-admin-password-for-tests';
  process.env.ADMIN_SESSION_SECRET = 'test-admin-session-secret-with-more-than-thirty-two-characters';
  const db = openDatabase(path);
  const server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const request = (path: string, method = 'GET', body?: unknown, cookie = '', secret?: string, origin = 'http://localhost:5173') => fetch(base + path, { method, headers: { cookie, ...(secret !== undefined ? { Authorization: `Bearer ${secret}` } : {}), ...(method !== 'GET' ? { origin, 'Content-Type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const start = async (cookie = '') => {
    const res = await request('/api/onboarding/v1/session', 'POST', {}, cookie);
    const body = await res.json() as { secret: string; context: string; expiresAt: string; response: null };
    return { ...body, cookie: res.headers.get('set-cookie')!.split(';')[0]! };
  };
  const admin = async () => (await request('/api/admin/login', 'POST', { password: process.env.ADMIN_PASSWORD })).headers.get('set-cookie')!.split(';')[0]!;
  const close = async () => { await new Promise<void>(resolve => server.close(() => resolve())); await new Promise<void>(resolve => setImmediate(resolve)); db.close(); delete process.env.ADMIN_PASSWORD; delete process.env.ADMIN_SESSION_SECRET; };
  return { db, base, request, start, admin, close };
}
