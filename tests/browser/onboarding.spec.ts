import { expect, test, type Page } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';

const origin = 'http://127.0.0.1:5174';
const survey = (page: Page) => page.locator('.onboarding-page');
const button = (page: Page, name: string) => survey(page).getByRole('button', { name, exact: true });
async function start(page: Page) {
  await page.goto('/onboarding'); await page.getByRole('button', { name: 'EN', exact: true }).click();
  await button(page, 'Start or continue').click(); await expect(survey(page).getByRole('heading', { level: 1 })).toHaveText('What interests you right now?');
}
async function topicsOnly(page: Page) {
  if (await button(page, 'Robotics').getAttribute('aria-pressed') !== 'true') await button(page, 'Robotics').click(); await button(page, 'Continue').click();
  for (const next of ['experience', 'format', 'contact', 'review']) { await button(page, 'Skip').click(); await expect(survey(page)).toHaveAttribute('data-step', next); }
  await expect(survey(page).getByRole('heading', { level: 1 })).toHaveText('Your wishes for the Lab');
}
async function save(page: Page) { await button(page, 'Send answers').click(); await expect(survey(page).getByRole('heading', { level: 1 })).toHaveText('Answers saved'); }
async function openSavedAnswers(page: Page) {
  await survey(page).getByText('Manage answers', { exact: true }).click();
  await expect(survey(page).locator('.onboarding-summary')).toBeVisible();
}
test.beforeEach(() => {
  const db = new DatabaseSync(resolve('test-results/public-site.sqlite'));
  db.exec('PRAGMA foreign_keys=ON; DELETE FROM onboarding_owners; DELETE FROM onboarding_runs; DELETE FROM onboarding_daily;'); db.close();
});

test('F01 optional invitation: no owner/metrics before Start, dismiss stable and manual entry available', async ({ page }) => {
  const requests: string[] = []; page.on('request', r => { if (r.url().includes('/api/onboarding/')) requests.push(r.url()); });
  await page.goto('/'); await expect(page.locator('.onboarding-invitation')).toBeVisible(); expect(requests).toEqual([]);
  await page.getByRole('button', { name: 'Erst die Website ansehen' }).click(); await page.reload(); await expect(page.locator('.onboarding-invitation')).toHaveCount(0);
  await page.locator('footer').getByRole('link', { name: 'Erzähl uns von deinen Interessen' }).click();
  await expect(button(page, 'Starten oder fortsetzen')).toBeVisible(); expect(requests).toEqual([]);
  await page.goto('/admin'); await expect(page.locator('.onboarding-invitation')).toHaveCount(0);
});
for (const flag of ['dismissed', 'completed']) test(`F01 v1 ${flag} fixture stays hidden in a v2 client; manual entry and drafts remain isolated`, async ({ page, context }) => {
  await start(page); await button(page, 'Robotics').click();
  const originalDraft = await page.evaluate(flag => {
    localStorage.setItem('gso-onboarding-invitation', flag);
    return sessionStorage.getItem('gso-onboarding:v1:cookie');
  }, flag);
  const originalCookie = (await context.cookies()).find(c => c.name === 'gso_onboarding_v1')?.value;
  // A future client fixture changes only its version constant, while preserving real v1 browser state.
  await page.route('**/modules/onboarding/contract.ts*', async route => {
    const response = await route.fetch(); const source = await response.text();
    const versionDeclaration = /const CURRENT_VERSION = ['"]v1['"]/;
    expect(source).toMatch(versionDeclaration);
    await route.fulfill({ response, body: source.replace(versionDeclaration, 'const CURRENT_VERSION = "v2"') });
  });
  await page.route('**/api/onboarding/v2/**', async route => {
    const path = new URL(route.request().url()).pathname;
    await route.fulfill({ json: path.endsWith('/session') ? { context: 'a'.repeat(64), secret: 'B'.repeat(43), expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(), response: null } : path.endsWith('/response') ? { context: 'a'.repeat(64), response: null } : {} });
  });
  await page.goto('/'); await expect(page.locator('.onboarding-invitation')).toHaveCount(0);
  await page.locator('footer').getByRole('link', { name: 'Tell us about your interests' }).click();
  await expect(button(page, 'Start or continue')).toBeVisible(); await button(page, 'Start or continue').click();
  await expect(survey(page)).toHaveAttribute('data-step', 'topics');
  await expect(button(page, 'Robotics')).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => sessionStorage.getItem('gso-onboarding:v1:cookie'))).toBe(originalDraft);
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('gso-onboarding:v2:cookie')!).version)).toBe('v2');
  expect((await context.cookies()).find(c => c.name === 'gso_onboarding_v1')?.value).toBe(originalCookie);
});
test('F02 newcomer path, optional wish and no accidental submit from Enter', async ({ page }) => {
  await start(page); await button(page, 'AI').click(); await button(page, 'Continue').click();
  await button(page, 'Build something of my own').click(); await button(page, 'Continue').click();
  await survey(page).getByRole('radio', { name: 'I am just getting started' }).check();
  await survey(page).getByLabel(/What would you like to try/).fill('Build a small robot');
  await survey(page).getByLabel(/What would you like to try/).press('Enter');
  await expect(survey(page).getByRole('heading', { level: 1 })).toHaveText('What have you tried so far?');
  await button(page, 'Continue').click(); await button(page, 'A workshop with the basics').click(); await button(page, 'Continue').click(); await button(page, 'Skip').click(); await save(page);
  await openSavedAnswers(page);
  await expect(survey(page)).toContainText('Build a small robot');
  const reply = await page.request.get('/api/onboarding/v1/response').then(r => r.json()); expect(reply.response.answers.contact.value).toBe('');
});
test('F03 project path with safe link; changing branch clears inactive details and HTML remains text', async ({ page }) => {
  await start(page); await button(page, 'Skip').click(); await survey(page).getByLabel(/In your own words/).fill('Learn with friends'); await button(page, 'Continue').click();
  await survey(page).getByRole('radio', { name: 'I have made a project' }).check();
  await survey(page).getByLabel(/A project or experiment/).fill('<script>window.CANARY=1</script>');
  await survey(page).getByLabel(/HTTPS link/).fill('http://example.com'); await button(page, 'Continue').click();
  await expect(survey(page).getByRole('alert')).toContainText('HTTPS'); await expect(survey(page).getByLabel(/HTTPS link/)).toBeFocused();
  await survey(page).getByLabel(/HTTPS link/).fill('https://example.com/project'); await button(page, 'Continue').click(); await button(page, 'Skip').click(); await button(page, 'Skip').click(); await save(page);
  await openSavedAnswers(page);
  expect(await page.evaluate(() => 'CANARY' in window)).toBe(false); await expect(survey(page).getByRole('link', { name: 'https://example.com/project' })).toHaveAttribute('rel', 'noopener noreferrer');
  await button(page, 'Edit answers').click(); await button(page, 'Skip').click();
  await button(page, 'Continue').click(); await survey(page).getByRole('radio', { name: 'I am just getting started' }).check();
  await expect(survey(page).getByLabel(/A project or experiment/)).toHaveCount(0);
  await button(page, 'Continue').click(); await button(page, 'Skip').click(); await button(page, 'Skip').click(); await save(page);
  const a = await page.request.get('/api/onboarding/v1/response').then(r => r.json()); expect(a.response.answers.experience).toMatchObject({ example: '', url: '', wish: '', level: 'newcomer' });
});
test('F04 all skipped and contact alone cannot submit', async ({ page }) => {
  await start(page); for (let i = 0; i < 4; i++) await button(page, 'Skip').click();
  await survey(page).getByLabel('Name · optional', { exact: true }).fill('Only a name'); await button(page, 'Continue').click();
  await page.setViewportSize({ width: 390, height: 760 });
  await expect(button(page, 'Send answers')).toBeDisabled();
  await expect(survey(page).getByText(/You skipped all four questions/)).toBeInViewport({ ratio: 1 });
  await button(page, 'Back to topics').click();
  await button(page, 'AI').click();
  await button(page, 'Back to review').click();
  await expect(button(page, 'Send answers')).toBeEnabled();
});
test('F03 unfinished project URL stays plain text when browser history returns to Review', async ({ page }) => {
  await start(page); await topicsOnly(page);
  await button(page, 'Edit: Experience').click();
  await survey(page).getByRole('radio', { name: 'I have made a project' }).check();
  await survey(page).getByLabel(/HTTPS link/).fill('javascript:window.CANARY=1');
  await page.goBack(); await expect(survey(page)).toHaveAttribute('data-step', 'review');
  await expect(survey(page)).toContainText('javascript:window.CANARY=1');
  await expect(survey(page).getByRole('link', { name: 'javascript:window.CANARY=1' })).toHaveCount(0);
  await expect(survey(page)).toContainText('Check your answers. Use Edit');
  await expect(survey(page)).not.toContainText('You skipped all four questions');
  await expect(button(page, 'Send answers')).toBeDisabled();
});
test('F05 unchecked contact explicitly omitted; edit/revoke replaces contact', async ({ page }) => {
  await start(page); await button(page, 'AI').click(); await button(page, 'Continue').click(); for (let i = 0; i < 3; i++) await button(page, 'Skip').click();
  await survey(page).getByLabel(/Address or Discord name/).fill('ada@example.com'); await button(page, 'Continue').click(); await expect(survey(page).getByRole('alert')).toBeVisible();
  await button(page, 'Continue without contact').click(); await save(page);
  expect((await page.request.get('/api/onboarding/v1/response').then(r => r.json())).response.answers.contact.value).toBe('');
});
test('F06 stale revision retains local choices and explicit reread shows current reply', async ({ page }) => {
  await start(page); await topicsOnly(page); await save(page); await openSavedAnswers(page); await button(page, 'Edit answers').click();
  const current = await page.request.get('/api/onboarding/v1/response').then(r => r.json());
  current.response.answers.topics.choices = ['ai'];
  const result = await page.request.post('/api/onboarding/v1/response', { headers: { Origin: origin }, data: { submissionId: crypto.randomUUID(), expectedRevision: current.response.revision, answers: current.response.answers } }); expect(result.status()).toBe(200);
  await topicsOnly(page); await button(page, 'Send answers').click(); await expect(survey(page)).toContainText('The answers have changed'); await button(page, 'Read current answers').click();
  await expect(survey(page).getByRole('heading', { level: 1 })).toContainText('saved'); await expect(button(page, 'Continue with my local changes')).toBeVisible();
});
test('F07 private link in another browser, fragment removal, cookie/draft isolation and inline delete', async ({ page, browser }) => {
  await start(page); await topicsOnly(page); await save(page);
  const privateLink = await page.request.post('/api/onboarding/v1/manage-link', { headers: { Origin: origin }, data: {} }).then(r => r.json());
  const other = await browser.newContext(); const p = await other.newPage();
  try {
    await start(p); await button(p, 'AI').click(); const before = await p.evaluate(() => sessionStorage.getItem('gso-onboarding:v1:cookie'));
    const cookies = await other.cookies();
    await p.goto(privateLink.path); await p.getByRole('button', { name: 'EN', exact: true }).click(); await expect(survey(p).getByRole('heading', { level: 1 })).toContainText('saved'); expect(p.url()).not.toContain('#');
    await button(p, 'Delete answers').click(); await expect(button(p, 'Cancel')).toBeFocused(); await button(p, 'Cancel').click(); await expect(button(p, 'Delete answers')).toBeFocused();
    await button(p, 'Delete answers').click(); await button(p, 'Permanently delete').click(); await expect(survey(p).getByRole('heading', { level: 1 })).toHaveText('Your answers have been deleted.');
    expect((await other.cookies()).find(c => c.name === 'gso_onboarding_v1')?.value).toBe(cookies.find(c => c.name === 'gso_onboarding_v1')?.value);
    expect(await p.evaluate(() => sessionStorage.getItem('gso-onboarding:v1:cookie'))).toBe(before);
    await p.goto(privateLink.path); await expect(survey(p).getByRole('heading', { level: 1 })).toContainText('no longer available');
  } finally { await other.close(); }
});
test('F08 blocked storage and cookies: memory path completes and explains reload limitation', async ({ page, context }) => {
  await page.addInitScript(() => { for (const property of ['localStorage', 'sessionStorage']) Object.defineProperty(window, property, { get() { throw new DOMException('Blocked', 'SecurityError'); } }); });
  await context.route('**/api/onboarding/v1/session', async route => { const response = await route.fetch(); const headers = response.headers(); delete headers['set-cookie']; await route.fulfill({ response, headers }); });
  await start(page); await expect(survey(page)).toContainText('reloading loses it'); await topicsOnly(page); await save(page);
});
test('F09 lost confirmation keeps immutable pending Review after exit/reload; retry has same ID and saves once', async ({ page }) => {
  await start(page); await topicsOnly(page); let first: unknown;
  await page.route('**/api/onboarding/v1/response', async route => {
    if (route.request().method() !== 'POST') { await route.continue(); return; }
    first = route.request().postDataJSON(); await route.fetch(); await route.abort('failed');
  });
  await button(page, 'Send answers').click(); await expect(survey(page).getByRole('alert')).toContainText('not been confirmed'); await expect(button(page, 'Back')).toBeDisabled();
  await survey(page).getByRole('link', { name: /Back to website/ }).click(); await page.goto('/onboarding'); await button(page, 'Start or continue').click();
  await expect(survey(page).getByRole('heading', { level: 1 })).toHaveText('Your wishes for the Lab'); await expect(button(page, 'Retry this submission')).toBeVisible();
  await page.reload(); await button(page, 'Start or continue').click(); await expect(button(page, 'Retry this submission')).toBeVisible();
  await page.unroute('**/api/onboarding/v1/response'); let repeated: unknown;
  page.on('request', request => { if (request.url().endsWith('/api/onboarding/v1/response') && request.method() === 'POST') repeated = request.postDataJSON(); });
  await button(page, 'Retry this submission').click(); await expect(survey(page).getByRole('heading', { level: 1 })).toContainText('saved'); expect(repeated).toEqual(first);
  expect((await page.request.get('/api/onboarding/v1/response').then(r => r.json())).response.revision).toBe(1);
});
test('F10 admin contact stays hidden, inline delete, logout clears private data', async ({ page }) => {
  await start(page); await topicsOnly(page); await save(page); await page.goto('/admin');
  await page.getByLabel('Password').fill('a-local-admin-password-for-browser-tests'); await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Wishes for the Lab' }).click(); await expect(page.locator('.interests-total')).toContainText('1');
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const targets = await page.locator('.admin-interests').locator('button,input,select').evaluateAll(nodes => nodes.map(n => ({ w: n.getBoundingClientRect().width, h: n.getBoundingClientRect().height })));
    expect(targets.every(t => t.w >= 44 && t.h >= 44)).toBe(true);
  }
  await expect(page.locator('.interests-contact')).toHaveCount(0); await page.getByRole('button', { name: 'Reveal name / contact' }).click(); await expect(page.locator('.interests-contact')).toContainText('No contact');
  await page.getByRole('button', { name: 'Delete answers', exact: true }).click(); await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused(); await page.getByRole('button', { name: 'Permanently delete' }).click();
  await expect(page.locator('.interests-total')).toContainText('0'); await page.getByRole('button', { name: 'Sign out', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Admin access' })).toBeVisible(); await expect(page.locator('.admin-interests')).toHaveCount(0);
});
test('F11 keyboard, DE/EN/history, responsive layout and 44px targets', async ({ page }) => {
  await start(page); await button(page, 'Other topics').focus(); await page.keyboard.press('Space'); await expect(button(page, 'Other topics')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Continue').click(); await expect(survey(page).getByLabel(/Which other direction/)).toBeFocused(); await survey(page).getByLabel(/Which other direction/).fill('a'.repeat(80));
  await button(page, 'Continue').click(); await expect(survey(page).getByRole('heading', { level: 1 })).toBeFocused(); await page.goBack(); await expect(button(page, 'Other topics')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'DE', exact: true }).click(); await expect(page.locator('html')).toHaveAttribute('lang', 'de'); await expect(survey(page).getByLabel(/Welche andere Richtung/)).toHaveValue('a'.repeat(80));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 390, 768, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true); const sizes = await survey(page).locator('button,a.onboarding-quiet').evaluateAll(nodes => nodes.map(n => ({ w: n.getBoundingClientRect().width, h: n.getBoundingClientRect().height }))); expect(sizes.every(s => s.w >= 44 && s.h >= 44)).toBe(true); }
  await page.screenshot({ path: 'test-results/onboarding-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 }); await page.screenshot({ path: 'test-results/onboarding-mobile.png', fullPage: true });
});
test('F11 survey actions stay reachable on a short screen and editing returns to review', async ({ page }) => {
  await page.setViewportSize({ width: 614, height: 600 });
  await page.goto('/ideas/new');
  await page.getByRole('banner').getByRole('link', { name: 'Umfrage' }).click();
  await expect(button(page, 'Starten oder fortsetzen')).toBeInViewport({ ratio: 1 });
  await button(page, 'Starten oder fortsetzen').click();
  await expect(button(page, 'Andere Themen')).toBeInViewport({ ratio: 1 });
  await expect(button(page, 'Weiter')).toBeInViewport({ ratio: 1 });
  await button(page, 'Andere Themen').click();
  const other = survey(page).getByLabel(/Welche andere Richtung/);
  await expect(other).toBeFocused();
  await expect(other).toBeInViewport({ ratio: 1 });
  await expect(other).toBeEditable();
  await other.fill('Musik');
  await button(page, 'Weiter').click();
  for (const step of ['motivation', 'experience', 'format', 'contact']) {
    await expect(survey(page)).toHaveAttribute('data-step', step);
    await expect(button(page, 'Überspringen')).toBeInViewport({ ratio: 1 });
    await button(page, 'Überspringen').click();
  }
  await expect(button(page, 'Antworten senden')).toBeInViewport({ ratio: 1 });
  await button(page, 'Ändern: Themen').click();
  await button(page, 'Robotik').click();
  await button(page, 'Zur Übersicht').click();
  await expect(survey(page)).toHaveAttribute('data-step', 'review');
  await button(page, 'Antworten senden').click();
  await expect(survey(page)).toHaveAttribute('data-step', 'saved');
  await expect(survey(page).locator('.onboarding-summary')).toBeHidden();
  await survey(page).getByText('Antworten verwalten', { exact: true }).click();
  await expect(survey(page).locator('.onboarding-summary')).toBeVisible();
  await expect(survey(page)).toContainText('Musik');
  await expect(survey(page)).toContainText('Robotik');
});

test('saved survey keeps navigation on one line per link and private details closed until requested', async ({ page }) => {
  await start(page);
  await topicsOnly(page);
  await save(page);
  const saved = survey(page);
  await expect(saved.locator('details[open]')).toHaveCount(0);
  await expect(saved.getByRole('link', { name: 'View events' })).toHaveAttribute('href', '/events');
  await expect(saved.getByRole('link', { name: 'Explore ideas' })).toHaveAttribute('href', '/ideas');
  await page.getByRole('button', { name: 'DE', exact: true }).click();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 614, 807]) {
    await page.setViewportSize({ width, height: 600 });
    for (const name of ['Events ansehen', 'Ideen entdecken']) {
      const link = saved.getByRole('link', { name });
      await expect(link).toBeInViewport({ ratio: 1 });
      const lines = await link.evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element.lastChild!);
        return range.getClientRects().length;
      });
      expect(lines).toBe(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await expect(button(page, 'Privaten Link kopieren')).toBeHidden();
  await saved.getByText('Privaten Link sichern', { exact: true }).click();
  await expect(saved.getByText(/Jeder mit dem Link/)).toBeVisible();
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await button(page, 'Privaten Link kopieren').click();
  await expect(saved.getByRole('textbox')).toHaveValue(/\/onboarding\/manage\/v1#key=/);
  await expect(saved.locator('.onboarding-summary')).toBeHidden();
});

test('F12 reload/history TTL/corrupt draft and completed invitation stays hidden', async ({ page }) => {
  await start(page); await topicsOnly(page); await page.reload(); await button(page, 'Start or continue').click(); await expect(button(page, 'Send answers')).toBeVisible(); await save(page);
  await page.goto('/'); await expect(page.locator('.onboarding-invitation')).toHaveCount(0);
  await page.evaluate(() => sessionStorage.setItem('gso-onboarding:v1:cookie', '{broken'));
  await page.goto('/onboarding'); await button(page, 'Start or continue').click(); await expect(survey(page).getByRole('heading', { level: 1 })).toContainText('saved');
});

test('F07 regression: reload or malformed private link never falls back to another cookie owner', async ({ page }) => {
  await start(page); await topicsOnly(page); await save(page);
  const cookie = (await page.context().cookies()).find(c => c.name === 'gso_onboarding_v1')!.value;
  await page.goto('/onboarding/manage/v1#key=invalid'); await expect(survey(page)).toHaveAttribute('data-step', 'denied'); expect(page.url()).not.toContain('#');
  await page.goto(`/onboarding/manage/v1#key=${cookie}`); await expect(survey(page)).toHaveAttribute('data-step', 'saved');
  await page.reload(); await expect(survey(page)).toHaveAttribute('data-step', 'denied');
  expect((await page.request.get('/api/onboarding/v1/response').then(r => r.json())).response.revision).toBe(1);
});
test('F06 regression: delete conflict after successful submit can reread and delete current revision', async ({ page }) => {
  await start(page); await topicsOnly(page); await save(page);
  const latest = await page.request.get('/api/onboarding/v1/response').then(r => r.json());
  latest.response.answers.topics.choices = ['security'];
  expect((await page.request.post('/api/onboarding/v1/response', { headers: { Origin: origin }, data: { submissionId: crypto.randomUUID(), expectedRevision: 1, answers: latest.response.answers } })).status()).toBe(200);
  await openSavedAnswers(page);
  await button(page, 'Delete answers').click(); await button(page, 'Permanently delete').click(); await expect(survey(page)).toContainText('changed since');
  await button(page, 'Read current answers').click(); await expect(survey(page)).toContainText('Security');
  await button(page, 'Delete answers').click(); await button(page, 'Permanently delete').click(); await expect(survey(page)).toHaveAttribute('data-step', 'deleted');
});
test('F05 valid permitted email can be revoked through the contact review step', async ({ page }) => {
  await start(page); await button(page, 'AI').click(); await button(page, 'Continue').click();
  for (const next of ['experience', 'format', 'contact']) { await button(page, 'Skip').click(); await expect(survey(page)).toHaveAttribute('data-step', next); }
  await survey(page).getByLabel('Name · optional', { exact: true }).fill('Ada'); await survey(page).getByLabel(/Address or Discord name/).fill('ada@example.com'); await survey(page).getByRole('checkbox').check(); await button(page, 'Continue').click(); await save(page);
  expect((await page.request.get('/api/onboarding/v1/response').then(r => r.json())).response.answers.contact.permission).toBe(true);
  await openSavedAnswers(page);
  await button(page, 'Edit answers').click(); await topicsOnly(page); await save(page);
  expect((await page.request.get('/api/onboarding/v1/response').then(r => r.json())).response.answers.contact).toMatchObject({ name: '', value: '', permission: false });
});
for (const operation of ['getItem', 'setItem', 'removeItem'] as const) test(`C01 storage ${operation} throwing does not crash language or draft flow`, async ({ page }) => {
  await page.addInitScript(operation => { Storage.prototype[operation] = () => { throw new DOMException('Blocked', 'QuotaExceededError'); }; }, operation);
  await start(page); await button(page, 'Robotics').click(); await page.getByRole('button', { name: 'DE', exact: true }).click();
  await expect(survey(page).getByRole('button', { name: 'Robotik', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(survey(page)).toContainText('Neuladen verliert ihn');
});
test('F09 active pending review locks edit/back and keeps exit available; 429 waits, 503 retries same envelope', async ({ page }) => {
  await start(page); await topicsOnly(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/onboarding/v1/response', async route => { if (route.request().method() !== 'POST') { await route.continue(); return; } await gate; await route.fulfill({ status: 429, headers: { 'Retry-After': '2', 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'TOO_MANY_ATTEMPTS' }) }); });
  await button(page, 'Send answers').click(); await expect(button(page, 'Back')).toBeDisabled(); await expect(survey(page).getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0); await expect(survey(page).getByRole('link', { name: /Back to website/ })).toBeEnabled();
  release(); await expect(survey(page)).toContainText('Too many attempts'); await expect(button(page, 'Send answers')).toBeDisabled();
  await page.unroute('**/api/onboarding/v1/response');
  await page.route('**/api/onboarding/v1/response', async route => { if (route.request().method() !== 'POST') { await route.continue(); return; } await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"SERVICE_UNAVAILABLE"}' }); });
  await expect(button(page, 'Send answers')).toBeEnabled(); await button(page, 'Send answers').click(); await expect(button(page, 'Retry this submission')).toBeVisible();
  await page.unroute('**/api/onboarding/v1/response'); await button(page, 'Retry this submission').click(); await expect(survey(page)).toHaveAttribute('data-step', 'saved');
});
test('F10 stale admin contact response after logout cannot repopulate the screen', async ({ page }) => {
  await start(page); await topicsOnly(page); await save(page); await page.goto('/admin'); await page.getByLabel('Password').fill('a-local-admin-password-for-browser-tests'); await page.getByRole('button', { name: 'Sign in', exact: true }).click(); await page.getByRole('link', { name: 'Wishes for the Lab' }).click();
  await expect(page.getByRole('button', { name: 'Reveal name / contact' })).toBeVisible();
  let release!: () => void; const gate = new Promise<void>(r => { release = r; });
  await page.route('**/api/admin/interests/responses/*/contact', async route => { const result = await route.fetch(); await gate; await route.fulfill({ response: result }); });
  await page.getByRole('button', { name: 'Reveal name / contact' }).click(); await page.getByRole('button', { name: 'Sign out', exact: true }).click(); release();
  await expect(page.getByRole('heading', { name: 'Admin access' })).toBeVisible(); await expect(page.locator('.interests-contact')).toHaveCount(0);
});

test('F07 switching private owners rejects late old-owner results and deletes only the shown reply', async ({ page }) => {
  await start(page); await topicsOnly(page); await save(page);
  const keyB = (await page.context().cookies()).find(c => c.name === 'gso_onboarding_v1')!.value;
  const makeC = await fetch(origin + '/api/onboarding/v1/session', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json());
  const answers = (await page.request.get('/api/onboarding/v1/response').then(r => r.json())).response.answers; answers.topics.choices = ['security'];
  expect((await fetch(origin + '/api/onboarding/v1/response', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: `Bearer ${makeC.secret}` }, body: JSON.stringify({ submissionId: crypto.randomUUID(), expectedRevision: 0, answers }) })).status).toBe(200);
  await page.goto(`/onboarding/manage/v1#key=${keyB}`); await expect(survey(page)).toHaveAttribute('data-step', 'saved'); await button(page, 'Edit answers').click(); await topicsOnly(page);
  let release!: () => void, seen!: () => void;
  const gate = new Promise<void>(r => { release = r; }), held = new Promise<void>(r => { seen = r; });
  await page.route('**/api/onboarding/v1/response', async route => {
    if (route.request().method() !== 'GET' || route.request().headers()['authorization'] !== `Bearer ${keyB}`) { await route.continue(); return; }
    const result = await route.fetch(); seen(); await gate; await route.fulfill({ response: result });
  });
  await button(page, 'Send answers').click(); await held;
  await page.evaluate(key => { window.location.hash = `key=${key}`; }, makeC.secret);
  await expect(survey(page)).toHaveAttribute('data-step', 'saved'); await expect(survey(page)).toContainText('Security');
  const lateResponse = page.waitForResponse(r => r.url().endsWith('/response') && r.request().headers()['authorization'] === `Bearer ${keyB}`);
  release(); await lateResponse; await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  await expect(survey(page)).toContainText('Security'); await expect(survey(page)).not.toContainText('Robotics');
  await button(page, 'Delete answers').click(); await button(page, 'Permanently delete').click(); await expect(survey(page)).toHaveAttribute('data-step', 'deleted');
  expect((await fetch(origin + '/api/onboarding/v1/response', { headers: { Authorization: `Bearer ${keyB}` } }).then(r => r.json())).response.revision).toBe(2);
});

test('F07 switching private owners clears a conflict backup without overwriting the old draft', async ({ page }) => {
  await start(page); await topicsOnly(page); await save(page);
  const keyB = (await page.context().cookies()).find(c => c.name === 'gso_onboarding_v1')!.value;
  const current = await page.request.get('/api/onboarding/v1/response').then(r => r.json());
  const makeC = await fetch(origin + '/api/onboarding/v1/session', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json());
  current.response.answers.topics.choices = ['security'];
  await fetch(origin + '/api/onboarding/v1/response', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: `Bearer ${makeC.secret}` }, body: JSON.stringify({ submissionId: crypto.randomUUID(), expectedRevision: 0, answers: current.response.answers }) });
  await page.goto(`/onboarding/manage/v1#key=${keyB}`); await expect(survey(page)).toHaveAttribute('data-step', 'saved'); await button(page, 'Edit answers').click();
  current.response.answers.topics.choices = ['games']; await page.request.post('/api/onboarding/v1/response', { headers: { Origin: origin }, data: { submissionId: crypto.randomUUID(), expectedRevision: 1, answers: current.response.answers } });
  await topicsOnly(page); await button(page, 'Send answers').click(); await button(page, 'Read current answers').click(); await expect(button(page, 'Continue with my local changes')).toBeVisible();
  const oldDraft = await page.evaluate(() => Object.entries(sessionStorage).find(([k]) => k.includes(':manage:'))?.[1]);
  await page.evaluate(key => { window.location.hash = `key=${key}`; }, makeC.secret); await expect(survey(page)).toContainText('Security'); await button(page, 'Edit answers').click();
  await expect(button(page, 'Security')).toHaveAttribute('aria-pressed', 'true'); await expect(button(page, 'Robotics')).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(value => Object.entries(sessionStorage).some(([k, v]) => k.includes(':manage:') && v === value), oldDraft)).toBe(true);
});
test('F09 malformed success JSON never confirms a submission or permits editing its pending envelope', async ({ page }) => {
  await start(page); await topicsOnly(page);
  await page.route('**/api/onboarding/v1/response', async route => { if (route.request().method() !== 'POST') { await route.continue(); return; } await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
  await button(page, 'Send answers').click(); await expect(survey(page).getByRole('alert')).toContainText('not been confirmed'); await expect(button(page, 'Back')).toBeDisabled();
  await page.unroute('**/api/onboarding/v1/response'); await button(page, 'Retry this submission').click(); await expect(survey(page)).toHaveAttribute('data-step', 'saved');
});
test('F11 200% text reflow at 320px; actual text/control contrast and reduced motion', async ({ page }) => {
  await start(page); await page.setViewportSize({ width: 320, height: 900 });
  const contrast = await page.evaluate(() => {
    function luminance(color: string) { const rgb = color.match(/\d+/g)!.slice(0, 3).map(Number).map(v => { const s = v / 255; return s <= .04045 ? s / 12.92 : Math.pow((s + .055) / 1.055, 2.4); }); return rgb[0]! * .2126 + rgb[1]! * .7152 + rgb[2]! * .0722; }
    function ratio(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
    const choice = getComputedStyle(document.querySelector('.onboarding-choice')!); const action = getComputedStyle(document.querySelector('.onboarding-primary')!);
    const help = getComputedStyle(document.querySelector('#question-help')!); const page = getComputedStyle(document.querySelector('.showcase-app')!);
    return { choiceText: ratio(choice.color, choice.backgroundColor), choiceBoundary: ratio(choice.borderTopColor, choice.backgroundColor), primaryText: ratio(action.color, action.backgroundColor), helpText: ratio(help.color, page.backgroundColor) };
  });
  expect(contrast.choiceText).toBeGreaterThanOrEqual(4.5); expect(contrast.choiceBoundary).toBeGreaterThanOrEqual(3); expect(contrast.primaryText).toBeGreaterThanOrEqual(4.5); expect(contrast.helpText).toBeGreaterThanOrEqual(4.5);
  await page.emulateMedia({ reducedMotion: 'reduce' }); expect(await button(page, 'AI').evaluate(n => getComputedStyle(n).transitionDuration)).toBe('0s');
  await page.evaluate(() => { const elements = Array.from(document.querySelectorAll<HTMLElement>('.onboarding-page *')).map(element => ({ element, size: parseFloat(getComputedStyle(element).fontSize) })); for (const { element, size } of elements) element.style.fontSize = `${size * 2}px`; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
