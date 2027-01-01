/** The B44 baseline opponent, kept as the benchmark everything else is measured against. It receives only its own view: to look ahead it rebuilds a board where every hidden card is an anonymous stand-in, then tries its legal actions on it. Deterministic: the same view always gives the same choice. */
import { CARD } from '../content/cards';
import { findUnit, goalsOf, legalActions, stats, unitsOf } from '../core/board';
import { applyAction } from '../core/engine';
import { RULES, other, type Action, type CardInst, type Side, type State, type View } from '../core/types';

const BLIND = 'n_walker';
/** A playable stand-in state built from public knowledge alone. */
export function imagine(v: View): State {
  let hidden = -1;
  const unknown = (n: number): CardInst[] => Array.from({ length: n }, () => ({ iid: hidden--, card: BLIND }));
  const players = v.players.map((p, i) => ({
    core: p.core,
    energy: p.energy,
    maxEnergy: p.maxEnergy,
    reserve: p.reserve,
    units: structuredClone(p.units),
    field: p.field,
    hand: i === v.you ? structuredClone(p.hand) : unknown(p.handCount),
    discard: [],
    techUsed: p.techUsed,
    techCount: p.techCount,
    aimed: { ...p.aimed },
    mulliganed: p.mulliganed,
    fused: structuredClone(p.fused),
    fusedOnce: [...p.fusedOnce],
    reached: { ...p.reached },
    showcase: p.showcase,
    deck: unknown(p.deckCount),
    pick: null,
    deckedOut: false,
  }));
  return {
    rules: RULES.version,
    content: '',
    seed: 0,
    rng: 1,
    round: v.round,
    phase: v.phase,
    priority: v.priority,
    token: v.token,
    tokenUsed: v.tokenUsed,
    stack: structuredClone(v.stack),
    attack: structuredClone(v.attack),
    players: players as unknown as State['players'],
    outcome: v.outcome,
    revision: v.revision,
    first: v.token,
    initiator: v.attack?.side ?? v.stack[0]?.side ?? v.priority,
    mainPasses: 0,
    windowPasses: 0,
    nextId: 100000,
    seq: 0,
  };
}
/** How good a board is for a side. A champion's stage and progress are worth working towards. */
export function score(s: State, me: Side): number {
  if (s.outcome) return s.outcome.winner === null ? 0 : s.outcome.winner === me ? 10000 : -10000;
  const side = (i: Side) => {
    const p = s.players[i];
    return (
      p.core * 0.9 +
      (p.core < 9 ? p.core * 0.9 : 8) +
      unitsOf(s, i).reduce((t, u) => {
        const x = stats(s, u),
          champion = CARD[u.card].kind === 'champion';
        const grown = champion
          ? 11 + x.health * 0.8 + u.form * 6 + (u.overdrive ? 6 : 0) + goalsOf(u).reduce((n, g) => n + (g.have / g.need) * 9, 0)
          : CARD[u.card].kind === 'familiar'
            ? 3
            : 0;
        return (
          t +
          2 +
          x.attack * 1.3 +
          x.health * 1.0 +
          (u.keywords.barrier ? 1.5 : 0) +
          (u.keywords.ward ? 0.5 : 0) +
          (u.keywords.breach ? 0.6 : 0) +
          u.guard * 0.4 -
          (u.marks.brand ? 0.8 : 0) -
          (u.marks.trace ?? 0) * 0.35 +
          grown +
          (u.relic ? 1 : 0)
        );
      }, 0) +
      (p.field ? 2.2 : 0) +
      p.hand.length * 1.1 +
      p.reserve * 0.15
    );
  };
  return side(me) - side(other(me));
}
const step = (s: State, a: Action): State | null => {
  const r = applyAction(s, a);
  return r.ok ? r.state : null;
};
/** Both sides stop responding: whatever is pending resolves. */
function resolve(s: State): State {
  let cur = s;
  for (let i = 0; i < 4 && cur.phase === 'window'; i++) cur = step(cur, { type: 'pass', side: cur.priority }) ?? cur;
  return cur;
}
/** The defender's blocks, chosen one lane at a time. */
export function chooseBlocks(s: State, side: Side): [number, number][] {
  let chosen: [number, number][] = [],
    best = -Infinity;
  const value = (blocks: [number, number][]) => {
    const n = step(s, { type: 'block', side, blocks });
    return n ? score(resolve(n), side) : -Infinity;
  };
  best = value(chosen);
  const lanes = [...(s.attack?.lanes ?? [])].sort(
    (a, b) =>
      (findUnit(s, b.attacker) ? stats(s, findUnit(s, b.attacker)!).attack : 0) -
      (findUnit(s, a.attacker) ? stats(s, findUnit(s, a.attacker)!).attack : 0),
  );
  for (const lane of lanes) {
    let pick = chosen;
    for (const u of unitsOf(s, side)) {
      if (u.exhausted || chosen.some(p => p[1] === u.iid)) continue;
      const trial: [number, number][] = [...chosen, [lane.attacker, u.iid]],
        v = value(trial);
      if (v > best + 0.01) {
        best = v;
        pick = trial;
      }
    }
    chosen = pick;
  }
  return chosen;
}
function bestAttack(s: State, side: Side): { action: Action; gain: number } | null {
  const passed = score(s, side);
  let out: { action: Action; gain: number } | null = null;
  for (const action of legalActions(s, side)) {
    if (action.type !== 'attack') continue;
    let n = step(s, action);
    if (!n) continue;
    if (n.phase === 'block') n = step(n, { type: 'block', side: other(side), blocks: chooseBlocks(n, other(side)) }) ?? n;
    const end = resolve(n),
      gain = score(end, side) - passed;
    if (!out || gain > out.gain) out = { action, gain };
  }
  return out;
}
export function baselineAction(v: View): Action {
  const me = v.you,
    s = imagine(v);
  if (v.phase === 'mulligan') {
    // dig for the champion: without it only the cheapest cards are worth keeping
    const found = v.players[me].hand.some(c => CARD[c.card].kind === 'champion');
    return {
      type: 'mulligan',
      side: me,
      cards: v.players[me].hand.filter(c => CARD[c.card].kind !== 'champion' && CARD[c.card].cost > (found ? 3 : 1)).map(c => c.iid),
    };
  }
  if (v.phase === 'block') return { type: 'block', side: me, blocks: chooseBlocks(s, me) };
  const pass: Action = { type: 'pass', side: me };
  const legal = legalActions(s, me),
    plays = legal.filter(a => a.type === 'play');
  if (v.phase === 'window') {
    const waited = step(s, pass),
      base = score(resolve(waited ?? s), me);
    let best: Action = pass,
      gain = 0;
    for (const a of plays) {
      const n = step(s, a);
      if (!n || a.type !== 'play') continue;
      const cost = CARD[v.players[me].hand.find(c => c.iid === a.card)!.card].cost,
        g = score(resolve(n), me) - base - cost * 0.5;
      if (g > gain + 0.2) {
        gain = g;
        best = a;
      }
    }
    return best;
  }
  // growing the champion comes first: it is never worse to stand taller
  const grow = legal.find(a => a.type === 'awaken') ?? legal.find(a => a.type === 'fuse');
  if (grow) return grow;
  const now = score(s, me);
  let best: Action | null = null,
    gain = 0;
  for (const a of plays) {
    if (a.type !== 'play') continue;
    const n = step(s, a);
    if (!n) continue;
    const card = CARD[v.players[me].hand.find(c => c.iid === a.card)!.card];
    // a card played is worth its board change plus a bias for using energy that would otherwise be wasted
    const g =
      score(resolve(n), me) -
      now +
      (card.kind === 'technique' ? -card.cost * 0.35 : card.cost * 0.8) +
      (card.aura || card.discount ? 1 : 0) +
      (card.kind === 'champion' ? 4 : 0);
    if (g > gain + 0.2) {
      gain = g;
      best = a;
    }
  }
  const attack = bestAttack(s, me);
  // develop the board first, then swing, unless the swing already wins
  if (attack && (attack.gain > 500 || (!best && attack.gain > 0.5) || (best && gain < 2 && attack.gain > gain))) return attack.action;
  return best ?? pass;
}
