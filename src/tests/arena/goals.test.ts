import { beforeEach, describe, expect, it } from 'vitest';
import { Bot } from '../../arena/core/bot';
import { buildLineup } from '../../arena/core/lineup';
import { FIELD } from '../../arena/core/types';
import { Match } from '../../arena/core/sim';
import type { SpecialRule } from '../../arena/core/special';
import { viewOf, type RView } from '../../arena/presentation/snapshot';
import { CLIP_FPS, MAX_GOALS, filmOf, frameAt, loadGoals, makeClip, writeGoals, type GoalClip } from '../../arena/save/goals';

function score(rule?: SpecialRule): { clip: GoalClip; last: RView; m: Match } {
  const m = new Match(
      buildLineup({
        mode: '3v3',
        hero: 'kai',
        difficulty: 'adept',
        seed: 5,
        clubName: 'A',
        arena: 'gloam',
        duration: 300,
        goalLimit: 0,
        rule,
      }),
    ),
    bots = m.players.map(p => new Bot(p.idx, 'adept', 5)),
    ring: RView[] = [];
  while (!m.goalLog.length && m.tick < 20000) {
    m.step(bots.map(b => b.think(m)));
    if (m.tick % 2 === 0) ring.push(viewOf(m));
  }
  return { clip: makeClip('q1-0', m.goalLog[0], m.cfg, ring, [1, 0])!, last: ring[ring.length - 1], m };
}
const store = () => {
  const o = new Map<string, string>();
  return {
    getItem: (k: string) => o.get(k) ?? null,
    setItem: (k: string, v: string) => void o.set(k, v),
    removeItem: (k: string) => void o.delete(k),
  };
};

describe('goal collection', () => {
  let kv = store();
  beforeEach(() => {
    kv = store();
  });
  it('shows the last seconds again as they were', () => {
    const { clip, last } = score(),
      film = filmOf(clip),
      end = film[film.length - 1];
    expect(film.length).toBeGreaterThan(CLIP_FPS);
    expect(Math.abs(end.core.x - last.core.x)).toBeLessThan(1);
    end.players.forEach((p, i) => {
      expect(p.hero).toBe(last.players[i].hero);
      expect(Math.hypot(p.x - last.players[i].x, p.y - last.players[i].y)).toBeLessThan(1.5);
    });
    expect(frameAt(film, 0.5 / CLIP_FPS).core.x).toBeCloseTo((film[0].core.x + film[1].core.x) / 2, 0);
  });
  it('with two cores the one that went in comes first', () => {
    const film = filmOf(score('twin').clip),
      end = film[film.length - 1];
    expect(end.spare).toBeDefined();
    expect(Math.abs(end.core.x - 1200)).toBeGreaterThan(Math.abs(end.spare!.x - 1200));
  });
  it('a film from before the arena grew still ends in the goal', () => {
    const nums = Array.from({ length: 4 }, (_, i) => [
        1500 + i * 40,
        450,
        900,
        0,
        0,
        0,
        0,
        0,
        1400,
        450,
        100,
        0,
        1000,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
      ]).flat(),
      old: GoalClip = {
        ...score().clip,
        v: undefined,
        twin: false,
        cast: [{ hero: 'kai', team: 0, name: 'A' }],
        film: btoa(String.fromCharCode(...new Uint8Array(Int16Array.from(nums).buffer))),
      },
      film = filmOf(old);
    expect(film).toHaveLength(4);
    expect(film[3].core.x).toBeGreaterThan(FIELD.w);
    expect(film[0].players[0]).toMatchObject({ x: 2100, y: 675, fx: 1, alt: 0, air: 0 });
  });
  it('a full collection is small, survives saving and drops what is damaged', () => {
    const { clip } = score('twin'),
      all = Array.from({ length: MAX_GOALS }, (_, i) => ({ ...clip, id: `g${i}` }));
    expect(writeGoals(kv, all)).toBe(true);
    expect(loadGoals(kv)).toEqual(all);
    expect(JSON.stringify(all).length).toBeLessThan(500_000);
    writeGoals(kv, [clip, { ...clip, id: 'cut', film: clip.film.slice(0, 40) }, { ...clip, id: 'x', cast: [] }]);
    expect(loadGoals(kv).map(g => g.id)).toEqual(['q1-0']);
  });
});
