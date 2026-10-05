// This tiny module runs before React mounts. Secrets never enter router state or browser storage.
const keys = new Map<string, string>();
function capture() {
  if (!/^\/onboarding\/manage\/[^/]+\/?$/.test(window.location.pathname) || !window.location.hash) return;
  const version = window.location.pathname.split('/')[3]!;
  const secret = new URLSearchParams(window.location.hash.slice(1)).get('key') ?? '';
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  keys.delete(version);
  if (/^[A-Za-z0-9_-]{43}$/.test(secret)) keys.set(version, secret);
  window.dispatchEvent(new Event('gso-private-link'));
}
capture();
window.addEventListener('popstate', capture, { capture: true });
window.addEventListener('hashchange', capture, { capture: true });
export function managementSecret(version: string) { return keys.get(version); }
export function forgetManagementSecret(version: string) { keys.delete(version); }
