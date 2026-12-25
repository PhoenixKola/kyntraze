/** DistrictStatus: display-only reactions derived from each game's existing save. Read-only: it only ever calls getItem, never a game's loader (some loaders migrate or write), and it never touches a key it does not own. Unknown or damaged data degrades to neutral. */
import { characters } from '../characters/catalog';
import { STEPS } from '../tactics/campaign/steps';
import { SPECIES, STARTERS } from '../beasts/content/species';
import { GAME_IDS, type GameId } from './registry';

export type Earned = 'earned' | 'unearned' | 'unavailable' | 'unreadable' | 'preview';
export interface DistrictStatus {
  game: GameId;
  state: Earned /** lit decorations, 0..max */;
  level: number;
  max: number;
  label: string;
  detail: string;
}
/** The keys each game uses (kept beside a unit test that compares them with the games' own exports). */
export const STATUS_KEYS: Record<GameId, { normal: string; qa: string }> = {
  rush: { normal: 'kyntraze-b00-v1', qa: 'kyntraze-b00-v1-qa' },
  tactics: { normal: 'kyntraze-tactics-v1', qa: 'kyntraze-tactics-v1-qa' },
  legends: { normal: 'kyntraze-legends-v1', qa: 'kyntraze-legends-v1-qa' },
  convergence: { normal: 'kyntraze-convergence-v1', qa: 'kyntraze-convergence-v1-qa' },
  beasts: { normal: 'kyntraze-beasts-v1', qa: 'kyntraze-beasts-v1-qa' },
  arena: { normal: 'kyntraze-arena-v1', qa: 'kyntraze-arena-v1-qa' },
};
export interface ReadKV {
  getItem(k: string): string | null;
}
const rec = (x: unknown): Record<string, unknown> =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(1e7, x)) : 0);
const len = (x: unknown) => (Array.isArray(x) ? x.length : 0);
const keysOf = (x: unknown) => Object.keys(rec(x)).length;
const MAX: Record<GameId, number> = { rush: 9, tactics: 5, legends: 5, convergence: 3, beasts: 6, arena: 3 };
const CHAPTERS = STEPS.map((s, i) => (s.kind === 'chapter' ? i : -1)).filter(i => i >= 0);
const lit = (g: GameId, level: number, label: string, detail: string): DistrictStatus => ({
  game: g,
  state: level > 0 ? 'earned' : 'unearned',
  level: Math.min(MAX[g], level),
  max: MAX[g],
  label,
  detail,
});
const neutral = (g: GameId, state: Earned, detail: string): DistrictStatus => ({
  game: g,
  state,
  level: 0,
  max: MAX[g],
  label: state === 'unreadable' ? 'Unreadable' : state === 'unavailable' ? 'Unavailable' : 'Not started',
  detail,
});

type Read = { kind: 'absent' } | { kind: 'corrupt' } | { kind: 'ok'; data: Record<string, unknown> };
function read(kv: ReadKV, key: string): Read {
  let text: string | null;
  try {
    text = kv.getItem(key);
  } catch {
    return { kind: 'corrupt' };
  }
  if (text === null) return { kind: 'absent' };
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? { kind: 'ok', data: v as Record<string, unknown> } : { kind: 'corrupt' };
  } catch {
    return { kind: 'corrupt' };
  }
}
const DERIVE: Record<GameId, (d: Record<string, unknown>) => DistrictStatus> = {
  rush: d => {
    const un = rec(d.unlocks),
      b = rec(d.b22),
      vf = Array.isArray(b.vexForms) ? b.vexForms : [];
    const forms =
        1 +
        Number(un.cometheart === true) +
        Number(un.stillfire === true) +
        Number(vf[0] === true) +
        Number(vf[1] === true) +
        Number(un.ren === true) +
        Number(b.renF2 === true) +
        Number(un.sora === true) +
        Number(b.soraF2 === true),
      ch = len(rec(b.chronicles).done);
    return lit(
      'rush',
      forms > 1 ? forms : 0,
      forms > 1 ? `${forms} forms attuned` : 'Shrines dormant',
      ch ? `${ch} chronicle${ch === 1 ? '' : 's'} complete` : 'No chronicles complete yet',
    );
  },
  tactics: d => {
    const c = rec(d.campaign),
      step = n(c.step),
      done = CHAPTERS.filter(i => i < step).length;
    return d.campaign
      ? lit(
          'tactics',
          done,
          done ? `${done} chapter${done === 1 ? '' : 's'} walked` : 'Expedition begun',
          `${keysOf(c.quests)} quests noted`,
        )
      : lit('tactics', 0, 'Not started', 'No expedition yet');
  },
  legends: d => {
    const w = rec(d.wins),
      ac = rec(d.academy),
      heroes = characters.forMode('legends').filter(c => n(w[c.id]) > 0).length,
      grad = ac.graduated === true ? 1 : 0;
    return lit(
      'legends',
      heroes + grad,
      heroes + grad ? `${heroes + grad} emblems lit` : 'No emblems yet',
      grad ? 'Academy graduate' : 'Academy open',
    );
  },
  convergence: d => {
    const p = rec(d.progress),
      best = p.best === null || p.best === undefined ? null : n(p.best),
      played = n(p.played),
      first = n(p.firstPlaces);
    const level = first > 0 ? 3 : best !== null && best > 0 && best <= 4 ? 2 : played > 0 ? 1 : 0;
    return lit(
      'convergence',
      level,
      ['No placement yet', 'Competitor', 'Top four', 'Champion'][level],
      played ? `${played} tournament${played === 1 ? '' : 's'} played` : 'No tournaments yet',
    );
  },
  beasts: d => {
    const seen = keysOf(d.seen),
      owned = keysOf(d.owned),
      count = Math.max(seen, owned);
    return lit(
      'beasts',
      Math.min(MAX.beasts, count),
      count ? `${count} creature${count === 1 ? '' : 's'} met` : 'No visitors yet',
      owned ? `${owned} befriended` : 'None befriended yet',
    );
  },
  arena: d => {
    const t = rec(d.totals),
      fin = n(t.cupsFinished),
      won = n(t.cupsWon),
      level = won > 0 ? 3 : fin > 0 ? 2 : n(t.matches) > 0 ? 1 : 0;
    return lit(
      'arena',
      level,
      ['No matches yet', 'Rookie club', 'Cup finisher', 'Cup champion'][level],
      fin ? `${fin} cup${fin === 1 ? '' : 's'} finished` : 'No cup finished yet',
    );
  },
};
/** In `?unlock=all` the hub shows a labelled preview of every decoration; ordinary progress is never read, mixed in or written. */
export function previewStatus(): Record<GameId, DistrictStatus> {
  return Object.fromEntries(
    GAME_IDS.map(g => [
      g,
      {
        game: g,
        state: 'preview',
        level: MAX[g],
        max: MAX[g],
        label: 'Preview',
        detail: 'Every decoration, shown for ?unlock=all only',
      } as DistrictStatus,
    ]),
  ) as Record<GameId, DistrictStatus>;
}
export function readStatuses(kv: ReadKV, opts: { qa?: boolean; preview?: boolean } = {}): Record<GameId, DistrictStatus> {
  if (opts.preview) return previewStatus();
  const out = {} as Record<GameId, DistrictStatus>;
  for (const g of GAME_IDS) {
    const r = read(kv, opts.qa ? STATUS_KEYS[g].qa : STATUS_KEYS[g].normal);
    out[g] =
      r.kind === 'absent'
        ? neutral(g, 'unearned', 'Fresh save')
        : r.kind === 'corrupt'
          ? neutral(g, 'unreadable', 'Save could not be read; nothing was changed')
          : (() => {
              try {
                return DERIVE[g](r.data);
              } catch {
                return neutral(g, 'unreadable', 'Save could not be read; nothing was changed');
              }
            })();
  }
  return out;
}

/** Nexus-local adapter: how each form is earned in the Rush save (read-only). A form without an entry is never offered; a new character adds its entries here. */
const FORM_EARNED: Record<string, (un: Record<string, unknown>, b22: Record<string, unknown>, earned: Record<string, unknown>) => boolean> =
  {
    'astra.dominion': (_u, _b, e) => Number(e.astra) >= 1,
    'astra.empress': (_u, _b, e) => Number(e.astra) >= 2, // B65: a hero registered after B64 keeps her earned stage in save.earned
    'kai.flarebound': () => true,
    'kai.cometheart': un => !!un.cometheart,
    'kai.stillfire': un => !!un.stillfire,
    'ren.ascendant': un => !!un.ren,
    'ren.eclipse': (_u, b) => !!b.renF2,
    'sora.sovereign': un => !!un.sora,
    'sora.seraph': (_u, b) => !!b.soraF2,
    'vex.riftbound': (_u, b) => (Array.isArray(b.vexForms) ? b.vexForms : [])[0] === true,
    'vex.exile': (_u, b) => (Array.isArray(b.vexForms) ? b.vexForms : [])[1] === true,
  };
/** Highest earned appearance index (position in the hero's form list) per published avatar: a visual identity choice only. Forms are counted while consecutive from the first. */
export function readEarnedForms(kv: ReadKV, opts: { qa?: boolean; preview?: boolean } = {}): Record<string, number> {
  const r = opts.preview ? null : read(kv, opts.qa ? STATUS_KEYS.rush.qa : STATUS_KEYS.rush.normal),
    un = r?.kind === 'ok' ? rec(r.data.unlocks) : {},
    b22 = r?.kind === 'ok' ? rec(r.data.b22) : {},
    earned = r?.kind === 'ok' ? rec(r.data.earned) : {};
  const out: Record<string, number> = {};
  for (const c of characters.forMode('nexus')) {
    let n = 0;
    for (let i = 1; i < c.forms.length; i++) {
      if (opts.preview || FORM_EARNED[c.forms[i].id]?.(un, b22, earned)) n = i;
      else break;
    }
    out[c.id] = n;
  }
  return out;
}
/** Species ids the player has actually met (never undiscovered ones), for the sanctuary's visitors. */
export function readBeastIds(kv: ReadKV, opts: { qa?: boolean; preview?: boolean } = {}): string[] {
  if (opts.preview) return [...STARTERS, ...SPECIES.filter(s => s.stage === 3).map(s => s.id)].slice(0, 4); // the sanctuary seats four: the starters and the first final form, from the species registry
  const r = read(kv, opts.qa ? STATUS_KEYS.beasts.qa : STATUS_KEYS.beasts.normal);
  if (r.kind !== 'ok') return [];
  return [...new Set([...Object.keys(rec(r.data.owned)), ...Object.keys(rec(r.data.seen))])]
    .filter(s => /^[a-z_]{2,24}$/.test(s))
    .slice(0, 4);
}
/** Reactions that are genuinely new since a snapshot (deduplicated by game): "Cup finisher" appears once, when it is first earned. */
export function newReactions(before: Record<GameId, DistrictStatus> | null, after: Record<GameId, DistrictStatus>): string[] {
  if (!before) return [];
  return GAME_IDS.filter(g => after[g].state === 'earned' && after[g].level > before[g].level).map(
    g =>
      `${after[g].label}: the ${g === 'rush' ? 'Sanctum shrines glow' : g === 'tactics' ? 'expedition lanterns brighten' : g === 'legends' ? 'observatory emblems brighten' : g === 'convergence' ? 'council plate updates' : g === 'beasts' ? 'sanctuary gains a visitor' : 'stadium flags rise'}`,
  );
}
