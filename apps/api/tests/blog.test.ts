import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test } from 'vitest';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/database/index.js';

const password = 'a-local-admin-password-for-tests';
const origin = 'http://localhost:5173';
const db = openDatabase(':memory:');
let server: Server;
let base: string;
beforeAll(async () => {
  process.env.ADMIN_PASSWORD = password;
  process.env.ADMIN_SESSION_SECRET = 'test-admin-session-secret-with-more-than-thirty-two-characters';
  server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  db.close();
  delete process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_SESSION_SECRET;
});
const write = (path: string, method: string, body?: unknown, cookie = '', requestOrigin = origin) => fetch(`${base}${path}`, {
  method, headers: { origin: requestOrigin, cookie, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
});

async function adminCookie() {
  const response = await write('/api/admin/login', 'POST', { password });
  expect(response.status).toBe(200);
  return response.headers.get('set-cookie')!.split(';')[0]!;
}

test('the blog starts empty and stays read-only for visitors', async () => {
  expect(await fetch(`${base}/api/blog`).then(response => response.json())).toEqual({ posts: [] });
  expect((await write('/api/blog', 'POST', { title: 'No', description: 'Not allowed' })).status).toBe(404);
  expect((await write('/api/admin/posts', 'POST', { title: 'No admin', description: 'Without a session.' })).status).toBe(401);
  expect((await write('/api/admin/posts', 'POST', { title: 'No origin', description: 'Wrong origin.' }, await adminCookie(), 'https://other.example')).status).toBe(403);
});

test('only the admin publishes, updates and removes blog posts', async () => {
  const cookie = await adminCookie();
  const cover = '/covers/project-paper.jpg';
  expect((await write('/api/admin/posts', 'POST', { title: '', description: 'Empty title.' }, cookie)).status).toBe(400);
  expect((await write('/api/admin/posts', 'POST', { title: 'Bad cover', description: 'Not a preset.', coverUrl: 'https://other.example/image.jpg' }, cookie)).status).toBe(400);
  const body = 'Wir haben die Platine gelötet.\n\n## Was wir gelernt haben\n\nDer Spannungsregler wurde warm.';
  const created = await write('/api/admin/posts', 'POST', { title: 'Erste Build-Nacht im Rückblick', description: body, coverUrl: cover }, cookie);
  expect(created.status).toBe(201);
  const id = (await created.json()).id as number;
  expect(await fetch(`${base}/api/blog`).then(response => response.json())).toMatchObject({
    posts: [{ id, title: 'Erste Build-Nacht im Rückblick', description: body, coverUrl: cover }],
  });
  expect((await fetch(`${base}/api/blog/${id}`).then(response => response.json())).post).toMatchObject({ id, coverUrl: cover });
  expect((await write(`/api/admin/posts/${id}`, 'PATCH', { title: 'Erste Build-Night im Rückblick', description: `${body}\n\nMehr demnächst.`, coverUrl: null }, cookie)).status).toBe(200);
  expect((await fetch(`${base}/api/blog/${id}`).then(response => response.json())).post).toMatchObject({ title: 'Erste Build-Night im Rückblick', coverUrl: null });
  const other = await write('/api/admin/posts', 'POST', { title: 'Zweiter Beitrag', description: 'Kleiner Nachtrag.' }, cookie);
  expect((await fetch(`${base}/api/blog`).then(response => response.json())).posts).toHaveLength(2);
  expect((await write(`/api/admin/posts/${other.status === 201 ? (await other.json()).id : 0}`, 'DELETE', undefined, cookie)).status).toBe(200);
  expect((await fetch(`${base}/api/blog`).then(response => response.json())).posts).toHaveLength(1);
  expect((await write(`/api/admin/posts/${id}`, 'DELETE', undefined, cookie)).status).toBe(200);
  expect((await fetch(`${base}/api/blog/${id}`)).status).toBe(404);
  expect(await fetch(`${base}/api/blog`).then(response => response.json())).toEqual({ posts: [] });
});

test('blog links render a wide JPEG share card and removal hides it', async () => {
  const cookie = await adminCookie();
  const created = await write('/api/admin/posts', 'POST', {
    title: 'Beitrag <AI> & Robotics', description: 'Ein Bericht aus dem Lab.', coverUrl: '/covers/cover-circuit-riso.webp',
  }, cookie);
  expect(created.status).toBe(201);
  const id = (await created.json()).id as number;
  const response = await fetch(`${base}/api/share/blog/${id}/image.jpg`);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('image/jpeg');
  const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
  expect(metadata).toMatchObject({ format: 'jpeg', width: 1200, height: 630 });
  expect((await write(`/api/admin/posts/${id}`, 'DELETE', undefined, cookie)).status).toBe(200);
  expect((await fetch(`${base}/api/share/blog/${id}/image.jpg`)).status).toBe(404);
});
