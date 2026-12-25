/** Rush world feel: one full-screen grade over the arena camera (saturation, tint, vignette, edge desaturation) plus up to four shockwave ripples.
 *  Pure and Phaser-free: the renderer (game/render/gradeFilter.ts) feeds the result to a single shader pass. Presentation only. */

export interface GradeIn {
  /** own ultimate active (any hero), and its hero accent */ ult: boolean;
  ultColor: number;
  /** Rift Storm running (runRhythm) */ storm: boolean;
  /** 0..1 */ hpFrac: number;
  dead: boolean;
  deadT: number;
  /** two fighters on one screen: low-HP grading would describe only one of them */ shared: boolean;
  /** a transformation: its light and dark colours, how far the world has drawn in for the reveal, and how strong the lasting form is (0 = none) */ form?: {
    tint: number;
    deep: number;
    gather: number;
    hold: number;
    burn: number;
  };
  reduced: boolean;
  t: number;
}
export interface Grade {
  sat: number;
  edgeSat: number;
  tint: [number, number, number];
  tintK: number;
  vig: number;
  vigC: [number, number, number];
  bright: number;
}

export const GRADE = {
  /** hold values are for the highest form; gather values are the last moment before the painting */ form: {
    sat: 0.1,
    tintK: 0.07,
    vig: 0.3,
    gatherSat: 0.7,
    gatherVig: 0.75,
    gatherDark: 0.35,
  },
  ult: { sat: 1.18, vig: 0.42, tintK: 0.08 },
  storm: { sat: 0.82, vig: 0.34, tintK: 0.14, tint: 0x8a6cff, vigC: 0x1a0830, pulseHz: 0.5 },
  lowHp: { at: 0.3, edgeSat: 0.15, vig: 0.38, vigC: 0x3a0610, beatHz: 1.6 },
  dead: { sat: 0.1, vig: 0.55, ramp: 1.4 },
} as const;
export const NEUTRAL: Grade = { sat: 1, edgeSat: 1, tint: [1, 1, 1], tintK: 0, vig: 0, vigC: [0, 0, 0], bright: 1 };

export const rgb = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

/** Target grade for this frame. Layers stack in a fixed order (storm, ult, low HP, death) so the strongest state reads last. */
export function planGrade(i: GradeIn): Grade {
  const g: Grade = { ...NEUTRAL, tint: [1, 1, 1], vigC: [0, 0, 0] },
    calm = i.reduced ? 0.5 : 1;
  if (i.form && !i.dead) {
    const F = GRADE.form,
      w = i.form,
      pulse = i.reduced || !w.burn ? 1 : 1 - 0.5 * w.burn * Math.max(0, Math.sin(i.t * 11)),
      hold = w.hold * (i.shared ? 0.5 : 1) * pulse;
    g.sat = 1 + F.sat * hold - F.gatherSat * w.gather * calm;
    g.tint = rgb(w.tint);
    g.tintK = F.tintK * hold * (1 - w.burn);
    g.vig = Math.max(F.vig * hold, F.gatherVig * w.gather * calm);
    g.vigC = rgb(w.deep);
    g.bright = 1 - F.gatherDark * w.gather * calm;
  }
  if (i.storm) {
    const S = GRADE.storm,
      p = i.reduced ? 1 : 0.85 + 0.15 * Math.sin(i.t * S.pulseHz * 6.2832);
    g.sat = 1 - (1 - S.sat) * calm;
    g.tint = rgb(S.tint);
    g.tintK = S.tintK * calm;
    g.vig = S.vig * p * calm;
    g.vigC = rgb(S.vigC);
  }
  if (i.ult) {
    const U = GRADE.ult;
    g.sat = Math.max(g.sat, 1 + (U.sat - 1) * calm);
    g.tint = rgb(i.ultColor);
    g.tintK = U.tintK * calm;
    g.vig = Math.max(g.vig, U.vig * calm);
    g.vigC = [0.01, 0.015, 0.04];
  }
  if (!i.shared && !i.dead && i.hpFrac < GRADE.lowHp.at) {
    const L = GRADE.lowHp,
      k = 1 - i.hpFrac / L.at,
      beat = i.reduced ? 0.8 : 0.7 + 0.3 * Math.pow(Math.abs(Math.sin(i.t * L.beatHz * Math.PI)), 6);
    g.edgeSat = 1 - (1 - L.edgeSat) * k;
    g.vig = Math.max(g.vig, L.vig * k * beat * calm);
    g.vigC = rgb(L.vigC);
  }
  if (i.dead) {
    const D = GRADE.dead,
      k = Math.min(1, i.deadT / D.ramp);
    g.sat = 1 - (1 - D.sat) * k;
    g.edgeSat = g.sat;
    g.vig = Math.max(g.vig, D.vig * k);
    g.vigC = [0, 0, 0];
    g.tintK *= 1 - k;
  }
  return g;
}

/** Ease the live grade toward the target (never stepped, so state changes cannot strobe). */
export function easeGrade(cur: Grade, to: Grade, dt: number, rate = 5): Grade {
  const k = 1 - Math.exp(-Math.max(0, dt) * rate),
    m = (a: number, b: number) => a + (b - a) * k;
  return {
    sat: m(cur.sat, to.sat),
    edgeSat: m(cur.edgeSat, to.edgeSat),
    tint: [m(cur.tint[0], to.tint[0]), m(cur.tint[1], to.tint[1]), m(cur.tint[2], to.tint[2])],
    tintK: m(cur.tintK, to.tintK),
    vig: m(cur.vig, to.vig),
    vigC: [m(cur.vigC[0], to.vigC[0]), m(cur.vigC[1], to.vigC[1]), m(cur.vigC[2], to.vigC[2])],
    bright: m(cur.bright, to.bright),
  };
}

/** A shockwave ripple in world space: a ring that expands to `r1` over `life` seconds, bending the picture by up to `amp` px at its front. */
export interface Ripple {
  x: number;
  y: number;
  r1: number;
  amp: number;
  life: number;
  age: number;
  width: number;
}
export type RippleKind = 'ult' | 'slam' | 'heavyKill' | 'champion' | 'transform' | 'transform2' | 'transform3' | 'dodge' | 'bossDeath';
export const RIPPLE: Record<RippleKind, Omit<Ripple, 'x' | 'y' | 'age'>> = {
  ult: { r1: 340, amp: 14, life: 0.7, width: 34 },
  bossDeath: { r1: 420, amp: 16, life: 0.9, width: 40 },
  transform: { r1: 300, amp: 13, life: 0.6, width: 30 },
  transform2: { r1: 380, amp: 16, life: 0.75, width: 36 },
  transform3: { r1: 470, amp: 19, life: 0.95, width: 42 },
  champion: { r1: 200, amp: 9, life: 0.5, width: 24 },
  slam: { r1: 170, amp: 7, life: 0.45, width: 20 },
  dodge: { r1: 120, amp: 6, life: 0.35, width: 16 },
  heavyKill: { r1: 90, amp: 4, life: 0.3, width: 12 },
};
export const RIPPLE_CAP = 4;

/** Adds a ripple; when full, the weakest live ripple gives way (a big event is never dropped for a small one). Reduced effects: none. */
export function addRipple(list: Ripple[], kind: RippleKind, x: number, y: number, reduced: boolean): void {
  if (reduced) return;
  const r: Ripple = { ...RIPPLE[kind], x, y, age: 0 };
  if (list.length < RIPPLE_CAP) {
    list.push(r);
    return;
  }
  let w = 0;
  for (let i = 1; i < list.length; i++) if (rippleAmp(list[i]) < rippleAmp(list[w])) w = i;
  if (rippleAmp(list[w]) < r.amp) list[w] = r;
}
/** Current front radius and strength of a ripple (strength fades out as it grows). */
export function rippleAt(r: Ripple): { rad: number; amp: number } {
  const u = Math.min(1, r.age / r.life),
    e = 1 - (1 - u) * (1 - u);
  return { rad: r.r1 * e, amp: r.amp * (1 - u) * Math.min(1, u * 8) };
}
/** replacement weight: the ripple's peak strength scaled by the life it has left (a just-added ripple starts at full weight, not at its zero-amplitude first frame) */
const rippleAmp = (r: Ripple) => r.amp * (1 - Math.min(1, r.age / r.life));
export function tickRipples(list: Ripple[], dt: number): void {
  for (let i = list.length - 1; i >= 0; i--) {
    list[i].age += dt;
    if (list[i].age >= list[i].life) list.splice(i, 1);
  }
}
