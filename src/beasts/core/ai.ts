/** Opponent AI. Skill 0 = wild (any technique it can use), 1 = trainer (prefers advantage and damage it can afford), 2 = guardian (also heals, protects, breaks stances and avoids bad match-ups),
 *  3 = the best keepers (joins its partner's strikes and reads who is about to fall). It never looks at the orders of the other side. */
import { BOSS, greatTurn } from '../content/bosses';
import { MOVE } from '../content/moves';
import {
  at,
  bestReplacement,
  forecast,
  jointOf,
  legalCommands,
  partnerOf,
  standing,
  affOf,
  type BattleState,
  type Command,
  type Fighter,
  type SideId,
  type Slot,
} from './battle';
import { Rng } from './rng';
import { matchup } from './stats';
import type { MoveAffinity } from './types';

interface Plan {
  /** health each foe is expected to have left */ left: number[];
  /** element the partner strikes each foe with */ hit: (MoveAffinity | undefined)[];
}
const part = (f: Fighter) => f.hp / f.max.hp;

function scoreMove(s: BattleState, side: SideId, from: number, c: Extract<Command, { t: 'move' }>, plan: Plan): number {
  const foeSide = side === 0 ? 1 : 0,
    me = at(s, side, from),
    mv = MOVE[me.moves[c.slot]],
    skill = s.sides[side].skill;
  if (mv.cat === 'status') {
    const pi = c.ally ? partnerOf(s, side, s.sides[side].active[from]) : -1,
      on = pi >= 0 ? s.sides[side].fighters[pi] : me,
      foe = at(s, foeSide, c.at ?? standing(s, foeSide)[0] ?? 0);
    let v = 8;
    for (const e of mv.effects) {
      if (e.k === 'heal') v += part(on) < 0.55 ? 42 : part(on) < 0.8 ? 6 : -10;
      else if (e.k === 'ward') v += on.wardAmt ? -10 : skill >= 2 ? 14 : 6;
      else if (e.k === 'guard') v += 4;
      else if (e.k === 'energy' && e.to === 'self') v += on.energy < 35 ? 20 : -14;
      else if (e.k === 'inflict' && e.to === 'self') v += on.st[e.status] || part(on) > 0.85 ? -8 : 14;
      else if (e.k === 'inflict') v += foe.st[e.status] ? -14 : (e.status === 'daze' ? 14 : 18) * (e.chance / 100);
      else if (e.k === 'cleanse') v += Object.keys(on.st).length ? 4 : 0;
    }
    return v;
  }
  const marks: Slot[] = mv.spread ? standing(s, foeSide) : [c.at ?? standing(s, foeSide)[0] ?? 0];
  let v = 0;
  for (const n of marks) {
    const f = forecast(s, side, c.slot, from, n, skill >= 1 ? plan.hit[n] : undefined)!,
      foe = at(s, foeSide, n),
      left = skill >= 2 ? plan.left[n] : foe.hp;
    if (left <= 0) {
      v += 2;
      continue;
    }
    const avg = ((f.min + f.max) / 2) * (f.acc / 100);
    v += skill >= 2 ? Math.min(avg, left + 6) : avg;
    if (left <= f.min) v += 70;
    else if (left <= f.max) v += 26;
    if (skill >= 2 && !foe.broken) v += f.breaks ? 34 : f.poise * 3;
    if (skill >= 2 && foe.charging) v += f.poise * 6;
    if (skill >= 2 && f.combo && f.combo.id !== 'follow') v += 8;
    if (skill >= 2 && mv.prio > 0 && left <= f.max) v += 20;
  }
  if (mv.signature) v += 6;
  if (mv.charge) v *= 0.8;
  if (mv.cost > me.energy - 10) v -= 4;
  return v;
}
/** what an order does to the picture the partner decides on */
function note(s: BattleState, side: SideId, from: number, c: Command, plan: Plan) {
  if (c.t !== 'move') return;
  const mv = MOVE[at(s, side, from).moves[c.slot]],
    foeSide = side === 0 ? 1 : 0;
  if (mv.power <= 0 || mv.charge) return;
  for (const n of mv.spread ? standing(s, foeSide) : [c.at ?? standing(s, foeSide)[0] ?? 0]) {
    plan.left[n] -= forecast(s, side, c.slot, from, n)!.min;
    plan.hit[n] = mv.aff;
  }
}
function choose(s: BattleState, side: SideId, from: number, mate: Command | undefined, plan: Plan, rng: Rng): Command {
  const legal = legalCommands(s, side, from, mate),
    sd = s.sides[side],
    skill = sd.skill,
    f = at(s, side, from),
    boss = f.boss && BOSS[f.boss.id];
  if (legal.length === 1) return legal[0];
  if (boss?.great && greatTurn(boss, s.turn)) {
    const slot = f.moves.indexOf(boss.great.move),
      up = standing(s, side === 0 ? 1 : 0);
    if (slot >= 0) return { t: 'move', slot, at: up[rng.int(up.length)] ?? 0 };
  }
  const moves = legal.filter((c): c is Extract<Command, { t: 'move' }> => c.t === 'move');
  if (skill === 0) return rng.chance(0.12) || !moves.length ? { t: 'brace' } : rng.pick(moves);
  let best: Command = { t: 'brace' },
    top = f.energy < 35 ? 14 : 2;
  const offer = (c: Command, v: number) => {
    const n = v + rng.range(0, skill >= 3 ? 2 : skill >= 2 ? 5 : 14);
    if (n > top) {
      top = n;
      best = c;
    }
  };
  for (const c of moves) offer(c, scoreMove(s, side, from, c, plan));
  if (skill >= 2)
    for (const c of legal)
      if (c.t === 'joint') {
        const j = jointOf(s, side, from, c.at);
        offer(c, (j.min + j.max) / 2 + 50);
      }
  const pi = partnerOf(s, side, sd.active[from]),
    partner = pi >= 0 ? sd.fighters[pi] : null;
  if (skill >= 2 && partner && !f.boss && (partner.boss || part(partner) < 0.35) && part(f) > 0.6 && mate?.t !== 'cover')
    offer({ t: 'cover' }, partner.charging ? 60 : 22);
  const heal = legal.find(
    (c): c is Extract<Command, { t: 'item' }> =>
      c.t === 'item' && sd.active.includes(c.target) && part(sd.fighters[c.target]) < 0.3 && (c.item === 'tonic' || c.item === 'draught'),
  );
  if (heal && rng.chance(0.7)) return heal;
  if (skill >= 2 && top < 40 && !f.boss) {
    const them = standing(s, side === 0 ? 1 : 0).map(n => affOf(at(s, side === 0 ? 1 : 0, n))),
      bad = them.some(a => matchup(a, affOf(f)) === 'advantage') && !them.some(a => matchup(affOf(f), a) === 'advantage');
    if (bad) {
      const to = bestReplacement(s, side),
        sw = legal.find(c => c.t === 'switch' && c.to === to);
      if (sw && rng.chance(0.4)) return sw;
    }
  }
  return best;
}
/** The orders of a whole side: one for each place, and one more for a boss that acts twice. */
export function chooseCommand(s: BattleState, side: SideId, seed: number): Command[] {
  const rng = new Rng(seed),
    foeSide = side === 0 ? 1 : 0,
    plan: Plan = { left: s.sides[foeSide].active.map((_, n) => at(s, foeSide, n).hp), hit: [] },
    out: Command[] = [];
  s.sides[side].active.forEach((_, from) => {
    const c = choose(s, side, from, out[0], plan, rng);
    out.push(c);
    note(s, side, from, c, plan);
  });
  const twice = s.sides[side].active.findIndex((_, n) => (at(s, side, n).boss?.acts ?? 1) > 1 && !at(s, side, n).fainted);
  const first = out[twice];
  if (twice >= 0 && first?.t === 'move' && !MOVE[at(s, side, twice).moves[first.slot]].charge) {
    const more = choose({ ...s, turn: 0 }, side, twice, undefined, plan, rng);
    if (more.t === 'move') out.push(more);
  }
  return out;
}
export const chooseReplacement = (state: BattleState, side: SideId): number => bestReplacement(state, side);
