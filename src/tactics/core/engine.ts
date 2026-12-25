/** Fracture Tactics battle engine. Commands -> validated state transition -> ordered typed events. No Phaser, DOM, clocks or Math.random: the same seed and the same commands always give the same battle, and a snapshot restores it exactly. Animation never decides anything; the presenter only plays the events returned here. */
import {
  ABILITIES,
  ENCOUNTERS,
  ENEMIES,
  FAMILIARS,
  HEROES,
  ITEM_ABILITIES,
  LINK_ABILITIES,
  OVERDRIVE,
  STATUSES,
  ULTIMATES,
} from '../content';
import { nextRng, seedState } from './rng';
import { RULES, reactionMul } from './rules';
import type {
  AbilityDef,
  Actor,
  BattleEvent,
  BattleState,
  Command,
  EncounterSize,
  EnemyDef,
  EventBody,
  PartSpec,
  FormDef,
  HeroDef,
  HitDef,
  HitExtra,
  Intent,
  ReactionInput,
  Scale,
  StatusDef,
  Stats,
  StatusInst,
  TimingGrade,
} from './types';

const CAP_EVENTS = 900;
export const actorOf = (s: BattleState, id: string): Actor => {
  const a = s.actors.find(x => x.id === id);
  if (!a) throw new Error(`unknown actor ${id}`);
  return a;
};
const heroDef = (a: Actor): HeroDef => HEROES[a.defId];
const enemyDef = (a: Actor): EnemyDef => ENEMIES[a.defId];
const formDef = (a: Actor): FormDef | null => (a.side === 'hero' ? (heroDef(a).forms[a.form] ?? null) : null);
const alive = (s: BattleState, side: 'hero' | 'enemy') => s.actors.filter(a => a.side === side && !a.ko).sort((x, y) => x.slot - y.slot);
const opposing = (s: BattleState, a: Actor) => alive(s, a.side === 'hero' ? 'enemy' : 'hero');
function emit(s: BattleState, body: EventBody) {
  s.events.push({ seq: s.evSeq++, tick: s.tick, ...body } as BattleEvent);
  if (s.events.length > CAP_EVENTS) s.events.splice(0, s.events.length - CAP_EVENTS);
}
function rand(s: BattleState): number {
  const [v, n] = nextRng(s.rng);
  s.rng = n;
  return v;
}
const statusMul = (a: Actor, key: 'spdMul' | 'dmgMul' | 'basicMul' | 'takenMul'): number =>
  a.statuses.reduce((m, st) => m * (STATUSES[st.id][key] ?? 1), 1);
const statusWith = <K extends keyof StatusDef>(a: Actor, key: K): StatusInst | undefined =>
  a.statuses.find(st => STATUSES[st.id][key] !== undefined);
export const effSpd = (a: Actor): number => Math.max(1, a.stats.spd * (formDef(a)?.spd ?? 1) * statusMul(a, 'spdMul'));
const overdriveOf = (a: Actor) => (a.side === 'hero' && a.odLeft > 0 ? (OVERDRIVE[a.defId]?.[a.form] ?? null) : null);
export const critChance = (a: Actor): number => Math.min(1, a.stats.crit + (formDef(a)?.crit ?? 0) + (overdriveOf(a)?.crit ?? 0));
const delayTo = (a: Actor, delay: number): number => Math.max(1, Math.ceil((RULES.tickBase * delay) / effSpd(a)));
const clampRes = (v: number, max: number) => Math.max(0, Math.min(max, v));
const half = (a: Actor, v: number) => (a.form > 0 ? Math.floor(v / 2) : v);
const statOf = (a: Actor, k: 'atk' | 'pow') => (k === 'atk' ? a.stats.atk : a.stats.pow);
const marked = (a: Actor) => a.statuses.some(st => STATUSES[st.id].kind === 'mark');
const stacksOf = (a: Actor, id: string) => a.statuses.find(x => x.id === id)?.stacks ?? 0;

/** A hero as progression brings them into battle. Absent: the level 1 practice reference with every form and art open. */
export interface HeroSetup {
  level: number;
  maxHp: number;
  hp: number;
  stats: Stats;
  forms: number[];
  perks: string[];
  arts: boolean;
}
export interface BattleOptions {
  training?: boolean /** 1 to 3 distinct hero ids; the formation order follows their rank */;
  party?: string[];
  heroes?: Record<string, HeroSetup>;
  scale?: Scale;
  supplies?: Record<string, number>;
}
const NO_SCALE: Scale = { hp: 1, atk: 1, def: 1, spd: 1 };
/** Distinct known heroes, at most three, ordered front to back. */
export function normalizeParty(party?: string[]): string[] {
  const ids = [...new Set(party ?? [])]
    .filter(id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(HEROES, id))
    .slice(0, 3); // own keys only: '__proto__' / 'constructor' are not heroes
  return (ids.length ? ids : ['kai']).sort((x, y) => HEROES[x].rank - HEROES[y].rank);
}
export function createBattle(encounterId: string, seed: number, opts: BattleOptions = {}): BattleState {
  const enc = ENCOUNTERS[encounterId];
  if (!enc) throw new Error(`unknown encounter ${encounterId}`);
  const party = normalizeParty(opts.party),
    size = enc.sizes[party.length - 1],
    actors: Actor[] = [];
  const scale = { ...(opts.scale ?? NO_SCALE) };
  party.forEach((id, slot) => {
    const d = HEROES[id],
      u = opts.heroes?.[id],
      h = mkActor(`h${slot}`, 'hero', slot, id, d.name, u?.maxHp ?? d.maxHp, u?.stats ?? d.stats, null, opts.training ? 100 : 0);
    h.level = u?.level ?? 1;
    h.forms = u ? [...new Set([0, ...u.forms])].filter(f => d.forms[f]) : d.forms.map(f => f.id);
    h.perks = [...(u?.perks ?? [])];
    h.arts = u?.arts ?? true;
    if (u) {
      h.hp = Math.max(0, Math.min(h.maxHp, Math.round(u.hp)));
      if (h.hp <= 0) h.ko = true;
    }
    const has = (p: string) => h.perks.includes(p);
    if (has('kindled')) h.energy = clampRes(h.energy + RULES.perk.kindled, RULES.energyMax);
    if (has('surge')) h.drive = clampRes(h.drive + RULES.perk.surge, RULES.driveMax);
    if (has('zenith') && h.arts) h.ult = RULES.perk.zenith;
    if (has('warded')) h.shield = Math.round(h.maxHp * RULES.perk.warded);
    h.nextAct = Math.ceil(RULES.tickBase / effSpd(h));
    if (opts.training) {
      h.od = RULES.odMax;
      if (h.arts) h.ult = RULES.ult.max;
    }
    actors.push(h);
  });
  const counts: Record<string, number> = {},
    total = (id: string) => size.enemies.filter(x => x === id).length;
  size.enemies.forEach(id => {
    counts[id] = (counts[id] ?? 0) + 1;
    actors.push(mkFoe(actors, id, size, total(id) > 1 ? counts[id] : 0, scale));
  });
  const items: Record<string, number> = {};
  for (const [k, v] of Object.entries(opts.supplies ?? {})) if (v > 0) items[k] = Math.floor(v);
  const s: BattleState = {
    v: 4,
    encounter: encounterId,
    seed,
    rng: seedState(seed),
    tick: 0,
    actors,
    phase: 'command',
    active: null,
    actionSeq: 0,
    pending: null,
    evSeq: 0,
    events: [],
    outcome: null,
    stats: { turns: 0, damageDealt: 0, damageTaken: 0, perfects: 0, rounds: 0 },
    training: !!opts.training,
    echo: null,
    link: opts.training && party.length > 1 ? RULES.link.max : 0,
    lastStriker: null,
    items,
    scale,
  };
  for (const core of s.actors.filter(a => a.side === 'enemy' && !a.partOf)) addParts(s, core, ENEMIES[core.defId].parts ?? [], true);
  emit(s, { t: 'battle_start', encounter: encounterId });
  for (const a of s.actors) if (a.side === 'enemy') chooseIntent(s, a);
  advance(s);
  return s;
}
/** A foe with its encounter scaling; `n` labels duplicates A, B, C. */
function mkFoe(actors: Actor[], id: string, size: EncounterSize, n: number, k: Scale): Actor {
  const d = ENEMIES[id],
    slot = actors.filter(a => a.side === 'enemy').length;
  const stats: Stats = {
    ...d.stats,
    atk: Math.round(d.stats.atk * size.atk * k.atk),
    pow: Math.round(d.stats.pow * size.atk * k.atk),
    def: Math.round(d.stats.def * k.def),
    spd: Math.round(d.stats.spd * size.spd * k.spd),
  };
  return mkActor(
    `e${slot}`,
    'enemy',
    slot,
    id,
    n ? `${d.name} ${String.fromCharCode(64 + n)}` : d.name,
    Math.round(d.maxHp * size.hp * k.hp),
    stats,
    d.breakMax ? Math.round(d.breakMax * (1 + (size.hp - 1) * 0.5)) : null,
    0,
  );
}
const sizeOf = (s: BattleState): EncounterSize =>
  ENCOUNTERS[s.encounter].sizes[Math.max(0, s.actors.filter(a => a.side === 'hero').length - 1)];
/** Raises boss parts or reinforcements mid-battle. */
function join(s: BattleState, by: Actor, id: string, n: number, part: boolean, silent: boolean): Actor {
  const a = mkFoe(s.actors, id, sizeOf(s), n, s.scale);
  if (part) a.partOf = by.id;
  else a.summoned = true;
  a.nextAct = s.tick + delayTo(a, 1);
  s.actors.push(a);
  if (!silent) {
    emit(s, { t: 'spawn', actor: a.id, by: by.id, defId: id });
    chooseIntent(s, a);
  }
  return a;
}
function addParts(s: BattleState, core: Actor, parts: PartSpec[], silent: boolean) {
  for (const spec of parts) for (let i = 0; i < spec.count; i++) join(s, core, spec.enemy, spec.count > 1 ? i + 1 : 0, true, silent);
}
function mkActor(
  id: string,
  side: 'hero' | 'enemy',
  slot: number,
  defId: string,
  name: string,
  maxHp: number,
  stats: Stats,
  breakMax: number | null,
  drive: number,
): Actor {
  const a: Actor = {
    id,
    side,
    slot,
    defId,
    name,
    maxHp,
    hp: maxHp,
    stats: { ...stats },
    energy: side === 'hero' ? RULES.startEnergy : 0,
    drive,
    od: 0,
    shield: 0,
    nextAct: 0,
    ko: false,
    statuses: [],
    cooldowns: {},
    form: 0,
    formLeft: 0,
    guard: false,
    intent: null,
    brk: breakMax ? { max: breakMax, cur: breakMax, exposed: false, exposeTurns: 0, resist: 0 } : null,
    phase: 0,
    stagger: false,
    focus: null,
    odLeft: 0,
    famCd: 0,
    level: 1,
    forms: [0],
    perks: [],
    ult: 0,
    arts: false,
    partOf: null,
    summoned: false,
    queued: null,
    spent: [],
    acted: 0,
  };
  a.nextAct = Math.ceil(RULES.tickBase / effSpd(a));
  return a;
}

/* ------------------------------------------------------------------ queries */
export function abilitiesOf(_s: BattleState, a: Actor): AbilityDef[] {
  if (a.side === 'hero') return (formDef(a)?.abilities ?? []).map(id => ABILITIES[id]);
  return enemyDef(a)
    .abilities.map(id => ABILITIES[id])
    .filter(ab => !ab.phases || ab.phases.includes(a.phase));
}
const has = (a: Actor, perk: string) => a.perks.includes(perk);
/** The commands a hero has beyond the form's own: the learned Ultimate, supplies in the bag, and the team techniques this party can name. */
export function extraAbilities(s: BattleState, a: Actor): AbilityDef[] {
  if (a.side !== 'hero') return [];
  const party = new Set(s.actors.filter(x => x.side === 'hero').map(x => x.defId));
  return [
    ...(a.arts ? [ABILITIES[ULTIMATES[a.defId]]] : []),
    ...ITEM_ABILITIES.filter(ab => (s.items[ab.supply!] ?? 0) > 0),
    ...LINK_ABILITIES.filter(ab => ab.heroes!.includes(a.defId) && ab.heroes!.every(h => party.has(h))),
  ];
}
/** The partners a link would call on (everyone it names but the one acting). */
export const partnersOf = (s: BattleState, a: Actor, ab: AbilityDef): Actor[] =>
  (ab.heroes ?? [])
    .filter(h => h !== a.defId)
    .map(h => s.actors.find(x => x.side === 'hero' && x.defId === h))
    .filter((x): x is Actor => !!x);
export const needsTarget = (ab: AbilityDef) =>
  ab.target === 'single' || ab.target === 'adjacent' || ab.target === 'ally' || ab.target === 'chain' || ab.target === 'fallen';
export const legalTargets = (s: BattleState, a: Actor, ab: AbilityDef): string[] =>
  ab.target === 'self'
    ? [a.id]
    : ab.target === 'ally'
      ? alive(s, a.side).map(x => x.id)
      : ab.target === 'fallen'
        ? s.actors.filter(x => x.side === a.side && x.ko).map(x => x.id)
        : opposing(s, a).map(x => x.id);
/** Why a form cannot be entered right now (null = it can). Switching forms always goes through the base form. */
export function whyNotForm(a: Actor, form: number): string | null {
  if (a.side !== 'hero') return 'No forms';
  if (a.form > 0) return 'Revert to base first';
  const f = heroDef(a).forms[form];
  if (!f || form === 0) return 'No such form';
  if (!a.forms.includes(form)) return 'Not yet awakened';
  return a.drive < f.entry ? `Needs ${f.entry} Drive` : null;
}
export function whyNot(s: BattleState, a: Actor, ab: AbilityDef, target?: string, form?: number): string | null {
  if (a.ko) return 'Down';
  if (!abilitiesOf(s, a).some(x => x.id === ab.id) && !extraAbilities(s, a).some(x => x.id === ab.id))
    return ab.kind === 'item' ? 'None left' : ab.kind === 'ultimate' ? 'Not yet learned' : 'Not available in this form';
  if (ab.kind === 'ultimate' && a.ult < RULES.ult.max) return `Ultimate ${Math.floor(a.ult)} / ${RULES.ult.max}`;
  if (ab.kind === 'link') {
    if (s.link < RULES.link.max) return `Link ${Math.floor(s.link)} / ${RULES.link.max}`;
    const down = partnersOf(s, a, ab).find(p => p.ko);
    if (down) return `${down.name} is down`;
  }
  if (ab.target === 'fallen' && !legalTargets(s, a, ab).length) return 'No one is down';
  if ((a.cooldowns[ab.id] ?? 0) > 0) return `Recharging: ${a.cooldowns[ab.id]} more turn${a.cooldowns[ab.id] === 1 ? '' : 's'}`;
  if (a.energy < ab.cost) return `Needs ${ab.cost} Energy`;
  if (ab.kind === 'transform') {
    if (form !== undefined) return whyNotForm(a, form);
    const higher = heroDef(a)
      .forms.slice(1)
      .filter(f => a.forms.includes(f.id));
    if (a.form > 0) return 'Revert to base first';
    if (!higher.length) return 'No form awakened yet';
    const least = Math.min(...higher.map(f => f.entry));
    return a.drive < least ? `Needs ${least} Drive` : null;
  }
  if (ab.kind === 'revert' && a.form === 0) return 'Already in base form';
  if (ab.kind === 'overdrive') {
    if (a.form === 0) return 'Transform first';
    if (a.odLeft > 0) return 'Overdrive is already running';
    if (a.od < RULES.odMax) return `Overdrive ${Math.floor(a.od)} / ${RULES.odMax}`;
  }
  if (target !== undefined && needsTarget(ab) && !legalTargets(s, a, ab).includes(target)) return 'Invalid target';
  return null;
}
/** Neighbours (by slot order among the living) of a primary target. */
function neighbours(s: BattleState, primary: Actor): Actor[] {
  const row = alive(s, primary.side),
    i = row.findIndex(x => x.id === primary.id);
  return [row[i - 1], row[i + 1]].filter((x): x is Actor => !!x);
}
function resolveTargets(s: BattleState, a: Actor, ab: AbilityDef, target?: string): string[] {
  if (ab.target === 'self') return [a.id];
  if (ab.target === 'all') return opposing(s, a).map(x => x.id);
  const legal = legalTargets(s, a, ab);
  if (!legal.length) return [];
  const p = actorOf(s, target && legal.includes(target) ? target : legal[0]);
  if (ab.target === 'adjacent') return [p.id, ...neighbours(s, p).map(x => x.id)];
  if (ab.target === 'chain') {
    const i = legal.indexOf(p.id);
    return [...legal.slice(i), ...legal.slice(0, i)];
  }
  return [p.id];
}
/** Which targets each hit of an action lands on (the preview and the resolver share it). */
export function hitPlan(ab: AbilityDef, targets: string[]): string[][] {
  if (ab.target === 'chain') {
    const count: Record<string, number> = {},
      cap = ab.cap ?? ab.hits.length;
    let cursor = 0;
    return ab.hits.map(() => {
      for (let k = 0; k < targets.length; k++) {
        const id = targets[(cursor + k) % targets.length];
        if ((count[id] ?? 0) < cap) {
          count[id] = (count[id] ?? 0) + 1;
          cursor = (cursor + k + 1) % targets.length;
          return [id];
        }
      }
      return [];
    });
  }
  return ab.hits.map(h => (ab.target !== 'adjacent' ? targets : h.on === 'adjacent' ? targets.slice(1) : targets.slice(0, 1)));
}

/* ------------------------------------------------------------------ hit math */
interface Mods {
  crit: boolean;
  timing: TimingGrade;
  guard: boolean;
  react: number;
}
const PLAIN: Mods = { crit: false, timing: 'ok', guard: false, react: 1 };
const weakness = (tgt: Actor, element: AbilityDef['element']): number => {
  if (tgt.side !== 'enemy') return 1;
  const d = enemyDef(tgt);
  return d.weak.includes(element) ? RULES.weak : d.resist.includes(element) ? RULES.resist : 1;
};
/** Everything that depends on who is striking whom: form, passives, ability bonuses and statuses. */
function matchup(src: Actor, tgt: Actor, ab: AbilityDef): number {
  const f = formDef(src),
    aimed = !!tgt.intent?.targets.includes(src.id);
  let m =
    (f?.dmg ?? 1) *
    (formDef(tgt)?.taken ?? 1) *
    statusMul(src, 'dmgMul') *
    statusMul(tgt, 'takenMul') *
    (ab.kind === 'attack' ? statusMul(src, 'basicMul') : 1);
  if (f?.passive === 'fury') m *= 1 + RULES.passive.furyMax * (1 - src.hp / src.maxHp);
  if (f?.passive === 'hunter' && (aimed || marked(tgt))) m *= RULES.passive.hunter;
  if (ab.bonus && (ab.bonus.when === 'aimedAtMe' ? aimed : marked(tgt))) m *= ab.bonus.mul;
  if (ab.bossMul && tgt.side === 'enemy' && enemyDef(tgt).boss) m *= ab.bossMul;
  if (src.side === 'hero' && src.odLeft > 0) m *= RULES.od.dmg;
  if (has(src, 'weakness') && weakness(tgt, ab.element) > 1) m *= RULES.perk.weakness;
  if (has(tgt, 'laststand') && tgt.hp < tgt.maxHp * RULES.perk.laststandAt) m *= RULES.perk.laststand;
  return m;
}
/** What gets through a foe's armour and, for a core, the shield its living parts hold up. */
export function guardFactor(s: BattleState, tgt: Actor): number {
  if (tgt.side !== 'enemy') return 1;
  const d = enemyDef(tgt);
  const armour = d.armor && !tgt.brk?.exposed ? d.armor : 1;
  if (!s.actors.some(x => x.partOf === tgt.id && !x.ko)) return armour;
  const stages =
    (d.phases ?? [])
      .slice(0, tgt.phase)
      .reverse()
      .find(q => q.shielded !== undefined)?.shielded ??
    d.shielded ??
    1;
  return armour * stages;
}
/** One hit: max(1, round(stat * coef * 100/(100+DEF) * matchup * weakness * crit * timing * guard * reaction * exposed)). */
export function calcHit(src: Actor, tgt: Actor, ab: AbilityDef, coef: number, m: Mods, through = 1): number {
  if (through <= 0) return 0;
  const v =
    statOf(src, ab.stat) *
    coef *
    (100 / (100 + Math.max(0, tgt.stats.def))) *
    matchup(src, tgt, ab) *
    weakness(tgt, ab.element) *
    (m.crit ? (has(src, 'keen') ? RULES.perk.keen : RULES.crit) : 1) *
    (m.timing === 'perfect' ? RULES.perfectAttack : 1) *
    (m.guard ? (has(tgt, 'bulwark') ? RULES.perk.bulwark : RULES.guard.mul) : 1) *
    m.react *
    (tgt.brk?.exposed ? RULES.expose : 1) *
    through;
  return Math.max(1, Math.round(v));
}
/** Applies a final damage amount, banks it into delayed marks, and records the event. */
function apply(
  s: BattleState,
  srcId: string,
  tgt: Actor,
  raw: number,
  info: { crit: boolean; weak: number; idx: number; of: number; guard: boolean; reaction?: string } & HitExtra,
): number {
  const exposed = !!tgt.brk?.exposed,
    absorbed = Math.min(tgt.shield, raw);
  tgt.shield -= absorbed;
  const dmg = raw - absorbed;
  tgt.hp = Math.max(0, tgt.hp - dmg);
  const killed = tgt.hp <= 0;
  if (tgt.side === 'enemy') s.stats.damageDealt += dmg;
  else s.stats.damageTaken += dmg;
  if (!info.det)
    for (const st of tgt.statuses) {
      const feed = STATUSES[st.id].delayed?.feed;
      if (feed) st.stored += dmg * feed;
    }
  emit(s, {
    t: 'hit',
    source: srcId,
    target: tgt.id,
    dmg: raw,
    hp: tgt.hp,
    maxHp: tgt.maxHp,
    exposed,
    killed,
    ...(raw === 0 ? { immune: true } : {}),
    ...info,
  });
  if (killed) knockOut(s, tgt);
  return dmg;
}
function damage(
  s: BattleState,
  src: Actor,
  tgt: Actor,
  ab: AbilityDef,
  coef: number,
  m: Mods,
  idx: number,
  of: number,
  extra: HitExtra & { reaction?: string } = {},
): number {
  if (tgt.ko) return 0;
  const weak = weakness(tgt, ab.element);
  const through = guardFactor(s, tgt);
  return apply(s, src.id, tgt, calcHit(src, tgt, ab, coef, m, through), {
    crit: m.crit && through > 0,
    weak: weak > 1 ? 1 : weak < 1 ? -1 : 0,
    idx,
    of,
    guard: m.guard,
    ...extra,
  });
}
function endOverdrive(s: BattleState, a: Actor, reason: 'spent' | 'form' | 'ko') {
  if (a.odLeft <= 0) return;
  a.odLeft = 0;
  emit(s, { t: 'overdrive', actor: a.id, on: false, form: a.form, reason });
}
/** Everything a broken or fallen actor was holding up for others goes with it. */
function dispelFrom(s: BattleState, source: Actor) {
  for (const a of s.actors) for (const st of [...a.statuses]) if (st.source === source.id && STATUSES[st.id].bound) dropStatus(s, a, st.id);
}
function knockOut(s: BattleState, a: Actor) {
  endOverdrive(s, a, 'ko');
  a.ko = true;
  a.queued = null;
  a.hp = 0;
  a.statuses = [];
  a.intent = null;
  a.guard = false;
  a.stagger = false;
  if (a.form > 0) {
    emit(s, { t: 'form', actor: a.id, op: 'exit', form: 0, reason: 'ko' });
    a.form = 0;
    a.formLeft = 0;
  }
  emit(s, { t: 'ko', actor: a.id });
  dispelFrom(s, a);
  if (a.side !== 'enemy') return;
  for (const part of s.actors.filter(x => x.partOf === a.id && !x.ko)) knockOut(s, part);
  const core = a.partOf ? actorOf(s, a.partOf) : null;
  if (!core || core.ko) return;
  // a destroyed part staggers its core open; the last one may start the next phase
  if (core.brk && !core.brk.exposed) {
    core.brk.cur = 0;
    core.brk.exposed = true;
    core.brk.exposeTurns = 1;
    core.intent = null;
    core.queued = null;
    emit(s, { t: 'break', actor: core.id });
  }
  if (!s.actors.some(x => x.partOf === core.id && !x.ko)) {
    emit(s, { t: 'shield', actor: core.id, on: false });
    checkPhase(s, core);
  }
  if (!core.intent) chooseIntent(s, core);
}
function breakBy(s: BattleState, tgt: Actor, power: number, element: AbilityDef['element']) {
  const b = tgt.brk;
  if (!b || tgt.ko || power <= 0 || b.exposed || b.resist > 0) return;
  const weak = weakness(tgt, element) > 1,
    amount = Math.round(power * (weak ? RULES.breakWeak : 1));
  b.cur = Math.max(0, b.cur - amount);
  emit(s, { t: 'break_dmg', actor: tgt.id, amount, cur: b.cur, max: b.max, weak });
  if (b.cur > 0) return;
  b.exposed = true;
  b.exposeTurns = 1;
  emit(s, { t: 'break', actor: tgt.id });
  // the break interrupts what it was about to do; ordinary foes also lose their next turn, bosses only lose the plan
  tgt.intent = null;
  tgt.queued = null;
  dispelFrom(s, tgt);
  for (const st of [...tgt.statuses]) if (STATUSES[st.id].fragile) dropStatus(s, tgt, st.id);
  if (!enemyDef(tgt).boss) {
    tgt.stagger = true;
    emit(s, { t: 'stagger', actor: tgt.id });
  } else chooseIntent(s, tgt);
}
const breakHit = (s: BattleState, src: Actor, tgt: Actor, ab: AbilityDef, scale = 1) =>
  breakBy(s, tgt, ab.breakPower * (formDef(src)?.breakMul ?? 1) * (has(src, 'breaker') ? RULES.perk.breaker : 1) * scale, ab.element);
function applyStatus(s: BattleState, src: Actor, to: Actor, id: string, actionId: number, stacks = 1, powerMul = 1) {
  if (to.ko) return;
  const d = STATUSES[id];
  const ex = to.statuses.find(x => x.id === id);
  const stat = d.dot?.stat ?? d.delayed?.stat ?? d.pulse?.stat;
  const power = stat ? statOf(src, stat) * (d.delayed ? (formDef(src)?.dmg ?? 1) * powerMul : 1) : 0;
  if (ex) {
    ex.turns = d.turns;
    ex.source = src.id;
    ex.appliedAt = actionId;
    ex.power = Math.max(ex.power, power);
    ex.stacks = Math.min(d.maxStacks, ex.stacks + stacks);
    emit(s, { t: 'status', actor: to.id, id, op: 'apply', stacks: ex.stacks, turns: ex.turns });
    return;
  }
  const inst: StatusInst = {
    id,
    source: src.id,
    turns: d.turns,
    stacks: Math.min(d.maxStacks, stacks),
    appliedAt: actionId,
    power,
    stored: 0,
  };
  to.statuses.push(inst);
  emit(s, { t: 'status', actor: to.id, id, op: 'apply', stacks: inst.stacks, turns: d.turns });
}
function dropStatus(s: BattleState, a: Actor, id: string) {
  if (!a.statuses.some(x => x.id === id)) return;
  a.statuses = a.statuses.filter(x => x.id !== id);
  emit(s, { t: 'status', actor: a.id, id, op: 'expire', stacks: 0, turns: 0 });
}
/** What a delayed blow will deal to its owner right now. */
export function delayedDamage(tgt: Actor, st: StatusInst): number {
  const d = STATUSES[st.id].delayed!;
  return Math.max(
    1,
    Math.round(
      st.power * d.coef * st.stacks * (100 / (100 + tgt.stats.def)) * weakness(tgt, d.element) * (tgt.brk?.exposed ? RULES.expose : 1) +
        st.stored,
    ),
  );
}
function detonate(s: BattleState, tgt: Actor, st: StatusInst) {
  const d = STATUSES[st.id].delayed!,
    amount = delayedDamage(tgt, st),
    near = d.splash ? neighbours(s, tgt) : [],
    weak = weakness(tgt, d.element);
  dropStatus(s, tgt, st.id);
  apply(s, st.source, tgt, amount, { crit: false, weak: weak > 1 ? 1 : weak < 1 ? -1 : 0, idx: 0, of: 1, guard: false, det: st.id });
  for (const n of near)
    if (!n.ko)
      apply(s, st.source, n, Math.max(1, Math.round(amount * d.splash!)), {
        crit: false,
        weak: 0,
        idx: 0,
        of: 1,
        guard: false,
        det: st.id,
      });
  breakBy(s, tgt, d.breakPower ?? 0, d.element);
  checkPhase(s, tgt);
}
function checkPhase(s: BattleState, a: Actor) {
  if (a.side !== 'enemy' || a.ko) return;
  const phases = enemyDef(a).phases;
  if (!phases) return;
  while (a.phase < phases.length) {
    const p = phases[a.phase],
      due = p.partsDown ? !s.actors.some(x => x.partOf === a.id && !x.ko) : a.hp / a.maxHp <= p.at;
    if (!due) return;
    a.phase++;
    if (p.spdMul) {
      a.stats.spd *= p.spdMul;
      for (const part of s.actors) if (part.partOf === a.id) part.stats.spd *= p.spdMul;
    }
    if (p.resetBreak && a.brk) {
      a.brk.cur = a.brk.max;
      a.brk.exposed = false;
      a.brk.exposeTurns = 0;
      a.brk.resist = 1;
    }
    a.stagger = false;
    a.intent = null;
    a.queued = null;
    a.spent = [];
    emit(s, { t: 'phase', actor: a.id, phase: a.phase, id: p.id, text: p.text });
    if (p.parts) {
      addParts(s, a, p.parts, false);
      emit(s, { t: 'shield', actor: a.id, on: true });
    }
    chooseIntent(s, a);
  }
}
function emitResource(s: BattleState, a: Actor) {
  if (a.side === 'hero') emit(s, { t: 'resource', actor: a.id, energy: a.energy, drive: a.drive, od: a.od, ult: a.ult });
}
function addLink(s: BattleState, by: Actor, amount: number) {
  if (s.actors.filter(x => x.side === 'hero').length < 2 || s.link >= RULES.link.max) return;
  s.link = clampRes(s.link + amount + (has(by, 'link') ? RULES.perk.link : 0), RULES.link.max);
  emit(s, { t: 'link', value: s.link });
}

/* ------------------------------------------------------------------ enemy intent */
const aimWeight = (t: Actor) => (RULES.formation[t.slot] ?? 1) * t.statuses.reduce((m, st) => m * (STATUSES[st.id].draw ?? 1), 1);
function pickTarget(s: BattleState, a: Actor, ab: AbilityDef): string[] {
  if (ab.target === 'self' || ab.summon) return [a.id];
  const row = ab.friendly ? alive(s, a.side) : opposing(s, a);
  if (!row.length) return [];
  if (ab.target === 'all') return row.map(x => x.id);
  if (ab.friendly) {
    const others = row.filter(x => x.id !== a.id),
      list = others.length ? others : row;
    return [list.reduce((b, x) => (x.hp / x.maxHp < b.hp / b.maxHp ? x : b)).id];
  }
  if (ab.pick === 'lowestHp') return [row.reduce((b, x) => (x.hp / x.maxHp < b.hp / b.maxHp ? x : b)).id];
  if (ab.pick === 'focus' && a.focus && row.some(x => x.id === a.focus)) return [a.focus];
  let r = rand(s) * row.reduce((t, x) => t + aimWeight(x), 0);
  for (const x of row) {
    r -= aimWeight(x);
    if (r < 0) return [x.id];
  }
  return [row[row.length - 1].id];
}
/** Would choosing this move accomplish anything right now? */
function useful(s: BattleState, a: Actor, ab: AbilityDef): boolean {
  if (ab.once && a.spent.includes(ab.id)) return false;
  if (ab.summon) {
    const alike = s.actors.filter(x => x.defId === ab.summon!.enemy && !x.ko).length;
    return alike < ab.summon.max && alive(s, 'enemy').length < RULES.foeCap;
  }
  if (ab.mimic && !s.echo) return false;
  if (ab.mend) return alive(s, a.side).some(x => x.hp < x.maxHp * 0.85);
  if (ab.friendly && ab.status?.length) {
    const others = alive(s, a.side).filter(x => x.id !== a.id);
    return others.length > 0 && others.some(x => ab.status!.some(q => !x.statuses.some(st => st.id === q.id)));
  }
  if (!ab.hits.length && ab.target === 'self' && ab.status?.length) return ab.status.some(q => !a.statuses.some(st => st.id === q.id));
  return true;
}
function chooseIntent(s: BattleState, a: Actor, retarget = false) {
  if (a.ko || !opposing(s, a).length) {
    a.intent = null;
    return;
  }
  const kit = abilitiesOf(s, a),
    def = enemyDef(a);
  let ab: AbilityDef | undefined = a.queued ? ABILITIES[a.queued] : undefined;
  if (!ab && def.opening && a.acted < def.opening.length) ab = ABILITIES[def.opening[a.acted]];
  if (ab && !a.queued && !useful(s, a, ab)) ab = undefined;
  if (!ab) {
    const free = kit.filter(x => (x.weight ?? 1) > 0);
    let pool = free.filter(x => (a.cooldowns[x.id] ?? 0) === 0 && useful(s, a, x));
    if (!pool.length) pool = free.filter(x => useful(s, a, x));
    if (!pool.length) pool = free.slice(0, 1);
    const total = pool.reduce((t, x) => t + (x.weight ?? 1), 0);
    let r = rand(s) * total;
    ab = pool[pool.length - 1];
    for (const c of pool) {
      r -= c.weight ?? 1;
      if (r < 0) {
        ab = c;
        break;
      }
    }
  }
  const targets = pickTarget(s, a, ab);
  if (!ab.friendly && ab.target !== 'self') a.focus = targets[0] ?? a.focus;
  a.intent = { ability: ab.id, targets };
  emit(s, { t: 'intent', actor: a.id, ability: ab.id, targets, ...(retarget ? { retarget } : {}) });
}

/* ------------------------------------------------------------------ turn flow */
const pickNext = (s: BattleState): Actor | null => {
  let best: Actor | null = null;
  for (const a of s.actors) {
    if (a.ko) continue;
    if (
      !best ||
      a.nextAct < best.nextAct ||
      (a.nextAct === best.nextAct && (effSpd(a) > effSpd(best) || (effSpd(a) === effSpd(best) && a.id < best.id)))
    )
      best = a;
  }
  return best;
};
function settle(s: BattleState): boolean {
  if (s.outcome) return true;
  const heroes = alive(s, 'hero').length,
    foes = alive(s, 'enemy').filter(x => !x.summoned).length;
  if (foes === 0 && heroes > 0) {
    for (const x of alive(s, 'enemy')) knockOut(s, x);
    s.outcome = 'won';
    s.phase = 'won';
  } else if (heroes === 0) {
    s.outcome = 'lost';
    s.phase = 'lost';
  } else return false;
  s.active = null;
  s.pending = null;
  emit(s, { t: 'end', outcome: s.outcome });
  return true;
}
/** Runs the clock forward until a decision is needed (a hero command or a defensive reaction) or the battle is decided. */
export function advance(s: BattleState): void {
  for (let guard = 0; guard < 2000; guard++) {
    if (settle(s)) return;
    const a = pickNext(s);
    if (!a) return;
    s.tick = Math.max(s.tick, a.nextAct);
    s.stats.turns++;
    emit(s, { t: 'turn_start', actor: a.id });
    for (const st of a.statuses.filter(x => STATUSES[x.id].delayed?.at === 'start')) if (!a.ko) detonate(s, a, st);
    if (a.ko) continue;
    if (a.side === 'hero') {
      if (a.guard) {
        a.guard = false;
        emit(s, { t: 'guard', actor: a.id, on: false });
      }
      s.active = a.id;
      s.phase = 'command';
      s.stats.rounds++;
      emitResource(s, a);
      return;
    }
    if (!enemyTurn(s, a)) return;
  }
  throw new Error('battle did not settle');
}
function enemyTurn(s: BattleState, a: Actor): boolean {
  if (a.stagger) {
    a.stagger = false;
    emit(s, { t: 'stagger', actor: a.id });
    finishAction(s, a, null, RULES.staggerDelay);
    return true;
  }
  let intent: Intent | null = a.intent;
  if (!intent) {
    chooseIntent(s, a);
    intent = a.intent;
  }
  if (!intent) return true;
  const ab = ABILITIES[intent.ability],
    own = !!ab.friendly || ab.target === 'self' || !!ab.summon;
  let targets = intent.targets.filter(id => !actorOf(s, id).ko);
  if (!targets.length || (ab.target !== 'all' && targets.length !== intent.targets.length)) {
    targets = pickTarget(s, a, ab);
    a.intent = { ability: ab.id, targets };
    emit(s, { t: 'intent', actor: a.id, ability: ab.id, targets, retarget: true });
  }
  if (ab.target === 'all') targets = (own ? alive(s, a.side) : opposing(s, a)).map(x => x.id);
  if (!targets.length) return true;
  s.actionSeq++;
  const crit = rand(s) < a.stats.crit;
  a.acted++;
  if (a.queued === ab.id) a.queued = null;
  if (ab.once) a.spent.push(ab.id);
  emit(s, { t: 'action', actor: a.id, ability: ab.id, targets, kind: ab.kind, actionId: s.actionSeq });
  for (const id of ab.drops ?? []) dropStatus(s, a, id);
  if (!own && ab.hits.length && ab.reaction?.length) {
    s.pending = { actor: a.id, ability: ab.id, targets, crit, actionId: s.actionSeq, kinds: ab.reaction };
    s.phase = 'reaction';
    emit(s, { t: 'reaction_prompt', actor: a.id, ability: ab.id, targets, kinds: ab.reaction });
    return false;
  }
  if (own) support(s, a, ab, targets);
  else resolveEnemy(s, a, ab, targets, crit, { kind: 'none', grade: 'none' });
  finishAction(s, a, ab);
  return true;
}
/** A foe's move on its own side: buffs, mending, stances, reinforcements and locked wind-ups. */
function support(s: BattleState, a: Actor, ab: AbilityDef, targets: string[]) {
  for (const id of targets) {
    const t = actorOf(s, id);
    if (t.ko) continue;
    if (ab.mend) {
      const gain = Math.min(t.maxHp - t.hp, Math.round(t.maxHp * ab.mend));
      if (gain > 0) {
        t.hp += gain;
        emit(s, { t: 'mend', actor: t.id, amount: gain, hp: t.hp });
      }
    }
    for (const st of ab.status ?? [])
      if (st.to !== 'self' && !(ab.friendly && t.id === a.id && STATUSES[st.id].bound))
        applyStatus(s, a, t, st.id, s.actionSeq, st.stacks ?? 1);
  }
  for (const st of ab.status ?? []) if (st.to === 'self') applyStatus(s, a, a, st.id, s.actionSeq, st.stacks ?? 1);
  if (ab.summon) {
    const alike = () => s.actors.filter(x => x.defId === ab.summon!.enemy && !x.ko).length;
    for (let i = 0; i < ab.summon.count && alike() < ab.summon.max && alive(s, 'enemy').length < RULES.foeCap; i++)
      join(s, a, ab.summon.enemy, s.actors.filter(x => x.defId === ab.summon!.enemy).length + 1, !!ENEMIES[ab.summon.enemy].part, false);
    if (ab.summon && ENEMIES[ab.summon.enemy].part) emit(s, { t: 'shield', actor: a.id, on: true });
  }
  if (ab.queues) a.queued = ab.queues;
}
function resolveEnemy(s: BattleState, a: Actor, ab: AbilityDef, targets: string[], crit: boolean, r: ReactionInput) {
  const eligible = r.kind === 'standard' || r.kind === 'none' || (ab.reaction ?? []).includes(r.kind);
  const kind = eligible ? r.kind : 'none',
    grade = eligible ? r.grade : 'none',
    mul = reactionMul(kind, grade);
  const tgts = targets.map(id => actorOf(s, id));
  if (ab.reaction?.length) emit(s, { t: 'reaction', kind, grade, mul, targets });
  // who slips this action entirely: an evade status (spent now), or the Stillfire passive when it is ready
  const evading = new Set<string>(),
    perfected = new Set<string>();
  for (const t of tgts) {
    if (t.ko) continue;
    const st = statusWith(t, 'evade');
    if (st) {
      evading.add(t.id);
      dropStatus(s, t, st.id);
    } else if (formDef(t)?.passive === 'evasion' && !((t.cooldowns._evasion ?? 0) > 0)) {
      evading.add(t.id);
      perfected.add(t.id);
      t.cooldowns._evasion = RULES.passive.evasionEvery;
    }
  }
  const hurt = new Set<string>(),
    guarded = new Set<string>(),
    reached = new Set<string>();
  // a mimic strikes with what it just watched
  const copied =
      ab.mimic && s.echo
        ? Math.min(RULES.mimicCap, s.echo.coef * ab.mimic) /
          Math.max(
            0.01,
            ab.hits.reduce((t, h) => t + h.coef, 0),
          )
        : 1,
    used: AbilityDef = ab.mimic && s.echo ? { ...ab, element: s.echo.element } : ab;
  ab.hits.forEach((h, i) => {
    for (const t of tgts) {
      if (t.ko) continue;
      if (t.guard) guarded.add(t.id);
      if (mul === 0 || evading.has(t.id)) {
        emit(s, { t: 'dodged', source: a.id, target: t.id, idx: i, ...(evading.has(t.id) ? { evade: true } : {}) });
        continue;
      }
      reached.add(t.id);
      const d = damage(
        s,
        a,
        t,
        used,
        h.coef * copied,
        { crit, timing: 'ok', guard: t.guard, react: mul },
        i,
        ab.hits.length,
        kind === 'none' ? {} : { reaction: `${kind}:${grade}` },
      );
      if (d > 0) hurt.add(t.id);
    }
  });
  for (const id of guarded) {
    const t = actorOf(s, id);
    if (t.guard) {
      t.guard = false;
      emit(s, { t: 'guard', actor: t.id, on: false });
    }
  }
  for (const id of reached) {
    const t = actorOf(s, id);
    if (t.ko) continue;
    for (const st of ab.status ?? []) if (st.to !== 'self') applyStatus(s, a, t, st.id, s.actionSeq, st.stacks ?? 1);
    if (ab.drain) {
      t.energy = clampRes(t.energy - ab.drain, RULES.energyMax);
      emitResource(s, t);
    }
  }
  for (const st of ab.status ?? []) if (st.to === 'self' && !a.ko) applyStatus(s, a, a, st.id, s.actionSeq, st.stacks ?? 1);
  if (ab.queues && !a.ko) a.queued = ab.queues;
  for (const id of hurt) {
    const t = actorOf(s, id);
    if (!t.ko) {
      t.drive = clampRes(t.drive + RULES.hitDrive, RULES.driveMax);
      if (t.form > 0 && t.odLeft === 0) t.od = clampRes(t.od + RULES.od.onHit, RULES.odMax);
      if (t.arts) t.ult = clampRes(t.ult + RULES.ult.onHit, RULES.ult.max);
      emitResource(s, t);
    }
  }
  if (grade === 'perfect') {
    const t = tgts.find(x => !x.ko);
    if (t) addLink(s, t, RULES.link.edge);
  }
  counters(s, a, tgts, kind === 'parry' && grade === 'perfect', perfected);
}
/** Answers to a hostile action: each targeted hero counters at most once (its stance, or the Stillfire echo); a perfect parry grants one ordinary counter if nobody else answered it that way. Counters never trigger anything further. */
function counters(s: BattleState, a: Actor, tgts: Actor[], parried: boolean, perfected: Set<string>) {
  let parryUsed = false;
  for (const t of tgts) {
    const st = statusWith(t, 'stance');
    if (t.ko) continue;
    const basic = abilitiesOf(s, t)[0];
    if (!basic || basic.kind !== 'attack') continue;
    if (st) {
      const d = STATUSES[st.id].stance!;
      dropStatus(s, t, st.id);
      for (let i = 0; i < d.hits && !a.ko; i++)
        damage(s, t, a, basic, d.coef * (parried ? RULES.perfectParryStance : 1), PLAIN, i, d.hits, { counter: true });
      if (!a.ko) {
        breakBy(s, a, d.breakPower * (parried ? RULES.perfectParryStance : 1), basic.element);
        if (parried && formDef(t)?.passive === 'hunter') applyStatus(s, t, a, 'oath', s.actionSeq);
        checkPhase(s, a);
      }
      parryUsed = true;
      continue;
    }
    if (a.ko) continue;
    if (perfected.has(t.id)) {
      damage(s, t, a, basic, RULES.passive.evasionCounter, PLAIN, 0, 1, { counter: true });
      checkPhase(s, a);
      continue;
    }
    if (parried && !parryUsed) {
      parryUsed = true;
      damage(s, t, a, basic, RULES.react.counterCoef * (formDef(t)?.passive === 'riposte' ? RULES.passive.riposte : 1), PLAIN, 0, 1, {
        counter: true,
      });
      breakHit(s, t, a, basic, 0.5);
      checkPhase(s, a);
    }
  }
}
/** The player's (or an auto-mode) answer to a telegraphed hostile action. Resolves it and runs the clock on to the next decision. */
export function react(s: BattleState, r: ReactionInput): boolean {
  const p = s.pending;
  if (s.phase !== 'reaction' || !p) return false;
  const a = actorOf(s, p.actor),
    ab = ABILITIES[p.ability];
  s.pending = null;
  s.phase = 'command';
  const targets = p.targets.filter(id => !actorOf(s, id).ko);
  resolveEnemy(s, a, ab, targets, p.crit, r);
  finishAction(s, a, ab);
  advance(s);
  return true;
}

/** End-of-action bookkeeping shared by heroes and foes: cooldowns, statuses, break exposure, form drain, delay, next intent. */
function finishAction(s: BattleState, a: Actor, ab: AbilityDef | null, delayOverride?: number, entering = false) {
  if (a.famCd > 0) a.famCd--;
  if (a.odLeft > 0 && ab?.kind !== 'overdrive') {
    if (a.odLeft === 1) endOverdrive(s, a, 'spent');
    else a.odLeft--;
  }
  const delay = delayOverride ?? ab?.delay ?? 1;
  if (a.ko) {
    settle(s);
    return;
  }
  // cooldowns: the one just set does not tick on its own cast
  for (const k of Object.keys(a.cooldowns))
    if (k !== ab?.id && a.cooldowns[k] > 0) {
      a.cooldowns[k]--;
      if (a.cooldowns[k] === 0) emit(s, { t: 'cooldown', actor: a.id, ability: k, n: 0 });
    }
  if (ab && ab.cooldown > 0) {
    a.cooldowns[ab.id] = ab.cooldown;
    emit(s, { t: 'cooldown', actor: a.id, ability: ab.id, n: ab.cooldown });
  }
  // statuses count the owner's own turns, never the turn they were applied in
  for (const st of [...a.statuses]) {
    const d = STATUSES[st.id];
    if (!a.statuses.includes(st) || (st.appliedAt === s.actionSeq && st.source === a.id)) continue;
    if (d.pulse)
      for (const f of opposing(s, a)) {
        damage(
          s,
          a,
          f,
          { ...ABILITIES[abilitiesOf(s, a)[0]?.id ?? 'guard'], kind: 'technique', stat: d.pulse.stat, element: d.pulse.element },
          d.pulse.coef,
          PLAIN,
          0,
          1,
          { pulse: true },
        );
        checkPhase(s, f);
      }
    if (d.dot) {
      const dmg = Math.max(1, Math.round(st.power * d.dot.coef * (100 / (100 + a.stats.def))));
      apply(s, st.source, a, dmg, { crit: false, weak: 0, idx: 0, of: 1, guard: false, dot: true });
      if (a.ko) {
        settle(s);
        return;
      }
      emit(s, { t: 'status', actor: a.id, id: st.id, op: 'tick', stacks: st.stacks, turns: st.turns - 1 });
    }
    st.turns--;
    if (st.turns <= 0) {
      if (d.delayed?.at === 'end') {
        detonate(s, a, st);
        if (a.ko) {
          settle(s);
          return;
        }
      } else dropStatus(s, a, st.id);
    }
  }
  if (a.brk) {
    if (a.brk.resist > 0) a.brk.resist--;
    if (a.brk.exposed) {
      a.brk.exposeTurns--;
      if (a.brk.exposeTurns <= 0) {
        a.brk.exposed = false;
        a.brk.cur = a.brk.max;
        a.brk.resist = enemyDef(a).boss ? 1 : 0;
        emit(s, { t: 'expose_end', actor: a.id });
      }
    }
  }
  if (a.form > 0 && !entering) {
    const f = formDef(a);
    if (f) {
      a.drive = clampRes(a.drive - f.drain, RULES.driveMax);
      a.formLeft--;
      if (a.drive <= 0 || a.formLeft <= 0) exitForm(s, a, a.formLeft <= 0 ? 'limit' : 'drain');
    }
  }
  a.nextAct = s.tick + delayTo(a, delay);
  emitResource(s, a);
  if (a.side === 'enemy' && !a.stagger) {
    a.intent = null;
    chooseIntent(s, a);
  }
  settle(s);
}
function exitForm(s: BattleState, a: Actor, reason: 'manual' | 'drain' | 'limit') {
  endOverdrive(s, a, 'form');
  emit(s, { t: 'form', actor: a.id, op: 'exit', form: 0, reason });
  a.form = 0;
  a.formLeft = 0;
}

/* ------------------------------------------------------------------ hero commands */
export interface CommandResult {
  ok: boolean;
  reason?: string;
}
/** The form a transform command means when none is named: the first one the actor can afford. */
const defaultForm = (a: Actor): number | undefined =>
  a.side === 'hero'
    ? heroDef(a)
        .forms.slice(1)
        .find(f => !whyNotForm(a, f.id))?.id
    : undefined;
export function submit(s: BattleState, cmd: Command): CommandResult {
  if (s.phase !== 'command' || !s.active) return { ok: false, reason: 'Not accepting commands' };
  const a = actorOf(s, s.active),
    ab = ABILITIES[cmd.ability];
  if (!ab) return { ok: false, reason: 'Unknown command' };
  const why = whyNot(s, a, ab, cmd.target, cmd.form);
  if (why) return { ok: false, reason: why };
  if (needsTarget(ab) && !cmd.target) return { ok: false, reason: 'Needs a target' };
  if (ab.target !== 'self' && !resolveTargets(s, a, ab, cmd.target).length) return { ok: false, reason: 'No target' };
  perform(s, a, ab, cmd);
  advance(s);
  return { ok: true };
}
function perform(s: BattleState, a: Actor, ab: AbilityDef, cmd: Command) {
  s.actionSeq++;
  const targets = resolveTargets(s, a, ab, cmd.target),
    timing: TimingGrade = cmd.timing === 'perfect' ? 'perfect' : 'ok';
  emit(s, { t: 'action', actor: a.id, ability: ab.id, targets, kind: ab.kind, timing, actionId: s.actionSeq });
  if (ab.kind === 'link') {
    performLink(s, a, ab, targets, timing);
    return;
  }
  a.energy = clampRes(a.energy - ab.cost, RULES.energyMax);
  let entering = false;
  if (ab.kind === 'ultimate') a.ult = 0;
  if (ab.supply) {
    s.items[ab.supply] = Math.max(0, (s.items[ab.supply] ?? 0) - 1);
    emit(s, { t: 'supply', id: ab.supply, left: s.items[ab.supply] });
  }
  if (ab.kind === 'guard') {
    a.guard = true;
    emit(s, { t: 'guard', actor: a.id, on: true });
  }
  if (ab.kind === 'transform') {
    const id = cmd.form ?? defaultForm(a)!,
      next = heroDef(a).forms[id];
    a.drive = clampRes(a.drive - RULES.transform.cost, RULES.driveMax);
    a.form = next.id;
    a.formLeft = next.maxActs;
    entering = true;
    emit(s, { t: 'form', actor: a.id, op: 'enter', form: next.id, reason: 'manual' });
  }
  if (ab.kind === 'revert') exitForm(s, a, 'manual');
  if (ab.kind === 'overdrive') {
    a.od = 0;
    a.odLeft = RULES.od.actions;
    emit(s, { t: 'overdrive', actor: a.id, on: true, form: a.form });
    const o = overdriveOf(a);
    if (o?.onStart) applyStatus(s, a, a, o.onStart, s.actionSeq);
  }
  const tgts = targets.map(id => actorOf(s, id)),
    consumed = new Set<string>(),
    od = overdriveOf(a),
    foes = ab.target !== 'self' && ab.target !== 'ally' && ab.target !== 'fallen';
  const earned = ab.kind === 'attack' || ab.kind === 'technique' || ab.kind === 'signature';
  if (ab.restore) restoreWith(s, a, ab, tgts);
  // a foe that has stepped out of phase lets this whole action pass through it
  const missed = new Set<string>();
  if (ab.hits.length)
    for (const t of tgts) {
      const st = t.side !== a.side && statusWith(t, 'evade');
      if (st) {
        missed.add(t.id);
        dropStatus(s, t, st.id);
      }
    }
  if (ab.hits.length) {
    const crit = rand(s) < critChance(a),
      plan = hitPlan(ab, targets),
      dealt = new Map<string, number>(),
      reflect = new Map<string, number>();
    ab.hits.forEach((h, i) => {
      for (const id of plan[i]) {
        const t = actorOf(s, id);
        if (t.ko) continue;
        if (missed.has(id)) {
          emit(s, { t: 'dodged', source: a.id, target: id, idx: i, evade: true });
          continue;
        }
        const mirror = ab.kind !== 'attack' ? statusWith(t, 'reflect') : undefined;
        const d = damage(s, a, t, ab, h.coef, { crit, timing, guard: false, react: 1 }, i, ab.hits.length);
        dealt.set(id, (dealt.get(id) ?? 0) + d);
        if (mirror && d > 0) reflect.set(id, (reflect.get(id) ?? 0) + d * STATUSES[mirror.id].reflect!);
      }
    });
    if (ab.execute)
      for (const t of tgts)
        if (!t.ko && t.side === 'enemy' && !enemyDef(t).boss && !missed.has(t.id) && t.hp / t.maxHp <= ab.execute)
          apply(s, a.id, t, t.hp, { crit: false, weak: 0, idx: ab.hits.length - 1, of: ab.hits.length, guard: false, execute: true });
    if (ab.consume)
      consumeMarks(
        s,
        a,
        ab,
        tgts.filter(t => !missed.has(t.id)),
        consumed,
      );
    for (const t of tgts) {
      if (t.ko || t.side === a.side || missed.has(t.id) || guardFactor(s, t) <= 0) continue;
      breakHit(s, a, t, ab, od?.breakMul ?? 1);
      checkPhase(s, t);
    }
    if (earned) {
      echoes(s, a, targets);
      assist(s, a, targets);
    }
    if (od) {
      for (const t of tgts)
        if (!t.ko && t.side !== a.side && od.onHit && (dealt.get(t.id) ?? 0) > 0 && !consumed.has(`${t.id}:${od.onHit}`))
          applyStatus(s, a, t, od.onHit, s.actionSeq);
      const sum = [...dealt.values()].reduce((x, y) => x + y, 0);
      if (od.leech && sum > 0 && !a.ko) {
        const gain = Math.min(a.maxHp - a.hp, Math.round(sum * od.leech));
        if (gain > 0) {
          a.hp += gain;
          emit(s, { t: 'mend', actor: a.id, amount: gain, hp: a.hp });
        }
      }
    }
    if (foes && earned) s.echo = { coef: ab.hits.reduce((t, h) => t + h.coef, 0), element: ab.element };
    if (earned && [...dealt].some(([id, d]) => d > 0 && weakness(actorOf(s, id), ab.element) > 1)) addLink(s, a, RULES.link.edge);
    // mirrors and ripostes answer last, once each
    for (const [id, back] of reflect)
      if (!a.ko) apply(s, id, a, Math.max(1, Math.round(back)), { crit: false, weak: 0, idx: 0, of: 1, guard: false, reflected: true });
    for (const t of tgts) {
      const st = !t.ko && !a.ko && (dealt.get(t.id) ?? 0) > 0 ? statusWith(t, 'riposte') : undefined;
      if (!st) continue;
      const d = STATUSES[st.id];
      dropStatus(s, t, st.id);
      damage(s, t, a, ABILITIES[enemyDef(t).abilities[0]], d.riposte!, PLAIN, 0, 1, { counter: true });
    }
    if (a.ko) {
      settle(s);
      return;
    }
  }
  if (timing === 'perfect' && (ab.hits.length || (ab.status ?? []).some(x => STATUSES[x.id].delayed))) s.stats.perfects++;
  for (const st of ab.status ?? []) {
    const to = st.to === 'self' ? [a] : st.to === 'all' ? tgts : tgts.slice(0, 1);
    for (const t of to)
      if (!consumed.has(`${t.id}:${st.id}`))
        applyStatus(s, a, t, st.id, s.actionSeq, st.stacks ?? 1, timing === 'perfect' ? RULES.perfectAttack : 1);
  }
  // resources: Charge gives no Drive while transformed; every Drive gain is halved in a form
  const g = ab.gain;
  a.energy = clampRes(a.energy + Math.round((g.energy ?? 0) * (formDef(a)?.energyMul ?? 1)), RULES.energyMax);
  const dr = ab.kind === 'charge' && a.form > 0 ? 0 : (g.drive ?? 0);
  if (dr) a.drive = clampRes(a.drive + half(a, dr), RULES.driveMax);
  const struck = earned && (ab.hits.length > 0 || (ab.status ?? []).some(x => STATUSES[x.id].delayed));
  if (a.form > 0 && a.odLeft === 0 && struck) a.od = clampRes(a.od + RULES.od.onAction, RULES.odMax);
  if (struck) {
    if (a.arts) a.ult = clampRes(a.ult + RULES.ult.onAction, RULES.ult.max);
    if (s.lastStriker && s.lastStriker !== a.id) addLink(s, a, RULES.link.relay);
    s.lastStriker = a.id;
  }
  finishAction(s, a, ab, undefined, entering);
}
/** Healing, Energy and revival from supplies and the arts that restore. */
function restoreWith(s: BattleState, a: Actor, ab: AbilityDef, tgts: Actor[]) {
  const r = ab.restore!,
    mend = (t: Actor, share: number) => {
      const gain = Math.min(t.maxHp - t.hp, Math.round(t.maxHp * share));
      if (gain > 0) {
        t.hp += gain;
        emit(s, { t: 'mend', actor: t.id, amount: gain, hp: t.hp });
      }
    };
  for (const t of tgts) {
    if (r.revive && t.ko) {
      t.ko = false;
      t.hp = Math.max(1, Math.round(t.maxHp * r.revive));
      t.statuses = [];
      t.nextAct = s.tick + delayTo(t, 1);
      emit(s, { t: 'revive', actor: t.id, hp: t.hp });
      emitResource(s, t);
      continue;
    }
    if (t.ko) continue;
    if (r.hp) mend(t, r.hp);
    if (r.energy) {
      t.energy = clampRes(t.energy + r.energy, RULES.energyMax);
      emitResource(s, t);
    }
  }
  if (r.party) for (const t of alive(s, a.side)) mend(t, r.party);
}
/** A team technique: the gauge is spent, every strike uses its own hero's strength, the partners give up part of their next wait. Builds no meter and calls no assist, echo or further link. */
function performLink(s: BattleState, a: Actor, ab: AbilityDef, targets: string[], timing: TimingGrade) {
  const partners = partnersOf(s, a, ab);
  s.link = 0;
  s.lastStriker = null;
  emit(s, { t: 'link', value: 0 });
  for (const p of partners) emit(s, { t: 'partner', actor: p.id, with: a.id });
  const tgts = targets.map(id => actorOf(s, id)),
    missed = new Set<string>(),
    reflect = new Map<string, number>();
  for (const t of tgts) {
    const st = statusWith(t, 'evade');
    if (st) {
      missed.add(t.id);
      dropStatus(s, t, st.id);
    }
  }
  const crit = rand(s) < critChance(a),
    plan = hitPlan(ab, targets),
    hurt = new Set<string>();
  ab.hits.forEach((h: HitDef, i) => {
    const src = [a, ...partners].find(x => x.defId === h.by) ?? a,
      strike: AbilityDef = { ...ab, stat: h.stat ?? ab.stat, element: h.element ?? ab.element };
    for (const id of plan[i]) {
      const t = actorOf(s, id);
      if (t.ko) continue;
      if (missed.has(id)) {
        emit(s, { t: 'dodged', source: src.id, target: id, idx: i, evade: true });
        continue;
      }
      const mirror = statusWith(t, 'reflect');
      const d = damage(s, src, t, strike, h.coef, { crit, timing, guard: false, react: 1 }, i, ab.hits.length);
      if (d > 0) hurt.add(id);
      if (mirror && d > 0) reflect.set(id, (reflect.get(id) ?? 0) + d * STATUSES[mirror.id].reflect!);
    }
  });
  for (const t of tgts) {
    if (t.ko || missed.has(t.id) || guardFactor(s, t) <= 0) continue;
    breakHit(s, a, t, ab);
    checkPhase(s, t);
  }
  for (const st of ab.status ?? []) {
    const to = st.to === 'self' ? [a] : st.to === 'all' ? tgts : tgts.slice(0, 1);
    for (const t of to) if (!missed.has(t.id)) applyStatus(s, a, t, st.id, s.actionSeq, st.stacks ?? 1);
  }
  for (const [id, back] of reflect)
    if (!a.ko) apply(s, id, a, Math.max(1, Math.round(back)), { crit: false, weak: 0, idx: 0, of: 1, guard: false, reflected: true });
  for (const p of partners) {
    p.nextAct = Math.max(p.nextAct, s.tick + delayTo(p, ab.partnerDelay ?? 1));
    emitResource(s, p);
  }
  if (timing === 'perfect') s.stats.perfects++;
  if (a.ko) {
    settle(s);
    return;
  }
  finishAction(s, a, ab);
}
function consumeMarks(s: BattleState, a: Actor, ab: AbilityDef, tgts: Actor[], consumed: Set<string>) {
  const c = ab.consume!;
  for (const t of tgts) {
    const n = stacksOf(t, c.id);
    if (t.ko || n < (c.at ?? 1)) continue;
    const near = c.splash ? neighbours(s, t) : [];
    consumed.add(`${t.id}:${c.id}`);
    dropStatus(s, t, c.id);
    damage(s, a, t, ab, c.coef * n, PLAIN, 0, 1, { consume: c.id });
    for (const o of near) damage(s, a, o, ab, c.coef * n * c.splash!, PLAIN, 0, 1, { consume: c.id });
  }
}
/** The owner's familiar joins one damaging action, then rests through the next. It builds no meter, never assists a counter or another assist, and is gone while merged. */
function assist(s: BattleState, a: Actor, targets: string[]) {
  if (a.side !== 'hero' || a.famCd > 0 || a.odLeft > 0 || a.ko) return;
  const f = FAMILIARS[a.defId],
    row = opposing(s, a).filter(x => guardFactor(s, x) > 0);
  if (!f || !row.length) return;
  const hit = targets.map(id => actorOf(s, id)).filter(x => row.includes(x));
  const t =
    f.pick === 'weakest'
      ? row.reduce((b, x) => (x.hp < b.hp ? x : b))
      : f.pick === 'threat'
        ? (row.find(x => x.intent?.targets.includes(a.id)) ?? hit[0] ?? row[0])
        : (hit[0] ?? row[0]);
  const base = ABILITIES[abilitiesOf(s, a)[0].id],
    strike: AbilityDef = { ...base, element: f.element };
  a.famCd = RULES.familiar.cooldown;
  const kin = has(a, 'familiar') ? RULES.perk.familiar : 1;
  for (let i = 0; i < f.hits && !t.ko; i++) damage(s, a, t, strike, (f.coef * kin) / f.hits, PLAIN, i, f.hits, { assist: true });
  if (!t.ko) {
    breakBy(s, t, f.breakPower, f.element);
    checkPhase(s, t);
  }
}
/** Summoned copies repeat after the owner's own damaging actions (not the one that summoned them). */
function echoes(s: BattleState, a: Actor, targets: string[]) {
  const basic = abilitiesOf(s, a)[0];
  if (!basic) return;
  for (const st of a.statuses) {
    const e = STATUSES[st.id].echo;
    if (!e || st.appliedAt === s.actionSeq) continue;
    for (let i = 0; i < e.hits; i++) {
      const id = targets.find(x => !actorOf(s, x).ko) ?? opposing(s, a)[0]?.id;
      if (!id) return;
      const t = actorOf(s, id);
      damage(s, a, t, basic, e.coef, PLAIN, i, e.hits, { echo: true });
      checkPhase(s, t);
    }
  }
}

/* ------------------------------------------------------------------ previews (the same math as the resolver) */
export interface PreviewTarget {
  id: string;
  perHit: number[];
  total: number;
  weak: number;
  lethal: boolean /** extra hit from spending marks */;
  consume: number;
  execute: boolean /** share getting through armour or a boss shield (1 = all) */;
  shield: number;
}
export interface Preview {
  ok: boolean;
  reason: string | null;
  cost: number;
  delay: number;
  cooldown: number;
  legalTargets: string[];
  needsTarget: boolean;
  critChance: number;
  breakPower: number;
  targets: PreviewTarget[];
  status: { name: string; text: string }[];
}
export function preview(s: BattleState, actorId: string, abilityId: string, target?: string, form?: number): Preview {
  const a = actorOf(s, actorId),
    ab = ABILITIES[abilityId],
    legal = legalTargets(s, a, ab),
    needs = needsTarget(ab);
  const why = whyNot(s, a, ab, needs ? target : undefined, form),
    out: PreviewTarget[] = [];
  if (ab.hits.length && (!needs || target)) {
    const ids = resolveTargets(s, a, ab, target),
      plan = hitPlan(ab, ids);
    for (const id of ids) {
      const t = actorOf(s, id),
        per: number[] = [],
        through = guardFactor(s, t);
      ab.hits.forEach((h, i) => {
        if (!plan[i].includes(id)) return;
        const src = h.by ? (s.actors.find(x => x.side === 'hero' && x.defId === h.by) ?? a) : a;
        per.push(calcHit(src, t, h.by ? { ...ab, stat: h.stat ?? ab.stat, element: h.element ?? ab.element } : ab, h.coef, PLAIN, through));
      });
      const base = per.reduce((x, y) => x + y, 0),
        n = ab.consume ? stacksOf(t, ab.consume.id) : 0,
        spend = ab.consume && n >= (ab.consume.at ?? 1) && per.length ? calcHit(a, t, ab, ab.consume.coef * n, PLAIN, through) : 0;
      let total = base + spend;
      const exec = !!ab.execute && per.length > 0 && !enemyDef(t).boss && t.hp - base > 0 && (t.hp - base) / t.maxHp <= ab.execute;
      if (exec) total = Math.max(total, t.hp);
      const hue = ab.hits.some(h => h.element && weakness(t, h.element) > 1) ? RULES.weak : weakness(t, ab.element);
      if (per.length)
        out.push({
          id,
          perHit: per,
          total,
          weak: ab.kind === 'link' ? hue : weakness(t, ab.element),
          lethal: total >= t.hp,
          consume: spend,
          execute: exec,
          shield: through,
        });
    }
  }
  return {
    ok: !why,
    reason: why,
    cost: ab.cost,
    delay: ab.delay,
    cooldown: ab.cooldown,
    legalTargets: legal,
    needsTarget: needs,
    critChance: critChance(a),
    breakPower: Math.round(ab.breakPower * (formDef(a)?.breakMul ?? 1)),
    targets: out,
    status: (ab.status ?? []).map(x => ({ name: STATUSES[x.id].name, text: STATUSES[x.id].text })),
  };
}
/** The next `n` actors the clock will reach, assuming ordinary delays (an estimate: a heavy move or a speed change reorders it). */
export function projectQueue(s: BattleState, n: number = RULES.queueLen): { actor: string; tick: number }[] {
  const sim = s.actors.filter(a => !a.ko).map(a => ({ id: a.id, at: a.nextAct, spd: effSpd(a) })),
    out: { actor: string; tick: number }[] = [];
  for (let i = 0; i < n && sim.length; i++) {
    sim.sort((x, y) => x.at - y.at || y.spd - x.spd || (x.id < y.id ? -1 : 1));
    const f = sim[0];
    out.push({ actor: f.id, tick: f.at });
    f.at += Math.max(1, Math.ceil(RULES.tickBase / f.spd));
  }
  return out;
}

/* ------------------------------------------------------------------ snapshots */
export const serialize = (s: BattleState): string => JSON.stringify({ ...s, events: [] });
/** A B41 snapshot (v3) resumes as a practice battle: every form and art open, no supplies, empty gauges. */
function migrate(o: Record<string, unknown> | null): BattleState | null {
  if (!o || typeof o !== 'object') return null;
  if (o.v !== 3) return o as unknown as BattleState;
  if (!Array.isArray(o.actors)) return null;
  const actors = (o.actors as Actor[]).map(a => ({
    ...a,
    level: 1,
    forms: a.side === 'hero' ? (HEROES[a.defId]?.forms.map(f => f.id) ?? [0]) : [0],
    perks: [],
    ult: 0,
    arts: a.side === 'hero',
  }));
  return { ...(o as unknown as BattleState), v: 4, actors, link: 0, lastStriker: null, items: {}, scale: { ...NO_SCALE } };
}
export function restore(json: string): BattleState | null {
  try {
    const o = migrate(JSON.parse(json));
    if (!o || o.v !== 4 || !ENCOUNTERS[o.encounter] || !Array.isArray(o.actors) || typeof o.rng !== 'number' || typeof o.tick !== 'number')
      return null;
    for (const a of o.actors) {
      if (typeof a.id !== 'string' || !Number.isFinite(a.hp) || !(a.side === 'hero' ? HEROES[a.defId] : ENEMIES[a.defId])) return null;
      if (a.side === 'hero' && (!HEROES[a.defId].forms[a.form] || !Array.isArray(a.forms) || !Array.isArray(a.perks))) return null;
      if (!Array.isArray(a.statuses) || a.statuses.some(st => !STATUSES[st.id])) return null;
    }
    if (!o.items || typeof o.items !== 'object' || !Number.isFinite(o.link) || !o.scale) return null;
    o.events = [];
    return o;
  } catch {
    return null;
  }
}
