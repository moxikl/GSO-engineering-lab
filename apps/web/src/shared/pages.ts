export const siteName = 'GSO Engineering Lab';
export const publicPages = new Map([
  ['/', ['', '']],
  ['/events', ['Events', 'Events']],
  ['/ideas', ['Ideen', 'Ideas']],
  ['/blog', ['Blog', 'Blog']],
  ['/ideas/new', ['Idee teilen', 'Share an idea']],
  ['/onboarding', ['Deine Interessen', 'Your interests']],
  ['/impressum', ['Impressum', 'Legal notice']],
  ['/datenschutz', ['Datenschutz', 'Privacy']],
]);

export function pageTitle(path: string, language: 'de' | 'en' = 'de') {
  const title = publicPages.get(path.replace(/\/$/, '') || '/')?.[language === 'de' ? 0 : 1];
  if (title !== undefined) return title ? `${title} · ${siteName}` : siteName;
  if (/^\/admin(?:\/(?:interests|(?:events|blog)\/new|(?:events|ideas|blog)\/[1-9]\d*\/edit))?\/?$/.test(path)) return `Admin · ${siteName}`;
  if (/^\/onboarding\/manage\/v\d+\/?$/.test(path)) return `Umfrage · ${siteName}`;
  return undefined;
}
