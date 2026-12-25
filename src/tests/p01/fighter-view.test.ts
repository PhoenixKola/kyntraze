import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../content/enemies';
import { addEnemy } from '../../sim/EntityRegistry';
import type { GameState, InputState } from '../../sim/GameState';
import { NO_CONFIG } from '../../sim/RunConfig';
import { UNLOCK_ALL_PROGRESS } from '../../sim/heroProgress';
import { quiet, DT, idle } from '../b22util';
import { SLOT_KEYS, SHARED_KEYS, eachTarget, inSlot, slotPlayer } from '../../sim/CoopSystem';
import { FighterProjection } from '../../sim/fighterView';
import { activateForm } from '../../sim/FormSystem';
import { canon, fnv } from './traces';
import type { HeroId } from '../../content/heroes';

const digest = (s: GameState) => fnv(canon(s));
const foe = (s: GameState, x: number, y: number) => {
  const d = ENEMIES.pursuer;
  return addEnemy(s, {
    kind: 'pursuer',
    x,
    y,
    hp: 1e7,
    maxHp: 1e7,
    radius: d.radius,
    speed: 0,
    damage: 0,
    touchCooldown: 99,
    attackCd: 1e9,
    aimX: 1,
    aimY: 0,
  });
};
/** a busy co-op run: both fighters transformed, attacking with held inputs, familiars out, Mastery plan on */
function busy(a: HeroId, b: HeroId) {
  const q = quiet({ hero: a, hp: 1e6, config: { ...NO_CONFIG, ...UNLOCK_ALL_PROGRESS, vexForms: [true, true] } });
  const { sim, s } = q;
  sim.joinPartner({ ...NO_CONFIG, hero: b, ...UNLOCK_ALL_PROGRESS, vexForms: [true, true] } as never, 'local', ['A', 'B']);
  const P = s.party!;
  P.slots[1].bag.player.hp = 1e6;
  P.slots[1].bag.player.maxHp = 1e6;
  P.slots[1].bag.player.x = s.player.x + 60;
  P.slots[1].bag.player.y = s.player.y;
  for (let i = 0; i < 8; i++) foe(s, s.player.x - 60 + i * 35, s.player.y + (i % 2 ? 70 : -70));
  for (const i of [0, 1])
    inSlot(s, i, () => {
      (s as { cometUnlocked?: boolean }).cometUnlocked = true;
      s.player.drive = 100;
      if (!activateForm(s, 1) || s.player.form === 0) s.player.form = 1;
      /* labelled shortcut, as the hero suites do: a timed transform sequence is not what this test is about */ s.player.attackClock = 0;
      s.player.qCooldown = 0;
      s.player.beamCooldown = 0;
      s.player.sphereCooldown = 0;
    });
  const hold: InputState = { ...idle, x: 1, q: true, beam: true, sphere: true };
  const maxForm = [0, 0];
  for (let t = 0; t < 150; t++) {
    sim.step(DT, idle, idle);
    for (const i of [0, 1]) maxForm[i] = Math.max(maxForm[i], slotPlayer(s, i).form);
  }
  for (const i of [0, 1])
    inSlot(s, i, () => {
      s.player.attackClock = 0;
      s.player.qCooldown = 0;
      s.player.beamCooldown = 0;
      s.player.sphereCooldown = 0;
    });
  for (let t = 0; t < 120; t++) {
    sim.step(DT, t % 7 === 0 ? hold : { ...idle, x: 0.4 }, t % 5 === 0 ? { ...hold, x: -1 } : idle);
    for (const i of [0, 1]) maxForm[i] = Math.max(maxForm[i], slotPlayer(s, i).form);
  }
  return { ...q, maxForm };
}

describe('P01 closeout A09: render draws read-only fighter views', () => {
  for (const [a, b] of [
    ['kai', 'kai'],
    ['kai', 'ren'],
    ['sora', 'vex'],
    ['astra', 'ren'],
    ['vex', 'vex'],
  ] as [HeroId, HeroId][]) {
    it(`${a}+${b}: building both views changes nothing, matches what a slot switch would read, and keeps each fighter's events apart`, () => {
      const { s } = busy(a, b);
      const P = s.party!;
      expect(P.cur).toBe(0);
      const before = digest(s),
        evs = s.abilityEvents.slice(),
        v = [new FighterProjection(), new FighterProjection()];
      const v0 = v[0].of(s, 0),
        v1 = v[1].of(s, 1);
      expect(digest(s)).toBe(before);
      expect(P.cur).toBe(0);
      expect(s.abilityEvents).toEqual(evs);
      for (const k of SLOT_KEYS) {
        expect(v0[k], `slot 0 ${k}`).toBe(s[k]);
        expect(v1[k], `slot 1 ${k}`).toBe(inSlot(s, 1, () => s[k]));
      }
      for (const k of SHARED_KEYS) if (k !== 'abilityEvents') expect(v1[k]).toBe(s[k]);
      expect(v0.abilityEvents.every(e => (e.slot ?? 0) === 0)).toBe(true);
      expect(v1.abilityEvents.every(e => e.slot === 1)).toBe(true);
      expect(v0.abilityEvents.length + v1.abilityEvents.length).toBe(evs.length);
      expect(v1.hero).toBe(b);
      expect(v0.hero).toBe(a);
      expect(v1.player).not.toBe(v0.player);
      expect(digest(s)).toBe(before);
    });
  }
  it('both fighters really produced events and transformed (the scenario is not idle)', () => {
    const { s, maxForm } = busy('kai', 'ren');
    expect(maxForm[0]).toBeGreaterThan(0);
    expect(maxForm[1]).toBeGreaterThan(0);
    expect(s.abilityEvents.some(e => (e.slot ?? 0) === 0)).toBe(true);
    expect(s.abilityEvents.some(e => e.slot === 1)).toBe(true);
  });
  it('a solo fighter sees every event, and a view built mid-run does not advance the simulation', () => {
    const { sim, s } = quiet({ hero: 'sora' });
    foe(s, s.player.x + 100, s.player.y);
    for (let i = 0; i < 60; i++) sim.step(DT, { ...idle, q: i === 2 });
    const before = digest(s),
      t = s.time,
      v = new FighterProjection().of(s, 0, false);
    expect(v.abilityEvents).toEqual(s.abilityEvents);
    expect(digest(s)).toBe(before);
    expect(s.time).toBe(t);
  });
  it('slot helpers restore the original fighter on early exit, nesting and thrown errors', () => {
    const { s } = busy('kai', 'sora');
    const P = s.party!,
      before = digest(s);
    expect(() =>
      eachTarget(s, () => {
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(P.cur).toBe(0);
    expect(() =>
      inSlot(s, 1, () =>
        eachTarget(s, () => {
          if (P.cur === 1) throw new Error('nested');
        }),
      ),
    ).toThrow('nested');
    expect(P.cur).toBe(0);
    eachTarget(s, () => true);
    expect(P.cur).toBe(0);
    inSlot(s, 1, () => {
      eachTarget(s, () => undefined);
      expect(P.cur).toBe(1);
    });
    expect(P.cur).toBe(0);
    expect(digest(s)).toBe(before);
  });
});
