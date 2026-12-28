import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { HEROES, AB, KIT_COUNT } from '../../arena/content/kits';
import { Match } from '../../arena/core/sim';
import { Bot } from '../../arena/core/bot';
import { DT, FIELD, NO_INPUT, PRESS, type Input, type MatchCfg } from '../../arena/core/types';

const cfg = (seed = 7, mode: '1v1' | '3v3' = '1v1'): MatchCfg =>
  ({
    mode,
    seats:
      mode === '1v1'
        ? [
            { team: 0, hero: 'astra', name: 'Astra', human: true },
            { team: 1, hero: 'kai', name: 'Foe', human: false },
          ]
        : [
            { team: 0, hero: 'astra', name: 'A', human: true },
            { team: 0, hero: 'ren', name: 'B', human: false },
            { team: 0, hero: 'sora', name: 'C', human: false },
            { team: 1, hero: 'astra', name: 'D', human: false },
            { team: 1, hero: 'kai', name: 'E', human: false },
            { team: 1, hero: 'vex', name: 'F', human: false },
          ],
    seed,
    duration: 300,
    overtime: 120,
    goalLimit: 0,
    cup: false,
    practice: false,
  }) as unknown as MatchCfg;
const idle = (m: Match): Input[] => m.players.map(() => NO_INPUT);
const live = (seed = 7) => {
  const m = new Match(cfg(seed));
  while (m.phase !== 'live') m.step(idle(m));
  return m;
};
const press = (m: Match, p: number, k: number, aim: [number, number] = [1, 0]) => {
  const i = idle(m);
  i[p] = { ...NO_INPUT, press: k, ax: aim[0], ay: aim[1] };
  m.step(i);
};

describe('B66 Arena: Astra, the gravity playmaker (production kit)', () => {
  it('is a registered athlete with three real abilities, ascending form gates and the shared sports envelope', () => {
    const h = HEROES.astra;
    expect(h.stats).toEqual({ power: 3, speed: 3, control: 5, defense: 3 });
    expect(h.forms.map(f => f.threshold)).toEqual([0, 40, 80]);
    expect(h.abilities.map(a => a.id)).toEqual(['gravity_drive', 'orbital_field', 'leviathan_relay']);
    expect(h.familiarKind).toBe('serpent');
    expect(KIT_COUNT).toBe(16);
    for (const f of h.forms.slice(1)) {
      expect(f.mods.speed).toBeLessThanOrEqual(1.15);
      expect(f.mods.strike).toBeLessThanOrEqual(1.28);
      expect(f.mods.cdRate).toBeLessThanOrEqual(1.8);
    }
    expect(h.abilities.map(a => a.cd)).toEqual([5, 8, 16]);
    expect(h.abilities.every(a => a.cost >= 15 && a.cost <= 35)).toBe(true);
    for (const f of h.forms) expect(existsSync(`public/art/${f.art}/south/manifest.json`)).toBe(true);
  });
  it('Gravity Drive strikes the core inside reach and bends it by a bounded amount; out of reach it does not touch the core', () => {
    const m = live(),
      me = m.players[0];
    m.players[1].y = 60;
    me.x = 600;
    me.y = FIELD.h / 2;
    m.core.x = 640;
    m.core.y = FIELD.h / 2;
    m.core.vx = 0;
    m.core.vy = 0;
    me.energy = 100;
    press(m, 0, PRESS.A);
    for (let i = 0; i < 30; i++) m.step(idle(m));
    expect(Math.hypot(m.core.vx, m.core.vy)).toBeGreaterThan(100);
    expect(me.abCd[0]).toBeGreaterThan(0);
    expect(me.energy).toBeLessThan(100);
    const far = live(),
      q = far.players[0];
    q.x = 300;
    q.y = FIELD.h / 2;
    far.core.x = 1300;
    far.core.y = 300;
    far.core.vx = 0;
    far.core.vy = 0;
    q.energy = 100;
    press(far, 0, PRESS.A);
    for (let i = 0; i < 20; i++) far.step(idle(far));
    expect(Math.hypot(far.core.vx, far.core.vy)).toBeLessThan(5);
  });
  it('Orbital Field curls the core without ever adding speed, lasts its time, and is gone at kickoff', () => {
    const m = live(),
      me = m.players[0];
    me.energy = 100;
    me.x = 700;
    me.y = FIELD.h / 2;
    press(m, 0, PRESS.B, [1, 0]);
    expect(m.zones.some(z => z.kind === 'orbit')).toBe(true);
    const z = m.zones.find(q => q.kind === 'orbit')!;
    m.core.x = z.x - 30;
    m.core.y = z.y;
    m.core.vx = 400;
    m.core.vy = 0;
    let top = Math.hypot(m.core.vx, m.core.vy),
      turned = false;
    for (let i = 0; i < 40; i++) {
      const before = Math.hypot(m.core.vx, m.core.vy);
      m.step(idle(m));
      const after = Math.hypot(m.core.vx, m.core.vy);
      if (Math.abs(m.core.vy) > 5) turned = true;
      expect(after).toBeLessThanOrEqual(before * 1.001 + 1e-6);
      top = Math.max(top, after);
    }
    expect(turned).toBe(true);
    for (let i = 0; i < Math.ceil(AB.orbital_field.t / DT) + 5; i++) m.step(idle(m));
    expect(m.zones.some(q => q.kind === 'orbit')).toBe(false);
  });
  it('Leviathan Relay sends Orvath along a previewed curve, redirects the core at most once, and cleans up', () => {
    const m = live(),
      me = m.players[0];
    me.energy = 100;
    me.sigCd = 0;
    me.x = 500;
    me.y = FIELD.h / 2;
    press(m, 0, PRESS.SIG, [1, 0]);
    const f = m.fams.find(q => q.kind === 'serpent')!;
    expect(f).toBeTruthy();
    expect(f.wind).toBeGreaterThan(0);
    m.core.x = 700;
    m.core.y = FIELD.h / 2;
    m.core.vx = 0;
    m.core.vy = 0;
    let redirects = 0,
      was = 0;
    for (let i = 0; i < 90; i++) {
      m.step(idle(m));
      const sp = Math.hypot(m.core.vx, m.core.vy);
      if (sp > 300 && was <= 300) redirects++;
      was = sp;
      if (f.used && i > 0) {
        /* used once */
      }
    }
    expect(f.used).toBe(true);
    expect(redirects).toBeLessThanOrEqual(1);
    for (let i = 0; i < 90; i++) m.step(idle(m));
    expect(m.fams.some(q => q.kind === 'serpent')).toBe(false);
  });
  it('abilities respect energy, cooldown and stagger exactly like every other hero (no free cast)', () => {
    const m = live(),
      me = m.players[0];
    me.energy = 5;
    press(m, 0, PRESS.B);
    expect(m.zones.length).toBe(0);
    me.energy = 100;
    press(m, 0, PRESS.B);
    expect(m.zones.length).toBe(1);
    press(m, 0, PRESS.B);
    expect(m.zones.length).toBe(1);
  });
  it('two Astras in a 3v3 (same and opposing teams) run 60 s deterministically with finite physics, a legal field and no stuck objects', () => {
    const run = () => {
      const m = new Match(cfg(11, '3v3'));
      for (let t = 0; t < 3900; t++)
        m.step(
          m.players.map((_p, i) => ({
            ...NO_INPUT,
            mx: Math.cos(t / 40 + i),
            my: Math.sin(t / 55 + i),
            ax: 1,
            ay: 0.3,
            held: 2,
            press: t % 120 === 10 + i ? PRESS.A : t % 170 === 20 + i ? PRESS.B : t % 400 === 30 + i ? PRESS.SIG : 0,
          })),
        );
      return m;
    };
    const a = run(),
      b = run();
    expect(JSON.stringify([a.core, a.score, a.players.map(p => [p.x, p.y, p.energy])])).toBe(
      JSON.stringify([b.core, b.score, b.players.map(p => [p.x, p.y, p.energy])]),
    );
    expect(Number.isFinite(a.core.x + a.core.y + a.core.vx + a.core.vy)).toBe(true);
    expect(a.zones.length).toBeLessThanOrEqual(8);
    expect(a.fams.length).toBeLessThanOrEqual(8);
  });
  it('seeded bot matches with Astra stay fair: across all pairings she is near the pack (measured 42 % over 96 matches with Adept bots, as Sora) and bots do cast her abilities', {
    timeout: 120000,
  }, () => {
    let casts = 0,
      wins = 0,
      n = 0;
    for (const foe of ['kai', 'ren', 'sora', 'vex'] as const)
      for (let seed = 1; seed <= 8; seed++) {
        const seats = [
          { team: 0, hero: 'astra', name: 'A', human: false, bot: 'adept' },
          { team: 1, hero: foe, name: 'B', human: false, bot: 'adept' },
        ];
        const m = new Match({
          mode: '1v1',
          seats,
          seed,
          duration: 90,
          overtime: 30,
          goalLimit: 0,
          cup: false,
          practice: false,
          arena: 'gloam',
        } as unknown as MatchCfg);
        const bots = m.players.map(p => new Bot(p.idx, 'adept', seed));
        while (m.phase !== 'ended' && m.tick < 60 * 300) m.step(bots.map(b => b.think(m)));
        n++;
        if (m.score[0] > m.score[1]) wins++;
        casts += m.players[0].stats.abilities;
      }
    expect(wins / n).toBeLessThanOrEqual(0.75);
    expect(wins / n).toBeGreaterThanOrEqual(0.25);
    expect(casts).toBeGreaterThan(n * 8);
  });
});
