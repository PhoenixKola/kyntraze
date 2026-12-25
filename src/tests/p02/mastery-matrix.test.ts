import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG } from '../../sim/RunConfig';
import { CLASSIC_PLAN, withMastery } from '../../b22/plan';
import { DT, idle } from '../b22util';
import { addEnemy } from '../../sim/EntityRegistry';
import { ENEMIES } from '../../content/enemies';
import { FAM_FORMS } from '../../content/familiars';
import type { HeroId } from '../../content/heroes';

/* P02 D: the full Mastery state matrix (all 16 ordinary hero states: Kai's base and three transformations, the other four heroes' base and two) plus all five
   Overdrive fusions, through real casts in the real simulation. */
const MA = withMastery(CLASSIC_PLAN),
  HEROES = ['kai', 'ren', 'sora', 'vex', 'astra'] as const;
function arena(hero: HeroId, form: number, familiar = false) {
  const sim = new Simulation(7, 'gloam', true, true, { ...NO_CONFIG, hero, heroForm: true, plan: MA });
  const s = sim.state;
  s.spawnTimer = 1e9;
  s.player.attackClock = 1e9;
  s.player.hp = s.player.maxHp = 1e6;
  s.player.nextXp = 1e9;
  s.encounter.forced = true;
  s.player.x = 900;
  s.player.y = 900;
  s.player.aimX = 1;
  s.player.aimY = 0;
  s.player.form = form;
  s.player.drive = 100;
  if (hero === 'kai') {
    s.cometUnlocked = true;
    s.apexUnlocked = true;
    s.apexGate = 0;
  }
  if (!familiar) {
    s.run.noFamiliar = true;
    s.fam = undefined;
  }
  addEnemy(s, {
    kind: 'bruiser',
    x: 1000,
    y: 900,
    hp: 1e6,
    maxHp: 1e6,
    radius: ENEMIES.bruiser.radius,
    speed: 0,
    damage: 0,
    touchCooldown: 0,
    attackCd: 99,
    aimX: -1,
    aimY: 0,
  } as never);
  return { sim, s };
}
function cast(sim: Simulation, k: 'q' | 'e' | 'r', hold?: () => void) {
  const s = sim.state;
  sim.step(DT, { ...idle, q: k === 'q', beam: k === 'e', sphere: k === 'r', beamHeld: k === 'e' });
  for (let i = 0; i < 300 && (s.cast || s.hx.act); i++) {
    sim.step(DT, { ...idle, beamHeld: k === 'e' && i < 20 });
    hold?.();
  }
  for (let j = 0; j < 240; j++) {
    sim.step(DT, idle);
    hold?.();
  }
}
const forms = (h: HeroId) => (h === 'kai' ? 4 : FAM_FORMS[h]);

describe('P02 D: Mastery across every ordinary hero state and every fusion', () => {
  it("all 16 ordinary states: every Q / E / R cast registers its own payload exactly once as its slot's chain step (Kai's Silver Echo is the documented exclusion)", () => {
    const bad: string[] = [];
    let states = 0;
    for (const hero of HEROES)
      for (let f = 0; f < forms(hero); f++) {
        states++;
        for (const k of ['q', 'e', 'r'] as const) {
          const { sim, s } = arena(hero, f);
          cast(sim, k, () => {
            s.player.drive = 100;
          });
          const m = s.mastery!,
            counted = m.castOf[k] !== undefined && m.counted[k] === m.castOf[k];
          /* the one designed exclusion: Kai's Stillfire Q summons the Silver Echo, an autonomous fighter whose blows are slotless like a companion's (its card says so) */
          if (hero === 'kai' && f === 3 && k === 'q') {
            if (m.castOf.q === undefined || counted) bad.push('kai f3 q: the echo must be cast but never count');
          } else if (!counted) bad.push(`${hero} f${f} ${k}`);
          if (s.player.form !== f) bad.push(`${hero} f${f} left its form`);
        }
      }
    expect(states).toBe(16);
    expect(bad).toEqual([]);
  }, 180_000);

  for (const hero of HEROES)
    it(`${hero}: Overdrive fusion mid-chain keeps one chain, counts each cast once, gives the merged companion no chain steps, and reform leaves no stale cast`, () => {
      const { sim, s } = arena(hero, 1, true),
        m = s.mastery!;
      cast(sim, 'q', () => {
        s.player.drive = 100;
      });
      expect(m.counted.q).toBe(m.castOf.q);
      s.player.odMeter = 100;
      sim.step(DT, { ...idle, od: true } as never);
      sim.step(DT, idle);
      expect(s.player.odT).toBeGreaterThan(0);
      expect(['merge', 'gone']).toContain(s.fam?.mode);
      const famBefore = { ...m.counted };
      cast(sim, 'e', () => {
        s.player.drive = 100;
      });
      expect(m.counted.e).toBe(m.castOf.e); // the fused hero's cast counted once
      expect(m.chain.step).toBeLessThanOrEqual(3);
      expect(m.counted.q).toBe(famBefore.q); // nothing the merged companion did re-counted an earlier slot
      for (let i = 0; i < 60 * 20 && s.player.odT > 0; i++) {
        sim.step(DT, idle);
        s.player.drive = 100;
      }
      for (let i = 0; i < 120; i++) sim.step(DT, idle);
      expect(s.player.odT).toBeLessThanOrEqual(0);
      expect(s.cast).toBeFalsy();
      expect(s.hx.act).toBeFalsy();
      expect(s.fam && ['merge', 'gone'].includes(s.fam.mode)).toBe(false);
      cast(sim, 'r', () => {
        s.player.drive = 100;
      });
      expect(m.counted.r).toBe(m.castOf.r); // after reform the next cast still feeds a chain normally
    }, 60_000);
});
