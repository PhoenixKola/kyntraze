/** The tiered opponent. It sees exactly what a player sees (its own view, plus its own deck list, which is its own knowledge) and nothing else: every hidden card is an anonymous stand-in. Search is limited by a count of simulated actions, never by a clock, so the same view, deck, tier and seed always give the same choice. Every action it returns is checked by the same rules as a human's. */
import { nextRng } from '../../core/random';
import { CARD } from '../content/cards';
import { championActions, findUnit, legalActions, forecast, goalsOf, playsFor, problem, stats, unitsOf } from '../core/board';
import { applyAction } from '../core/engine';
import { RULES, other, type Action, type Board, type HeroId, type Side, type State, type Unit, type View } from '../core/types';
import { chooseBlocks as simBlocks, imagine } from './baseline';

export type Tier = 'initiate' | 'adept' | 'ascendant';
export const TIERS: readonly Tier[] = ['initiate', 'adept', 'ascendant'];
export const TIER_INFO: Record<Tier, { name: string; blurb: string }> = {
  initiate: {
    name: 'Initiate',
    blurb: 'Plays what it can, blocks sensibly and sometimes misses the best move. A friendly first opponent.',
  },
  adept: { name: 'Adept', blurb: 'Looks one move ahead, blocks well and answers your Techniques.' },
  ascendant: { name: 'Ascendant', blurb: 'Plans whole turns, counts your next attack and holds energy for answers.' },
};
/** What the AI is allowed to bring to a decision: how hard to think, its own seed, and its own deck list. */
export interface Mind {
  tier: Tier;
  seed: number;
  deck?: readonly string[] /** simulated actions allowed for one decision; the tier decides when left out (tests use it to starve the search) */;
  budget?: number /** test-only: overrides to the evaluation weights, used by the self-play tuner */;
  tune?: Partial<W & Cfg>;
}
export interface Decision {
  action: Action /** simulated actions spent (the budget counts these, never time) */;
  nodes: number;
  depth: number /** a short phrase for the thinking status */;
  note: string;
}
const BUDGET: Record<Tier, number> = { initiate: 90, adept: 900, ascendant: 5000 };
interface Cfg {
  depth: number;
  beam: number;
  exposure: number;
  respond: boolean;
  verify: boolean;
  noise: number;
  champ: number;
  deep: boolean;
}
const CFG: Record<Tier, Cfg> = {
  initiate: { depth: 1, beam: 2, exposure: 0, respond: false, verify: false, noise: 0.55, champ: 0.55, deep: false },
  adept: { depth: 1, beam: 1, exposure: 0.5, respond: false, verify: true, noise: 0.42, champ: 1, deep: false },
  ascendant: { depth: 3, beam: 3, exposure: 1, respond: true, verify: true, noise: 0, champ: 1, deep: true },
};

/* ------------------------------------------------------------------ what a board is worth */
/** Taste: how much each thing matters. Every hero shades these differently. */
export interface W {
  core: number;
  foeCore: number;
  atk: number;
  hp: number;
  hand: number;
  champ: number;
  keyword: number;
  waste: number;
  danger: number;
  swing: number;
  tech: number;
  hold: number;
}
const BASE: W = {
  core: 1,
  foeCore: 1,
  atk: 1.3,
  hp: 1,
  hand: 1.1,
  champ: 1,
  keyword: 1,
  waste: 0.45,
  danger: 1,
  swing: 0,
  tech: 0,
  hold: 0,
};
/** Kai chains Techniques for momentum; Ren attacks and wants the Core; Sora protects and strikes when it is safe; Vex keeps energy back for answers. */
export const PROFILE: Record<string, Partial<W>> = {
  kai: { champ: 1.2, tech: 0.9, hand: 1 },
  ren: { foeCore: 1.4, swing: 1.2, hand: 0.9, danger: 0.85, atk: 1.45 },
  sora: { hp: 1.05, keyword: 1.5, danger: 1, swing: 0.5, champ: 1.1, atk: 1.4 },
  vex: { hold: 2.4, danger: 1.1, keyword: 1.3, swing: -0.25 },
};
function heroesOf(v: View, deck?: readonly string[]): HeroId[] {
  const seen = new Set<HeroId>(),
    add = (id: string) => {
      const a = CARD[id]?.allegiance;
      if (a && a !== 'neutral') seen.add(a);
    };
  if (deck) deck.forEach(add);
  else {
    const p = v.players[v.you];
    p.hand.forEach(c => add(c.card));
    p.discard.forEach(c => add(c.card));
    p.units.forEach(u => u && add(u.card));
  }
  return [...seen];
}
function weightsFor(heroes: HeroId[], cfg: Cfg): W {
  const w = { ...BASE };
  const list = heroes.length ? heroes : [];
  for (const k of Object.keys(w) as (keyof W)[])
    if (list.length) w[k] = list.reduce((t, h) => t + (PROFILE[h]?.[k] ?? BASE[k]), 0) / list.length;
  w.champ *= cfg.champ;
  return w;
}
/** tuned by self-play against the B44 baseline once the Fracture Surge made racing matter */
const RACE_FOE = 1.2,
  RACE_ME = 0.3,
  ATTACK_BIAS = 8;
const coreTerm = (c: number) => c * 0.9 + (c < 9 ? c * 0.9 : 8);
function unitValue(s: Board, u: Unit, w: W): number {
  const x = stats(s, u),
    c = CARD[u.card],
    champion = c.kind === 'champion';
  const grown = champion
    ? (11 + x.health * 0.8 + u.form * 6 + (u.overdrive ? 6 : 0) + goalsOf(u).reduce((n, g) => n + (g.have / g.need) * 9, 0)) * w.champ
    : c.kind === 'familiar'
      ? 3
      : 0;
  return (
    2 +
    x.attack * w.atk +
    x.health * w.hp +
    ((u.keywords.barrier ? 1.5 : 0) +
      (u.keywords.ward ? 0.5 : 0) +
      (u.keywords.breach ? 0.6 : 0) +
      u.guard * 0.4 -
      (u.marks.brand ? 0.8 : 0) -
      (u.marks.trace ?? 0) * 0.35) *
      w.keyword +
    grown +
    (u.relic ? 1 : 0)
  );
}
function evaluate(s: State, me: Side, w: W): number {
  if (s.outcome) return s.outcome.winner === null ? 0 : s.outcome.winner === me ? 10000 : -10000;
  // the Fracture Surge is a clock: late in the duel Cores matter more and holding back matters less
  const race = Math.min(1, Math.max(0, (s.round - (RULES.surge - 5)) / 5)),
    kFoe = w.foeCore * (1 + RACE_FOE * race),
    kMe = w.core * w.danger * (1 + RACE_ME * race);
  const side = (i: Side, coreK: number) => {
    const p = s.players[i];
    return (
      coreTerm(p.core) * coreK +
      unitsOf(s, i).reduce((t, u) => t + unitValue(s, u, w), 0) +
      (p.field ? 2.2 : 0) +
      p.hand.length * w.hand +
      p.reserve * 0.15
    );
  };
  return side(me, kMe) - side(other(me), kFoe);
}

/* ------------------------------------------------------------------ search plumbing */
class Search {
  nodes = 0;
  constructor(readonly budget: number) {}
  get spent() {
    return this.nodes >= this.budget;
  }
  step(s: State, a: Action): State | null {
    this.nodes++;
    const r = applyAction(s, a);
    return r.ok ? r.state : null;
  }
  /** a cheap forecast is far lighter than a simulated action */
  tick(n = 0.04) {
    this.nodes += n;
  }
}
/** The table settles: pending answers pass, and the other side declines to act so it is our move again. */
function settle(se: Search, s: State, me: Side): State {
  let cur = s;
  for (let i = 0; i < 6 && cur.phase === 'window'; i++) {
    const n = se.step(cur, { type: 'pass', side: cur.priority });
    if (!n) break;
    cur = n;
  }
  if (cur.phase === 'main' && cur.priority !== me && !cur.outcome) {
    const n = se.step(cur, { type: 'pass', side: cur.priority });
    if (n) cur = n;
  }
  return cur;
}
const finish = (se: Search, s: State): State => {
  let cur = s;
  for (let i = 0; i < 6 && cur.phase === 'window'; i++) cur = se.step(cur, { type: 'pass', side: cur.priority }) ?? cur;
  return cur;
};

/* ------------------------------------------------------------------ lanes */
/** A lane's worth to the attacker, from the numbers the rules would produce. `coreK` is what a point of Core damage is worth. */
function lane(s: Board, side: Side, a: Unit, b: Unit | null, w: W, coreK: number, coreLeft: number): number {
  const f = forecast(s, side, [a.iid], b ? [[a.iid, b.iid]] : []).lanes[0],
    dmg = Math.min(f.toCore, coreLeft);
  return (
    dmg * coreK +
    (f.toCore >= coreLeft ? 5000 : 0) +
    (b ? (f.blockerFalls ? unitValue(s, b, w) : 0) + f.blockerHurt * 0.6 : 0) -
    (f.attackerFalls ? unitValue(s, a, w) : 0) -
    f.attackerHurt * 0.6
  );
}
/** The defender's blocks, one lane at a time, choosing whichever blocker costs the attacker's side the least. */
function quickBlocks(se: Search, s: Board, atk: Side, attackers: Unit[], w: W, coreK: number): [number, number][] {
  const def = other(atk),
    free = unitsOf(s as State, def).filter(u => !u.exhausted),
    used = new Set<number>(),
    out: [number, number][] = [];
  const left = s.players[def].core;
  for (const a of [...attackers].sort((x, y) => stats(s, y).attack - stats(s, x).attack)) {
    se.tick();
    let best = lane(s, atk, a, null, w, coreK, left),
      pick: Unit | null = null;
    for (const b of free) {
      if (used.has(b.iid)) continue;
      se.tick();
      const v = lane(s, atk, a, b, w, coreK, left);
      if (v < best - 0.01) {
        best = v;
        pick = b;
      }
    }
    if (pick) {
      used.add(pick.iid);
      out.push([a.iid, pick.iid]);
    }
  }
  return out;
}
/** The attackers' best subset, judged with the defender answering well. Returns the best few. */
function attackOptions(se: Search, s: Board, side: Side, w: W, keep = 3): { attackers: number[]; value: number }[] {
  const ready = unitsOf(s, side).filter(u => !u.exhausted);
  if (!ready.length) return [];
  const foe = other(side),
    coreLeft = s.players[foe].core,
    coreK = (coreLeft < 9 ? 1.8 : 0.9) * w.foeCore,
    out: { attackers: number[]; value: number }[] = [];
  // with many ready units, try the strongest first, with and without the champion
  const order = [...ready].sort((a, b) => stats(s, b).attack - stats(s, a).attack),
    masks = new Set<number>();
  if (ready.length <= 4) for (let m = 1; m < 1 << ready.length; m++) masks.add(m);
  else {
    const bit = (u: Unit) => 1 << ready.indexOf(u);
    for (const list of [order, order.filter(u => CARD[u.card].kind !== 'champion')]) {
      let m = 0;
      for (const u of list) {
        m |= bit(u);
        masks.add(m);
      }
    }
    for (const u of ready) masks.add(bit(u));
  }
  for (const m of masks) {
    const group = ready.filter((_, i) => m & (1 << i)),
      blocks = quickBlocks(se, s, side, group, w, coreK),
      f = forecast(
        s,
        side,
        group.map(u => u.iid),
        blocks,
      );
    let v = f.core >= coreLeft ? 10000 : f.core * coreK;
    for (const l of f.lanes) {
      const a = findUnit(s, l.attacker)!,
        b = l.blocker === null ? null : findUnit(s, l.blocker);
      if (b) v += (l.blockerFalls ? unitValue(s, b, w) : 0) + l.blockerHurt * 0.6;
      v -= (l.attackerFalls ? unitValue(s, a, w) : 0) + l.attackerHurt * 0.6;
    }
    out.push({ attackers: group.map(u => u.iid), value: v + w.swing * group.length * 0.5 });
  }
  return out.sort((a, b) => b.value - a.value).slice(0, keep);
}
/** What the foe could do to us on its next attack, with all of our units ready to block. */
function exposure(se: Search, s: State, me: Side, w: W): number {
  const foe = other(me);
  let board: Board = s;
  if (s.token === me || s.tokenUsed) {
    if (s.token !== me && s.tokenUsed) return 0;
    board = {
      ...s,
      players: s.players.map(p => ({ ...p, units: p.units.map(u => (u ? { ...u, exhausted: false } : u)) })) as unknown as State['players'],
    };
  } else if (s.token !== foe) return 0;
  const best = attackOptions(se, board, foe, { ...w, foeCore: w.danger * w.core, swing: 0 }, 1)[0];
  return best && best.value > 0 ? Math.min(best.value, 4000) : 0;
}

/* ------------------------------------------------------------------ candidates */
function candidates(s: State, me: Side): Action[] {
  const out: Action[] = [],
    seen = new Set<string>();
  for (const c of s.players[me].hand)
    for (const a of playsFor(s, me, c.iid)) {
      if (a.type !== 'play') continue;
      const k = `${a.card}|${(a.targets ?? []).join(',')}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push(a);
      }
    }
  if (s.phase === 'main') out.push(...championActions(s, me));
  return out;
}
const minReactive = (s: State, me: Side) =>
  s.players[me].hand.reduce(
    (m, c) => (CARD[c.card].kind === 'technique' && CARD[c.card].timing === 'reactive' ? Math.min(m, CARD[c.card].cost) : m),
    Infinity,
  );
/** How likely the other side is holding an answer, from nothing but what is public. */
function risk(v: View, me: Side): number {
  const p = v.players[other(me)];
  return p.handCount === 0 || p.energy + p.reserve < 1 ? 0 : Math.min(0.4, 0.07 * p.handCount + 0.03 * (p.energy + p.reserve));
}

/* ------------------------------------------------------------------ the turn */
interface Stop {
  value: number;
  attack: Action | null;
  plain: number;
}
function stopValue(se: Search, s: State, me: Side, w: W, cfg: Cfg): Stop {
  const p = s.players[me],
    wasted = Math.max(0, p.energy - (RULES.reserveMax - p.reserve)),
    held = minReactive(s, me);
  let plain =
    evaluate(s, me, w) -
    w.waste * wasted +
    w.tech * Math.min(p.techCount, 3) -
    (cfg.exposure ? exposure(se, s, me, w) * cfg.exposure * 0.55 : 0);
  if (w.hold && held < Infinity) plain += w.hold * (p.energy + p.reserve >= held ? 1 : -0.5);
  const o = s.token === me && !s.tokenUsed && s.phase === 'main' ? attackOptions(se, s, me, w, 1)[0] : undefined;
  return o && o.value + ATTACK_BIAS > 0
    ? { value: plain + o.value + ATTACK_BIAS, attack: { type: 'attack', side: me, attackers: o.attackers }, plain }
    : { value: plain, attack: null, plain };
}
/** An attack as the rules would really play it out, with the defender choosing blocks by simulation. */
function realGain(se: Search, s: State, me: Side, w: W, a: Action): number | null {
  let n = se.step(s, a);
  if (!n) return null;
  if (n.phase === 'block') {
    const foe = other(me);
    const blocks = simBlocks(n, foe);
    n = se.step(n, { type: 'block', side: foe, blocks }) ?? n;
    se.nodes += blocks.length * 3;
  }
  return evaluate(finish(se, n), me, w) - evaluate(s, me, w);
}
function pick<T extends { value: number }>(list: T[], noise: number, r: number): T {
  const sorted = [...list].sort((a, b) => b.value - a.value);
  return noise > 0 && r < noise && sorted.length > 1 ? sorted[1] : sorted[0];
}

function decideMain(v: View, s: State, me: Side, w: W, cfg: Cfg, se: Search, r: number): Decision {
  const pass: Action = { type: 'pass', side: me },
    ruin = risk(v, me);
  const first = stopValue(se, s, me, w, cfg);
  if (first.attack && first.value - first.plain > 5000)
    return { action: first.attack, nodes: se.nodes, depth: 0, note: 'Going for the win' };
  if (cfg.deep || cfg.verify) {
    const grow = championActions(s, me)[0];
    if (grow) return { action: grow, nodes: se.nodes, depth: 0, note: 'Growing the champion' };
  }
  type Opt = { value: number; action: Action; depth: number; attacks: boolean };
  const options: Opt[] = [
    { value: first.value, action: first.attack ?? pass, depth: 0, attacks: !!first.attack },
    ...(first.attack ? [{ value: first.plain, action: pass, depth: 0, attacks: false }] : []),
  ];
  let level = [{ s, first: null as Action | null, val: evaluate(s, me, w) }];
  for (let d = 1; d <= cfg.depth && !se.spent; d++) {
    const kids: { s: State; first: Action; val: number }[] = [];
    for (const node of level)
      for (const a of candidates(node.s, me)) {
        if (se.spent) break;
        const n = se.step(node.s, a);
        if (!n) continue;
        const t = settle(se, n, me),
          f = node.first ?? a;
        let val = evaluate(t, me, w);
        if (cfg.respond && a.type === 'play' && CARD[node.s.players[me].hand.find(c => c.iid === a.card)!.card].kind === 'technique')
          val = node.val + (val - node.val) * (1 - ruin * 0.5);
        kids.push({ s: t, first: f, val });
      }
    kids.sort((x, y) => y.val - x.val);
    level = kids.slice(0, Math.max(cfg.beam, d === 1 ? 2 : 0));
    for (const k of level) {
      if (se.spent && options.length > 1) break;
      const sv = stopValue(se, k.s, me, w, cfg);
      options.push({ value: sv.value, action: k.first!, depth: d, attacks: false });
    }
    level = level.slice(0, cfg.beam);
  }
  let chosen = pick(options, cfg.noise, r);
  if (chosen.action.type === 'attack' && cfg.verify) {
    const real = realGain(se, s, me, w, chosen.action);
    if (real !== null && real + w.swing * 0.5 + ATTACK_BIAS <= 0)
      chosen = [...options].filter(o => o.action.type !== 'attack').sort((a, b) => b.value - a.value)[0] ?? {
        value: 0,
        action: pass,
        depth: 0,
        attacks: false,
      };
  }
  return {
    action: chosen.action,
    nodes: se.nodes,
    depth: chosen.depth,
    note:
      chosen.action.type === 'attack'
        ? 'Choosing attackers'
        : chosen.action.type === 'pass'
          ? 'Holding'
          : cfg.deep
            ? 'Planning a sequence'
            : 'Weighing plays',
  };
}
function decideBlock(s: State, me: Side, w: W, cfg: Cfg, se: Search, r: number): Decision {
  const atkSide = other(me),
    lanes = s.attack!.lanes.map(l => findUnit(s, l.attacker)).filter((u): u is Unit => !!u),
    left = s.players[me].core;
  const coreK = (left < 9 ? 1.8 : 0.9) * w.danger,
    sets: [number, number][][] = [quickBlocks(se, s, atkSide, lanes, w, coreK), []];
  if (cfg.verify) {
    sets.push(simBlocks(s, me));
    se.nodes += 12;
  }
  if (cfg.deep) {
    const all = legalActions(s, me);
    if (all.length <= 90) for (const a of all) if (a.type === 'block') sets.push(a.blocks);
  }
  const seen = new Set<string>(),
    options: { value: number; action: Action }[] = [];
  for (const blocks of sets) {
    const key = blocks
      .map(p => p.join('>'))
      .sort()
      .join();
    if (seen.has(key)) continue;
    seen.add(key);
    const action: Action = { type: 'block', side: me, blocks };
    if (!cfg.verify) {
      options.push({ value: -blocks.length * 0.01, action });
      continue;
    }
    if (se.spent && options.length) break;
    const n = se.step(s, action);
    if (!n) continue;
    options.push({ value: evaluate(finish(se, n), me, w) - blocks.length * 0.01, action });
  }
  const chosen = cfg.verify ? pick(options, 0, r) : { action: options[0].action };
  return { action: chosen.action, nodes: se.nodes, depth: 1, note: 'Weighing blocks' };
}
function decideWindow(s: State, me: Side, w: W, cfg: Cfg, se: Search): Decision {
  const pass: Action = { type: 'pass', side: me },
    plays = candidates(s, me);
  if (!plays.length) return { action: pass, nodes: 0, depth: 0, note: 'Letting it resolve' };
  const base = evaluate(finish(se, se.step(s, pass) ?? s), me, w);
  let best: Action = pass,
    gain = 0;
  const keep = cfg.deep && w.hold ? 0.1 : 0.2;
  for (const a of plays) {
    if (se.spent && gain > 0) break;
    const n = se.step(s, a);
    if (!n || a.type !== 'play') continue;
    const cost = CARD[s.players[me].hand.find(c => c.iid === a.card)!.card].cost,
      g = evaluate(finish(se, n), me, w) - base - cost * (cfg.deep ? 0.3 : 0.5);
    if (g > gain + keep) {
      gain = g;
      best = a;
    }
  }
  return { action: best, nodes: se.nodes, depth: 1, note: best.type === 'pass' ? 'Letting it resolve' : 'Answering' };
}
/** Which cards to send back. */
function mulligan(v: View, mind: Mind): Action {
  const me = v.you,
    hand = v.players[me].hand,
    found = hand.some(c => CARD[c.card].kind === 'champion'),
    cheap = hand.filter(c => CARD[c.card].cost <= 2).length;
  const limit = mind.tier === 'initiate' ? 4 : found ? 3 : cheap >= 2 ? 2 : 3;
  const send = hand.filter(c => {
    const k = CARD[c.card].kind;
    if (k === 'champion') return false;
    if (k === 'familiar') return !found;
    return CARD[c.card].cost > (mind.tier === 'initiate' ? limit : mind.tier === 'adept' ? (found ? 3 : 1) : limit);
  });
  return { type: 'mulligan', side: me, cards: send.map(c => c.iid) };
}

/** One decision. Pure: the same view, deck and mind give the same answer, and no hidden card is ever read. */
export function think(v: View, mind: Mind): Decision {
  const cfg: Cfg = { ...CFG[mind.tier], ...mind.tune },
    me = v.you,
    se = new Search(mind.budget ?? BUDGET[mind.tier]);
  if (v.phase === 'mulligan') return { action: mulligan(v, mind), nodes: 0, depth: 0, note: 'Choosing a hand' };
  const [r] = nextRng(((mind.seed >>> 0) * 2654435761 + v.revision * 40503 + 17) >>> 0),
    w = { ...weightsFor(heroesOf(v, mind.deck), cfg), ...mind.tune } as W,
    s = imagine(v);
  let d: Decision;
  try {
    d =
      v.phase === 'block'
        ? decideBlock(s, me, w, cfg, se, r)
        : v.phase === 'window'
          ? decideWindow(s, me, w, cfg, se)
          : decideMain(v, s, me, w, cfg, se, r);
  } catch {
    d = { action: { type: 'pass', side: me }, nodes: se.nodes, depth: 0, note: 'Holding' };
  }
  // a safe, legal fallback if anything above produced something the rules refuse
  return problem(v, d.action) ? { ...d, action: { type: 'pass', side: me }, note: 'Holding' } : d;
}
