/** Read-only render snapshot of a match tick. The view, the goal replay buffer and the network interpolator all consume this shape; none of them can change rules state. */
import { lerp } from '../../core/Math';
import type { Match } from '../core/sim';
import { canBank } from '../core/tricks';
import type { GuestS } from '../core/guests';
import type { SpecialRule } from '../core/special';
import { FIELD, type CoreS, type FamS, type FieldS, type HeroId, type Phase, type Team, type ZoneS } from '../core/types';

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
  /** the newer moves; core/types.ts says what each one means */ heldT: number;
  air: number;
  alt: number;
  airT: number;
  climb: number;
  holdT: number;
  rush: number;
  sonic: number;
  fadeT: number;
  slideT: number;
  slideCd: number;
  slideV: number;
  slideDx: number;
  slideDy: number;
  slideAgo: number;
  wallT: number;
  wallX: number;
  wallY: number;
  ko: number;
  koImm: number;
  resetCd: number;
  recover: number;
  chain: number;
  chainSeen: number;
  chainT: number;
  flyPaid: boolean;
}
export interface CoreV {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  z: number;
  /** the floor it belongs to, its height between the floors, and the ticks it still floats */ deck: number;
  alt: number;
  skyT: number;
  heat: HeroId | '';
  heatP: number;
  holder: number;
  fin: boolean /** the next angled wall gives it pace */;
  lively: boolean;
  loose: boolean;
}
export interface RView {
  tick: number;
  phase: Phase;
  phaseT: number;
  clock: number;
  ot: boolean;
  score: [number, number];
  players: PV[];
  core: CoreV;
  /** the other core of a two-core match; `other` tells which of the two is in front */ spare?: CoreV;
  other?: boolean;
  rule?: SpecialRule;
  /** the visitor from the rift and its cubs */ guest?: GuestS;
  cubs?: { x: number; y: number; vx: number; vy: number; t: number }[];
  pads: number[];
  zones: ZoneS[];
  fields: FieldS[];
  fams: FamS[];
  so: { round: number; att: Team; attempts: [number[], number[]] } | null;
  winner: Team | -1;
  endReason: string;
}
const coreView = (c: CoreS, lively: boolean): CoreV => ({
  x: c.x,
  y: c.y,
  vx: c.vx,
  vy: c.vy,
  spin: c.spin,
  z: c.z,
  deck: c.deck,
  alt: c.alt,
  skyT: c.skyT,
  heat: c.heatT > 0 ? c.heat : '',
  heatP: c.heatP,
  holder: c.holder,
  fin: c.fin,
  lively,
  loose: c.loose,
});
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
      heldT: p.heldT,
      air: p.air,
      alt: p.alt,
      airT: p.airT,
      climb: p.climb,
      holdT: p.holdT,
      rush: p.rush,
      sonic: p.sonic,
      fadeT: p.fadeT,
      slideT: p.slideT,
      slideCd: p.slideCd,
      slideV: p.slideV,
      slideDx: p.slideDx,
      slideDy: p.slideDy,
      slideAgo: p.slideAgo,
      wallT: p.wallT,
      wallX: p.wallX,
      wallY: p.wallY,
      ko: p.ko,
      koImm: p.koImm,
      resetCd: p.resetCd,
      recover: p.recover,
      chain: p.chain,
      chainSeen: p.chainSeen,
      chainT: p.chainT,
      flyPaid: p.flyPaid,
    })),
    core: coreView(m.core, canBank(m)),
    ...(m.spare ? { spare: coreView(m.spare.core, false) } : null),
    ...(m.cfg.rule ? { rule: m.cfg.rule } : null),
    ...(m.guests ? { guest: m.guests.one ? { ...m.guests.one } : undefined, cubs: m.guests.cubs.map(q => ({ ...q })) } : null),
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
  const jump = (x0: number, y0: number, x1: number, y1: number) => Math.hypot(x1 - x0, y1 - y0) > 160,
    glide = (p: CoreV, q: CoreV): CoreV =>
      jump(p.x, p.y, q.x, q.y)
        ? q
        : { ...q, x: lerp(p.x, q.x, tt), y: lerp(p.y, q.y, tt), z: lerp(p.z, q.z, tt), alt: lerp(p.alt, q.alt, tt) };
  return {
    ...b,
    players: b.players.map((p, i) => {
      const q = a.players[i];
      if (jump(q.x, q.y, p.x, p.y)) return p;
      return { ...p, x: lerp(q.x, p.x, tt), y: lerp(q.y, p.y, tt), alt: lerp(q.alt, p.alt, tt) };
    }),
    core: glide(a.core, b.core),
    ...(a.guest && b.guest ? { guest: { ...b.guest, x: lerp(a.guest.x, b.guest.x, tt), y: lerp(a.guest.y, b.guest.y, tt) } } : null),
    ...(a.spare && b.spare ? { spare: glide(a.spare, b.spare) } : null),
  };
}
export const inFront = (rv: RView, spare: boolean): RView =>
  rv.spare && spare ? { ...rv, core: rv.spare, spare: rv.core, other: !rv.other } : rv;
/** With two cores the picture, the hints and the keys are about the one nearest to this athlete; a small lead keeps it from flickering. */
export function coreFirst(rv: RView, p: { x: number; y: number } | undefined, was: boolean): RView {
  if (!rv.spare || !p) return rv;
  const d = (c: CoreV) => Math.hypot(c.x - p.x, c.y - p.y),
    gap = d(rv.spare) - d(rv.core);
  return inFront(rv, was ? gap < 60 : gap < -60);
}
/** the core that is over a goal line, or closest to one */
export const goalFirst = (rv: RView): RView =>
  inFront(rv, !!rv.spare && Math.abs(rv.spare.x - FIELD.w / 2) > Math.abs(rv.core.x - FIELD.w / 2));
/** what a moment looked like from where this athlete stands: its effects belong to the core next to them */
export const coreAt = (rv: RView, p: number | undefined): RView => coreFirst(rv, p === undefined ? undefined : rv.players[p], !!rv.other);
