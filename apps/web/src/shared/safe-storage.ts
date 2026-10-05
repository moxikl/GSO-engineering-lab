const memory = { local: new Map<string, string>(), session: new Map<string, string>() };
const failed = { local: false, session: false };
type Kind = keyof typeof memory;
function storage(kind: Kind): Storage | null {
  try { return kind === 'local' ? window.localStorage : window.sessionStorage; }
  catch { failed[kind] = true; return null; }
}
export function storageAvailable(kind: Kind) {
  const s = storage(kind);
  if (!s || failed[kind]) return false;
  try { s.setItem('gso-storage-check', '1'); s.removeItem('gso-storage-check'); return true; }
  catch { failed[kind] = true; return false; }
}
export function readStorage(kind: Kind, key: string): string | null {
  const s = storage(kind);
  try { if (s && !failed[kind]) { const value = s.getItem(key); if (value !== null) memory[kind].set(key, value); else memory[kind].delete(key); return value; } }
  catch { failed[kind] = true; }
  return memory[kind].get(key) ?? null;
}
export function writeStorage(kind: Kind, key: string, value: string) {
  memory[kind].set(key, value);
  try { if (!failed[kind]) storage(kind)?.setItem(key, value); } catch { failed[kind] = true; }
  return !failed[kind];
}
export function removeStorage(kind: Kind, key: string) {
  memory[kind].delete(key);
  try { storage(kind)?.removeItem(key); } catch { failed[kind] = true; }
}
export function readJSON(kind: Kind, key: string): unknown {
  try { const value = readStorage(kind, key); return value === null ? null : JSON.parse(value); }
  catch { removeStorage(kind, key); return null; }
}
export const INVITATION_KEY = 'gso-onboarding-invitation';
