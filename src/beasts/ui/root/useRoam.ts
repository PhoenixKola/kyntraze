import { useCallback, useEffect, useMemo, useRef } from 'react';
import { wildTable } from '../../content/campaign';
import { HUNT_BY_ID } from '../../content/hunts';
import { activeHunt, huntCreature, huntSeed, huntSteps, lostHunt, readTrack, TRACKS } from '../../core/hunt';
import { Rng, hash32 } from '../../core/rng';
import { RARE_CHANCE, wildCreature } from '../../core/session';
import type { ZoneId } from '../../core/types';
import { sfx } from '../../presentation/audio';
import { areaOf } from '../../world/areaData';
import { ROAM, fieldOf, heading, newRoamer, placeIn, stepRoamers, trackAt, type Keeper, type Roamer } from '../../world/roam';
import { dist, type Pt } from '../../world/walk';
import type { Battles } from './useBattles';
import type { Journey } from './useJourney';

const RESPAWN = 24;
interface Store {
  zone: ZoneId | null;
  list: Roamer[];
  seq: number;
  rng: Rng;
  /** seconds until the next one comes */ next: number;
  /** a moment of peace after a battle or an arrival */ peace: number;
  /** who the keeper fights right now, and how many battles there had been */ with: { id: number; battles: number; wins: number } | null;
  trail: { seed: string; at: Pt[] } | null;
}
/** Who lives on the map, across battles and menus. The map draws them and asks for the next moment. */
export function useRoam({ journey, battles }: { journey: Journey; battles: Battles }) {
  const { jr, edit, flash } = journey,
    { startWild } = battles;
  const store = useRef<Store>({ zone: null, list: [], seq: 1, rng: new Rng(1), next: RESPAWN, peace: 1.5, with: null, trail: null });
  const add = useCallback(
    (keeper: Pt, away?: number) => {
      const s = store.current,
        j = jr.current!,
        area = areaOf(j.zone);
      if (!area.grass.length || !wildTable(j.zone).length) return;
      const homes = area.grass
        .map((_, i) => ({ i, n: s.list.filter(r => r.home === i).length + s.rng.next() * 0.9 }))
        .sort((a, b) => a.n - b.n);
      let at: Pt | null = null,
        home = -1;
      for (const h of homes) {
        at = placeIn(area, h.i, s.rng, keeper, away);
        home = h.i;
        if (at) break;
      }
      if (!at) return;
      const f = fieldOf(j.team),
        hidden = s.rng.next() < 0.18,
        rare = RARE_CHANCE * (f.bright ? 2 : 1) * (hidden ? 2 : 1),
        one = wildCreature(j, j.zone, s.rng, rare);
      if (!one) return;
      const foes = [one];
      if (j.zone !== 'haven' && j.team.length > 1 && s.rng.next() < 0.34) {
        const two = wildCreature(j, j.zone, s.rng, rare);
        if (two) foes.push({ ...two, uid: 'wild2' });
      }
      s.list.push(newRoamer(s.seq++, foes, home, at, s.rng, hidden ? { hidden: true } : {}));
    },
    [jr],
  );
  /** called when the map opens: a new realm is peopled, a finished battle takes its creature away */
  const enter = useCallback(
    (keeper: Pt) => {
      const s = store.current,
        j = jr.current!;
      s.peace = 1.6;
      if (s.with) {
        const { id, battles: n, wins } = s.with,
          r = s.list.find(x => x.id === id);
        if (r && j.records.battles > n) {
          if (j.records.wins > wins) s.list = s.list.filter(x => x !== r);
          else Object.assign(r, { mode: 'tired', t: 4, calm: 9, heed: 0 });
        }
        s.with = null;
      }
      if (s.zone !== j.zone) {
        s.zone = j.zone;
        s.list = [];
        s.rng = new Rng(hash32(j.seed, j.zone, Date.now()));
        s.next = RESPAWN;
        for (let i = 0; i < ROAM.count; i++) add(keeper);
      }
    },
    [add, jr],
  );
  /** where the tracks of this realm's named creature lie */
  const trail = useCallback((): { at: Pt[]; step: number } | null => {
    const j = jr.current!,
      h = activeHunt(j, j.zone),
      s = store.current;
    if (!h) return null;
    const seed = huntSeed(j, h);
    if (s.trail?.seed !== seed) {
      const area = areaOf(j.zone),
        rng = new Rng(hash32(j.seed, seed)),
        at: Pt[] = [];
      for (let i = 0; i <= TRACKS; i++) at.push(trackAt(area, rng, at[i - 1] ?? area.spawn));
      s.trail = { seed, at };
    }
    return { at: s.trail!.at, step: huntSteps(j, h) };
  }, [jr]);
  const step = useCallback(
    (dt: number, k: Keeper): boolean => {
      const s = store.current,
        j = jr.current!,
        area = areaOf(j.zone),
        f = fieldOf(j.team);
      if (s.zone !== j.zone) return false;
      let fresh = false;
      s.peace = Math.max(0, s.peace - dt);
      s.next -= dt;
      if (s.next <= 0) {
        s.next = RESPAWN;
        if (s.list.filter(r => !r.hunt).length < ROAM.count) {
          add(k.at, 330);
          fresh = true;
        }
      }
      const h = activeHunt(j, j.zone),
        t = h && trail(),
        prey = s.list.find(r => r.hunt);
      if (prey && (!h || !t || t.step < TRACKS)) {
        s.list = s.list.filter(r => r !== prey);
        fresh = true;
      }
      if (h && t) {
        if (t.step >= TRACKS && !prey) {
          s.list.push(newRoamer(s.seq++, [huntCreature(h)], -1, { ...t.at[TRACKS] }, s.rng, { hunt: h.id, nature: h.nature }));
          fresh = true;
        } else if (t.step < TRACKS && dist(k.at, t.at[t.step]) < 62) {
          let n = 0;
          edit(x => {
            n = readTrack(x, h);
          });
          sfx('hold');
          const way = heading(t.at[n - 1], t.at[n]);
          flash(
            n < TRACKS
              ? `Tracks of ${h.name}, ${n} of ${TRACKS}. They lead ${way}.`
              : `${h.name} is close, to the ${way}. ${h.nature === 'shy' ? 'Go quietly.' : 'Be ready.'}`,
          );
          fresh = true;
        }
      }
      const modes = s.list.map(r => r.mode).join(),
        out = stepRoamers(s.list, dt, k, area, f, s.rng, s.peace > 0);
      for (const e of out.events) {
        if (e.k === 'notice') sfx('ui');
        if (e.k === 'gone') {
          s.list = s.list.filter(r => r !== e.r);
          if (e.r.hunt) {
            const hunt = HUNT_BY_ID[e.r.hunt];
            edit(x => lostHunt(x, hunt));
            flash(`${hunt.name} slipped away. Find its tracks again.`);
          }
        }
      }
      if (out.met) {
        const { r, edge } = out.met;
        s.with = { id: r.id, battles: j.records.battles, wins: j.records.wins };
        s.peace = 3;
        void startWild(r.foes, {
          ...(edge === 'even' ? {} : { jump: edge === 'mine' ? 0 : 1 }),
          ...(f.breaker ? { breaker: true } : {}),
          ...(r.hunt ? { hunt: r.hunt } : {}),
        });
      }
      return fresh || out.events.length > 0 || modes !== s.list.map(r => r.mode).join();
    },
    [add, edit, flash, jr, startWild, trail],
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __BS_ROAM__?: unknown };
    w.__BS_ROAM__ = { store, trail };
    return () => {
      delete w.__BS_ROAM__;
    };
  }, [trail]);
  return useMemo(() => ({ list: () => store.current.list, enter, step, trail }), [enter, step, trail]);
}
export type Roam = ReturnType<typeof useRoam>;
