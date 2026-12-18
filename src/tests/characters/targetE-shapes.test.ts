import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import type { AbilityEvent, Enemy, InputState } from '../../sim/GameState';
import { NO_CONFIG } from '../../sim/RunConfig';
import { ULTIMATE_RULES } from '../../b22/mastery';
import { REN } from '../../content/heroKits';
import { ASH_E, ASH_R, ASH_V } from '../../content/renEclipse';
import { REN_V } from '../../content/renCombat';
import { renShapes as S } from '../../game/render/te/renShapes';

/* Target Pass E, read-only: every footprint the presenters draw comes from the same numbers the sim resolves with. Real casts through Simulation.step;
   the sim publishes each resolved area (hx.rings / b22 area events) and the presentation shape at that event must equal it. Nothing here changes a rule. */
const DT = 1 / 60;
const idle = (o: Partial<InputState> = {}): InputState => ({ x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false, ...o });
const mob = (id: number, x: number, y: number): Enemy => ({ id, x, y, kind: 'pursuer', hp: 1e6, maxHp: 1e6, radius: 17, speed: 0, damage: 0, touchCooldown: 99, mode: 'move', modeT: 0, attackCd: 999, aimX: 1, aimY: 0, stagger: 0, spawnedAt: 0 });
function ren(form: 0 | 1 | 2, foes: Array<[number, number]>) {
  const sim = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'ren', heroForm: true, renF2: true }), s = sim.state; s.spawnTimer = 1e9; s.nextFlanker = 1e9;
  const p = s.player; p.x = 1100; p.y = 800; p.attackClock = 1e9; p.hp = p.maxHp = 1e6; p.form = form; p.drive = 100; p.aimX = 1; p.aimY = 0;
  s.enemies = foes.map(([x, y], i) => mob(100 + i, x, y)); return { sim, s };
}
type Ring = { x: number; y: number; r: number; kind: string };
/** runs the sim, returning every new ability event and every newly published ring, in order */
function record(sim: Simulation, sec: number, input: (k: number) => InputState) {
  const seenE = new Set<number>(), seenR = new Set<number>(), seenB = new Set<number>(), ev: AbilityEvent[] = [], rings: Ring[] = [], b22: Array<{ kind: string; x: number; y: number; n?: number }> = [];
  for (let k = 0; k < Math.round(sec / DT); k++) {
    sim.step(DT, input(k)); const s = sim.state; s.player.hp = s.player.maxHp;
    for (const e of s.abilityEvents) if (!seenE.has(e.id)) { seenE.add(e.id); ev.push(e); }
    for (const r of s.hx.rings) if (!seenR.has(r.id)) { seenR.add(r.id); rings.push({ x: r.x, y: r.y, r: r.r, kind: r.kind }); }
    for (const e of s.b22.ev) if (!seenB.has(e.id)) { seenB.add(e.id); b22.push(e); }
  }
  return { ev, rings, b22 };
}
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 1;
const press = (o: Partial<InputState>) => (k: number) => (k === 0 ? idle(o) : idle());
const CROWD: Array<[number, number]> = [[1230, 800], [1260, 770], [1260, 830], [1300, 800], [1330, 760], [1330, 840]];

describe('Pass E Ren: drawn footprints equal the resolved ones', () => {

  for (const sr of [1, 1.3]) it(`Bloodstar Impact slam and later ring at sphereRadius ${sr}`, () => {
    const { sim, s } = ren(0, CROWD); s.mods.sphereRadius = sr;
    const { ev, rings } = record(sim, 2.2, press({ sphere: true }));
    const slam = ev.find(e => e.kind === 'bloodstar_slam')!; expect(slam).toBeTruthy();
    const r0 = rings.find(r => r.kind === 'slam' && near(r, slam))!; expect(r0.r).toBeCloseTo(S.bloodstarR(sr), 6);
    const ring = ev.find(e => e.kind === 'bloodstar_ring')!; expect(ring).toBeTruthy();
    expect(S.ringRadius(rings.map(r => ({ ...r, t: 0 })), ring.x, ring.y, 'ring')).toBeCloseTo(S.bloodstarR(sr) * REN.r.ring, 6);
  });

  it('Crimson Nova Fist pulses: every tier and pulse radius matches the published ring', () => {
    for (const hold of [0.2, REN_V.stages[0] + 0.1, REN_V.stages[1] + 0.1, REN_V.stages[2] + 0.1]) {
      const { sim } = ren(1, CROWD); const holdF = Math.round(hold / DT);
      const { ev, rings } = record(sim, hold + 2, k => idle(k === 0 ? { sig: true, sigHeld: true } : k < holdF ? { sigHeld: true } : {}));
      const pulses = ev.filter(e => e.kind === 'ren_v_pulse'); expect(pulses.length).toBeGreaterThan(0);
      for (const e of pulses) { const n = e.n ?? 0, i = n & 31, tier = (n >> 5) & 7, pub = rings.filter(r => near(r, e)).map(r => r.r); expect(pub).toContain(S.novaPulseR(tier, i)); }
    }
  });

  it('Eclipse Fang pulses: every tier and pulse radius matches the published ring', () => {
    for (const hold of [0.2, ASH_V.stages[0] + 0.1, ASH_V.stages[1] + 0.1, ASH_V.stages[2] + 0.1]) {
      const { sim } = ren(2, CROWD); const holdF = Math.round(hold / DT);
      const { ev, rings } = record(sim, hold + 2, k => idle(k === 0 ? { sig: true, sigHeld: true } : k < holdF ? { sigHeld: true } : {}));
      const pulses = ev.filter(e => e.kind === 'ash_v_pulse'); expect(pulses.length).toBeGreaterThan(0);
      for (const e of pulses) { const n = e.n ?? 0, i = n & 31, tier = (n >> 5) & 7, pub = rings.filter(r => near(r, e)).map(r => r.r); expect(pub.some(r => Math.abs(r - S.fangPulseR(tier, i)) < 1e-6)).toBe(true); }
    }
  });

  for (const bw of [1, 1.25]) it(`Ninefold Rupture and Ashen Cataclysm ruptures at width/radius mod ${bw}`, () => {
    { const { sim, s } = ren(2, CROWD); s.mods.beamWidth = bw; const { ev, rings } = record(sim, 2, press({ beam: true }));
      const e = ev.find(x => x.kind === 'ash_e_rupture')!; expect(e).toBeTruthy(); expect(rings.find(r => r.kind === 'slam' && near(r, e))!.r).toBeCloseTo(ASH_E.R * bw, 6); }
    { const { sim, s } = ren(2, CROWD); s.mods.sphereRadius = bw; const { ev, rings } = record(sim, 2.6, press({ sphere: true }));
      const e = ev.find(x => x.kind === 'ash_r_rupture')!; expect(e).toBeTruthy(); expect(rings.find(r => r.kind === 'slam' && near(r, e))!.r).toBeCloseTo(ASH_R.ruptureR * bw, 6);
      const strike = ev.find(x => x.kind === 'ash_r_strike')!; expect(strike.tx).toBeDefined(); expect(Math.hypot(strike.x - (strike.tx ?? 0), strike.y - (strike.ty ?? 0))).toBeGreaterThan(20); }
  });

  for (const contact of [true, false]) it(`Scarlet Cataclysm ${contact ? 'contact' : 'miss'}: the collapse radius and point are the sim's, drawn once`, () => {
    const { sim, s } = ren(0, contact ? CROWD : []); s.b22.ult.unlocked = true; s.b22.ult.charge = ULTIMATE_RULES.max;
    const { b22 } = record(sim, 2.4, press({ sphere: true }));
    const col = b22.filter(e => e.kind === 'ult_collapse'); expect(col.length).toBe(2);
    const area = col.find(e => (e.n ?? 0) > 1)!, rel = col.find(e => (e.n ?? 0) <= 1)!;
    expect(area.n).toBe(S.ultCollapseR(contact)); expect(rel.n).toBe(contact ? 1 : 0); expect(near(area, rel)).toBe(true);
  });
});
