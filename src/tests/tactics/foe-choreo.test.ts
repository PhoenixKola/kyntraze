import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../tactics/content';
import { FOE_ART } from '../../tactics/presentation/foeArt';
import { FOE_MOVE, gaitOf } from '../../tactics/presentation/foeMoves';

const foes = Object.values(ENEMIES);

describe('Tactics foe choreography coverage', () => {
  it('covers the whole registry: 36 foes and parts, 100 foe attacks', () => {
    expect(foes.length).toBe(36);
    expect(new Set(foes.flatMap(f => f.abilities)).size).toBe(100);
  });

  it('every foe attack names an authored staging', () => {
    for (const f of foes) for (const a of f.abilities) expect(FOE_MOVE[a], `${f.id}:${a}`).toBeDefined();
  });

  it("every pose a move asks for exists on that foe's strip", () => {
    for (const f of foes) {
      const fr = FOE_ART[f.art].frames;
      for (const a of f.abilities) {
        const pose = FOE_MOVE[a].pose;
        if (!pose) continue;
        expect(fr[`windup${pose}` as 'windup2'], `${f.id}:${a} windup${pose}`).toBeTypeOf('number');
        expect(fr[`strike${pose}` as 'strike2'], `${f.id}:${a} strike${pose}`).toBeTypeOf('number');
      }
    }
  });

  it('every boss has its own second and third attack poses, a recover, a roar and a staged defeat', () => {
    for (const f of foes.filter(x => x.boss)) {
      const fr = FOE_ART[f.art].frames;
      for (const k of ['windup2', 'strike2', 'windup3', 'strike3', 'recover', 'roar'] as const)
        expect(fr[k], `${f.id} ${k}`).toBeTypeOf('number');
      expect(fr.death.length, `${f.id} death`).toBeGreaterThanOrEqual(2);
      const used = new Set(f.abilities.map(a => FOE_MOVE[a].pose ?? 1));
      expect(used.size, `${f.id} uses distinct poses`).toBeGreaterThanOrEqual(3);
    }
  });

  it('frame indices stay inside each strip', () => {
    for (const [art, a] of Object.entries(FOE_ART)) {
      const all = [
        a.frames.idle,
        ...a.frames.walk,
        a.frames.windup,
        a.frames.strike,
        a.frames.hurt,
        ...a.frames.death,
        a.frames.windup2,
        a.frames.strike2,
        a.frames.windup3,
        a.frames.strike3,
        a.frames.recover,
        a.frames.roar,
      ].filter((x): x is number => x !== undefined);
      for (const i of all) expect(i, art).toBeLessThan(a.count);
    }
  });

  it('heavy and agile bodies are classified by art, the rest by whether they hover', () => {
    expect(gaitOf('castellan', false)).toBe('heavy');
    expect(gaitOf('flanker', false)).toBe('agile');
    expect(gaitOf('regent', true)).toBe('float');
    expect(gaitOf('cantor', true)).toBe('float');
    expect(gaitOf('unknown', false)).toBe('stride');
  });
});
