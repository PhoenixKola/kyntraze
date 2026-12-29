/** Read-only render snapshot of a match tick. The view, the goal replay buffer and the network interpolator all consume this shape; none of them can change rules state. */
import { lerp } from '../../core/Math';
import type { Match } from '../core/sim';
import { canBank } from '../core/tricks';
import type { FamS, FieldS, HeroId, Phase, Team, ZoneS } from '../core/types';

export interface PV {
  idx: number;
  team: Team;
  hero: HeroId;
  form: number;
  formT: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fx: number;
  fy: number;
  aimX: number;
  aimY: number;
  energy: number;
  boosting: boolean;
  windT: number;
  contactT: number;
  strikeKind: number;
  charging: boolean;
  charge: number;
  dashT: number;
  stagger: number;
  abilT: number;
  abilKind: string;
  abilDx: number;
  abilDy: number;
  resonance: number;
  formReady: number;
  tier: number;
  active: boolean;
  human: boolean;
  name: string;
  abCd: [number, number];
  sigCd: number;
  strikeCd: number;
  dashCd: number;
  buf: number;
  bufT: number;
  disconnected: boolean;
  lastPing: number;
  pingAge: number;
  magT: number;
  magArm: number;
  fakeT: number;
  fin: number;
}
export interface RView {
  tick: number;
  phase: Phase;
  phaseT: number;
  clock: number;
  ot: boolean;
  score: [number, number];
  players: PV[];
  core: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    spin: number;
    z: number;
    heat: HeroId | '';
    heatP: number;
    holder: number;
    fin: boolean /** the next angled wall gives it pace */;
    lively: boolean;
    loose: boolean;
  };
  pads: number[];
  zones: ZoneS[];
  fields: FieldS[];
  fams: FamS[];
  so: { round: number; att: Team; attempts: [number[], number[]] } | null;
  winner: Team | -1;
  endReason: string;
}
export function viewOf(m: Match): RView {
  return {
    tick: m.tick,
    phase: m.phase,
    phaseT: m.phaseT,
    clock: m.clock,
    ot: m.ot,
    score: [m.score[0], m.score[1]],
    players: m.players.map(p => ({
      idx: p.idx,
      team: p.team,
      hero: p.hero,
      form: p.formT > 0 ? p.form : 0,
      formT: p.formT,
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      fx: p.fx,
      fy: p.fy,
      aimX: p.ax,
      aimY: p.ay,
      energy: p.energy,
      boosting: p.boosting,
      windT: p.windT,
      contactT: p.contactT,
      strikeKind: p.windKind,
      charging: p.charging,
      charge: p.charge,
      dashT: p.dashT,
      stagger: p.stagger,
      abilT: p.abilT,
      abilKind: p.abilKind,
      abilDx: p.abilDx,
      abilDy: p.abilDy,
      resonance: p.resonance,
      formReady: p.formReady,
      tier: p.tier,
      active: p.active,
      human: p.human,
      name: p.name,
      abCd: [p.abCd[0], p.abCd[1]],
      sigCd: p.sigCd,
      strikeCd: p.strikeCd,
      dashCd: p.dashCd,
      buf: p.buf,
      bufT: p.bufT,
      disconnected: p.disconnected,
      lastPing: p.lastPing,
      pingAge: p.pingCd,
      magT: p.magT,
      magArm: p.magArm,
      fakeT: p.fakeT,
      fin: p.fin,
    })),
    core: {
      x: m.core.x,
      y: m.core.y,
      vx: m.core.vx,
      vy: m.core.vy,
      spin: m.core.spin,
      z: m.core.z,
      heat: m.core.heatT > 0 ? m.core.heat : '',
      heatP: m.core.heatP,
      holder: m.core.holder,
      fin: m.core.fin,
      lively: canBank(m),
      loose: m.core.loose,
    },
    pads: m.pads.map(p => p.t),
    zones: m.zones.map(z => ({ ...z })),
    fields: m.fields.map(f => ({ ...f })),
    fams: m.fams.map(f => ({ ...f })),
    so: m.so ? { round: m.so.round, att: m.so.att as Team, attempts: [[...m.so.attempts[0]], [...m.so.attempts[1]]] } : null,
    winner: m.winner,
    endReason: m.endReason,
  };
}
/** Blend two consecutive snapshots (positions only; discrete state comes from `b`). */
export function blend(a: RView | null, b: RView, t: number): RView {
  if (!a || a === b || a.players.length !== b.players.length) return b;
  const tt = Math.max(0, Math.min(1, t));
  const jump = (x0: number, y0: number, x1: number, y1: number) => Math.hypot(x1 - x0, y1 - y0) > 160;
  return {
    ...b,
    players: b.players.map((p, i) => {
      const q = a.players[i];
      if (jump(q.x, q.y, p.x, p.y)) return p;
      return { ...p, x: lerp(q.x, p.x, tt), y: lerp(q.y, p.y, tt) };
    }),
    core: jump(a.core.x, a.core.y, b.core.x, b.core.y)
      ? b.core
      : { ...b.core, x: lerp(a.core.x, b.core.x, tt), y: lerp(a.core.y, b.core.y, tt), z: lerp(a.core.z, b.core.z, tt) },
  };
}
