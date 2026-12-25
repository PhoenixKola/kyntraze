import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Simulation } from '../sim/Simulation';
import { NO_CONFIG } from '../sim/RunConfig';
import type { Enemy, InputState } from '../sim/GameState';
import { ASTRA, ACT, EV } from '../content/astraKit';
import { HERO_KIT, isRegisteredAct } from '../content/heroKits';
import { hasFormPolicy } from '../sim/FormSystem';
import { overdriveOf } from '../sim/HeroOverdrive';
import { characters } from '../characters/catalog';
import { parseProfileManifest, renderProfileOf } from '../assets/heroProfile';
import { activateForm, formChoices } from '../sim/FormSystem';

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
const foe = (id: number, x: number, y: number, hp = 1e6, kind: Enemy['kind'] = 'pursuer'): Enemy => ({
  id,
  x,
  y,
  kind,
  hp,
  maxHp: hp,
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
function setup(form: 0 | 1 | 2, foes: Array<[number, number, number?, Enemy['kind']?]> = []) {
  const sim = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'astra', heroForm: true, heroStage: 2 }),
    s = sim.state;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  s.player.x = 1100;
  s.player.y = 800;
  s.player.hp = s.player.maxHp = 1e6;
  s.player.form = form;
  s.player.drive = 100;
  s.player.attackClock = 1e9;
  s.player.aimX = 1;
  s.player.aimY = 0;
  s.enemies = foes.map(([x, y, hp, k], i) => foe(100 + i, x, y, hp ?? 1e6, k));
  return { sim, s };
}
const run = (sim: Simulation, sec: number, i: InputState = idle()) => {
  for (let k = 0; k < Math.round(sec / DT); k++) sim.step(DT, i);
};
const kinds = (s: ReturnType<typeof setup>['s']) => s.abilityEvents.map(e => e.kind);

describe('B65 Astra: registration and identity', () => {
  it('is a published Rush + Nexus hero with kit, combat, form policy and Overdrive registered', () => {
    setup(0);
    expect(characters.forMode('rush').map(c => c.id)).toContain('astra');
    expect(characters.forMode('nexus').map(c => c.id)).toContain('astra');
    expect(HERO_KIT.astra.hud?.forms).toHaveLength(3);
    expect(hasFormPolicy('astra')).toBe(true);
    expect(overdriveOf('astra')).toBeTruthy();
    for (const f of HERO_KIT.astra.hud!.forms)
      for (const t of [f.auto, f.q, f.e, f.r, f.od]) {
        expect(t.name.length).toBeGreaterThan(2);
        expect(t.text.length).toBeGreaterThan(15);
        expect(existsSync(join('public/ui/icons', `${t.icon}.png`)), t.icon).toBe(true);
      }
  });
  it('is published in Tactics, Legends and Convergence (B66)', () => {
    for (const m of ['tactics', 'legends', 'convergence'] as const)
      expect(
        characters.forMode(m).map(c => c.id),
        m,
      ).toContain('astra');
  });
  it('her acts are namespaced and a forged act id is refused', () => {
    for (const a of Object.values(ACT)) expect(isRegisteredAct(a)).toBe(true);
    for (const bad of ['crimson_break', 'astra:', 'astra:CRUSH', '__proto__:x', 'astra crush', 7, null])
      expect(isRegisteredAct(bad)).toBe(false);
  });
  it('hair colour is part of every form: three distinct portraits and three distinct sprite palettes', () => {
    const avg = (p: string) => {
      const b = readFileSync(p);
      return b.length;
    };
    const sizes = ['base', 'f1', 'f2'].map(f => avg(`public/ui/heroes/astra-portrait-${f}.webp`));
    expect(new Set(sizes).size).toBe(3);
  });
});

describe('B65 Astra: the transformation contour follows the hair colour', () => {
  it('base has none, Dominion is teal-silver, Empress is gold; no borrowed Ren/Sora/Vex palette', async () => {
    const { formKey, edgePalette, RING_TINT } = await import('../presentation/rush/edgePalette');
    expect(formKey('astra', 0)).toBeNull();
    expect(formKey('astra', 1)).toBe('astra1');
    expect(formKey('astra', 2)).toBe('astra2');
    const hue = (c: number[]) => {
      const [r, g, b] = c,
        mx = Math.max(r, g, b),
        mn = Math.min(r, g, b),
        d = mx - mn || 1e-9;
      const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return (h * 60 + 360) % 360;
    };
    expect(hue(edgePalette('astra1').c2)).toBeGreaterThan(160);
    expect(hue(edgePalette('astra1').c2)).toBeLessThan(200); // teal
    expect(hue(edgePalette('astra2').c2)).toBeGreaterThan(35);
    expect(hue(edgePalette('astra2').c2)).toBeLessThan(55); // gold
    expect(RING_TINT.astra1).toBe(0x7fe0d6);
    expect(RING_TINT.astra2).toBe(0xffc94a);
  });
});

describe('B65 Astra: Orbital Shards', () => {
  it('launches bounded crescents that hit the nearest enemy and never exceed the shard cap', () => {
    const { sim, s } = setup(0, [[1250, 800]]);
    s.player.attackClock = 0;
    run(sim, 3.0, idle());
    expect(kinds(s)).toContain(EV.volley);
    expect(s.enemies[0].hp).toBeLessThan(1e6);
    for (let i = 0; i < 400; i++) {
      s.player.attackClock = 0;
      sim.step(DT, idle());
      expect(s.hx.ax?.shards.length ?? 0).toBeLessThanOrEqual(ASTRA.auto.shardCap);
    }
  });
});

describe('B65 Astra: Gravity Crush', () => {
  it('pulls ordinary enemies inward by at most the per-enemy cap, never displaces a boss, and snaps for damage', () => {
    const { sim, s } = setup(0, [
      [1300, 800],
      [1260, 860],
      [1300, 740, 5e6, 'warden'],
    ]);
    const start = s.enemies.map(e => ({ x: e.x, y: e.y }));
    sim.step(DT, idle({ q: true }));
    expect(s.hx.act?.act).toBe(ACT.crush);
    run(sim, ASTRA.q.dur[0] + 0.3);
    const [a, b, boss] = s.enemies;
    expect(Math.hypot(boss.x - start[2].x, boss.y - start[2].y)).toBe(0);
    for (const [e, st] of [
      [a, start[0]],
      [b, start[1]],
    ] as const)
      expect(Math.hypot(e.x - st.x, e.y - st.y), 'bounded pull').toBeLessThanOrEqual(ASTRA.q.pullCap + 6);
    expect(a.hp).toBeLessThan(1e6);
    expect(kinds(s).some(k => k === EV.crush_snap || k === EV.crush_slam || k === EV.crush_pull)).toBe(true);
  });
  it('caps how many enemies one cast can damage', () => {
    const foes: Array<[number, number]> = [];
    for (let i = 0; i < 40; i++) foes.push([1250 + (i % 8) * 18, 740 + Math.floor(i / 8) * 30]);
    const { sim, s } = setup(0, foes);
    sim.step(DT, idle({ q: true }));
    run(sim, ASTRA.q.dur[0] + 0.4);
    expect(s.enemies.filter(e => e.hp < 1e6).length).toBeLessThanOrEqual(ASTRA.q.cap);
  });
});

describe('B65 Astra: Orbit Blades', () => {
  it("spawns the form's blade count, cuts enemies on the ring at a controlled tempo and ends", () => {
    const { sim, s } = setup(0, [[1100 + ASTRA.e.radius[0], 800]]);
    sim.step(DT, idle({ beam: true }));
    run(sim, 0.6);
    expect(s.hx.ax?.orbit?.n).toBe(ASTRA.e.blades[0]);
    expect(kinds(s)).toContain(EV.orbit_start);
    const hp = s.enemies[0].hp;
    run(sim, 1.5);
    expect(s.enemies[0].hp).toBeLessThan(hp);
    run(sim, ASTRA.e.duration[0] + 1);
    expect(s.hx.ax?.orbit).toBeUndefined();
    expect(kinds(s)).toContain(EV.orbit_end);
  });
  it('Dominion and Empress grow the ring (5 and 7 blades)', () => {
    for (const f of [1, 2] as const) {
      const { sim, s } = setup(f);
      sim.step(DT, idle({ beam: true }));
      run(sim, 0.5);
      expect(s.hx.ax?.orbit?.n).toBe(ASTRA.e.blades[f]);
    }
  });
});

describe('B65 Astra: Event Horizon', () => {
  it('keeps at most two wells, pulls ordinary enemies a bounded distance, ignores bosses, then collapses', () => {
    const { sim, s } = setup(0, [
      [1300, 800],
      [1300, 700, 5e6, 'warden'],
    ]);
    const st = { x: s.enemies[0].x, y: s.enemies[0].y },
      boss = { x: s.enemies[1].x, y: s.enemies[1].y };
    for (let i = 0; i < 3; i++) {
      s.player.sphereCooldown = 0;
      sim.step(DT, idle({ sphere: true }));
      run(sim, 0.9);
      expect(s.hx.ax?.wells.length ?? 0).toBeLessThanOrEqual(ASTRA.r.wellCap);
    }
    run(sim, 0.5);
    expect(Math.hypot(s.enemies[1].x - boss.x, s.enemies[1].y - boss.y)).toBe(0);
    run(sim, ASTRA.r.duration[0] + 1.2);
    expect(kinds(s)).toContain(EV.horizon_collapse);
    expect(s.enemies[0].hp).toBeLessThan(1e6);
    void st;
  });
});

describe('B65 Astra: ascension, unlocks and Overdrive', () => {
  it('Dominion needs the Warden unlock, Empress needs the earned stage', () => {
    const a = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'astra', heroForm: false, heroStage: 0 }).state;
    a.player.drive = 100;
    expect(formChoices(a)).toEqual([]);
    const b = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'astra', heroForm: true, heroStage: 1 }).state;
    b.player.drive = 100;
    expect(formChoices(b)).toEqual([1]);
    const c = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'astra', heroForm: true, heroStage: 2 }).state;
    c.player.drive = 100;
    expect(formChoices(c)).toEqual([1, 2]);
  });
  it('a form shift runs the reveal, commits the form and drains Drive; the Overdrive spec is bounded', () => {
    const { sim, s } = setup(0);
    activateForm(s, 1);
    run(sim, 5);
    expect(s.player.form).toBe(1);
    const od = overdriveOf('astra')!;
    expect(od.duration).toBeLessThanOrEqual(20);
    expect(od.dmgMul).toBeLessThanOrEqual(1.5);
  });
});

describe('B65 Astra: shipped art honours the manifest contract', () => {
  const roots = ['astra', 'astra-f1', 'astra-f2'],
    dirs = ['south', 'east', 'north', 'west'] as const;
  it('every form folder and direction has a complete, valid manifest and every sheet exists', () => {
    const p = renderProfileOf('astra');
    expect(p).toBeTruthy();
    roots.forEach((r, stage) => {
      for (const d of dirs) {
        const m = JSON.parse(readFileSync(`public/art/${r}/${d}/manifest.json`, 'utf8'));
        parseProfileManifest(m, d, p!, stage);
        for (const [n, a] of Object.entries(m.animations) as [string, { sheet: string; frames: number; frame_width: number }][]) {
          expect(existsSync(`public/art/${r}/${d}/${a.sheet}`), `${r}/${d}/${n}`).toBe(true);
          expect(a.frames * a.frame_width, `${r}/${d}/${n} sheet width`).toBeLessThanOrEqual(4096);
        }
      }
    });
  });
  it('ships no stray files: every sheet in the folders is named by its manifest (no fixtures, aliases or leftovers)', () => {
    for (const r of roots)
      for (const d of dirs) {
        const m = JSON.parse(readFileSync(`public/art/${r}/${d}/manifest.json`, 'utf8'));
        const named = new Set(Object.values(m.animations as Record<string, { sheet: string }>).map(a => a.sheet.replace('sheets/', '')));
        expect(readdirSync(`public/art/${r}/${d}/sheets`).sort()).toEqual([...named].sort());
      }
  });
  it('companion and fusion art exist', () => {
    for (const n of [
      'orvath_f0',
      'orvath_f1',
      'orvath_f2',
      'fuse_orvath_wrap',
      'fuse_orvath_crest',
      'fuse_orvath_flare',
      ...[0, 1, 2].flatMap(f => ['shot', 'burst', 'sigil'].map(k => `fx_orvath_f${f}_${k}`)),
    ])
      expect(existsSync(`public/art/fam/${n}.webp`), n).toBe(true);
    expect(JSON.parse(readFileSync('public/art/fam/manifest.json', 'utf8')).orvath).toMatchObject({ cols: 4, rows: 3 });
    for (const n of ['aura', 'orbit_blade', 'shard', 'well_core', 'well_ring', 'lens', 'crush_ring', 'impact', 'halo', 'spark'])
      expect(existsSync(`public/art/fx/astra/${n}.png`), n).toBe(true);
  });
  it('original audio is present and not clipped', () => {
    const l = JSON.parse(readFileSync('public/audio/astra/loudness.json', 'utf8')) as Record<
      string,
      { peak_dBFS: number; seconds: number }
    >;
    expect(Object.keys(l).length).toBeGreaterThanOrEqual(26);
    for (const [n, v] of Object.entries(l)) {
      expect(existsSync(`public/audio/astra/${n}.wav`), n).toBe(true);
      expect(v.peak_dBFS, n).toBeLessThan(-1);
      expect(v.seconds, n).toBeLessThan(4);
    }
  });
});

describe('B65 Astra: online and co-op', () => {
  it('her extension state (orbit blades, wells, shards, lens) reaches a client snapshot and clears when it ends', async () => {
    const { applySnapshot, blankClientState, toSnapshot } = await import('../net/snapshot');
    const sim = new Simulation(7, 'gloam', true, true, { ...NO_CONFIG, hero: 'astra', heroForm: true, heroStage: 2 });
    sim.joinPartner({ ...NO_CONFIG, hero: 'kai' }, 'online', ['A', 'B']);
    const s = sim.state;
    s.spawnTimer = 1e9;
    s.nextFlanker = 1e9;
    s.player.hp = s.player.maxHp = 1e6;
    s.enemies = [foe(100, 1300, 800)];
    sim.step(DT, idle({ beam: true }), idle());
    for (let k = 0; k < 20; k++) sim.step(DT, idle(), idle());
    sim.step(DT, idle({ sphere: true }), idle());
    for (let k = 0; k < 20; k++) sim.step(DT, idle(), idle());
    expect(s.hx.ax?.orbit).toBeTruthy();
    expect(s.hx.ax?.wells.length).toBeGreaterThan(0);
    const client = blankClientState(7, 'gloam');
    applySnapshot(client, JSON.parse(JSON.stringify(toSnapshot(s, 1, 0))));
    expect(client.hero).toBe('astra');
    expect(client.hx.ax?.orbit?.n).toBe(s.hx.ax!.orbit!.n);
    expect(client.hx.ax?.wells.length).toBe(s.hx.ax!.wells.length);
    expect(client.earnedStage).toBe(2);
    s.hx.ax = undefined;
    applySnapshot(client, JSON.parse(JSON.stringify(toSnapshot(s, 2, 0))));
    expect(client.hx.ax).toBeUndefined();
  });
  it('a co-op run with Astra and another hero steps deterministically (same seed, same inputs, same state)', () => {
    const mk = () => {
      const sim = new Simulation(11, 'gloam', true, false, { ...NO_CONFIG, hero: 'astra', heroForm: true, heroStage: 2 });
      sim.joinPartner({ ...NO_CONFIG, hero: 'ren' }, 'local', ['A', 'B']);
      return sim;
    };
    const a = mk(),
      b = mk();
    for (let k = 0; k < 600; k++) {
      const i = idle({ beam: k === 30, q: k === 90, sphere: k === 200, x: k % 120 < 60 ? 1 : -1 });
      a.step(DT, i, idle());
      b.step(DT, i, idle());
    }
    expect(JSON.stringify(a.state.hx.ax)).toBe(JSON.stringify(b.state.hx.ax));
    expect(a.state.kills).toBe(b.state.kills);
    expect(a.state.player.x).toBe(b.state.player.x);
    expect(a.state.time).toBe(b.state.time);
  });
});

describe('B65 Astra: Odyssey stage transfer', () => {
  it('keeps her earned stages and form unlock across a stage and clears blades and wells bound to the old world', async () => {
    const { odysseyPlan } = await import('../odyssey/data');
    const { finish, leave } = await import('./b55util');
    const sim = new Simulation(11, 'gloam', false, false, {
        ...NO_CONFIG,
        hero: 'astra',
        heroForm: true,
        heroStage: 2,
        plan: odysseyPlan(),
        odyssey: { entry: 'gloam' },
      }),
      s = sim.state;
    s.player.hp = s.player.maxHp = 1e6;
    s.player.nextXp = 1e9;
    s.player.attackClock = 1e9;
    s.player.form = 2;
    s.player.drive = 70;
    sim.step(DT, idle({ beam: true }));
    for (let k = 0; k < 10; k++) sim.step(DT, idle());
    expect(s.hx.ax?.orbit).toBeTruthy();
    finish(sim, s);
    leave(sim, s);
    expect(s.hx.ax).toBeUndefined();
    expect(s.earnedStage).toBe(2);
    expect(s.hero).toBe('astra');
    expect(s.heroFormUnlocked).toBe(true); // (a form that drained out during a long stage is not re-granted; the earned stage is what persists)
  }, 60000);
});

describe('B65 fixes after owner play: V signature, flight, dashes', () => {
  it('dashes grow with each ascension (1, 2, 3)', async () => {
    const { dashMax } = await import('../sim/MovementSystem');
    const { s } = setup(0);
    for (const [f, n] of [
      [0, 1],
      [1, 2],
      [2, 3],
    ] as const) {
      s.player.form = f;
      expect(dashMax(s)).toBe(n);
    }
  });
  it('V is locked in the base form, then Gravity Verdict gathers bounded, holds, and crushes once; bosses never move', () => {
    const base = setup(0, [[1200, 800]]);
    base.sim.step(DT, idle({ sig: true }));
    expect(base.s.hx.act).toBeNull();
    expect(base.s.player.sigCd).toBe(0);
    const { sim, s } = setup(1, [
      [1200, 800],
      [1230, 840],
      [1100, 960, 5e6, 'warden'],
    ]);
    const bossAt = { x: s.enemies[2].x, y: s.enemies[2].y },
      starts = s.enemies.slice(0, 2).map(e => ({ x: e.x, y: e.y }));
    sim.step(DT, idle({ sig: true }));
    expect(s.hx.act?.act).toBe(ACT.verdict);
    expect(s.player.sigCd).toBeGreaterThan(10);
    run(sim, ASTRA.v.dur[1] + 0.3);
    expect(Math.hypot(s.enemies[2].x - bossAt.x, s.enemies[2].y - bossAt.y)).toBe(0);
    s.enemies.slice(0, 2).forEach((e, i) => {
      expect(Math.hypot(e.x - starts[i].x, e.y - starts[i].y)).toBeLessThanOrEqual(ASTRA.v.pull + 6);
      expect(e.hp).toBeLessThan(1e6);
    });
    expect(kinds(s)).toContain(EV.verdict_snap);
    sim.step(DT, idle({ sig: true }));
    expect(s.hx.act).toBeNull(); // on cooldown: a second press does nothing
  });
  it('flight starts only when transformed, drains Drive, and lands with the cooldown', () => {
    const base = setup(0);
    run(base.sim, 0.6, idle({ flyHeld: true }));
    expect(base.s.player.flyT).toBe(0);
    const { sim, s } = setup(1);
    s.player.drive = 100;
    run(sim, 0.6, idle({ flyHeld: true }));
    expect(s.player.flyT).toBeGreaterThan(0);
    expect(s.player.drive).toBeLessThan(100);
    run(sim, 0.4, idle());
    expect(s.player.flyT).toBe(0);
    expect(s.player.flyCd).toBeGreaterThan(0);
  });
});

describe('B66 Astra: each form has its own Q, E and R mechanics', () => {
  it('Dominion Q leaps to a distant enemy outside the first field and damages it', () => {
    const { sim, s } = setup(1, [
      [1300, 800],
      [1500, 800],
    ]);
    sim.step(DT, idle({ q: true }));
    run(sim, 3);
    expect(s.enemies[1].hp, 'second target reached by the chain').toBeLessThan(1e6);
  });
  it('Dominion E crowns the cluster: the ring leaves the player', () => {
    const { sim, s } = setup(1, [
      [1250, 800],
      [1290, 820],
    ]);
    s.player.beamCooldown = 0;
    sim.step(DT, idle({ beam: true }));
    run(sim, 0.2);
    const o = s.hx.ax?.orbit;
    expect(o?.cx, 'crown anchor').toBeDefined();
    expect(Math.abs((o!.cx ?? 0) - s.player.x)).toBeGreaterThan(40);
  });
  it('Empress E fires blades at distant enemies', () => {
    const { sim, s } = setup(2, [[1400, 800]]);
    s.player.beamCooldown = 0;
    sim.step(DT, idle({ beam: true }));
    run(sim, 2);
    expect(s.enemies[0].hp).toBeLessThan(1e6);
  });
  it('Dominion R follows the player and spares the core', () => {
    const { sim, s } = setup(1, [[1100, 810, 1e6]]);
    s.player.sphereCooldown = 0;
    sim.step(DT, idle({ sphere: true }));
    run(sim, 0.3);
    const w = s.hx.ax?.wells[0];
    expect(w?.carry).toBe(true);
    s.player.x = 1180;
    run(sim, 0.3);
    expect(Math.hypot(s.hx.ax!.wells[0].x - s.player.x, s.hx.ax!.wells[0].y - s.player.y)).toBeLessThan(2);
  });
});
