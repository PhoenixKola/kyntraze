/** Which local profile this page reads and writes, and the browser key-value store behind it. Every game keeps its own keys and schema; this only answers "normal, ?unlock=all or dev ?qa=1" the same way everywhere, so no store can be written from the wrong profile. */
export type ProfileVariant = 'normal' | 'unlockall' | 'qa';
export interface ProfileKeys { normal: string; unlockall: string; qa: string }
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem?(k: string): void }

const search = () => { try { return new URLSearchParams(globalThis.location?.search ?? ''); } catch { return new URLSearchParams(); } };
/** the dev-only QA route (`?qa=1` on the dev server); production builds never take it */
export const isQaRoute = () => { try { return !!import.meta.env.DEV && search().get('qa') === '1'; } catch { return false; } };
/** `?unlock=all` (any build): every mode opens everything in its own separate store */
export const isUnlockAll = () => { const v = search().get('unlock'); return v === 'all' || v === '1' || v === 'true'; };
export const profileVariant = (): ProfileVariant => (isQaRoute() ? 'qa' : isUnlockAll() ? 'unlockall' : 'normal');
export const profileKey = (keys: ProfileKeys): string => keys[profileVariant()];

/** localStorage when it works; a per-page memory store when storage is blocked, so a game still runs (its progress is then simply not kept) */
export function browserKV(): Required<KV> {
  try { const t = '__kyntraze_probe'; localStorage.setItem(t, '1'); localStorage.removeItem(t); return localStorage; }
  catch { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } }; }
}
