/** B22 persistence: ONE additive block (`save.b22`) next to the untouched B18 meta. Sanitised per field, idempotent to migrate, and every run result is granted at most once through a ledger of run ids. Offline numbers are LOCAL records; nothing here is ever labelled "verified" (only the server can verify). */
import { countOr0 } from '../core/valid';
import { HERO_IDS, isHeroId, type HeroId } from '../content/heroes';
import { isArenaId, type ArenaId } from '../content/arenas';
import { FORM_KEYS, MILESTONES, MILESTONE_BY_ID, isMilestoneId, type FormKey } from './mastery';
import { OUTFITS, isCosmeticId, isCrestId, isOutfitId, type OutfitDef, type OutfitId } from './cosmetics';
import { RUN_MODE_IDS, type RunModeId } from './plan';
import { RELIC_IDS, type RelicId } from './relics';
import { BRANCHES } from './branches';
import { LEGENDARIES } from './legendary';
import { BOSS_KINDS } from '../content/enemies';
import { CHRONICLE_BY_ID, isChronicleId, type ChronicleProgress } from '../b31/chronicles';

const LEDGER_KEEP = 80;
export interface ModeRecord {
  runs: number;
  wins: number;
  bestSeconds: number;
  bestScore: number;
  bestKills: number;
  bestCycle: number;
  bestLevel: number;
}
export interface ChallengeProof {
  best: number;
  attempts: number;
  done: boolean /** always 'local': only a server may mark a score verified */;
  status: 'local';
}
/** one finished run, for the list of the last ones */
export interface RunNote {
  at: number;
  mode: string;
  hero: HeroId;
  arena: string;
  party: 1 | 2;
  won: boolean;
  seconds: number;
  score: number;
  kills: number;
  level: number;
}
const LOG_KEEP = 20;
export interface B22Save {
  v: 1;
  /** the last runs, newest first */ log?: RunNote[];
  vexForms: [boolean, boolean] /** B33: Ren's Ashen Eclipse (earned by a Null Seraph victory with Ren) */;
  renF2?: boolean /** B34: Sora's Eventide Seraph (earned by a Null Seraph victory with Sora) */;
  soraF2?: boolean;
  story: { done: (1 | 2 | 3)[]; seen: boolean };
  mastery: Record<string, true>;
  owned: string[];
  equipped: {
    outfit: Partial<Record<HeroId, OutfitId>>;
    crest: string | null /** edge detail reward id per mastery form (FormKey) */;
    aura: Partial<Record<FormKey, string>>;
  };
  records: Record<string, ModeRecord>;
  challenges: Record<string, ChallengeProof>;
  seen: { relics: RelicId[]; branches: string[]; legends: string[]; bosses: string[] };
  server: { url: string; name: string };
  ledger: string[];
  /** B31A Fracture Chronicles: completed chapter ids, played scene ids (seen is NOT completion), Nexus visit counter, last campaign outcome */ chronicles: ChronicleProgress;
  /** B55 Fracture Odyssey: additive, versioned, bounded. Unranked (no ModeRecord, no Classic/Chronicle completion), with its own once-only Marks flag. */ odyssey: OdysseySave;
}
export interface OdysseySave {
  v: 1;
  runs: number;
  wins: number;
  bestSeconds: number;
  routes: string[];
  mods: string[];
  archive: boolean;
  guardians: string[];
  lore: string[];
  marksGranted: boolean;
}
const blankOdyssey = (): OdysseySave => ({
  v: 1,
  runs: 0,
  wins: 0,
  bestSeconds: 0,
  routes: [],
  mods: [],
  archive: false,
  guardians: [],
  lore: [],
  marksGranted: false,
});
export const ODYSSEY_MARKS = 60;
const blankRecord = (): ModeRecord => ({ runs: 0, wins: 0, bestSeconds: 0, bestScore: 0, bestKills: 0, bestCycle: 0, bestLevel: 0 });
export const blankB22 = (): B22Save => ({
  v: 1,
  vexForms: [false, false],
  story: { done: [], seen: false },
  mastery: {},
  owned: [],
  equipped: { outfit: {}, crest: null, aura: {} },
  records: {},
  challenges: {},
  seen: { relics: [], branches: [], legends: [], bosses: [] },
  server: { url: '', name: '' },
  ledger: [],
  chronicles: { done: [], seen: [], visits: 0, last: null },
  odyssey: blankOdyssey(),
});
const num = (v: unknown, hi = 1e9) => countOr0(v, hi);
const strs = (v: unknown, ok: (x: string) => boolean, cap = 400): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ok(x)))].slice(0, cap) : [];
export const recordKey = (mode: RunModeId | string, hero: HeroId, arena: ArenaId, party = 1) => `${mode}|${hero}|${arena}|${party}`;
/** Strict wss only (plus plain ws to localhost for development): a game server URL is never trusted blindly. */
export function safeServerUrl(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length > 200) return '';
  try {
    const u = new URL(raw.trim());
    const local = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
    if (u.protocol === 'wss:' || (u.protocol === 'ws:' && local)) return `${u.protocol}//${u.host}`;
  } catch {
    /* not a URL */
  }
  return '';
}
/** Idempotent: a missing / partial / corrupt block degrades field by field; running it twice changes nothing. */
export function migrateB22(raw: unknown): B22Save {
  const b = blankB22();
  if (typeof raw !== 'object' || raw === null) return b;
  const r = raw as Record<string, unknown>;
  if (r.renF2 === true) b.renF2 = true;
  if (r.soraF2 === true) b.soraF2 = true;
  if (Array.isArray(r.vexForms)) b.vexForms = [r.vexForms[0] === true, r.vexForms[1] === true];
  const st = (typeof r.story === 'object' && r.story ? r.story : {}) as Record<string, unknown>;
  b.story = { done: ([1, 2, 3] as const).filter(c => Array.isArray(st.done) && st.done.includes(c)), seen: st.seen === true };
  if (typeof r.mastery === 'object' && r.mastery)
    for (const k of Object.keys(r.mastery)) if (isMilestoneId(k) && (r.mastery as Record<string, unknown>)[k] === true) b.mastery[k] = true;
  b.owned = strs(r.owned, x => isCosmeticId(x) || isOutfitId(x));
  const eq = (typeof r.equipped === 'object' && r.equipped ? r.equipped : {}) as Record<string, unknown>,
    eo = (typeof eq.outfit === 'object' && eq.outfit ? eq.outfit : {}) as Record<string, unknown>;
  for (const h of HERO_IDS) {
    const v = eo[h];
    if (isOutfitId(v) && b.owned.includes(v) && OUTFITS.find(o => o.id === v)?.hero === h) b.equipped.outfit[h] = v;
  }
  b.equipped.crest = typeof eq.crest === 'string' && b.owned.includes(eq.crest) && isCrestId(eq.crest) ? eq.crest : null;
  {
    const ea = (typeof eq.aura === 'object' && eq.aura ? eq.aura : {}) as Record<string, unknown>;
    for (const f of FORM_KEYS) {
      const v = ea[f];
      if (v === `aura_detail_${f}` && b.owned.includes(v)) b.equipped.aura[f] = v;
    }
  } // B23: the seven edge details are equippable per form (older saves never restored them)
  const rec = (typeof r.records === 'object' && r.records ? r.records : {}) as Record<string, Record<string, unknown>>;
  const log = (Array.isArray(r.log) ? r.log : []).slice(0, LOG_KEEP).flatMap((x: unknown): RunNote[] => {
    const o = (typeof x === 'object' && x ? x : {}) as Record<string, unknown>;
    if (!(RUN_MODE_IDS as readonly unknown[]).includes(o.mode) || !isHeroId(o.hero) || !isArenaId(o.arena)) return [];
    return [
      {
        at: num(o.at, 1e14),
        mode: o.mode as string,
        hero: o.hero,
        arena: o.arena,
        party: o.party === 2 ? 2 : 1,
        won: o.won === true,
        seconds: num(o.seconds),
        score: num(o.score),
        kills: num(o.kills),
        level: num(o.level, 1e4),
      },
    ];
  });
  if (log.length) b.log = log;
  for (const k of Object.keys(rec).slice(0, 400)) {
    const [mode, hero, arena, party] = k.split('|');
    if (!(RUN_MODE_IDS as readonly string[]).includes(mode) || !isHeroId(hero) || !isArenaId(arena) || !/^[1-2]$/.test(party ?? ''))
      continue;
    const x = rec[k] ?? {};
    b.records[k] = {
      runs: num(x.runs),
      wins: num(x.wins),
      bestSeconds: num(x.bestSeconds),
      bestScore: num(x.bestScore),
      bestKills: num(x.bestKills),
      bestCycle: num(x.bestCycle, 1e4),
      bestLevel: num(x.bestLevel, 1e4),
    };
  }
  const ch = (typeof r.challenges === 'object' && r.challenges ? r.challenges : {}) as Record<string, Record<string, unknown>>;
  for (const k of Object.keys(ch).slice(0, 500))
    if (/^[DW]-\d{8}$/.test(k))
      b.challenges[k] = { best: num(ch[k]?.best), attempts: num(ch[k]?.attempts, 1e4), done: ch[k]?.done === true, status: 'local' };
  const se = (typeof r.seen === 'object' && r.seen ? r.seen : {}) as Record<string, unknown>;
  b.seen = {
    relics: strs(se.relics, x => (RELIC_IDS as string[]).includes(x)) as RelicId[],
    branches: strs(se.branches, x => BRANCHES.some(y => y.id === x)),
    legends: strs(se.legends, x => LEGENDARIES.some(y => y.id === x)),
    bosses: strs(se.bosses, x => (BOSS_KINDS as readonly string[]).includes(x)),
  };
  const sv = (typeof r.server === 'object' && r.server ? r.server : {}) as Record<string, unknown>;
  b.server = { url: safeServerUrl(sv.url), name: typeof sv.name === 'string' ? sv.name.replace(/[^\w .-]/g, '').slice(0, 24) : '' };
  b.ledger = strs(r.ledger, x => x.length < 80, LEDGER_KEEP);
  {
    const c = (typeof r.chronicles === 'object' && r.chronicles ? r.chronicles : {}) as Record<string, unknown>,
      last = (typeof c.last === 'object' && c.last ? c.last : null) as Record<string, unknown> | null;
    b.chronicles = {
      done: strs(c.done, isChronicleId, 20),
      seen: strs(c.seen, x => /^[a-z]+_?\d?\.(intro|outro)$/.test(x) && isChronicleId(x.split('.')[0]), 40),
      visits: num(c.visits, 1e6),
      last: last && isChronicleId(last.id) ? { id: last.id as string, won: last.won === true } : null,
    };
  }
  {
    const o = (typeof r.odyssey === 'object' && r.odyssey ? r.odyssey : {}) as Record<string, unknown>;
    b.odyssey = {
      v: 1,
      runs: num(o.runs, 1e6),
      wins: num(o.wins, 1e6),
      bestSeconds: num(o.bestSeconds, 1e6),
      routes: strs(o.routes, x => /^[a-z]+(>[a-z_]+){2}>[a-z_]+$/.test(x) && x.length < 60, 40),
      mods: strs(o.mods, x => /^[a-z_]{3,24}$/.test(x), 8),
      archive: o.archive === true,
      guardians: strs(o.guardians, x => /^[a-z_]{3,24}$/.test(x), 16),
      lore: strs(o.lore, x => /^[a-z]+:[a-z_:]{2,24}$/.test(x), 60),
      marksGranted: o.marksGranted === true,
    };
  }
  return b;
}
/** What one finished run carries into the B22 save. `counters` are the sim's per-run mastery counters. */
export interface B22RunResult {
  runId: string;
  mode: RunModeId;
  hero: HeroId;
  arena: ArenaId;
  party: 1 | 2;
  won: boolean;
  seconds: number;
  kills: number;
  level: number;
  score: number;
  cycle: number;
  counters: Record<string, number>;
  relics: string[];
  branches: string[];
  legends: string[];
  bosses: string[];
  challengeId?: string;
  storyChapter?: 1 | 2 | 3;
  chronicleId?: string;
  extracted?: boolean;
  practice?: boolean;
  /** when it ended; without it the run is not listed */ at?: number;
  /** B31B: a Living Fractures run; it never writes the ranked-style mode records */ living?: boolean;
  /** B55: the journey's facts (route = the three realms then the finale modifier) */ odyssey?: {
    route: string;
    mod: string | null;
    archive: boolean;
    guardians: string[];
    lore: string[];
  };
}
export interface B22Grant {
  /** B55: Marks to add exactly once (the first Odyssey victory), 0 otherwise */ odysseyMarks?: number;
  milestones: string[];
  cosmetics: string[];
  vexForms: number[];
  story: number[] /** chapters completed for the first time by this result */;
  chronicles: string[];
}
const judgeMilestones = (counters: Record<string, number>, have: Record<string, true>): string[] =>
  MILESTONES.filter(m => !have[m.id] && (counters[m.counter] ?? 0) >= m.goal).map(m => m.id);
const ranked = (r: B22RunResult) => !r.practice && !r.living && r.mode !== 'odyssey';
export interface RecordNote {
  /** the best before this run; 0 = none */ best: number;
  beaten: boolean;
}
/** How a result stands against the record it competes with; `b` is the save from before it was applied. */
export function recordNote(b: B22Save, r: B22RunResult): RecordNote | null {
  if (!ranked(r) || !r.runId || b.ledger.includes(r.runId)) return null;
  const best = b.records[recordKey(r.mode, r.hero, r.arena, r.party)]?.bestScore ?? 0;
  return { best, beaten: Math.floor(r.score) > best };
}
/** Applies a result exactly once per run id. A repeated id returns the same save and an empty grant. */
export function applyB22Result(prev: B22Save, r: B22RunResult): { save: B22Save; grant: B22Grant } {
  const empty: B22Grant = { milestones: [], cosmetics: [], vexForms: [], story: [], chronicles: [] };
  if (!r.runId || prev.ledger.includes(r.runId) || r.practice) return { save: prev, grant: empty };
  const s: B22Save = {
    ...prev,
    mastery: { ...prev.mastery },
    owned: [...prev.owned],
    records: { ...prev.records },
    challenges: { ...prev.challenges },
    seen: {
      relics: [...prev.seen.relics],
      branches: [...prev.seen.branches],
      legends: [...prev.seen.legends],
      bosses: [...prev.seen.bosses],
    },
    vexForms: [...prev.vexForms] as [boolean, boolean],
    story: { done: [...prev.story.done], seen: prev.story.seen },
    chronicles: { ...prev.chronicles, done: [...prev.chronicles.done], seen: [...prev.chronicles.seen] },
    ledger: [...prev.ledger, r.runId].slice(-LEDGER_KEEP),
  };
  const grant: B22Grant = { milestones: [], cosmetics: [], vexForms: [], story: [], chronicles: [] };
  const k = recordKey(r.mode, r.hero, r.arena, r.party),
    x = { ...(s.records[k] ?? blankRecord()) };
  if (ranked(r)) {
    x.runs++;
    if (r.won) x.wins++;
    x.bestSeconds = Math.max(x.bestSeconds, Math.floor(r.seconds));
    x.bestScore = Math.max(x.bestScore, Math.floor(r.score));
    x.bestKills = Math.max(x.bestKills, r.kills);
    x.bestCycle = Math.max(x.bestCycle, r.cycle);
    x.bestLevel = Math.max(x.bestLevel, r.level);
    s.records[k] = x;
  }
  if (r.at)
    s.log = [
      {
        at: r.at,
        mode: r.mode,
        hero: r.hero as HeroId,
        arena: r.arena,
        party: r.party === 2 ? (2 as const) : (1 as const),
        won: r.won,
        seconds: Math.floor(r.seconds),
        score: Math.floor(r.score),
        kills: r.kills,
        level: r.level,
      },
      ...(prev.log ?? []),
    ].slice(0, LOG_KEEP);
  for (const id of judgeMilestones(r.counters, s.mastery)) {
    s.mastery[id] = true;
    grant.milestones.push(id);
    const rw = MILESTONE_BY_ID[id].reward.id;
    if (!s.owned.includes(rw)) {
      s.owned.push(rw);
      grant.cosmetics.push(rw);
    }
  }
  for (const id of r.relics)
    if (!s.seen.relics.includes(id as RelicId) && (RELIC_IDS as string[]).includes(id)) s.seen.relics.push(id as RelicId);
  for (const id of r.branches) if (!s.seen.branches.includes(id) && BRANCHES.some(b => b.id === id)) s.seen.branches.push(id);
  for (const id of r.legends) if (!s.seen.legends.includes(id) && LEGENDARIES.some(l => l.id === id)) s.seen.legends.push(id);
  for (const id of r.bosses) if (!s.seen.bosses.includes(id) && (BOSS_KINDS as readonly string[]).includes(id)) s.seen.bosses.push(id);
  if (r.challengeId && /^[DW]-\d{8}$/.test(r.challengeId)) {
    const c = s.challenges[r.challengeId] ?? { best: 0, attempts: 0, done: false, status: 'local' as const };
    s.challenges[r.challengeId] = {
      best: Math.max(c.best, Math.floor(r.score)),
      attempts: c.attempts + 1,
      done: c.done || r.won,
      status: 'local',
    };
  }
  if (r.hero === 'vex' && r.bosses.includes('warden') && !s.vexForms[0]) {
    s.vexForms[0] = true;
    grant.vexForms.push(1);
  } // Riftbound: defeat the Fracture Warden as Vex
  if (r.mode === 'vex_trial' && r.won && r.storyChapter) {
    if (!s.story.done.includes(r.storyChapter)) {
      s.story.done = [...s.story.done, r.storyChapter].sort() as (1 | 2 | 3)[];
      grant.story.push(r.storyChapter);
    }
    if (r.storyChapter >= 2 && !s.vexForms[0]) {
      s.vexForms[0] = true;
      grant.vexForms.push(1);
    } // Riftbound: finish chapter 2
    if (r.storyChapter === 3 && !s.vexForms[1]) {
      s.vexForms[1] = true;
      grant.vexForms.push(2);
    } // Voidheart Exile: defeat the Oathkeeper in the final chapter
  }
  if ((r.mode === 'campaign' || r.mode === 'vex_trial') && r.chronicleId && isChronicleId(r.chronicleId)) {
    // B31A: completion is written here, at the moment of victory, before any outro plays; the run-id ledger above makes it once-only
    s.chronicles.last = { id: r.chronicleId, won: r.won };
    if (r.won && !s.chronicles.done.includes(r.chronicleId)) {
      s.chronicles.done = [...s.chronicles.done, r.chronicleId];
      if (CHRONICLE_BY_ID[r.chronicleId].marks > 0) grant.chronicles.push(r.chronicleId);
    }
  }
  const odyCrests: string[] = [];
  if (r.mode === 'odyssey' && r.odyssey) {
    const o = {
        ...s.odyssey,
        routes: [...s.odyssey.routes],
        mods: [...s.odyssey.mods],
        guardians: [...s.odyssey.guardians],
        lore: [...s.odyssey.lore],
      },
      od = r.odyssey;
    o.runs = Math.min(1e6, o.runs + 1);
    for (const g of od.guardians.slice(0, 16))
      if (!o.guardians.includes(g) && /^[a-z_]{3,24}$/.test(g) && o.guardians.length < 16) o.guardians.push(g);
    for (const l of od.lore.slice(0, 12)) if (!o.lore.includes(l) && /^[a-z]+:[a-z_:]{2,24}$/.test(l) && o.lore.length < 60) o.lore.push(l);
    if (od.archive) {
      o.archive = true;
      odyCrests.push('crest_odyssey_archive');
    }
    if (r.won) {
      o.wins = Math.min(1e6, o.wins + 1);
      o.bestSeconds = o.bestSeconds ? Math.min(o.bestSeconds, Math.floor(r.seconds)) : Math.floor(r.seconds);
      const newMod = !!od.mod && !o.mods.includes(od.mod);
      if (od.mod && newMod && o.mods.length < 8) o.mods.push(od.mod);
      if (!o.routes.includes(od.route) && o.routes.length < 40) o.routes.push(od.route);
      odyCrests.push('crest_odyssey');
      if (newMod && o.wins > 1) odyCrests.push('crest_odyssey_seam');
      if (o.routes.length >= 4) odyCrests.push('crest_odyssey_grand');
      if (!o.marksGranted) {
        o.marksGranted = true;
        grant.odysseyMarks = ODYSSEY_MARKS;
      }
    }
    s.odyssey = o;
  }
  for (const id of odyCrests)
    if (isCosmeticId(id) && !s.owned.includes(id)) {
      s.owned.push(id);
      grant.cosmetics.push(id);
    }
  const crest =
    r.mode === 'endless' && r.cycle >= 3
      ? 'crest_endless'
      : r.mode === 'boss_rush' && r.won
        ? r.bosses.includes('sovereign')
          ? 'crest_sovereign'
          : 'crest_boss_rush'
        : r.mode === 'fracture_expedition' && r.won
          ? 'crest_expedition'
          : r.mode === 'vex_trial' && r.won && r.storyChapter === 3
            ? 'crest_vanguard'
            : r.mode === 'daily_challenge' && r.won
              ? 'crest_daily'
              : r.party === 2 && r.won
                ? 'crest_alliance'
                : '';
  if (crest && isCosmeticId(crest) && !s.owned.includes(crest)) {
    s.owned.push(crest);
    grant.cosmetics.push(crest);
  }
  return { save: s, grant };
}
/** Outfit unlock conditions, evaluated from real saved facts (never granted for free). */
export function outfitUnlocked(o: OutfitDef, ctx: { heroWins: Record<string, number>; b22: B22Save }): boolean {
  const u = o.unlock;
  if (ctx.b22.owned.includes(o.id)) return true;
  switch (u.kind) {
    case 'default':
      return true;
    case 'wins':
      return (ctx.heroWins[u.hero] ?? 0) >= u.n;
    case 'boss':
      return ctx.b22.seen.bosses.includes(u.boss);
    case 'mastery':
      return !!ctx.b22.mastery[u.milestone];
    case 'story':
      return ctx.b22.story.done.includes(3);
    case 'mode':
      return Object.keys(ctx.b22.records).some(k => k.startsWith(`${u.mode}|`) && ctx.b22.records[k].wins > 0);
  }
}
export const equipOutfit = (s: B22Save, hero: HeroId, id: OutfitId | null, ctx: { heroWins: Record<string, number> }): B22Save => {
  if (id === null) {
    const o = { ...s.equipped.outfit };
    delete o[hero];
    return { ...s, equipped: { ...s.equipped, outfit: o } };
  }
  const def = OUTFITS.find(x => x.id === id);
  if (!def || def.hero !== hero || !outfitUnlocked(def, { heroWins: ctx.heroWins, b22: s })) return s;
  return {
    ...s,
    owned: s.owned.includes(id) ? s.owned : [...s.owned, id],
    equipped: { ...s.equipped, outfit: { ...s.equipped.outfit, [hero]: id } },
  };
};

/** Equip / remove a form's mastery edge detail. Only an earned detail of that very form can be equipped. */
export const equipAura = (s: B22Save, form: FormKey, on: boolean): B22Save => {
  const id = `aura_detail_${form}`,
    a = { ...s.equipped.aura };
  if (!on) {
    delete a[form];
    return { ...s, equipped: { ...s.equipped, aura: a } };
  }
  if (!s.owned.includes(id)) return s;
  a[form] = id;
  return { ...s, equipped: { ...s.equipped, aura: a } };
};
/** Equip / remove a crest (mastery crest or mode crest). Must be owned. */
export const equipB22Crest = (s: B22Save, id: string | null): B22Save =>
  id === null
    ? { ...s, equipped: { ...s.equipped, crest: null } }
    : s.owned.includes(id) && isCrestId(id)
      ? { ...s, equipped: { ...s.equipped, crest: id } }
      : s;
