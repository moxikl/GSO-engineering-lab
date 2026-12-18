import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createServer } from 'vite';
import { sharePreview } from '../../apps/web/share-preview.js';

test('detail links do not serve generic site metadata when the API is unavailable', async () => {
  const server = await createServer({
    configFile: false,
    root: resolve('apps/web'),
    plugins: [sharePreview('http://127.0.0.1:1')],
    server: { host: '127.0.0.1', port: 0 },
  });
  try {
    await server.listen();
    const address = server.httpServer?.address() as AddressInfo;
    for (const path of ['/events/2', '/ideas/5']) {
      const response = await fetch(`http://127.0.0.1:${address.port}${path}`);
      expect(response.status).toBe(503);
      expect(await response.text()).not.toContain('gemeinsam Technik lernen, Projekte bauen');
    }
  } finally {
    await server.close();
  }
});

test('missing pages return navigable HTML and a real 404 for GET and HEAD', async ({ page }) => {
  for (const path of ['/events/2147483647', '/blog/2147483647', '/ideas/2147483647', '/ideas/bad', '/admin/unknown', '/unknown/page']) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    expect(response?.headers()['content-type']).toContain('text/html');
    await expect(page.locator('main h1')).toContainText('Diese Seite gibt es nicht');
    await expect(page).toHaveTitle(/404/);
    expect((await page.request.head(path)).status()).toBe(404);
  }
  await page.locator('main a').click();
  await expect(page).toHaveURL('/');
  await expect(page).toHaveTitle('GSO Engineering Lab');
});

test('public metadata and crawler files work without JavaScript', async ({ page, request }) => {
  const titles = new Set<string>();
  for (const path of ['/', '/events', '/ideas', '/blog', '/ideas/new', '/onboarding']) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    const html = await response.text();
    const title = /<title>([^<]+)<\/title>/.exec(html)?.[1];
    expect(title).toContain('GSO Engineering Lab');
    titles.add(title!);
    expect(html).toMatch(/property="og:image" content="http:\/\/127\.0\.0\.1:5174\/covers\//);
  }
  expect(titles.size).toBe(6);
  const robots = await request.get('/robots.txt');
  expect(robots.headers()['content-type']).toContain('text/plain');
  expect(await robots.text()).toContain('Sitemap: http://127.0.0.1:5174/sitemap.xml');
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.headers()['content-type']).toContain('application/xml');
  const xml = await sitemap.text();
  expect(xml).toContain('<loc>http://127.0.0.1:5174/ideas</loc>');
  expect(xml).not.toMatch(/\/admin|\/manage\/|<html/);
  await page.goto('/ideas');
  await page.locator('main a[href="/ideas/new"]').first().click();
  await expect(page).toHaveTitle(/Idee teilen/);
  await page.locator('#idea-title').fill('Test');
  await page.locator('#idea-description').fill('Too short');
  await expect(page.locator('form button[type="submit"], .public-idea-panel .solid-action')).toBeDisabled();
});
