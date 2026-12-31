import { describe, expect, it } from 'vitest';
import { wildTable, ZONE_INFO } from '../../beasts/content/campaign';
import { HUNTS } from '../../beasts/content/hunts';
import { CHARM } from '../../beasts/content/perks';
import { SPECIES_BY_ID } from '../../beasts/content/species';
import {
  activeHunt,
  denReady,
  enterDen,
  finishHunt,
  huntCreature,
  huntSteps,
  lostHunt,
  readTrack,
  REST,
  TRACKS,
} from '../../beasts/core/hunt';
import { newJournal } from '../../beasts/core/progress';
import { Rng } from '../../beasts/core/rng';
import type { Creature } from '../../beasts/core/types';
import { areaOf } from '../../beasts/world/areaData';
import {
  ROAM,
  advantage,
  fieldOf,
  heading,
  natureOf,
  newRoamer,
  placeIn,
  senses,
  stepRoamers,
  trackAt,
  type Keeper,
  type Roamer,
} from '../../beasts/world/roam';
import { dist, walkable } from '../../beasts/world/walk';

const beast = (species: string) => ({ species, nick: '', level: 5 }) as unknown as Creature;
const none = fieldOf([]);
const area = areaOf('haven'),
  mid = placeIn(area, 0, new Rng(4), { x: 0, y: 0 }, 0)!;
const one = (o: Partial<Roamer> = {}) =>
  newRoamer(1, [beast('cinderling')], 0, { ...mid }, new Rng(2), { mode: 'graze', dir: 0, t: 99, ...o });
const keeper = (x: number, o: Partial<Keeper> = {}): Keeper => ({
  at: { x: mid.x + x, y: mid.y },
  dir: 0,
  sneaking: false,
  moving: true,
  ...o,
});
const run = (r: Roamer, k: Keeper, secs: number, f = none) => {
  const rng = new Rng(3),
    seen: string[] = [];
  let met = null as ReturnType<typeof stepRoamers>['met'];
  for (let t = 0; t < secs && !met; t += 1 / 30) {
    const out = stepRoamers([r], 1 / 30, k, area, f, rng, false);
    seen.push(...out.events.map(e => e.k));
    met = out.met;
  }
  return { seen, met };
};

describe('creatures on the map', () => {
  it('every patch of every realm has room for one', () => {
    for (const z of ZONE_INFO) {
      const a = areaOf(z.id);
      if (!wildTable(z.id).length) continue;
      a.grass.forEach((_, i) => {
        const p = placeIn(a, i, new Rng(i + 5), a.spawn) ?? placeIn(a, i, new Rng(i + 50), a.spawn);
        expect(p, `${z.id} ${i}`).not.toBeNull();
        expect(walkable(p!, a.walk)).toBe(true);
      });
    }
  });
  it('sees what is in front of it, hears running feet behind it, and misses a sneaking keeper', () => {
    expect(senses(one(), keeper(150), none)).toBe(true);
    expect(senses(one(), keeper(-150), none)).toBe(false);
    expect(senses(one(), keeper(-80), none)).toBe(true);
    expect(senses(one(), keeper(-80, { sneaking: true }), none)).toBe(false);
    expect(senses(one(), keeper(150, { sneaking: true }), none)).toBe(false);
  });
  it('whoever comes from behind has the advantage', () => {
    expect(advantage(one(), keeper(-30))).toBe('mine');
    expect(advantage(one({ mode: 'chase' }), keeper(-30, { dir: Math.PI }))).toBe('theirs');
    expect(advantage(one({ mode: 'chase' }), keeper(-30, { dir: 0 }))).toBe('even');
  });
  it('bold ones give chase and shy ones run away', () => {
    expect(natureOf(Object.values(SPECIES_BY_ID).find(s => s.role === 'swift')!.id)).toBe('shy');
    const bold = one({ nature: 'bold' });
    const chased = run(bold, keeper(150), 4);
    expect(chased.seen).toContain('notice');
    expect(chased.met || chased.seen.includes('tired')).toBeTruthy();
    const shy = one({ nature: 'shy' }),
      far = run(shy, keeper(150), 6);
    expect(far.seen).toContain('gone');
    expect(far.met).toBeNull();
  });
  it('touching a creature that saw nothing begins a battle with the upper hand', () => {
    const { met } = run(one(), keeper(-ROAM.touch + 6, { sneaking: true }), 1);
    expect(met?.edge).toBe('mine');
  });
  it('talents of the team change what happens in the field', () => {
    const f = (t: string) => fieldOf([{ species: Object.values(SPECIES_BY_ID).find(s => s.talent === t)!.id }]);
    expect(f('mistguide').quiet && f('glide').fleet && f('wade').slippery && f('lumen').bright && f('trailsight').tracker).toBe(true);
    expect(senses(one(), keeper(180), none)).toBe(true);
    expect(senses(one(), keeper(180), f('mistguide'))).toBe(false);
  });
});

describe('hunts', () => {
  it('each has a realm, a charm and a creature of its own', () => {
    expect(new Set(HUNTS.map(h => h.zone)).size).toBe(HUNTS.length);
    for (const h of HUNTS) {
      expect(CHARM[h.charm]).toBeTruthy();
      expect(huntCreature(h)).toMatchObject({ species: h.species, nick: h.name, rare: true });
    }
  });
  it('three tracks, a meeting, a rest, and fresh tracks', () => {
    const j = newJournal('T'),
      h = HUNTS[0];
    expect(activeHunt(j, h.zone)).toBeNull();
    j.flags[h.needs] = 1;
    expect(activeHunt(j, h.zone)).toBe(h);
    for (let i = 1; i <= TRACKS + 1; i++) expect(readTrack(j, h)).toBe(Math.min(i, TRACKS));
    lostHunt(j, h);
    expect(huntSteps(j, h)).toBe(TRACKS - 1);
    expect(finishHunt(j, h).charm).toBe(h.charm);
    expect(j.charms[h.charm]).toBe(1);
    expect(activeHunt(j, h.zone)).toBeNull();
    j.records.battles += REST;
    expect(activeHunt(j, h.zone)).toBe(h);
    expect(finishHunt(j, h).charm).toBeUndefined();
    expect(j.charms[h.charm]).toBe(1);
  });
  it('tracks lie on paths and far apart', () => {
    for (const h of HUNTS) {
      const a = areaOf(h.zone),
        rng = new Rng(9);
      let last = a.spawn;
      for (let i = 0; i < 4; i++) {
        const p = trackAt(a, rng, last);
        expect(walkable(p, a.walk, 0), h.id).toBe(true);
        expect(dist(p, last), h.id).toBeGreaterThan(120);
        last = p;
      }
    }
    expect(heading({ x: 0, y: 0 }, { x: 90, y: -90 })).toBe('north-east');
    expect(heading({ x: 0, y: 0 }, { x: 0, y: 90 })).toBe('south');
  });
  it('a den rests between visits', () => {
    const j = newJournal('T');
    j.secrets.push('s1');
    expect(denReady(j, 's1')).toBe(true);
    enterDen(j, 's1');
    expect(denReady(j, 's1')).toBe(false);
    j.records.battles += 6;
    expect(denReady(j, 's1')).toBe(true);
  });
});
