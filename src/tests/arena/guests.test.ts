import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TUNE } from '../../arena/content/kits';
import { GUEST, GUESTS, GUEST_TEXT, threatens, type GuestKind } from '../../arena/core/guests';
import { buildLineup } from '../../arena/core/lineup';
import { Match } from '../../arena/core/sim';
import { DT, FIELD, NO_INPUT, type Ev } from '../../arena/core/types';
import { viewOf } from '../../arena/presentation/snapshot';

const make = (rule: 'guests' | undefined, seed = 5) =>
  new Match(
    buildLineup({ mode: '3v3', hero: 'kai', difficulty: 'adept', seed, clubName: 'A', arena: 'gloam', duration: 180, goalLimit: 0, rule }),
  );
const quiet = (m: Match) => m.step(m.players.map(() => NO_INPUT));
/** a live match with this creature about to do its thing, and everyone else in the corner */
function facing(kind: GuestKind) {
  const m = make('guests');
  while (m.phase !== 'live') quiet(m);
  m.guests!.order = [GUESTS.indexOf(kind)];
  m.guests!.wait = 1;
  quiet(m);
  m.players.forEach((p, i) => {
    p.x = 60 + i * 60;
    p.y = 60;
  });
  m.core.x = 1700;
  m.core.y = 400;
  const g = m.guests!.one!;
  g.st = 'warn';
  g.t = g.of = 30;
  g.x = 1200;
  g.y = 700;
  g.tx = 1500;
  g.ty = 700;
  return { m, g, me: m.players[0] };
}
const until = (m: Match, what: string, most = 120) => {
  const all: Ev[] = [];
  for (let i = 0; i < most; i++) {
    all.push(...quiet(m));
    if (all.some(e => e.t === 'guest' && e.what === what)) break;
  }
  return all;
};

describe('Rift guests', () => {
  it('only come under their own rule, never at once after a kickoff, and every kind comes in turn', () => {
    const plain = make(undefined);
    expect(plain.guests).toBeUndefined();
    expect(plain.serialize()).not.toContain('guests');
    expect('cubs' in viewOf(plain)).toBe(false);
    const m = make('guests'),
      seen: string[] = [];
    let at = -1;
    for (let i = 0; i < 170 * 60 && m.phase !== 'ended'; i++)
      for (const e of quiet(m))
        if (e.t === 'guest' && e.what === 'come') {
          if (at < 0) at = m.liveTicks;
          seen.push(GUESTS[e.kind]);
        }
    expect(at * DT).toBeGreaterThan(3);
    expect(new Set(seen).size).toBe(GUESTS.length);
  });
  it('the mortar strikes only the marked ground, and its blast throws the core', () => {
    const { m, me } = facing('cinder_mortar'),
      other = m.players[1];
    me.x = 1500;
    me.y = 720;
    other.x = 1500;
    other.y = 700 + GUEST.blast + 40;
    m.core.x = 1530;
    m.core.y = 650;
    until(m, 'act');
    expect(me.stagger).toBeGreaterThan(0);
    expect(other.stagger).toBe(0);
    expect(Math.hypot(m.core.vx, m.core.vy)).toBeGreaterThan(600);
  });
  it('a dash through the blast is not hit', () => {
    const { m, g, me } = facing('cinder_mortar');
    me.x = 1500;
    me.y = 720;
    g.t = 1;
    me.dashT = 6;
    quiet(m);
    expect(me.stagger).toBe(0);
  });
  it('the burrower throws the core into the sky', () => {
    const { m } = facing('rift_burrower');
    m.core.x = 1240;
    m.core.y = 700;
    m.core.vx = m.core.vy = 0;
    const evs = until(m, 'act');
    expect(evs.some(e => e.t === 'corerise')).toBe(true);
    expect(m.core.deck).toBe(1);
  });
  it('the warden pulls the core along its line toward itself', () => {
    const { m } = facing('chain_warden');
    m.core.x = 1500;
    m.core.y = 700;
    m.core.vx = m.core.vy = 0;
    until(m, 'act');
    expect(m.core.vx).toBeLessThan(-600);
  });
  it('the mender gives boost inside its circle, the herald takes it inside its ring', () => {
    for (const kind of ['pulse_mender', 'null_herald'] as const) {
      const { m, g, me } = facing(kind);
      me.x = 1290;
      me.y = 700;
      me.energy = 50;
      me.regenDelay = 9;
      m.players[1].energy = 50;
      m.players[1].regenDelay = 9;
      g.t = 1;
      quiet(m);
      expect(me.energy, kind).toBe(kind === 'pulse_mender' ? 85 : 25);
      expect(m.players[1].energy, kind).toBe(50);
    }
  });
  it('cubs steal boost from whoever stands still and pay whoever slides through them', () => {
    for (const slide of [false, true]) {
      const { m, me } = facing('shard_brood');
      me.x = 700;
      me.y = 700;
      me.energy = 50;
      me.regenDelay = 9;
      m.guests!.cubs = [{ x: 712, y: 700, vx: 0, vy: 0, t: 100 }];
      if (slide) me.slideT = 5;
      quiet(m);
      expect(me.energy).toBe(slide ? 62 : 36);
      expect(m.guests!.cubs.length).toBe(0);
    }
  });
  it('a hard shot or a supersonic ram sends it home and pays, a rolling core only bounces off', () => {
    for (const [speed, falls] of [
      [900, true],
      [300, false],
    ] as const) {
      const { m, g, me } = facing('null_herald');
      me.energy = 20;
      m.core.x = 1100;
      m.core.y = 700;
      m.core.vx = speed;
      m.core.vy = 0;
      m.touches.push({ p: 0, team: 0, tick: m.tick, kind: 1 });
      const evs = until(m, 'fall', 20);
      expect(g.st === 'fall').toBe(falls);
      expect(m.core.vx).toBeLessThan(0);
      if (falls) {
        expect(me.energy).toBe(TUNE.energyMax);
        expect(evs.some(e => e.t === 'guest' && e.what === 'fall' && e.p === 0)).toBe(true);
      }
    }
    const { m, g, me } = facing('pulse_mender');
    me.x = g.x - 60;
    me.y = g.y;
    me.sonic = 20;
    quiet(m);
    expect(g.st).toBe('fall');
  });
  it('a goal clears the pitch, and what is marked lies on the field', () => {
    const m = make('guests', 9);
    for (let i = 0; i < 60 * 60; i++) {
      quiet(m);
      const g = m.guests!.one;
      if (!g) continue;
      expect(g.x).toBeGreaterThan(0);
      expect(g.x).toBeLessThan(FIELD.w);
      if (g.st !== 'warn') expect(threatens(g, g.x, g.y)).toBe(false);
    }
    while (!m.guests!.one) quiet(m);
    m.core.x = FIELD.w + 10;
    m.core.y = FIELD.h / 2;
    m.core.vx = 900;
    for (let i = 0; i < 2000 && m.phase !== 'countdown'; i++) quiet(m);
    expect(m.guests!.one).toBeNull();
  });
  it('every guest has a name, a hint and its drawn frames', () => {
    for (const k of [...GUESTS, 'shardling'])
      for (const f of [...Array(8).keys()].map(i => `f${i}`).concat([...Array(6).keys()].map(i => `d${i}`)))
        expect(existsSync(`public/art/b22/${k}_${f}.png`), `${k}_${f}`).toBe(true);
    for (const k of GUESTS) expect(GUEST_TEXT[k].name && GUEST_TEXT[k].does).toBeTruthy();
  });
});
