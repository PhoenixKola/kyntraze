/** Who touched the core last, and what that touch is worth: passes, saves, Resonance and the element it carries. */
import { TUNE } from '../content/kits';
import { attackDir, goalX } from './geometry';
import type { Match } from './sim';
import { trick } from './chain';
import { isUp, mouth } from './levels';
import type { CoreS, PlayerS, Team } from './types';
import { T } from './units';

export function onTarget(match: Match, team: Team): boolean {
  const c = match.core,
    gx = goalX(team === 0 ? 1 : 0),
    dir = attackDir(team);
  if (c.vx * dir < 120) return false;
  const t = (gx - c.x) / c.vx;
  if (t < 0 || t > 3) return false;
  const y = c.y + c.vy * t;
  const [top, bot] = mouth(isUp(c));
  return y > top + 2 && y < bot - 2;
}
export function checkSave(match: Match, p: PlayerS) {
  const pd = match.pending;
  if (!pd || pd.team === p.team) return;
  if (!onTarget(match, pd.team)) {
    p.stats.saves++;
    match.emit({ t: 'save', p: p.idx });
    gain(p, TUNE.resSave);
    match.pending = null;
  }
}
/** Register a core touch by a player: pass detection, resonance, last-touch log, saves. */
export function noteTouch(match: Match, p: PlayerS, kind: number, speed: number) {
  const prev = match.touches[match.touches.length - 1];
  p.stats.touches++;
  if (prev && prev.team === p.team && prev.p !== p.idx && prev.kind === 1 && match.tick - prev.tick <= T(TUNE.passWindow)) {
    const from = match.players[prev.p];
    from.stats.passes++;
    match.emit({ t: 'pass', from: prev.p, to: p.idx });
    gain(from, TUNE.resPass);
    gain(p, TUNE.resPass * 0.5);
  }
  const selfGap = prev && prev.p === p.idx && match.tick - prev.tick < T(TUNE.resSelfGap);
  if (p.touchCd <= 0 && !selfGap) {
    gain(p, TUNE.resTouch);
    p.touchCd = TUNE.resTouchCd;
  }
  const c = match.core;
  if (c.heatT > 0 && match.players[c.heatP]?.team !== p.team) kindle(match, p, 0);
  if (c.bank === p.idx && prev?.p === p.idx) {
    gain(p, TUNE.resWallPass);
    match.emit({ t: 'wallpass', p: p.idx });
    trick(match, p, 'wallpass');
  }
  if (kind === 1 || prev?.p !== p.idx) {
    c.wallBy = -1;
    c.doubles = 0;
  }
  airReset(match, p);
  if (c.deck) c.skyT = T(TUNE.skyFloat);
  c.bank = -1;
  c.loose = false;
  match.touches.push({ p: p.idx, team: p.team, tick: match.tick, kind });
  if (match.touches.length > 8) match.touches.shift();
  match.emit({ t: 'touch', p: p.idx, speed });
  checkSave(match, p);
}
export function gain(p: PlayerS, amount: number) {
  const a = Math.min(amount, p.resBudget);
  if (a <= 0) return;
  p.resBudget -= a;
  p.resonance = Math.min(100, p.resonance + a);
}
export function douse(c: CoreS) {
  c.heat = '';
  c.heatT = 0;
  c.heatP = -1;
  c.phased = 0;
  c.fin = false;
  c.homed = 0;
}
export const awake = (p: PlayerS) => p.formT > 0 && p.form > 0;
/** the core takes on the element of an awakened athlete, or of an ability; any other touch, or less than no time, puts it out */
export function kindle(match: Match, p: PlayerS, seconds = 0) {
  const c = match.core,
    s = awake(p) && seconds >= 0 ? Math.max(seconds, TUNE.heatT) : seconds;
  if (s <= 0) return douse(c);
  c.heat = p.hero;
  c.heatT = T(s);
  c.heatP = p.idx;
  c.phased = 1;
  c.fin = false;
  c.homed = 0;
}
/** A touch of the core while it hangs above you gives the dash back. */
function airReset(match: Match, p: PlayerS) {
  const c = match.core;
  if (p.air === 0 || p.air > 2 || p.resetCd > 0 || c.alt < 0.5 || (c.z < TUNE.resetHeight && p.air !== 1)) return;
  if (c.holder === p.idx && p.air !== 1) return;
  p.resetCd = TUNE.resetCd;
  p.dashCd = 0;
  p.energy = Math.min(TUNE.energyMax, p.energy + TUNE.resetBoost);
  trick(match, p, 'reset');
}
