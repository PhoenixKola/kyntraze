import type { KV } from './profileStore';

export interface SlotSpec<T> {
  /** the stored text as a usable value, or null when it is damaged or from an unknown version */
  parse: (text: string) => T | null;
  /** longer texts are never read, and copies kept aside are cut to it */
  limit?: number;
  /** key endings of the previous good save and of unreadable data kept for support; released names, never change them */
  backup?: string;
  aside?: string | null;
}
export interface Loaded<T> {
  value: T | null;
  /** `lost`: something was stored, and neither it nor its backup could be read */
  from: 'main' | 'backup' | 'empty' | 'lost';
}
/** saves this page could not keep; empty again once each of them has been written */
const failing = new Set<string>(),
  watchers = new Set<() => void>();
const report = (key: string, ok: boolean) => {
  if (ok ? !failing.delete(key) : failing.has(key)) return ok;
  if (!ok) failing.add(key);
  for (const w of watchers) w();
  return ok;
};
export const savesFailing = () => failing.size > 0;
export const onSaveHealth = (cb: () => void) => {
  watchers.add(cb);
  return () => void watchers.delete(cb);
};
/** One save with its backup. Loading falls back to the backup and keeps unreadable data aside; writing keeps the replaced save as the backup only while that one is still readable, and reports true only when the text can be read back. */
export function saveSlot<T extends object>({ parse, limit = Infinity, backup = '.bak', aside = '.quarantine' }: SlotSpec<T>) {
  const get = (kv: KV, key: string) => {
    try {
      return kv.getItem(key);
    } catch {
      return null;
    }
  };
  const tryDo = (act: () => void) => {
    try {
      act();
    } catch {
      /* storage full or blocked: a copy that cannot be made must not stop the rest */
    }
  };
  const check = (text: string | null): T | null => {
    if (!text || text.length > limit) return null;
    try {
      return parse(text);
    } catch {
      return null;
    }
  };
  return {
    load(kv: KV, key: string): Loaded<T> {
      const text = get(kv, key),
        value = check(text);
      if (value) return { value, from: 'main' };
      if (text && aside) tryDo(() => kv.setItem(key + aside, text.slice(0, limit)));
      const spareText = get(kv, key + backup),
        spare = check(spareText);
      if (spare) return { value: spare, from: 'backup' };
      return { value: null, from: text !== null || spareText !== null ? 'lost' : 'empty' };
    },
    write(kv: KV, value: T, key: string): boolean {
      try {
        const text = JSON.stringify(value),
          prev = get(kv, key);
        if (prev && check(prev) && (prev !== text || !check(get(kv, key + backup)))) tryDo(() => kv.setItem(key + backup, prev));
        kv.setItem(key, text);
        return report(key, kv.getItem(key) === text);
      } catch {
        return report(key, false);
      }
    },
    /** removes this save, its backup and the data kept aside, and nothing else */
    clear(kv: KV, key: string): void {
      for (const k of [key, key + backup, ...(aside ? [key + aside] : [])]) tryDo(() => kv.removeItem(k));
    },
  };
}
