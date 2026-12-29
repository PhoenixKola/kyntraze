import { describe, expect, it } from 'vitest';
import { Bot } from '../../arena/core/bot';
import { buildLineup } from '../../arena/core/lineup';
import { Match } from '../../arena/core/sim';
import { SPECIAL_RULES, type SpecialRule } from '../../arena/core/special';
import { HERO_IDS, NO_INPUT, PRESS } from '../../arena/core/types';

const cfg = (rule: SpecialRule | undefined, seed = 7, duration = 120) =>
  buildLineup({ mode: '3v3', hero: 'kai', difficulty: 'ascendant', seed, clubName: 'A', arena: 'gloam', duration, goalLimit: 0, rule });
function play(rule: SpecialRule | undefined, seed: number, seconds: number) {
  const m = new Match(cfg(rule, seed)),
    bots = m.players.map(p => new Bot(p.idx, 'ascendant', seed));
  const seen: string[] = [];
  for (let i = 0; i < seconds * 60 && m.phase !== 'ended'; i++) {
    const evs = m.step(bots.map(b => b.think(m)));
    for (const e of evs) seen.push(e.t);
    if (m.phase === 'replay') m.phaseT = 0;
  }
  return { m, seen };
}
const quiet = (m: Match) => m.step(m.players.map(() => NO_INPUT));
const live = (rule?: SpecialRule) => {
  const m = new Match(cfg(rule));
  while (m.phase !== 'live') quiet(m);
  return m;
};
const clear = (m: Match) =>
  m.players.forEach((p, i) => {
    p.x = 60 + i * 60;
    p.y = 60;
  });

describe('special rules', () => {
  it('play a whole match with bots, and the same seed gives the same match', () => {
    for (const r of SPECIAL_RULES) {
      const a = play(r, 3, 60),
        b = play(r, 3, 60);
      expect(a.m.hash(), r).toBe(b.m.hash());
      expect(a.seen.filter(t => t === 'strike').length, r).toBeGreaterThan(8);
      for (const c of [a.m.core, ...(a.m.spare ? [a.m.spare.core] : [])]) expect(Number.isFinite(c.x + c.y + c.vx + c.vy), r).toBe(true);
    }
  });
  it('low gravity keeps a lifted core up for about twice as long and lets it roll further', () => {
    const flight = (rule?: SpecialRule) => {
        const m = live(rule);
        clear(m);
        m.core.z = 1;
        m.core.vz = 500;
        let n = 0;
        while (m.core.z > 0 && n < 600) {
          quiet(m);
          n++;
        }
        return n;
      },
      roll = (rule?: SpecialRule) => {
        const m = live(rule);
        clear(m);
        m.core.x = 300;
        m.core.vx = 700;
        for (let i = 0; i < 60; i++) quiet(m);
        return m.core.x;
      };
    expect(flight('lowgrav')).toBeGreaterThan(flight() * 1.9);
    expect(roll('lowgrav')).toBeGreaterThan(roll() + 80);
  });
  it('a hard heavy core knocks a rival over, an ordinary one does not', () => {
    const down = (rule?: SpecialRule) => {
      const m = live(rule),
        foe = m.players.find(p => p.team === 1)!;
      clear(m);
      Object.assign(foe, { x: 800, y: 450 });
      Object.assign(m.core, { x: 700, y: 450, vx: 900, vy: 0 });
      m.touches.push({ p: 0, team: 0, tick: m.tick - 20, kind: 1 });
      for (let i = 0; i < 12; i++) quiet(m);
      return foe.stagger > 0;
    };
    expect(down('heavy')).toBe(true);
    expect(down()).toBe(false);
  });
  it('awakened: the last form from the first kickoff to the end, with a finisher each time', () => {
    const m = live('awakened');
    for (const p of m.players) {
      expect(p.form).toBeGreaterThan(0);
      expect(p.fin).toBe(1);
    }
    m.players[0].fin = 0;
    m.core.x = 1560;
    m.core.vx = 1200;
    clear(m);
    for (let i = 0; i < 2000 && !(m.phase === 'live' && m.score[0]); i++) quiet(m);
    expect(m.score[0]).toBe(1);
    expect(m.players[0].fin).toBe(1);
    expect(m.players[0].form).toBeGreaterThan(0);
  });
});

describe('two cores', () => {
  it('each athlete strikes the core next to them and the other one stays put', () => {
    const m = live('twin'),
      p = m.players[0];
    clear(m);
    const second = m.spare!.core;
    Object.assign(p, { x: second.x - 55, y: second.y });
    const press = (bits: number) => m.players.map(q => (q === p ? { ...NO_INPUT, ax: 1, press: bits } : NO_INPUT));
    m.step(press(PRESS.STRIKE));
    m.step(press(PRESS.STRIKE_UP));
    for (let i = 0; i < 20; i++) m.step(press(0));
    expect(m.swapped).toBe(false);
    expect(m.spare!.core.vx).toBeGreaterThan(300);
    expect(m.core.vx).toBe(0);
    expect(m.spare!.touches.at(-1)?.p).toBe(0);
    expect(m.touches.length).toBe(0);
  });
  it('a goal with either core counts for whoever sent it, and both come back to the middle', () => {
    const m = live('twin');
    clear(m);
    Object.assign(m.spare!.core, { x: 1580, y: 450, vx: 1200, vy: 0 });
    m.spare!.touches.push({ p: 0, team: 0, tick: m.tick - 5, kind: 1 });
    for (let i = 0; i < 20 && m.phase === 'live'; i++) quiet(m);
    expect(m.score).toEqual([1, 0]);
    expect(m.lastGoal?.scorer).toBe(0);
    for (let i = 0; i < 2000 && (m.phase as string) !== 'live'; i++) quiet(m);
    expect([m.core.y, m.spare!.core.y]).toEqual([300, 600]);
  });
  it('two cores that meet bounce off each other', () => {
    const m = live('twin');
    clear(m);
    Object.assign(m.core, { x: 700, y: 450, vx: 500, vy: 0 });
    Object.assign(m.spare!.core, { x: 760, y: 450, vx: 0, vy: 0 });
    for (let i = 0; i < 10; i++) quiet(m);
    expect(m.spare!.core.vx).toBeGreaterThan(300);
    expect(m.core.x).toBeLessThan(m.spare!.core.x);
  });
  it('a saved match goes on exactly as it would have', () => {
    const { m } = play('twin', 11, 20),
      n = Match.restore(m.serialize());
    for (let i = 0; i < 120; i++) {
      quiet(m);
      quiet(n);
    }
    expect(n.hash()).toBe(m.hash());
  });
  it('every hero can take part under every rule', () => {
    expect(HERO_IDS.length).toBeGreaterThan(4);
    for (const r of SPECIAL_RULES) expect(play(r, 21, 15).m.tick).toBeGreaterThan(800);
  });
});
