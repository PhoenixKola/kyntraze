/** Wild creatures that live on the map. They graze, look around, hunt or run; whoever comes from behind and quietly begins the battle with an advantage, whoever is caught from behind begins it off balance. Pure: the caller owns time and chance. */
import { SPECIES_BY_ID } from '../content/species';
import type { Creature } from '../core/types';
import type { Rng } from '../core/rng';
import type { Area } from './areas';
import { dist, inPoly, slide, walkable, type Pt } from './walk';

export type Nature = 'bold' | 'shy' | 'calm';
export type RoamMode = 'graze' | 'walk' | 'sleep' | 'notice' | 'chase' | 'flee' | 'tired' | 'watch';
export interface Roamer {
  id: number;
  /** one, or two that walk together */ foes: Creature[];
  at: Pt;
  /** the patch it lives in; -1 when it has none */ home: number;
  den: Pt;
  dir: number;
  nature: Nature;
  mode: RoamMode;
  /** time left in this mode */ t: number;
  goal: Pt | null;
  /** 0 to 1: how sure it is that somebody is there */ heed: number;
  /** a shape in the grass; what it is shows only up close */ hidden?: boolean;
  hunt?: string;
  /** just escaped from: it leaves the keeper alone for a while */ calm: number;
}
/** "Ashsprite and Flintusk", or "two Zephyrlets" */
export const packName = (foes: { nick: string; species: string }[]): string => {
  const n = foes.map(f => f.nick || SPECIES_BY_ID[f.species].name);
  return n.length > 1 && n[0] === n[1] ? `two ${n[0]}s` : n.join(' and ');
};
/** What the talents of the team do in the field. */
export interface Field {
  /** mistguide: noticed later */ quiet: boolean;
  /** glide: walks faster */ fleet: boolean;
  /** wade: pursuers give up sooner */ slippery: boolean;
  /** lumen: rare colours twice as often */ bright: boolean;
  /** trailsight: reads tracks and shapes in the grass from afar */ tracker: boolean;
  /** fracture: an ambush cracks more of the stance */ breaker: boolean;
}
export const fieldOf = (team: Pick<Creature, 'species'>[]): Field => {
  const has = (t: string) => team.some(c => SPECIES_BY_ID[c.species].talent === t);
  return {
    quiet: has('mistguide'),
    fleet: has('glide'),
    slippery: has('wade'),
    bright: has('lumen'),
    tracker: has('trailsight'),
    breaker: has('fracture'),
  };
};
export const natureOf = (species: string): Nature => {
  const r = SPECIES_BY_ID[species].role;
  return r === 'assault' || r === 'control' ? 'bold' : r === 'bulwark' ? 'calm' : 'shy';
};
export const ROAM = { count: 5, touch: 44, sight: 205, sneakSight: 120, back: 62, chase: 430, flee: 350, walk: 58, leash: 430 } as const;
const HALF = Math.PI * 0.42;
const turn = (a: number, b: number) => Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
const toward = (a: Pt, b: Pt) => Math.atan2(b.y - a.y, b.x - a.x);

/** A free place inside a patch of grass, away from the keeper; around the patch when the patch itself is full of people. */
export function placeIn(area: Area, home: number, rng: Rng, keeper: Pt, away = 230): Pt | null {
  const poly = area.grass[home];
  if (!poly) return null;
  const xs = poly.map(p => p.x),
    ys = poly.map(p => p.y),
    x0 = Math.min(...xs),
    y0 = Math.min(...ys),
    w = Math.max(...xs) - x0,
    h = Math.max(...ys) - y0,
    free = (p: Pt) => walkable(p, area.walk) && dist(p, keeper) > away && area.spots.every(s => dist(s.at, p) > 74);
  for (let k = 0; k < 40; k++) {
    const p = { x: x0 + rng.next() * w, y: y0 + rng.next() * h };
    if (inPoly(p, poly) && free(p)) return p;
  }
  for (let k = 0; k < 40; k++) {
    const p = { x: x0 - 90 + rng.next() * (w + 180), y: y0 - 70 + rng.next() * (h + 140) };
    if (free(p)) return p;
  }
  return null;
}
export function newRoamer(id: number, foes: Creature[], home: number, at: Pt, rng: Rng, o: Partial<Roamer> = {}): Roamer {
  return {
    id,
    foes,
    at,
    home,
    den: at,
    dir: rng.next() * Math.PI * 2,
    nature: natureOf(foes[0].species),
    mode: rng.next() < 0.16 && !o.hunt ? 'sleep' : 'graze',
    t: 1 + rng.next() * 3,
    goal: null,
    heed: 0,
    calm: 0,
    ...o,
  };
}
export interface Keeper {
  at: Pt;
  dir: number;
  sneaking: boolean;
  moving: boolean;
}
/** Does it see or hear the keeper right now? */
export function senses(r: Roamer, k: Keeper, f: Field): boolean {
  if (r.mode === 'sleep') return !k.sneaking && k.moving && dist(r.at, k.at) < ROAM.back;
  const d = dist(r.at, k.at),
    front = turn(r.dir, toward(r.at, k.at)) < HALF,
    reach = (front ? (k.sneaking ? ROAM.sneakSight : ROAM.sight) : k.sneaking || !k.moving ? 0 : ROAM.back + 34) * (f.quiet ? 0.7 : 1);
  return d < reach;
}
/** How a battle that begins now would begin. */
export function advantage(r: Roamer, k: Keeper): 'mine' | 'theirs' | 'even' {
  if (r.mode === 'graze' || r.mode === 'walk' || r.mode === 'sleep' || r.mode === 'tired') return r.heed < 0.6 ? 'mine' : 'even';
  if (r.mode === 'flee') return 'mine';
  // it caught the keeper from behind, unless they turned to face it
  if (r.mode === 'chase' && turn(k.dir, toward(k.at, r.at)) > Math.PI * 0.5) return 'theirs';
  return 'even';
}
export type RoamEvent = { k: 'notice' | 'gone' | 'tired'; r: Roamer };
export interface RoamStep {
  events: RoamEvent[];
  met: { r: Roamer; edge: 'mine' | 'theirs' | 'even' } | null;
}
function move(r: Roamer, to: Pt, speed: number, dt: number, area: Area): boolean {
  const d = dist(r.at, to);
  if (d < 5) return false;
  r.dir = toward(r.at, to);
  const s = Math.min(d, speed * dt),
    np = slide(r.at, Math.cos(r.dir) * s, Math.sin(r.dir) * s * 0.85, area.walk);
  const moved = dist(np, r.at);
  r.at = np;
  return moved > s * 0.2;
}
const set = (r: Roamer, mode: RoamMode, t: number) => {
  r.mode = mode;
  r.t = t;
  r.goal = null;
};
/** Moves every creature by `dt` seconds. Creatures that got away are taken out of the list by the caller. */
export function stepRoamers(list: Roamer[], dt: number, k: Keeper, area: Area, f: Field, rng: Rng, safe: boolean): RoamStep {
  const events: RoamEvent[] = [];
  let met: RoamStep['met'] = null;
  for (const r of list) {
    r.t -= dt;
    r.calm = Math.max(0, r.calm - dt);
    const d = dist(r.at, k.at),
      see = !safe && r.calm <= 0 && senses(r, k, f);
    if (r.mode === 'chase') {
      const lost = d > ROAM.leash || dist(r.at, r.den) > ROAM.leash;
      if (r.t <= 0 || lost || safe || !move(r, k.at, ROAM.chase, dt, area)) {
        set(r, 'tired', 2.6);
        r.heed = 0;
        r.calm = 2.4;
        events.push({ k: 'tired', r });
      }
    } else if (r.mode === 'flee') {
      const away = toward(k.at, r.at);
      if (!r.goal || !move(r, r.goal, ROAM.flee, dt, area)) {
        const bend = away + (rng.next() - 0.5) * 1.6;
        r.goal = { x: r.at.x + Math.cos(bend) * 160, y: r.at.y + Math.sin(bend) * 120 };
      }
      if (r.t <= 0) events.push({ k: 'gone', r });
    } else if (r.mode === 'notice') {
      r.dir = toward(r.at, k.at);
      if (r.t <= 0) {
        if (r.nature === 'bold') set(r, 'chase', f.slippery ? 1.6 : 3);
        else if (r.nature === 'shy') set(r, 'flee', 1.7);
        else set(r, 'watch', 3);
      }
    } else {
      r.heed = Math.max(0, Math.min(1, r.heed + (see ? dt * (d < 120 ? 2.8 : 1.5) : -dt * 0.6)));
      if (r.mode === 'watch') {
        r.dir = toward(r.at, k.at);
        if (r.t <= 0 && !see) set(r, 'graze', 2);
      } else if (r.heed >= 1) {
        set(r, 'notice', 0.55);
        events.push({ k: 'notice', r });
      } else if (r.heed > 0.35 && see) {
        // it lifts its head: one breath to stand still or slip behind it
        if (r.mode === 'walk') set(r, 'graze', 1.5);
      } else if (r.mode === 'walk') {
        if (!r.goal || !move(r, r.goal, ROAM.walk, dt, area)) set(r, 'graze', 1.5 + rng.next() * 3);
      } else if (r.t <= 0) {
        if (r.mode === 'sleep') r.t = 3;
        else {
          const spot = placeIn(area, r.home, rng, k.at, 0) ?? {
            x: r.den.x + (rng.next() - 0.5) * 130,
            y: r.den.y + (rng.next() - 0.5) * 80,
          };
          set(r, 'walk', 6);
          r.goal = spot;
        }
      } else if (r.mode === 'graze' && rng.next() < dt * 0.35) r.dir += (rng.next() - 0.5) * 2.4;
    }
    if (!met && !safe && r.calm <= 0 && dist(r.at, k.at) < ROAM.touch) met = { r, edge: advantage(r, k) };
  }
  return { events, met };
}
/** A place for the next track: on a path, clear of markers and roads, far from the last one. */
export function trackAt(area: Area, rng: Rng, last: Pt): Pt {
  let best = area.spawn,
    top = -1;
  for (let n = 0; n < 500; n++) {
    const p = { x: 130 + rng.next() * 1276, y: 190 + rng.next() * 740 };
    if (!walkable(p, area.walk, 0) || area.spots.some(s => dist(s.at, p) < 100) || area.exits.some(e => dist(e.at, p) < 130)) continue;
    const d = Math.min(560, dist(p, last)) + rng.next() * 120;
    if (d > top) {
      top = d;
      best = p;
    }
  }
  return best;
}
/** "north-east" and so on, for the words beside a track */
export const heading = (a: Pt, b: Pt): string => {
  const x = b.x - a.x,
    y = b.y - a.y,
    v = Math.abs(y) > Math.abs(x) * 0.4 ? (y < 0 ? 'north' : 'south') : '',
    h = Math.abs(x) > Math.abs(y) * 0.4 ? (x < 0 ? 'west' : 'east') : '';
  return v && h ? `${v}-${h}` : v || h;
};
