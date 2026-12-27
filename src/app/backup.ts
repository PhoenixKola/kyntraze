/** One file with everything the player has earned: the Rush save plus the stores that sit beside it (Nexus, Rival Hunt, Mastery, Bonds) and the other five games. Loaded only when the Save data tab needs it. */
import { exportSaveFile, readSaveFile, storeSave, type SaveV1 } from '../sim/SaveSystem';
import { browserKV } from '../core/profileStore';
import * as nexus from '../nexus/save/profile';
import * as nemesis from '../nemesis/ledger';
import * as bonds from '../bonds/profile';
import * as mastery from '../sim/mastery/records';
import * as tactics from '../tactics/save/save';
import * as legends from '../legends/save/save';
import * as convergence from '../convergence/save/save';
import * as beasts from '../beasts/save/save';
import { accessKey, parseAccess, saveAccess } from '../core/access';
import * as arena from '../arena/save/save';

const json = (t: string): unknown => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};
interface Part {
  id: string;
  name: string;
  key: () => string /** checked and repaired by the store's own parser, then written by its own writer (which keeps a backup); false when refused */;
  read: (text: string) => (() => boolean) | null;
}
const kv = () => browserKV();
const part = <T>(id: string, name: string, key: () => string, parse: (t: string) => T | null, write: (v: T) => boolean): Part => ({
  id,
  name,
  key,
  read: t => {
    const v = parse(t);
    return v === null ? null : () => write(v);
  },
});
export const PARTS: readonly Part[] = [
  part('nexus', 'Living Nexus', nexus.profileKey, nexus.parseProfile, v => nexus.saveProfile(v)),
  part('rivals', 'Rival Hunt', nemesis.nemesisKey, nemesis.parseNemesis, v => nemesis.saveNemesis(v)),
  part('mastery', 'Mastery', mastery.masteryKey, mastery.readRecord, v => mastery.saveRecord(v)),
  part('bonds', 'Companions', bonds.bondKey, bonds.parseBond, v => bonds.saveBond(v)),
  part(
    'tactics',
    'Tactics',
    tactics.activeKey,
    t => tactics.validate(json(t)),
    v => tactics.writeSave(kv(), v, tactics.activeKey()),
  ),
  part(
    'legends',
    'Legends',
    legends.activeKey,
    t => {
      const r = legends.parseProfile(t);
      return r.ok ? r.save : null;
    },
    v => legends.writeSave(kv(), v),
  ),
  part('convergence', 'Convergence', convergence.activeKey, convergence.importProfile, v => convergence.writeProfile(kv(), v)),
  part('beasts', 'Beasts', beasts.activeKey, beasts.importJournal, v => beasts.writeJournal(kv(), v)),
  part('access', 'Text and colours', accessKey, parseAccess, v => saveAccess(v)),
  part('arena', 'Arena', arena.activeKey, arena.importProfile, v => arena.writeProfile(kv(), v)),
];
const BACKUP_MAX = 4_000_000;
/** The names of the stores that hold something worth keeping right now. */
export const kept = (): string[] =>
  PARTS.filter(p => {
    const t = kv().getItem(p.key());
    return !!t && p.read(t) !== null;
  }).map(p => p.name);
export function exportAll(save: SaveV1): string {
  const parts: Record<string, unknown> = {};
  for (const p of PARTS) {
    const t = kv().getItem(p.key());
    if (t && p.read(t)) parts[p.id] = json(t);
  }
  return JSON.stringify({ ...(json(exportSaveFile(save)) as object), parts });
}
export interface Backup {
  save: SaveV1;
  names: string[] /** stores in the file that their own game would not accept */;
  damaged: string[];
  apply: () => string[];
}
/** Reads a backup file (or an older Rush-only one). Nothing is written until `apply`, which returns the names the browser refused to store; a store missing from the file is left as it is. */
export function readAll(text: string): Backup | { error: string } {
  if (text.length > BACKUP_MAX) return { error: 'That file is too large to be a KYNTRAZE save.' };
  const raw = json(text) as { parts?: unknown } | null,
    box = raw && typeof raw.parts === 'object' && raw.parts && !Array.isArray(raw.parts) ? (raw.parts as Record<string, unknown>) : {};
  const head = readSaveFile(raw && typeof raw === 'object' ? JSON.stringify({ ...raw, parts: undefined }) : text);
  if ('error' in head) return head;
  const good: [string, () => boolean][] = [],
    damaged: string[] = [];
  for (const p of PARTS)
    if (Object.hasOwn(box, p.id)) {
      const w = p.read(JSON.stringify(box[p.id]));
      if (w) good.push([p.name, w]);
      else damaged.push(p.name);
    }
  return {
    save: head.save,
    names: good.map(g => g[0]),
    damaged,
    apply: () => {
      const bad = storeSave(head.save) ? [] : ['Rush'];
      for (const [n, w] of good) if (!w()) bad.push(n);
      return bad;
    },
  };
}
