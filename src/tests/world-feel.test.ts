import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GRADE,
  NEUTRAL,
  RIPPLE,
  RIPPLE_CAP,
  addRipple,
  easeGrade,
  planGrade,
  rippleAt,
  tickRipples,
  type GradeIn,
  type Ripple,
} from '../presentation/rush/screenGrade';
import { PARTICLES, burstCount, debrisTint } from '../presentation/rush/worldParticles';
import {
  MOTION_KINDS,
  pickMotionFrame,
  pickView,
  type EnemyMotionManifest,
  pickDeathFrame,
  type EnemyDeathManifest,
} from '../presentation/rush/enemyMotion';
import { SIGNATURE, styleFor } from '../game/render/bodyMotion';
import { HAIR_STYLE } from '../game/render/hairRig';
import { EV } from '../content/astraKit';

const base: GradeIn = {
  ult: false,
  ultColor: 0xffd27a,
  storm: false,
  hpFrac: 1,
  dead: false,
  deadT: 0,
  shared: false,
  reduced: false,
  t: 0,
};
const ROOT = join(__dirname, '..', '..');

describe('screen grade', () => {
  it('is neutral in a calm, healthy run', () => {
    expect(planGrade(base)).toEqual({ ...NEUTRAL, tint: [1, 1, 1], vigC: [0, 0, 0] });
  });
  it('storms desaturate and tint violet; the ult saturates over it', () => {
    const st = planGrade({ ...base, storm: true });
    expect(st.sat).toBeLessThan(1);
    expect(st.tintK).toBeGreaterThan(0);
    expect(st.vig).toBeGreaterThan(0.2);
    const ul = planGrade({ ...base, storm: true, ult: true });
    expect(ul.sat).toBeGreaterThan(1);
    expect(ul.vig).toBeGreaterThanOrEqual(GRADE.ult.vig - 1e-9);
  });
  it('low HP drains colour at the edges only, harder as HP falls, and never in a shared screen', () => {
    const a = planGrade({ ...base, hpFrac: 0.25 }),
      b = planGrade({ ...base, hpFrac: 0.05 });
    expect(a.sat).toBe(1);
    expect(a.edgeSat).toBeLessThan(1);
    expect(b.edgeSat).toBeLessThan(a.edgeSat);
    expect(planGrade({ ...base, hpFrac: 0.05, shared: true }).edgeSat).toBe(1);
    expect(planGrade({ ...base, hpFrac: 0.31 }).edgeSat).toBe(1);
  });
  it('death fades to grey over its ramp', () => {
    expect(planGrade({ ...base, dead: true, deadT: 0 }).sat).toBe(1);
    expect(planGrade({ ...base, dead: true, deadT: 10 }).sat).toBeCloseTo(GRADE.dead.sat);
  });
  it('reduced effects halves the grade and holds the pulses still', () => {
    const r1 = planGrade({ ...base, storm: true, reduced: true, t: 0 }),
      r2 = planGrade({ ...base, storm: true, reduced: true, t: 0.5 });
    expect(r1.vig).toBeCloseTo(r2.vig);
    expect(r1.tintK).toBeCloseTo(GRADE.storm.tintK / 2);
  });
  it('eases instead of stepping', () => {
    const to = planGrade({ ...base, storm: true }),
      one = easeGrade(NEUTRAL, to, 1 / 60);
    expect(one.sat).toBeLessThan(1);
    expect(one.sat).toBeGreaterThan(to.sat);
    let g = NEUTRAL;
    for (let i = 0; i < 300; i++) g = easeGrade(g, to, 1 / 60);
    expect(g.sat).toBeCloseTo(to.sat, 3);
  });
});

describe('shockwave ripples', () => {
  it('grow to their radius, fade out and expire', () => {
    const l: Ripple[] = [];
    addRipple(l, 'ult', 0, 0, false);
    const r = l[0];
    r.age = r.life * 0.5;
    const mid = rippleAt(r);
    expect(mid.rad).toBeGreaterThan(0);
    expect(mid.rad).toBeLessThan(RIPPLE.ult.r1);
    expect(mid.amp).toBeLessThan(RIPPLE.ult.amp);
    tickRipples(l, r.life);
    expect(l).toHaveLength(0);
  });
  it('cap at four; a big event replaces the weakest, a small one never displaces a big one', () => {
    const l: Ripple[] = [];
    for (let i = 0; i < 6; i++) addRipple(l, 'heavyKill', i, 0, false);
    expect(l).toHaveLength(RIPPLE_CAP);
    addRipple(l, 'bossDeath', 99, 0, false);
    expect(l.some(r => r.x === 99)).toBe(true);
    const big: Ripple[] = [];
    for (let i = 0; i < 4; i++) addRipple(big, 'ult', i, 0, false);
    addRipple(big, 'heavyKill', 50, 0, false);
    expect(big.some(r => r.x === 50)).toBe(false);
  });
  it('reduced effects never ripples', () => {
    const l: Ripple[] = [];
    addRipple(l, 'ult', 0, 0, true);
    expect(l).toHaveLength(0);
  });
});

describe('world particles', () => {
  it('respect the per-frame budget and halve under reduced effects', () => {
    expect(burstCount('heavyDebris', false, 0)).toBe(PARTICLES.count.heavyDebris);
    expect(burstCount('heavyDebris', true, 0)).toBe(Math.round(PARTICLES.count.heavyDebris / 2));
    expect(burstCount('spark', false, PARTICLES.frameBudget - 2)).toBe(2);
    expect(burstCount('spark', false, PARTICLES.frameBudget)).toBe(0);
    let spent = 0;
    for (let i = 0; i < 40; i++) spent += burstCount('heavySpark', false, spent);
    expect(spent).toBe(PARTICLES.frameBudget);
  });
  it("debris takes each enemy's own shell colour", () => {
    expect(debrisTint('ranged')).not.toBe(debrisTint('bruiser'));
    expect(debrisTint('unknown_kind')).toBeGreaterThan(0);
  });
});

describe('enemy motion sheets', () => {
  const clips: EnemyMotionManifest['clips'] = {
    move: [0, 1, 2, 3, 4, 5, 6, 7],
    windup: [8, 9],
    strike: [10, 11],
    recover: [12],
    hurt: [13, 14],
    idle: [15],
  };
  const m = { clips, fps: 12 },
    pick = { mode: 'move', windupProg: 0, modeAge: 0, recoverU: 0, hurt: 0, hurtPose: 0.11, walkT: 0, speedK: 1, moving: true };
  it('walks through all eight steps, idles when still, and plays both attack beats', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 24; i++) seen.add(pickMotionFrame(m, { ...pick, walkT: (i / 24) * 0.67 }));
    expect(seen.size).toBe(8);
    expect(pickMotionFrame(m, { ...pick, moving: false })).toBe(15);
    expect(pickMotionFrame(m, { ...pick, mode: 'windup', windupProg: 0.1 })).toBe(8);
    expect(pickMotionFrame(m, { ...pick, mode: 'windup', windupProg: 0.9 })).toBe(9);
    expect(pickMotionFrame(m, { ...pick, mode: 'strike', modeAge: 0 })).toBe(10);
    expect(pickMotionFrame(m, { ...pick, mode: 'strike', modeAge: 0.2 })).toBe(11);
    expect(pickMotionFrame(m, { ...pick, mode: 'recover', recoverU: 0.1 })).toBe(11);
    expect(pickMotionFrame(m, { ...pick, mode: 'recover', recoverU: 0.8 })).toBe(12);
    expect(pickMotionFrame(m, { ...pick, hurt: 0.1 })).toBe(13);
    expect(pickMotionFrame(m, { ...pick, hurt: 0.02 })).toBe(14);
  });
  it('turns to face its travel with hysteresis (no side/front flicker on a diagonal)', () => {
    expect(pickView('east', 10, 1)).toBe('east');
    expect(pickView('east', 1, 10)).toBe('south');
    expect(pickView('east', 1, -10)).toBe('north');
    expect(pickView('east', 10, 12)).toBe('east');
    expect(pickView('south', 10, 9)).toBe('south');
    expect(pickView('south', 10, 4)).toBe('east');
    expect(pickView('north', 0, 0)).toBe('north');
  });
  it('the death sheet plays every frame once, in order', () => {
    const seen = [...new Set(Array.from({ length: 200 }, (_, i) => pickDeathFrame(i / 200)))];
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(pickDeathFrame(1)).toBe(7);
  });
  it('every classic enemy has a death sheet in the same three views, at the size of the living body', () => {
    for (const k of MOTION_KINDS) {
      const dir = join(ROOT, 'public', 'art', 'enemies', 'motion'),
        d = JSON.parse(readFileSync(join(dir, `${k}-death.json`), 'utf8')) as EnemyDeathManifest,
        live = JSON.parse(readFileSync(join(dir, `${k}.json`), 'utf8')) as EnemyMotionManifest;
      expect(d.views).toEqual(live.views);
      expect(d.frames_per_view).toBe(8);
      expect(existsSync(join(dir, `${k}-death.webp`))).toBe(true);
      expect(d.frame_width * d.columns).toBeLessThanOrEqual(4096);
      expect(d.origin_px[1] / live.origin_px[1]).toBeGreaterThan(0.6);
      expect(d.origin_px[1] / live.origin_px[1]).toBeLessThan(1.4);
    }
  });
  it('ship for every classic enemy: three views x 16 poses, a grid that fits one texture', () => {
    for (const k of MOTION_KINDS) {
      const jp = join(ROOT, 'public', 'art', 'enemies', 'motion', `${k}.json`);
      expect(existsSync(jp), k).toBe(true);
      const j = JSON.parse(readFileSync(jp, 'utf8')) as EnemyMotionManifest & { columns: number };
      expect(j.views).toEqual(['east', 'south', 'north']);
      expect(j.frames_per_view).toBe(16);
      expect(j.clips.move).toHaveLength(8);
      expect(j.frame_width * j.columns).toBeLessThanOrEqual(4096);
      expect(j.frame_height * (48 / j.columns)).toBeLessThanOrEqual(4096);
      const webp = readFileSync(join(ROOT, 'public', 'art', 'enemies', 'motion', `${k}.webp`));
      expect(webp.subarray(8, 12).toString()).toBe('WEBP');
      const vp8l = webp.indexOf('VP8L');
      expect(vp8l).toBeGreaterThan(0); // lossless: width/height are packed 14 bits each after the signature byte
      const b = webp.subarray(vp8l + 9, vp8l + 13),
        w = 1 + (((b[1] & 0x3f) << 8) | b[0]),
        h = 1 + (((b[3] & 0xf) << 10) | (b[2] << 2) | ((b[1] & 0xc0) >> 6));
      expect(w).toBe(j.frame_width * j.columns);
      expect(h).toBe(j.frame_height * 6);
    }
  });
});

describe('Astra motion and effect coverage', () => {
  it('has her own movement profile per form, and never hovers at rest', () => {
    expect([0, 1, 2].map(f => styleFor('astra', f))).toEqual(['astra', 'astra_dom', 'astra_emp']);
    for (const s of ['astra', 'astra_dom', 'astra_emp'] as const) {
      expect(SIGNATURE[s].hover).toBe(0);
      expect(HAIR_STYLE[s]).toBeTruthy();
    }
    expect(styleFor('sora', 0)).toBe('sora');
  });
  it('every Astra event is drawn by her effect layer', () => {
    const src =
      readFileSync(join(ROOT, 'src', 'game', 'render', 'te', 'astraVfx.ts'), 'utf8') +
      readFileSync(join(ROOT, 'src', 'game', 'render', 'astraFx.ts'), 'utf8');
    const undrawn = Object.keys(EV).filter(k => !src.includes(`EV.${k}`) && !['crush_pull'].includes(k));
    expect(undrawn.filter(k => !['od_start'].includes(k))).toEqual([]);
  });
});
