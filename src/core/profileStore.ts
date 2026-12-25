/** Which local profile this page reads and writes, and the browser key-value store behind it. Every game keeps its own keys and schema; this only answers "normal, ?unlock=all or dev ?qa=1" the same way everywhere, so no store can be written from the wrong profile. */
export type ProfileVariant = 'normal' | 'unlockall' | 'qa';
export interface ProfileKeys {
  normal: string;
  unlockall: string;
  qa: string;
}
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem?(k: string): void;
}

const search = () => {
  try {
    return new URLSearchParams(globalThis.location?.search ?? '');
  } catch {
    return new URLSearchParams();
  }
};
/** the dev-only QA route (`?qa=1` on the dev server); production builds never take it */
export const isQaRoute = () => {
  try {
    return !!import.meta.env.DEV && search().get('qa') === '1';
  } catch {
    return false;
  }
};
/** `?unlock=all` (any build): every mode opens everything in its own separate store */
export const isUnlockAll = () => {
  const v = search().get('unlock');
  return v === 'all' || v === '1' || v === 'true';
};
const profileVariant = (): ProfileVariant => (isQaRoute() ? 'qa' : isUnlockAll() ? 'unlockall' : 'normal');
export const profileKey = (keys: ProfileKeys): string => keys[profileVariant()];

/** Writes that storage refused (blocked, private mode, quota) live here for the rest of the page: one store per page, shared by every caller, never persisted. */
const volatile = new Map<string, string>(),
  gone = new Set<string>();
const storage = (): Storage | null => {
  try {
    const ls = globalThis.localStorage;
    ls?.getItem('__kyntraze_probe');
    return ls ?? null;
  } catch {
    return null;
  }
};
/** localStorage, read even when it cannot be written. A refused write still throws (callers report "not saved"), but the value is kept in a page-wide volatile overlay so the same session reads it back; stored progress is never replaced by an empty fallback, and nothing in the overlay is ever claimed durable. */
export function browserKV(): Required<KV> {
  return {
    getItem: k => {
      if (volatile.has(k)) return volatile.get(k)!;
      if (gone.has(k)) return null;
      try {
        return storage()?.getItem(k) ?? null;
      } catch {
        return null;
      }
    },
    setItem: (k, v) => {
      gone.delete(k);
      try {
        const ls = storage();
        if (!ls) throw new Error('storage unavailable');
        ls.setItem(k, v);
        volatile.delete(k);
      } catch (e) {
        volatile.set(k, v);
        throw e;
      }
    },
    removeItem: k => {
      volatile.delete(k);
      try {
        const ls = storage();
        if (!ls) throw new Error('storage unavailable');
        ls.removeItem(k);
        gone.delete(k);
      } catch {
        gone.add(k);
      }
    },
  };
}
/** true while some write or deletion of this page exists only in memory (for an honest "progress is not being kept" notice) */
export const hasVolatileWrites = () => volatile.size > 0 || gone.size > 0;
