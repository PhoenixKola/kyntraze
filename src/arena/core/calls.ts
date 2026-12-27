/** Team calls: one button whose meaning follows the play. The match decides what was called, the computer teammates and the picture over the pitch read it here, so all three always agree. */
import { hyp } from './units';
import { attackDir, goalX } from './geometry';
import { FIELD, type Team } from './types';

export const CALLS = ['Pass to me', 'Shoot', 'Cover our goal', 'Mine'] as const;
export const CALL = { PASS: 0, SHOOT: 1, COVER: 2, MINE: 3 } as const;
interface Body {
  idx: number;
  team: Team;
  x: number;
  y: number;
  active: boolean;
}
interface Core {
  x: number;
  y: number;
  vx: number;
  vy: number;
}
const near = (list: Body[], x: number, y: number) =>
  list.reduce<Body | null>((a, b) => (a && hyp(a.x - x, a.y - y) <= hyp(b.x - x, b.y - y) ? a : b), null);

/** What a call from `me` means right now, or null without a teammate to hear it. */
export function callFor(players: readonly Body[], core: Core, me: Body): number | null {
  const mates = players.filter(q => q.team === me.team && q.idx !== me.idx && q.active);
  if (!mates.length) return null;
  const dir = attackDir(me.team),
    own = goalX(me.team),
    theirs = goalX(me.team === 0 ? 1 : 0),
    first = near(
      players.filter(q => q.active),
      core.x,
      core.y,
    )!;
  const deep = Math.abs(core.x - own) < FIELD.w * 0.36;
  if (deep && (first.team !== me.team || core.vx * dir < -250)) return CALL.COVER;
  if (first.idx === me.idx) return CALL.MINE;
  const mate = near(mates, core.x, core.y)!;
  if (hyp(me.x - core.x, me.y - core.y) < hyp(mate.x - core.x, mate.y - core.y)) return CALL.MINE;
  if (Math.abs(core.x - theirs) < FIELD.w * 0.34 && (me.x - mate.x) * dir < 40) return CALL.SHOOT;
  return CALL.PASS;
}
/** The teammate a call is for: the last line for "cover", whoever is nearest to the core for the rest. */
export function answers(players: readonly Body[], core: Core, me: Body, call: number): number {
  const mates = players.filter(q => q.team === me.team && q.idx !== me.idx && q.active),
    to = call === CALL.COVER ? near(mates, goalX(me.team), FIELD.h / 2) : near(mates, core.x, core.y);
  return to ? to.idx : -1;
}
/** The words on the call button. */
export function callName(v: { players: readonly Body[]; core: Core }, seat: number): string | null {
  const me = v.players[seat],
    call = me ? callFor(v.players, v.core, me) : null;
  return call === null ? null : CALLS[call];
}
