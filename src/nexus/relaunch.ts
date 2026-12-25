import { isGameId, type GameId } from './registry';

/** A failed game download is remembered by the browser for the life of the page (the module map caches the failure), so an honest retry reloads the page and then opens the same game again. */
export interface Relaunch {
  game: GameId;
  from: 'title' | 'city';
  shortcut: string | null;
  via: 'portal' | 'quick' | 'map';
}
const KEY = 'kyntraze.relaunch';
const FRESH_MS = 60_000;

export function friendlyLaunchError(e: unknown): string {
  const m = e instanceof Error ? e.message : '';
  if (!m || /dynamically imported module|importing a module script failed|error loading dynamically|failed to fetch|loading chunk/i.test(m))
    return "The game's files could not be downloaded. Check your connection, then try again.";
  return m.length > 140 ? `${m.slice(0, 139)}…` : m;
}

export function relaunchAfterReload(r: Relaunch): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...r, at: Date.now() }));
  } catch {
    /* storage blocked: the plain reload still clears the cached failure */
  }
  window.location.reload();
}

export function takeRelaunch(): Relaunch | null {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Relaunch> & { at?: number };
    if (!isGameId(v.game) || (v.from !== 'title' && v.from !== 'city') || typeof v.at !== 'number' || Date.now() - v.at > FRESH_MS)
      return null;
    const via = v.via === 'portal' || v.via === 'map' ? v.via : 'quick';
    return { game: v.game, from: v.from, shortcut: typeof v.shortcut === 'string' ? v.shortcut : null, via };
  } catch {
    return null;
  }
}
