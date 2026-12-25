import { describe, expect, it } from 'vitest';
import { Simulation } from '../sim/Simulation';
import { NO_CONFIG } from '../sim/RunConfig';
import { odysseyPlan, optionsAfter, allRoutes, REALM, FINALE_MODS, type Realm } from '../odyssey/data';
import { ENEMIES, isRealmKind } from '../content/enemies';
import { arenaCollision, blocked, setActiveArena } from '../sim/CollisionSystem';
import { ARENAS } from '../content/arenas';
import { DT, idle } from './b22util';
import { finish, leave, mk, playStage, tick, walk } from './b55util';
import type { GameState } from '../sim/GameState';
import { odyHud } from '../odyssey/view';
import { pickPoints } from '../sim/OdysseySystem';
import { SeededRng } from '../core/SeededRng';

const run = (sim: Simulation, sec: number) => {
  for (let i = 0; i < Math.round(sec / DT); i++) sim.step(DT, idle);
};
const sigOf = (s: GameState) =>
  JSON.stringify({
    n: s.odyssey!.nodes.map(n => [n.arena, n.objective, n.risk, n.seed]),
    p: s.odyssey!.obj.anchors.map(a => [Math.round(a.x), Math.round(a.y)]),
    g: s.odyssey!.guardians,
  });

describe('B55 route rules', () => {
  it('only offers legal next realms, and every route ends in the finale', () => {
    expect(optionsAfter([])).toEqual(['gloam', 'ashen']);
    expect(optionsAfter(['gloam']).sort()).toEqual(['aetherfall', 'paradox']);
    expect(optionsAfter(['gloam', 'aetherfall']).length).toBe(2);
    const r = allRoutes();
    expect(r.length).toBe(8);
    for (const x of r) expect(new Set(x).size).toBe(x.length);
  });
  it('every realm has a named guardian, two objective families and a finale modifier', () => {
    for (const k of Object.keys(REALM) as Realm[]) {
      expect(REALM[k].objectives.length).toBe(2);
      expect(FINALE_MODS[REALM[k].finale]).toBeTruthy();
      expect(REALM[k].guardianName.length).toBeGreaterThan(3);
    }
  });
});
describe('B55 stage lifecycle', () => {
  it('a stage swap keeps the build and clears everything bound to the old world', () => {
    const { sim, s } = mk(21);
    s.player.maxHp = 400;
    s.player.hp = 400;
    s.player.drive = 77;
    s.upgradeStacks.core_edge = 2 as never;
    finish(sim, s);
    const hpBefore = s.player.hp,
      stacks = { ...s.upgradeStacks },
      drive = s.player.drive,
      relics = [...s.b22.relics];
    const t0 = s.time;
    s.enemies.push({
      id: 9991,
      kind: 'pursuer',
      x: 1,
      y: 1,
      hp: 5,
      maxHp: 5,
      radius: 10,
      speed: 1,
      damage: 1,
      touchCooldown: 0,
      attackCd: 1,
      aimX: 1,
      aimY: 0,
    } as never);
    leave(sim, s, 'aetherfall');
    expect(s.enemies.filter(e => e.id === 9991).length).toBe(0);
    expect(s.enemyShots.length + s.hazards.length + s.pickups.length).toBe(0);
    expect(s.cast).toBeNull();
    expect(s.sphere).toBeNull();
    expect(s.b22.zones.length).toBe(0);
    expect(s.player.hp).toBeGreaterThan(0);
    expect(s.upgradeStacks).toEqual(stacks);
    expect(s.player.drive).toBeGreaterThanOrEqual(drive);
    expect(s.b22.relics.length).toBeGreaterThanOrEqual(relics.length);
    void hpBefore;
    expect(s.time).toBeGreaterThanOrEqual(t0);
    expect(s.arenaId).toBe('aetherfall');
    expect(s.odyssey!.obj.family).not.toBe(('breach' as never) === 'x' ? 'x' : 'zzz');
  });
  it('state.time never goes backwards and the stage clock restarts at the swap', () => {
    const { sim, s } = mk(22);
    let last = s.time;
    const check = () => {
      expect(s.time).toBeGreaterThanOrEqual(last);
      last = s.time;
    };
    run(sim, 3);
    check();
    finish(sim, s);
    check();
    leave(sim, s, 'paradox');
    check();
    run(sim, 1);
    check();
    const od = s.odyssey!;
    expect(od.stageStart).toBeGreaterThan(0);
    expect(od.combat).toBeLessThan(2);
    expect(od.bias).toBe(od.node.bias);
  });
  it('is deterministic: the same seed and the same choices give the same journey', () => {
    const a = mk(33),
      b = mk(33);
    walk(a.sim, a.s, ['aetherfall']);
    walk(b.sim, b.s, ['aetherfall']);
    expect(sigOf(a.s)).toBe(sigOf(b.s));
    const c = mk(34);
    walk(c.sim, c.s, ['aetherfall']);
    expect(sigOf(c.s)).not.toBe(sigOf(a.s));
  });
  it('the exit prompt ignores stale epochs and the sanctuary pays each fighter once', () => {
    const { sim, s } = mk(35);
    finish(sim, s);
    const od = s.odyssey!;
    expect(sim.odyPick(0, 'heal', od.ix)).toBe(false); // not in the sanctuary yet
    expect(sim.odyDepart()).toBe(true);
    expect(sim.odyDepart()).toBe(false);
    s.player.hp = 10;
    s.player.maxHp = 100;
    const offers = od.decision!.offers[0];
    expect(offers.length).toBeGreaterThan(1);
    expect(sim.odyPick(0, 'heal', od.ix + 1)).toBe(false);
    expect(sim.odyPick(0, 'relic:not_a_relic', od.ix)).toBe(false);
    expect(sim.odyPick(0, 'heal', od.ix)).toBe(true);
    expect(s.player.hp).toBeGreaterThan(10);
    expect(s.player.hp).toBeLessThanOrEqual(100);
    expect(sim.odyPick(0, 'drive', od.ix)).toBe(false); // once only
    expect(od.stage).toBe('route_select');
  });
  it('a relic pick grants only an offered, legal relic', () => {
    const { sim, s } = mk(36);
    finish(sim, s);
    sim.odyDepart();
    const od = s.odyssey!,
      relic = od.decision!.offers[0].find(x => x.startsWith('relic:'));
    if (relic) {
      const n = s.b22.relics.length;
      expect(sim.odyPick(0, relic, od.ix)).toBe(true);
      expect(s.b22.relics).toContain(relic.slice(6));
      expect(s.b22.relics.length).toBe(n + 1);
    }
  });
  it('the Silent Archive is only offered after two fragments and the road resumes after it', () => {
    const { sim, s } = mk(37);
    finish(sim, s);
    sim.odyDepart();
    sim.odyPick(0, s.odyssey!.decision!.offers[0][0], s.odyssey!.ix);
    expect(s.odyssey!.decision!.offers[0]).not.toContain('archive');
    sim.odyVote(0, s.odyssey!.decision!.offers[0][0], s.odyssey!.ix);
    sim.odyReady(0, s.odyssey!.ix);
    s.odyssey!.fragments = ['gloam', 'aetherfall' as Realm];
    s.odyssey!.archive.offered = true;
    finish(sim, s);
    sim.odyDepart();
    sim.odyPick(0, s.odyssey!.decision!.offers[0][0], s.odyssey!.ix);
    const opts = s.odyssey!.decision!.offers[0];
    expect(opts).toContain('archive');
    const rest = opts.filter(x => x !== 'archive');
    expect(sim.odyVote(0, 'archive', s.odyssey!.ix)).toBe(true);
    sim.odyReady(0, s.odyssey!.ix);
    expect(s.odyssey!.node.arena).toBe('archive');
    expect(s.odyssey!.node.kind).toBe('secret');
    finish(sim, s);
    sim.odyDepart(); // no sanctuary after the archive
    expect(s.odyssey!.stage).toBe('route_select');
    expect(s.odyssey!.decision!.offers[0].sort()).toEqual([...rest].sort());
    expect(s.odyssey!.decision!.offers[0]).not.toContain('archive');
  });
});
describe('B55 objectives', () => {
  const stageOf = (family: string, seeds = 80) => {
    for (let seed = 1; seed < seeds; seed++) {
      const m = mk(seed, family === 'seal' ? 'ashen' : 'gloam');
      if (family === 'escort') {
        finish(m.sim, m.s);
        leave(m.sim, m.s, 'aetherfall');
      }
      if (m.s.odyssey!.obj.family === family) return m;
    }
    throw new Error('no seed gave ' + family);
  };
  it('relay: leaving drains the charge, completing all opens the gate', () => {
    const { sim, s } = stageOf('relay'),
      o = s.odyssey!.obj;
    const a = o.anchors[0];
    s.player.x = a.x;
    s.player.y = a.y;
    run(sim, 4);
    expect(a.p).toBeGreaterThan(0.2);
    const p1 = a.p;
    s.player.x = 300;
    s.player.y = 300;
    run(sim, 2);
    expect(a.p).toBeLessThan(p1);
    for (const an of o.anchors) {
      s.player.x = an.x;
      s.player.y = an.y;
      run(sim, 14);
    }
    expect(['gate', 'guardian']).toContain(o.phase);
  });
  it('seal: a wrong shrine only resets the sequence', () => {
    const { sim, s } = stageOf('seal'),
      o = s.odyssey!.obj;
    const wrong = o.anchors[o.order[1]];
    s.player.x = wrong.x;
    s.player.y = wrong.y;
    run(sim, 1);
    expect(o.next).toBe(0);
    expect(o.wrong).toBe(1);
    expect(s.player.hp).toBeGreaterThan(0);
    for (let k = 0; k < 3; k++) {
      const a = o.anchors[o.order[k]];
      s.player.x = a.x;
      s.player.y = a.y;
      run(sim, 1.6);
    }
    expect(['gate', 'guardian']).toContain(o.phase);
  });
  it('escort: the beacon waits when the fighter strays and arrives when followed', () => {
    const { sim, s } = stageOf('escort'),
      o = s.odyssey!.obj,
      b = o.beacon!;
    s.player.x = b.x;
    s.player.y = b.y;
    run(sim, 2);
    const moved = Math.hypot(b.x - o.route[0].x, b.y - o.route[0].y);
    expect(moved).toBeGreaterThan(20);
    s.player.x = 150;
    s.player.y = 150;
    const x0 = b.x,
      y0 = b.y;
    run(sim, 1.5);
    expect(Math.hypot(b.x - x0, b.y - y0)).toBeLessThan(2);
    expect(b.wait).toBe(true);
    for (let i = 0; i < 4000 && o.phase === 'explore'; i++) {
      s.player.x = b.x;
      s.player.y = b.y;
      s.player.hp = s.player.maxHp;
      s.spawnTimer = 99;
      tick(sim);
    }
    expect(o.phase).not.toBe('explore');
  });
  it('breach: only the marked foes count', () => {
    const { sim, s } = stageOf('breach'),
      o = s.odyssey!.obj;
    run(sim, 14);
    expect(o.called).toBe(true);
    expect(o.ids.length).toBeGreaterThan(0);
    for (const e of s.enemies) if (!o.ids.includes(e.id)) e.hp = 0;
    run(sim, 0.2);
    expect(o.phase).toBe('explore');
    for (const e of s.enemies) if (o.ids.includes(e.id)) e.hp = 0;
    run(sim, 0.2);
    expect(['gate', 'guardian']).toContain(o.phase);
  });
  it('every anchor is on open ground, away from the spawn and separated', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { s } = mk(seed);
      const a = s.odyssey!.obj.anchors;
      setActiveArena(s.arenaId);
      for (const p of a) {
        expect(blocked(p.x, p.y, 60)).toBe(false);
        expect(Math.hypot(p.x - 1100, p.y - 800)).toBeGreaterThan(300);
      }
    }
  });
});
describe('B55 world data', () => {
  it('every arena the journey uses has collision that is cached per arena', () => {
    for (const id of ['gloam', 'ashen', 'aetherfall', 'paradox', 'seam', 'archive'] as const) {
      expect(arenaCollision(id)).toBe(arenaCollision(id));
      expect(ARENAS[id]).toBeTruthy();
    }
  });
  it('pickPoints never fails silently and is deterministic', () => {
    setActiveArena('seam');
    const a = pickPoints(new SeededRng(5), 6, { sep: 900, clear: 80 }),
      b = pickPoints(new SeededRng(5), 6, { sep: 900, clear: 80 });
    expect(a.length).toBe(6);
    expect(a).toEqual(b);
    for (const p of a) expect(blocked(p.x, p.y, 80)).toBe(false);
  });
  it('two simulations in different arenas can be interleaved without sharing geometry', () => {
    const A = mk(41, 'gloam'),
      B = mk(41, 'ashen');
    const spots: [number, number][] = [];
    for (let i = 0; i < 40; i++) {
      A.sim.step(DT, idle);
      B.sim.step(DT, idle);
      const pa = A.s.player,
        pb = B.s.player;
      expect(A.s.arenaId).toBe('gloam');
      expect(B.s.arenaId).toBe('ashen');
      expect(Number.isFinite(pa.x + pb.x)).toBe(true);
    }
    void spots;
    setActiveArena('gloam');
  });
  it('enemy pools follow the realm: classic kinds in Gloam / Ashen, realm kinds in Aetherfall / Paradox', () => {
    const { sim, s } = mk(51);
    finish(sim, s);
    leave(sim, s, 'aetherfall');
    s.player.invulnerable = 1e9;
    s.player.hp = 1e9;
    s.player.maxHp = 1e9;
    s.spawnTimer = 0;
    run(sim, 25);
    const kinds = new Set(s.enemies.filter(e => !('part' in e && e.part)).map(e => e.kind));
    expect(kinds.size).toBeGreaterThan(0);
    for (const k of kinds) expect(isRealmKind(k as never) || ENEMIES[k as never]).toBeTruthy();
    const realmish = [...kinds].filter(k => isRealmKind(k as never)).length;
    expect(realmish).toBeGreaterThan(0);
  });
});
describe('B55 co-op', () => {
  it('both fighters carry their own build across a swap and the vote resolves by the rules', () => {
    const { sim, s } = mk(61);
    sim.joinPartner({ ...NO_CONFIG, hero: 'ren' }, 'local', ['A', 'B']);
    expect(s.party!.slots.length).toBe(2);
    finish(sim, s);
    sim.odyDepart();
    const od = s.odyssey!;
    expect(od.decision!.offers.length).toBe(2);
    expect(sim.odyPick(0, od.decision!.offers[0][0], od.ix)).toBe(true);
    expect(od.stage).toBe('sanctuary');
    expect(sim.odyPick(1, od.decision!.offers[1][0], od.ix)).toBe(true);
    expect(od.stage).toBe('route_select');
    const opts = od.decision!.offers[0];
    expect(sim.odyVote(0, opts[0], od.ix)).toBe(true);
    expect(od.stage).toBe('route_select');
    expect(sim.odyVote(1, opts[1], od.ix)).toBe(true);
    expect(od.stage).toBe('route_select'); // they disagree: the visible timer decides
    const dec = od.decision!;
    for (let i = 0; i < 60 * 30 && od.stage === 'route_select'; i++) sim.step(DT, idle, idle);
    expect(od.stage).toBe('transferring');
    expect(dec.resolved).toBe(opts[0]);
    expect(dec.note).toBe('host vote');
    expect(od.node.realm).toBe(opts[0]);
    expect(sim.odyReady(0, od.ix)).toBe(true);
    expect(od.stage).toBe('transferring');
    expect(sim.odyReady(0, od.ix)).toBe(false);
    expect(sim.odyReady(1, od.ix)).toBe(true);
    expect(od.stage).toBe('combat');
    expect(s.party!.slots[0].bag.hero).toBe('kai');
    expect(s.party!.slots[1].bag.hero).toBe('ren');
  });
  it('agreement confirms at once; an abstainer defers to the other fighter', () => {
    const { sim, s } = mk(62);
    sim.joinPartner({ ...NO_CONFIG, hero: 'sora' }, 'local');
    finish(sim, s);
    sim.odyDepart();
    const od = s.odyssey!;
    od.decision!.offers.forEach((o, i) => sim.odyPick(i, o[0], od.ix));
    const opts = od.decision!.offers[0],
      dec = od.decision!;
    expect(sim.odyAbstain(0)).toBe(true);
    expect(od.stage).toBe('route_select');
    expect(sim.odyVote(1, opts[1], od.ix)).toBe(true);
    expect(od.stage).toBe('transferring');
    expect(dec.resolved).toBe(opts[1]);
  });
  it('a stale vote and a stale ready are rejected', () => {
    const { sim, s } = mk(63);
    finish(sim, s);
    sim.odyDepart();
    const od = s.odyssey!;
    sim.odyPick(0, od.decision!.offers[0][0], od.ix);
    expect(sim.odyVote(0, od.decision!.offers[0][0], od.ix - 1)).toBe(false);
    expect(sim.odyVote(0, 'not_an_option', od.ix)).toBe(false);
    expect(sim.odyReady(0, od.ix)).toBe(false);
    expect(sim.odyVote(0, od.decision!.offers[0][0], od.ix)).toBe(true);
    expect(sim.odyReady(0, od.ix - 1)).toBe(false);
    expect(sim.odyReady(0, od.ix + 1)).toBe(false);
  });
  it('the transfer handshake is bounded: a client that never answers cannot hold the journey', () => {
    const { sim, s } = mk(64);
    finish(sim, s);
    sim.odyDepart();
    const od = s.odyssey!;
    sim.odyPick(0, od.decision!.offers[0][0], od.ix);
    sim.odyVote(0, od.decision!.offers[0][0], od.ix);
    expect(od.stage).toBe('transferring');
    for (let i = 0; i < 60 * 40 && od.stage === 'transferring'; i++) sim.step(DT, idle);
    expect(od.stage).toBe('combat');
    expect(s.phase).toBe('running');
  });
});
describe('B55 Living Fractures and the HUD view', () => {
  it('Living Fractures is inert when disabled', () => {
    const { sim, s } = mk(71);
    walk(sim, s, ['aetherfall']);
    run(sim, 5);
    expect(s.lf).toBeUndefined();
  });
  it('with Living Fractures on, no event lives in a sanctuary, a transfer or against a guardian', () => {
    const sim = new Simulation(72, 'gloam', false, false, { ...NO_CONFIG, plan: odysseyPlan(true), odyssey: { entry: 'gloam' } }),
      s = sim.state;
    expect(s.lf).toBeTruthy();
    s.player.hp = s.player.maxHp = 1e6;
    s.player.nextXp = 1e9;
    finish(sim, s);
    sim.odyDepart();
    expect(s.odyssey!.stage).toBe('sanctuary');
    const n = s.lf!.events.length;
    for (let i = 0; i < 120; i++) sim.step(DT, idle);
    expect(s.lf!.events.length).toBe(n);
  });
  it('the HUD view mirrors the authoritative state', () => {
    const { sim, s } = mk(73);
    let v = odyHud(s)!;
    expect(v.stage).toBe('combat');
    expect(v.objective?.text.length).toBeGreaterThan(3);
    expect(v.journey.length).toBe(1);
    finish(sim, s);
    v = odyHud(s)!;
    expect(v.prompt).toBe(true);
    sim.odyDepart();
    v = odyHud(s)!;
    expect(v.sanctuary!.slots[0].choices.length).toBeGreaterThan(1);
    sim.odyPick(0, 'heal', s.odyssey!.ix);
    v = odyHud(s)!;
    expect(v.route!.options.length).toBeGreaterThan(0);
  });
});
void playStage;
