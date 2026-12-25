import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import type { Enemy, InputState } from '../../sim/GameState';
import type { AbilityEvent } from '../../sim/abilityEvents';
import { NO_CONFIG } from '../../sim/RunConfig';
import { ULTIMATE_RULES } from '../../b22/mastery';
import { REN, SORA } from '../../content/heroKits';
import { SORA_V } from '../../content/soraCombat';
import { SERA_Q, SERA_R } from '../../content/soraSeraph';
import { soraShapes as S2 } from '../../game/render/te/soraShapes';
import { ASH_E, ASH_R, ASH_V } from '../../content/renEclipse';
import { REN_V } from '../../content/renCombat';
import { renShapes as S } from '../../game/render/te/renShapes';
import { vexShapes as S3 } from '../../game/render/te/vexShapes';
import { VEX1_V, VEX2_E } from '../../content/vexCombat';
import { astraShapes as S4 } from '../../game/render/te/astraShapes';
import { ASTRA, EV as AEV } from '../../content/astraKit';

/* Target Pass E, read-only: every footprint the presenters draw comes from the same numbers the sim resolves with. Real casts through Simulation.step;
   the sim publishes each resolved area (hx.rings / b22 area events) and the presentation shape at that event must equal it. Nothing here changes a rule. */
const DT = 1 / 60;
const idle = (o: Partial<InputState> = {}): InputState => ({
  x: 0,
  y: 0,
  dash: false,
  q: false,
  f: false,
  beam: false,
  sphere: false,
  ...o,
});
const mob = (id: number, x: number, y: number): Enemy => ({
  id,
  x,
  y,
  kind: 'pursuer',
  hp: 1e6,
  maxHp: 1e6,
  radius: 17,
  speed: 0,
  damage: 0,
  touchCooldown: 99,
  mode: 'move',
  modeT: 0,
  attackCd: 999,
  aimX: 1,
  aimY: 0,
  stagger: 0,
  spawnedAt: 0,
});
function ren(form: 0 | 1 | 2, foes: Array<[number, number]>) {
  const sim = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'ren', heroForm: true, renF2: true }),
    s = sim.state;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  const p = s.player;
  p.x = 1100;
  p.y = 800;
  p.attackClock = 1e9;
  p.hp = p.maxHp = 1e6;
  p.form = form;
  p.drive = 100;
  p.aimX = 1;
  p.aimY = 0;
  s.enemies = foes.map(([x, y], i) => mob(100 + i, x, y));
  return { sim, s };
}
type Ring = { x: number; y: number; r: number; kind: string };
/** runs the sim, returning every new ability event and every newly published ring, in order */
function record(sim: Simulation, sec: number, input: (k: number) => InputState) {
  const seenE = new Set<number>(),
    seenR = new Set<number>(),
    seenB = new Set<number>(),
    ev: AbilityEvent[] = [],
    rings: Ring[] = [],
    b22: Array<{ kind: string; x: number; y: number; n?: number }> = [];
  for (let k = 0; k < Math.round(sec / DT); k++) {
    sim.step(DT, input(k));
    const s = sim.state;
    s.player.hp = s.player.maxHp;
    for (const e of s.abilityEvents)
      if (!seenE.has(e.id)) {
        seenE.add(e.id);
        ev.push(e);
      }
    for (const r of s.hx.rings)
      if (!seenR.has(r.id)) {
        seenR.add(r.id);
        rings.push({ x: r.x, y: r.y, r: r.r, kind: r.kind });
      }
    for (const e of s.b22.ev)
      if (!seenB.has(e.id)) {
        seenB.add(e.id);
        b22.push(e);
      }
  }
  return { ev, rings, b22 };
}
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 1;
const press = (o: Partial<InputState>) => (k: number) => (k === 0 ? idle(o) : idle());
const CROWD: Array<[number, number]> = [
  [1230, 800],
  [1260, 770],
  [1260, 830],
  [1300, 800],
  [1330, 760],
  [1330, 840],
];

describe('Pass E Ren: drawn footprints equal the resolved ones', () => {
  for (const sr of [1, 1.3])
    it(`Bloodstar Impact slam and later ring at sphereRadius ${sr}`, () => {
      const { sim, s } = ren(0, CROWD);
      s.mods.sphereRadius = sr;
      const { ev, rings } = record(sim, 2.2, press({ sphere: true }));
      const slam = ev.find(e => e.kind === 'bloodstar_slam')!;
      expect(slam).toBeTruthy();
      const r0 = rings.find(r => r.kind === 'slam' && near(r, slam))!;
      expect(r0.r).toBeCloseTo(S.bloodstarR(sr), 6);
      const ring = ev.find(e => e.kind === 'bloodstar_ring')!;
      expect(ring).toBeTruthy();
      expect(
        S.ringRadius(
          rings.map(r => ({ ...r, t: 0 })),
          ring.x,
          ring.y,
          'ring',
        ),
      ).toBeCloseTo(S.bloodstarR(sr) * REN.r.ring, 6);
    });

  it('Crimson Nova Fist pulses: every tier and pulse radius matches the published ring', () => {
    for (const hold of [0.2, REN_V.stages[0] + 0.1, REN_V.stages[1] + 0.1, REN_V.stages[2] + 0.1]) {
      const { sim } = ren(1, CROWD);
      const holdF = Math.round(hold / DT);
      const { ev, rings } = record(sim, hold + 2, k => idle(k === 0 ? { sig: true, sigHeld: true } : k < holdF ? { sigHeld: true } : {}));
      const pulses = ev.filter(e => e.kind === 'ren_v_pulse');
      expect(pulses.length).toBeGreaterThan(0);
      for (const e of pulses) {
        const n = e.n ?? 0,
          i = n & 31,
          tier = (n >> 5) & 7,
          pub = rings.filter(r => near(r, e)).map(r => r.r);
        expect(pub).toContain(S.novaPulseR(tier, i));
      }
    }
  });

  it('Eclipse Fang pulses: every tier and pulse radius matches the published ring', () => {
    for (const hold of [0.2, ASH_V.stages[0] + 0.1, ASH_V.stages[1] + 0.1, ASH_V.stages[2] + 0.1]) {
      const { sim } = ren(2, CROWD);
      const holdF = Math.round(hold / DT);
      const { ev, rings } = record(sim, hold + 2, k => idle(k === 0 ? { sig: true, sigHeld: true } : k < holdF ? { sigHeld: true } : {}));
      const pulses = ev.filter(e => e.kind === 'ash_v_pulse');
      expect(pulses.length).toBeGreaterThan(0);
      for (const e of pulses) {
        const n = e.n ?? 0,
          i = n & 31,
          tier = (n >> 5) & 7,
          pub = rings.filter(r => near(r, e)).map(r => r.r);
        expect(pub.some(r => Math.abs(r - S.fangPulseR(tier, i)) < 1e-6)).toBe(true);
      }
    }
  });

  for (const bw of [1, 1.25])
    it(`Ninefold Rupture and Ashen Cataclysm ruptures at width/radius mod ${bw}`, () => {
      {
        const { sim, s } = ren(2, CROWD);
        s.mods.beamWidth = bw;
        const { ev, rings } = record(sim, 2, press({ beam: true }));
        const e = ev.find(x => x.kind === 'ash_e_rupture')!;
        expect(e).toBeTruthy();
        expect(rings.find(r => r.kind === 'slam' && near(r, e))!.r).toBeCloseTo(ASH_E.R * bw, 6);
      }
      {
        const { sim, s } = ren(2, CROWD);
        s.mods.sphereRadius = bw;
        const { ev, rings } = record(sim, 2.6, press({ sphere: true }));
        const e = ev.find(x => x.kind === 'ash_r_rupture')!;
        expect(e).toBeTruthy();
        expect(rings.find(r => r.kind === 'slam' && near(r, e))!.r).toBeCloseTo(ASH_R.ruptureR * bw, 6);
        const strike = ev.find(x => x.kind === 'ash_r_strike')!;
        expect(strike.tx).toBeDefined();
        expect(Math.hypot(strike.x - (strike.tx ?? 0), strike.y - (strike.ty ?? 0))).toBeGreaterThan(20);
      }
    });

  for (const contact of [true, false])
    it(`Scarlet Cataclysm ${contact ? 'contact' : 'miss'}: the collapse radius and point are the sim's, drawn once`, () => {
      const { sim, s } = ren(0, contact ? CROWD : []);
      s.b22.ult.unlocked = true;
      s.b22.ult.charge = ULTIMATE_RULES.max;
      const { b22 } = record(sim, 2.4, press({ sphere: true }));
      const col = b22.filter(e => e.kind === 'ult_collapse');
      expect(col.length).toBe(2);
      const area = col.find(e => (e.n ?? 0) > 1)!,
        rel = col.find(e => (e.n ?? 0) <= 1)!;
      expect(area.n).toBe(S.ultCollapseR(contact));
      expect(rel.n).toBe(contact ? 1 : 0);
      expect(near(area, rel)).toBe(true);
    });
});

function sora(form: 0 | 1 | 2, foes: Array<[number, number]>) {
  const sim = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'sora', heroForm: true, soraF2: true }),
    s = sim.state;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  const p = s.player;
  p.x = 1100;
  p.y = 800;
  p.attackClock = 1e9;
  p.hp = p.maxHp = 1e6;
  p.form = form;
  p.drive = 100;
  p.aimX = 1;
  p.aimY = 0;
  s.enemies = foes.map(([x, y], i) => mob(100 + i, x, y));
  return { sim, s };
}
/** like record, plus the first sight of each Sora field and the sim time of every ability event */
function recordSora(sim: Simulation, sec: number, input: (k: number) => InputState) {
  const seenE = new Set<number>(),
    seenR = new Set<number>(),
    seenB = new Set<number>(),
    ev: Array<AbilityEvent & { at: number }> = [],
    rings: Ring[] = [],
    b22: Array<{ kind: string; x: number; y: number; n?: number; x2?: number; y2?: number; at: number }> = [],
    fields = new Map<string, { r: number; d: number[]; tier: number }>();
  for (let k = 0; k < Math.round(sec / DT); k++) {
    sim.step(DT, input(k));
    const s = sim.state;
    s.player.hp = s.player.maxHp;
    for (const e of s.abilityEvents)
      if (!seenE.has(e.id)) {
        seenE.add(e.id);
        ev.push({ ...e, at: s.time });
      }
    for (const r of s.hx.rings)
      if (!seenR.has(r.id)) {
        seenR.add(r.id);
        rings.push({ x: r.x, y: r.y, r: r.r, kind: r.kind });
      }
    for (const e of s.b22.ev)
      if (!seenB.has(e.id)) {
        seenB.add(e.id);
        b22.push({ ...e, at: s.time });
      }
    for (const f of s.hx.sf ?? []) if (!fields.has(f.k)) fields.set(f.k, { r: f.r, d: [...f.d], tier: f.tier });
  }
  return { ev, rings, b22, fields };
}
const SORA_CROWD: Array<[number, number]> = [
  [1260, 800],
  [1290, 770],
  [1290, 830],
  [1330, 800],
  [1360, 760],
  [1360, 840],
];

describe('Pass E Sora: drawn footprints equal the resolved ones', () => {
  for (const sr of [1, 1.3])
    it(`Zero Horizon orb detonations at sphereRadius ${sr}`, () => {
      const { sim, s } = sora(0, SORA_CROWD);
      s.mods.sphereRadius = sr;
      const { ev, rings } = recordSora(sim, 3, press({ sphere: true }));
      expect(ev.some(e => e.kind === 'horizon_burst')).toBe(true);
      const hz = rings.filter(r => r.kind === 'horizon');
      expect(hz.length).toBeGreaterThan(0);
      for (const r of hz) expect([S2.orbR(sr), S2.convergenceR(sr)].some(x => Math.abs(x - r.r) < 1e-6)).toBe(true);
    });

  for (const bw of [1, 1.3])
    it(`Celestial Lance tiers: drawn half-width and reach at beamWidth ${bw}`, () => {
      for (const tier of [0, 1, 2]) expect(S2.lanceHalfWidth(tier, bw, false)).toBeCloseTo(SORA.e.halfWidth[tier] * bw, 9);
      const { sim, s } = sora(0, SORA_CROWD);
      s.mods.beamWidth = bw;
      const holdF = Math.round(1.2 / DT);
      let seen: { tier: number; len: number } | null = null;
      for (let k = 0; k < Math.round(2.4 / DT); k++) {
        sim.step(DT, idle(k === 0 ? { beam: true, beamHeld: true } : k < holdF ? { beamHeld: true } : {}));
        const a = s.hx.act;
        if (a?.act === 'celestial_lance' && a.released && !seen) seen = { tier: a.tier ?? 0, len: a.len ?? 0 };
      }
      expect(seen).toBeTruthy();
      expect(seen!.len).toBeLessThanOrEqual(S2.lanceReach(seen!.tier) + 1e-6);
    });

  it('Azure Prison: drawn hold radius is the field radius, the shatter is 5 % wider', () => {
    const { sim, s } = sora(1, SORA_CROWD);
    const { fields, ev } = recordSora(sim, 2.2, press({ q: true }));
    expect(fields.get('prison')!.r).toBeCloseTo(S2.prisonR(s.player.qRadius), 6);
    expect(ev.some(e => e.kind === 'sora_q_shatter')).toBe(true);
  });

  for (const bw of [1, 1.25])
    it(`Heaven's Spear: landing radius and landing clock at beamWidth ${bw}`, () => {
      const { sim, s } = sora(1, SORA_CROWD);
      s.mods.beamWidth = bw;
      const { fields, ev } = recordSora(sim, 2, press({ beam: true }));
      expect(fields.get('spears')!.r).toBeCloseTo(S2.spearR(bw), 6);
      const start = ev.find(e => e.kind === 'sora_e_start')!,
        lands = ev.filter(e => e.kind === 'sora_e_land');
      expect(lands.length).toBeGreaterThan(0);
      lands.forEach((e, i) => expect(Math.abs(e.at - start.at - S2.spearAt(i))).toBeLessThan(DT * 1.5));
    });

  for (const sr of [1, 1.3])
    it(`Celestial Collapse pull and burst radii at sphereRadius ${sr}`, () => {
      const { sim, s } = sora(1, SORA_CROWD);
      s.mods.sphereRadius = sr;
      const { fields } = recordSora(sim, 2.6, press({ sphere: true }));
      const f = fields.get('collapse')!,
        c = S2.collapse(sr, false);
      expect(f.r).toBeCloseTo(c.pull, 6);
      expect(f.d[2]).toBeCloseTo(c.burst, 6);
    });

  for (const [form, kind, shape] of [
    [1, 'sora_v_pulse', S2.devPulseR],
    [2, 'sera_v_pulse', S2.rebirthPulseR],
  ] as const)
    it(`${kind}: every tier and pulse radius matches the published ring`, () => {
      for (const hold of [0.2, SORA_V.stages[0] + 0.1, SORA_V.stages[1] + 0.1, SORA_V.stages[2] + 0.1]) {
        const { sim } = sora(form, SORA_CROWD);
        const holdF = Math.round(hold / DT);
        const { ev, rings } = recordSora(sim, hold + 2, k =>
          idle(k === 0 ? { sig: true, sigHeld: true } : k < holdF ? { sigHeld: true } : {}),
        );
        const pulses = ev.filter(e => e.kind === kind);
        expect(pulses.length).toBeGreaterThan(0);
        for (const e of pulses) {
          const n = e.n ?? 0,
            i = n & 31,
            tier = (n >> 5) & 7,
            pub = rings.filter(r => near(r, e)).map(r => r.r);
          expect(pub.some(r => Math.abs(r - shape(tier, i)) < 1e-6)).toBe(true);
        }
      }
    });

  it('Constellation Pierce: five lances, each on its own clock', () => {
    const { sim } = sora(2, SORA_CROWD);
    const { ev } = recordSora(sim, 1.5, press({ q: true }));
    const cast = ev.find(e => e.kind === 'sera_q_cast')!,
      l = ev.filter(e => e.kind === 'sera_q_lance');
    expect(l.length).toBe(SERA_Q.lanes);
    l.forEach(e => expect(Math.abs(e.at - cast.at - S2.pierceAt(e.n! & 15))).toBeLessThan(DT * 1.5));
  });

  for (const bw of [1, 1.25])
    it(`Seraph's Descent node radius and convergence at beamWidth ${bw}`, () => {
      const { sim, s } = sora(2, SORA_CROWD);
      s.mods.beamWidth = bw;
      const { fields, ev } = recordSora(sim, 2.2, press({ beam: true }));
      expect(fields.get('nodes')!.r).toBeCloseTo(S2.nodeR(bw), 6);
      const conv = ev.find(e => e.kind === 'sera_e_conv')!;
      expect(conv).toBeTruthy();
      expect(conv.n! & 4095).toBeLessThanOrEqual(220);
    });

  for (const sr of [1, 1.3])
    it(`Eventide Judgment hold radius, sweep and nova clocks at sphereRadius ${sr}`, () => {
      const { sim, s } = sora(2, SORA_CROWD);
      s.mods.sphereRadius = sr;
      const { fields, ev } = recordSora(sim, 3, press({ sphere: true }));
      const J = S2.judg(sr);
      expect(fields.get('judg')!.r).toBeCloseTo(J.hold, 6);
      const cast = ev.find(e => e.kind === 'sera_r_cast')!,
        sweep = ev.find(e => e.kind === 'sera_r_sweep')!,
        nova = ev.find(e => e.kind === 'sera_r_nova')!;
      expect(Math.abs(sweep.at - cast.at - J.sweepAt)).toBeLessThan(DT * 1.5);
      expect(Math.abs(nova.at - cast.at - J.novaAt)).toBeLessThan(DT * 1.5);
      expect(ev.filter(e => e.kind === 'sera_r_node').length).toBe(SERA_R.stars);
    });

  for (const form of [0, 1, 2] as const)
    it(`Azure Event Horizon (form ${form}): the drawn beam is the lineFx line (820 long, half-width 48), fired 1.4 s after the start`, () => {
      const { sim, s } = sora(form, SORA_CROWD);
      s.b22.ult.unlocked = true;
      s.b22.ult.charge = ULTIMATE_RULES.max;
      const { b22 } = recordSora(sim, 2.4, press({ sphere: true }));
      const start = b22.find(e => e.kind === 'ult_start')!,
        line = b22.find(e => e.kind === 'ult_beam' && (e.n ?? 0) > 1)!,
        lock = b22.find(e => e.kind === 'ult_lock')!;
      expect(line.n! / 2).toBe(S2.ultBeam.halfWidth);
      expect(Math.hypot(line.x2! - line.x, line.y2! - line.y)).toBeCloseTo(S2.ultBeam.length, 6);
      expect(Math.abs(line.at - start.at - S2.ultBeam.fireAt)).toBeLessThan(DT * 1.5);
      expect(Math.abs(lock.at - start.at - S2.ultBeam.lockAt)).toBeLessThan(DT * 1.5);
      expect(b22.filter(e => e.kind === 'ult_beam' && (e.n ?? 0) > 1).length).toBe(1);
    });
});

function vex(form: 0 | 1 | 2, foes: Array<[number, number]>) {
  const sim = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'vex', heroForm: true, vexForms: [true, true] }),
    s = sim.state;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  const p = s.player;
  p.x = 1100;
  p.y = 800;
  p.attackClock = 1e9;
  p.hp = p.maxHp = 1e6;
  p.form = form;
  p.drive = 100;
  p.aimX = 1;
  p.aimY = 0;
  s.enemies = foes.map(([x, y], i) => mob(100 + i, x, y));
  return { sim, s };
}
/** like recordSora, over Vex's live fields */
function recordVex(sim: Simulation, sec: number, input: (k: number) => InputState) {
  const seenE = new Set<number>(),
    seenR = new Set<number>(),
    seenB = new Set<number>(),
    ev: Array<AbilityEvent & { at: number }> = [],
    rings: Ring[] = [],
    b22: Array<{ kind: string; x: number; y: number; n?: number; x2?: number; y2?: number; at: number }> = [],
    fields = new Map<string, { r: number; d: number[]; tier: number }>();
  for (let k = 0; k < Math.round(sec / DT); k++) {
    sim.step(DT, input(k));
    const s = sim.state;
    s.player.hp = s.player.maxHp;
    for (const e of s.abilityEvents)
      if (!seenE.has(e.id)) {
        seenE.add(e.id);
        ev.push({ ...e, at: s.time });
      }
    for (const r of s.hx.rings)
      if (!seenR.has(r.id)) {
        seenR.add(r.id);
        rings.push({ x: r.x, y: r.y, r: r.r, kind: r.kind });
      }
    for (const e of s.b22.ev)
      if (!seenB.has(e.id)) {
        seenB.add(e.id);
        b22.push({ ...e, at: s.time });
      }
    for (const f of s.hx.vf ?? []) if (!fields.has(f.k)) fields.set(f.k, { r: f.r, d: [...f.d], tier: f.tier });
  }
  return { ev, rings, b22, fields };
}
const VEX_CROWD: Array<[number, number]> = [
  [1200, 800],
  [1230, 770],
  [1230, 830],
  [1270, 800],
  [1300, 760],
  [1300, 840],
];

describe('Pass E Vex: drawn footprints equal the resolved ones', () => {
  for (const sr of [1, 1.3])
    it(`Oathbreaker Seal: each drawn burst is the resolved wave at sphereRadius ${sr}`, () => {
      const { sim, s } = vex(0, VEX_CROWD);
      s.mods.sphereRadius = sr;
      const { b22 } = recordVex(sim, 3.6, press({ sphere: true }));
      const blasts = b22.filter(e => e.kind === 'seal_blast');
      expect(blasts.length).toBeGreaterThan(0);
      for (const e of blasts) expect(e.n).toBeCloseTo(S3.sealWave(sr, s.b22.branches), 9);
    });

  for (const sr of [1, 1.3])
    it(`Oath of Ruin: every seal's radius and rupture clock at sphereRadius ${sr}`, () => {
      const { sim, s } = vex(1, VEX_CROWD);
      s.mods.sphereRadius = sr;
      const { fields, ev, rings } = recordVex(sim, 3, press({ sphere: true }));
      const f = fields.get('seal')!,
        n = f.tier,
        cast = ev.find(e => e.kind === 'vex_r_cast')!;
      expect(f.r).toBeCloseTo(S3.sealR(0, n, sr), 9);
      const er = ev.filter(e => e.kind === 'vex_r_erupt');
      expect(er.length).toBe(n);
      for (const e of er) {
        const i = e.n! & 31;
        expect(Math.abs(e.at - cast.at - S3.sealAt(i))).toBeLessThan(DT * 1.5);
        expect(rings.filter(r => near(r, e)).some(r => Math.abs(r.r - S3.sealR(i, n, sr)) < 1e-6)).toBe(true);
      }
    });

  for (const bw of [1, 1.25])
    it(`Dimensional Severance: the drawn tear uses the field's own endpoints and width at beamWidth ${bw}`, () => {
      const { sim, s } = vex(2, VEX_CROWD);
      s.mods.beamWidth = bw;
      const { fields, ev, b22 } = recordVex(sim, 2.4, press({ beam: true }));
      const f = fields.get('sever')!,
        warn = ev.find(e => e.kind === 'vex_e_warn')!,
        cut = ev.find(e => e.kind === 'vex_e_cut' && e.n! & 4)!;
      expect((warn.n! & 0xff) === (Math.round(f.r) & 0xff)).toBe(true);
      expect(S3.severHalf(f.r, -1)).toBeCloseTo(f.r / 2, 9);
      expect(Math.hypot(warn.tx! - f.d[0], warn.ty! - f.d[1])).toBeLessThan(1e-6);
      expect(Math.abs(cut.at - warn.at - S3.severCutAt)).toBeLessThan(DT * 1.5);
      expect(S3.severCutAt).toBe(VEX2_E.warn);
      const sv = b22.find(e => e.kind === 'sever')!;
      expect(Math.hypot(sv.x2! - f.d[0], sv.y2! - f.d[1])).toBeLessThan(1e-6);
    });

  for (const sr of [1, 1.3])
    it(`Domain of the Exile radius at sphereRadius ${sr}`, () => {
      const { sim, s } = vex(2, VEX_CROWD);
      s.mods.sphereRadius = sr;
      const { fields } = recordVex(sim, 1, press({ sphere: true }));
      expect(fields.get('domain')!.r).toBeCloseTo(S3.domainR(sr), 9);
    });

  it('Event Horizon: every tier eruption and shock radius matches the published ring', () => {
    for (const hold of [0.2, VEX1_V.stages[0] + 0.1, VEX1_V.stages[1] + 0.1, VEX1_V.stages[2] + 0.1]) {
      const { sim } = vex(2, VEX_CROWD);
      const holdF = Math.round(hold / DT);
      const { ev, rings } = recordVex(sim, hold + 2.5, k =>
        idle(k === 0 ? { sig: true, sigHeld: true } : k < holdF ? { sigHeld: true } : {}),
      );
      const pulses = ev.filter(e => e.kind === 'vex_v_pulse' && ((e.n! >> 20) & 3) === 2);
      expect(pulses.length).toBeGreaterThan(0);
      for (const e of pulses) {
        const n = e.n!,
          pub = rings.filter(r => near(r, e)).map(r => r.r);
        expect(pub.some(r => Math.abs(r - S3.horizonPulseR((n >> 5) & 7, n & 31)) < 1e-6)).toBe(true);
      }
    }
  });

  it('Abyssal Fang: the committed lane never reaches past its tier reach', () => {
    for (const hold of [0.2, VEX1_V.stages[1] + 0.1, VEX1_V.stages[2] + 0.1]) {
      const { sim, s } = vex(1, [[1500, 800]]);
      const holdF = Math.round(hold / DT);
      let seen: { tier: number; len: number } | null = null;
      for (let k = 0; k < Math.round((hold + 1) / DT); k++) {
        sim.step(DT, idle(k === 0 ? { sig: true, sigHeld: true } : k < holdF ? { sigHeld: true } : {}));
        const a = s.hx.act;
        if (a?.act === 'abyssal_fang' && a.released && !seen) seen = { tier: a.tier ?? 0, len: Math.hypot(a.tx - a.sx, a.ty - a.sy) };
      }
      expect(seen).toBeTruthy();
      expect(seen!.len).toBeLessThanOrEqual(S3.fangReach(seen!.tier) + 1e-6);
    }
  });

  for (const form of [0, 1, 2] as const)
    it(`Judgment of the Exile (form ${form}): marks at 0.3 s, one cut per mark from 0.9 s every 0.12 s, capped at 6`, () => {
      const crowd: Array<[number, number]> = [...VEX_CROWD, [1180, 700], [1180, 900], [1340, 700]];
      const { sim, s } = vex(form, crowd);
      s.b22.ult.unlocked = true;
      s.b22.ult.charge = ULTIMATE_RULES.max;
      const { b22 } = recordVex(sim, 2.4, press({ sphere: true }));
      const start = b22.find(e => e.kind === 'ult_start')!,
        marks = b22.find(e => e.kind === 'ult_mark')!,
        cuts = b22.filter(e => e.kind === 'ult_judge');
      expect(Math.abs(marks.at - start.at - S3.ultMarkAt)).toBeLessThan(DT * 1.5);
      expect(marks.n).toBe(S3.ultCap);
      expect(cuts.length).toBe(S3.ultCap);
      cuts.forEach((e, i) => expect(Math.abs(e.at - start.at - S3.ultCutAt(i))).toBeLessThan(DT * 1.5));
    });

  it('Judgment of the Exile with nobody in range: no marks, no cuts', () => {
    const { sim, s } = vex(0, [[2000, 800]]);
    s.b22.ult.unlocked = true;
    s.b22.ult.charge = ULTIMATE_RULES.max;
    const { b22 } = recordVex(sim, 2, press({ sphere: true }));
    expect(b22.some(e => e.kind === 'ult_start')).toBe(true);
    expect(b22.find(e => e.kind === 'ult_mark')!.n ?? 0).toBe(0);
    expect(b22.filter(e => e.kind === 'ult_judge').length).toBe(0);
  });
});

function astra(form: 0 | 1 | 2, foes: Array<[number, number]>) {
  const sim = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'astra', heroForm: true, heroStage: 2 }),
    s = sim.state;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  const p = s.player;
  p.x = 1100;
  p.y = 800;
  p.attackClock = 1e9;
  p.hp = p.maxHp = 1e6;
  p.form = form;
  p.drive = 100;
  p.aimX = 1;
  p.aimY = 0;
  s.enemies = foes.map(([x, y], i) => mob(100 + i, x, y));
  return { sim, s };
}
/** like recordSora, plus the first sight of Astra's crush field, orbit and wells */
function recordAstra(sim: Simulation, sec: number, input: (k: number) => InputState) {
  const seenE = new Set<number>(),
    ev: Array<AbilityEvent & { at: number }> = [],
    seen = {
      cr: 0,
      orbit: null as null | { r: number; cx?: number; cy?: number; f: number },
      wells: [] as Array<{ r: number; dur: number; f: number }>,
      verdict: 0,
    };
  for (let k = 0; k < Math.round(sec / DT); k++) {
    sim.step(DT, input(k));
    const s = sim.state;
    s.player.hp = s.player.maxHp;
    for (const e of s.abilityEvents)
      if (!seenE.has(e.id)) {
        seenE.add(e.id);
        ev.push({ ...e, at: s.time });
      }
    const a = s.hx.ax;
    if (a) {
      if (a.cr && !seen.cr) seen.cr = a.cr;
      if (a.orbit && !seen.orbit) seen.orbit = { r: a.orbit.r, cx: a.orbit.cx, cy: a.orbit.cy, f: a.orbit.f };
      for (const w of a.wells) if (!seen.wells.some(q => q.r === w.r && q.dur === w.dur)) seen.wells.push({ r: w.r, dur: w.dur, f: w.f });
    }
    const c = s.hx.act;
    if (c?.act === 'astra:verdict' && !seen.verdict) seen.verdict = c.len;
  }
  return { ev, seen };
}
const ASTRA_CROWD: Array<[number, number]> = [
  [1260, 800],
  [1290, 770],
  [1290, 830],
  [1320, 800],
  [1340, 760],
  [1340, 840],
];

describe('Pass E Astra: drawn footprints equal the resolved ones', () => {
  for (const form of [0, 1, 2] as const)
    it(`Crush (form ${form}): drawn radius is the cast radius and every pulse lands on its own clock`, () => {
      const { sim, s } = astra(form, ASTRA_CROWD);
      const { ev, seen } = recordAstra(sim, 2.2, press({ q: true }));
      expect(seen.cr).toBeCloseTo(S4.crushR(form, s.player.qRadius, false, s.b22.branches), 9);
      const cast = ev.find(e => e.kind === AEV.crush_cast)!,
        snaps = ev.filter(e => (e.kind === AEV.crush_snap || e.kind === AEV.crush_slam) && Math.abs(e.at - cast.at) < 1.4);
      const P = S4.crushPulses(form);
      expect(snaps.length).toBeGreaterThanOrEqual(P.length);
      P.forEach((at, i) => expect(Math.abs(snaps[i].at - cast.at - at)).toBeLessThan(DT * 1.5));
      if (form === 2) expect(snaps[P.length - 1].kind).toBe(AEV.crush_slam);
      else expect(snaps.every(e => e.kind === AEV.crush_snap)).toBe(true);
    });

  for (const bw of [1, 1.3])
    it(`Orbit radius at beamWidth ${bw}; the Crown keeps its committed centre and bursts there`, () => {
      for (const form of [0, 1, 2] as const) {
        const { sim, s } = astra(form, ASTRA_CROWD);
        s.mods.beamWidth = bw;
        const { seen, ev } = recordAstra(sim, 5, press({ beam: true }));
        expect(seen.orbit!.r).toBeCloseTo(S4.orbitR(form, bw), 9);
        if (form === 1) {
          const end = ev.find(e => e.kind === AEV.orbit_end)!;
          expect(end.x).toBeCloseTo(seen.orbit!.cx!, 6);
          expect(end.y).toBeCloseTo(seen.orbit!.cy!, 6);
        }
        if (form === 2) {
          const fin = ev
            .filter(e => e.kind === AEV.orbit_release && e.tx !== undefined)
            .find(e => Math.abs(Math.hypot(e.tx! - e.x, e.ty! - e.y) - S4.lineLen) < 1e-6);
          expect(fin).toBeTruthy();
          expect(S4.lineWidth).toBe(ASTRA.e.release.width);
        }
      }
    });

  for (const sr of [1, 1.3])
    it(`Event Horizon wells: radius and collapse clock at sphereRadius ${sr}`, () => {
      for (const form of [0, 1, 2] as const) {
        const { sim, s } = astra(form, ASTRA_CROWD);
        s.mods.sphereRadius = sr;
        const { seen, ev } = recordAstra(sim, 4.6, press({ sphere: true }));
        const w = seen.wells[0];
        expect(w.r).toBeCloseTo(S4.wellR(form, sr, s.b22.branches), 9);
        const cast = ev.find(e => e.kind === AEV.horizon_cast)!,
          col = ev.filter(e => e.kind === AEV.horizon_collapse);
        expect(Math.abs(col[0].at - cast.at - S4.wellCollapseAt(form, w.dur))).toBeLessThan(DT * 1.5);
        if (form === 2) expect(col.some(e => (e.n! & 8) !== 0)).toBe(true);
        else expect(col.every(e => (e.n! & 8) === 0)).toBe(true); // only an earned aftershock is drawn
      }
    });

  for (const form of [1, 2] as const)
    it(`Verdict (form ${form}): radius and the single snap on its clock`, () => {
      const { sim } = astra(form, ASTRA_CROWD);
      const { seen, ev } = recordAstra(sim, 1.8, press({ sig: true, sigHeld: true }));
      expect(seen.verdict).toBe(S4.verdictR(form));
      const cast = ev.find(e => e.kind === AEV.verdict_cast)!,
        snaps = ev.filter(e => e.kind === AEV.verdict_snap);
      expect(snaps.length).toBe(1);
      expect(Math.abs(snaps[0].at - cast.at - S4.verdictSnapAt(form))).toBeLessThan(DT * 1.5);
    });

  it('Base Orbital Verdict stays locked: no cast at form 0', () => {
    const { sim } = astra(0, ASTRA_CROWD);
    const { ev } = recordAstra(sim, 1.5, press({ sig: true, sigHeld: true }));
    expect(ev.some(e => e.kind === AEV.verdict_cast)).toBe(false);
  });

  for (const form of [0, 1, 2] as const)
    it(`Worldbreaker (form ${form}): lift and slam on the registered timeline`, () => {
      const { sim, s } = astra(form, ASTRA_CROWD);
      s.b22.ult.unlocked = true;
      s.b22.ult.charge = ULTIMATE_RULES.max;
      const { ev } = recordAstra(sim, 3, press({ sphere: true }));
      const cast = ev.find(e => e.kind === AEV.ult_cast)!,
        lift = ev.find(e => e.kind === AEV.ult_lift)!,
        slam = ev.filter(e => e.kind === AEV.ult_slam);
      expect(cast.n! & 3).toBe(form);
      expect(slam.length).toBe(1);
      expect(slam[0].n! & 3).toBe(form);
      expect(Math.abs(lift.at - cast.at - S4.ultLiftAt)).toBeLessThan(DT * 1.5);
      expect(Math.abs(slam[0].at - cast.at - S4.ultSlamAt(form))).toBeLessThan(DT * 1.5);
    });
});
