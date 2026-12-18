import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { envelope, harness } from './onboarding-fixture.js';

test('C16/C30 isolated restore purges all private survey data, preserves public data, old keys/replays denied', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gso-onboarding-recovery-'));
  const live = await harness(join(dir, 'live.sqlite'));
  let closed = false;
  try {
    const a = await live.start(), b = await live.start(), inputA = envelope(), inputB = envelope();
    await live.request('/api/onboarding/v1/response', 'POST', inputA, a.cookie);
    await live.request('/api/onboarding/v1/response', 'POST', inputB, b.cookie);
    const date = new Date().toISOString();
    live.db.prepare('INSERT INTO ideas(title,description,created_at,updated_at) VALUES(?,?,?,?)').run('Keep public idea', 'Public', date, date);
    live.db.prepare('INSERT INTO idea_votes(idea_id,visitor_id) VALUES(?,?)').run(1, 'public-only-visitor');
    live.db.prepare('INSERT INTO cover_uploads VALUES(?,?,?)').run('cover', 'image/png', 'public-image');
    const publicTables = ['ideas', 'events', 'idea_votes', 'event_going', 'cover_uploads'];
    const publicBefore = publicTables.map(t => live.db.prepare(`SELECT * FROM ${t}`).all());
    live.db.prepare('VACUUM INTO ?').run(join(dir, 'snapshot.sqlite'));
    expect((await live.request('/api/onboarding/v1/response', 'DELETE', { expectedRevision: 1 }, a.cookie)).status).toBe(200);
    await live.close(); closed = true;
    copyFileSync(join(dir, 'snapshot.sqlite'), join(dir, 'isolated-restore.sqlite'));
    const restored = await harness(join(dir, 'isolated-restore.sqlite'));
    try {
      restored.db.exec('BEGIN IMMEDIATE; DELETE FROM onboarding_submissions; DELETE FROM onboarding_responses; DELETE FROM onboarding_owners; COMMIT;');
      expect(restored.db.prepare('PRAGMA foreign_key_check').all()).toHaveLength(0);
      for (const table of ['onboarding_owners', 'onboarding_responses', 'onboarding_submissions']) expect(restored.db.prepare(`SELECT * FROM ${table}`).all()).toHaveLength(0);
      expect(publicTables.map(t => restored.db.prepare(`SELECT * FROM ${t}`).all())).toEqual(publicBefore);
      for (const [key, body] of [[a, inputA], [b, inputB]] as const) {
        expect((await restored.request('/api/onboarding/v1/response', 'GET', undefined, '', key.secret)).status).toBe(401);
        expect((await restored.request('/api/onboarding/v1/response', 'POST', body, key.cookie)).status).toBe(401);
      }
      expect((await restored.start()).secret).not.toBe(a.secret);
    } finally { await restored.close(); }
  } finally { if (!closed) await live.close(); rmSync(dir, { recursive: true, force: true }); }
});
