import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BURN_AT, FORM_IDS, FORMS, burnOf, formIdOf, formsOf, gatherOf, landAt, revealBeat } from '../presentation/forms/forms';
import { PIECES } from '../presentation/forms/pieces';
import { REGALIA, layoutRegalia, type Item, type Sway } from '../presentation/forms/regalia';
import { GRADE, planGrade, type GradeIn } from '../presentation/rush/screenGrade';

const ART = join(__dirname, '..', '..', 'public', 'art', 'forms');
const rest: Sway = { t: 0.4, side: 0, away: false, lean: 0, fold: 0, open: 1, burn: 0, air: 0 };
/** the box a laid-out set covers, in art pixels (a base hero is 150 tall and about 60 wide) */
const box = (items: Item[]) => {
  let l = 0,
    r = 0,
    t = 0,
    b = 0;
  for (const q of items) {
    const p = PIECES[q.art],
      c = Math.cos(q.rot),
      s = Math.sin(q.rot);
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const x = (u - p.ox) * p.w * q.sx,
        y = (v - p.oy) * p.h * q.sy,
        X = q.x + x * c - y * s,
        Y = q.y + x * s + y * c;
      l = Math.min(l, X);
      r = Math.max(r, X);
      t = Math.min(t, Y);
      b = Math.max(b, Y);
    }
  }
  return { w: r - l, top: -t, below: b };
};

describe('transformations: data and art', () => {
  it('covers every form of every hero, higher forms rank higher, and every painting, mark and piece is on disk', () => {
    expect(FORM_IDS).toHaveLength(11);
    expect(formsOf('kai')).toEqual(['kai1', 'kai2', 'kai3']);
    for (const h of ['ren', 'sora', 'vex', 'astra']) expect(formsOf(h)).toEqual([`${h}1`, `${h}2`]);
    for (const id of FORM_IDS) {
      const f = FORMS[id];
      expect(formIdOf(f.hero, f.stage)).toBe(id);
      if (f.stage > 1) expect(f.tier).toBeGreaterThan(FORMS[formIdOf(f.hero, f.stage - 1)!].tier);
      for (const p of ['hero', 'back', 'mark']) expect(existsSync(join(ART, `${id}-${p}.webp`)), `${id}-${p}`).toBe(true);
      expect(f.eyes.every(v => v > 0 && v < 1)).toBe(true);
      expect(REGALIA[id].length).toBeGreaterThan(0);
    }
    for (const id of Object.keys(PIECES)) expect(existsSync(join(ART, `${id}.webp`)), id).toBe(true);
    expect(formIdOf('kai', 0)).toBeNull();
    expect(formIdOf('kai', 4)).toBeNull();
    expect(formIdOf('nobody', 1)).toBeNull();
  });
  it('the arena loads the pieces and marks of the fighters', () => {
    const boot = readFileSync(join(__dirname, '..', 'game', 'scenes', 'BootScene.ts'), 'utf8');
    expect(boot).toContain('piecesOf');
    expect(boot).toContain('markKey');
  });
});

describe('transformations: the reveal clock', () => {
  const c = (t: number, first = true) => ({ t, breakAt: 1.5, commitAt: 1.9, first });
  it('gathers, shows the painting, then lands on the later sim beat', () => {
    expect(landAt(c(0))).toBe(1.9);
    const seen = [0, 0.4, 1.2, 1.89, 1.9, 3].map(t => revealBeat(c(t), 2));
    expect(seen).toEqual(['gather', 'gather', 'paint', 'paint', 'land', 'land']);
  });
  it('a higher form holds the screen longer, a repeat much shorter', () => {
    const start = (tier: 1 | 2 | 3, first: boolean) => {
      for (let t = 0; t < 1.9; t += 0.01) if (revealBeat(c(t, first), tier) === 'paint') return t;
      return 9;
    };
    expect(start(3, true)).toBeLessThan(start(2, true));
    expect(start(2, true)).toBeLessThan(start(1, true));
    expect(start(1, false)).toBeGreaterThan(start(1, true) + 0.4);
  });
  it('gathering runs 0 to 1 and burn-out only starts on low Drive', () => {
    expect(gatherOf(c(0), 1)).toBe(0);
    expect(gatherOf(c(5), 1)).toBe(1);
    expect(burnOf(100)).toBe(0);
    expect(burnOf(BURN_AT)).toBe(0);
    expect(burnOf(BURN_AT / 2)).toBeCloseTo(0.5);
    expect(burnOf(0)).toBe(1);
  });
});

describe('transformations: a new outline', () => {
  it('every form is clearly larger than the hero from every side, and stays close enough to read enemies', () => {
    for (const id of FORM_IDS)
      for (const side of [-1, 0, 1] as const) {
        const b = box(layoutRegalia(id, { ...rest, side }, []));
        expect(b.w, `${id} ${side} width`).toBeGreaterThan(130);
        expect(b.w, `${id} ${side} width`).toBeLessThan(620);
        expect(b.top, `${id} ${side} height`).toBeGreaterThan(150);
        expect(b.below, `${id} ${side} below`).toBeLessThan(110);
      }
  });
  it('is mirrored front on, turns with the hero, and is not there before the landing', () => {
    for (const id of ['kai2', 'sora2', 'vex2'] as const) {
      const w = layoutRegalia(id, rest, []).filter(q => q.art.endsWith('wing') || q.art.endsWith('cloak'));
      expect(w[0].x).toBeCloseTo(-w[1].x);
      expect(w[0].sx).toBeCloseTo(-w[1].sx);
      expect(w[0].rot).toBeCloseTo(-w[1].rot);
    }
    const a = layoutRegalia('kai2', { ...rest, side: 1 }, []).map(q => q.sx),
      b = layoutRegalia('kai2', { ...rest, side: -1 }, []).map(q => q.sx);
    expect(a.map(v => -v)).toEqual(b);
    expect(layoutRegalia('kai2', { ...rest, open: 0 }, [])).toEqual([]);
  });
  it('shrinks as the form runs out, and wings cover the back when the hero faces away', () => {
    const full = box(layoutRegalia('kai2', rest, [])).w,
      low = box(layoutRegalia('kai2', { ...rest, burn: 1 }, [])).w;
    expect(low).toBeLessThan(full * 0.85);
    expect(layoutRegalia('sora2', { ...rest, away: true }, []).every(q => q.front)).toBe(true);
    expect(layoutRegalia('sora2', rest, []).some(q => q.front)).toBe(false);
  });
});

describe('transformations: the light on the arena', () => {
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
    },
    form = { tint: 0xff8a24, deep: 0x3a0d02, gather: 0, hold: 0, burn: 0 };
  it('drains the world while it gathers and keeps a tint while it lasts', () => {
    const calm = planGrade(base),
      g = planGrade({ ...base, form: { ...form, gather: 1 } }),
      h = planGrade({ ...base, form: { ...form, hold: 1 } });
    expect(g.sat).toBeLessThan(calm.sat);
    expect(g.vig).toBeGreaterThan(calm.vig);
    expect(h.tintK).toBeGreaterThan(calm.tintK);
    expect(h.vig).toBeLessThanOrEqual(calm.vig + GRADE.form.vig + 1e-6);
  });
});
