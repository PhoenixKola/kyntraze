import { useCallback, useState } from 'react';
import type { BattleState } from '../../core/battle';
import { refreshFlags } from '../../core/session';
import { hash32 } from '../../core/rng';
import { floorBattle, floorFoe, settleFloor, startClimb, type Climbed } from '../../core/tower';
import { sfx } from '../../presentation/audio';
import { rareUrl } from '../rare';
import { clone } from './shared';
import type { Journey } from './useJourney';
/** A climb in the Echo Tower: starting it, one battle for each floor, and what a floor leaves behind. */
export function useTower({ journey }: { journey: Journey }) {
  const { jr, edit, commit, setBattle, setScreen } = journey,
    [done, setDone] = useState<Climbed | null>(null);
  const fight = useCallback(() => {
    if (!jr.current!.tower.run)
      edit(j => {
        j.tower.run = startClimb(j);
      });
    const j = jr.current!,
      run = j.tower.run!,
      seed = hash32(run.seed, run.floor, j.records.battles),
      o = floorFoe(run);
    setDone(null);
    setBattle({ state: floorBattle(j, run, seed), zone: j.zone, opponent: o, title: o.name, seed, tower: true });
    setScreen('battle');
    sfx('switch');
  }, [jr, edit, setBattle, setScreen]);
  const onFloorDone = useCallback(
    (final: BattleState) => {
      const j = clone(jr.current!),
        r = settleFloor(j, final);
      refreshFlags(j);
      if (r.prize?.gift) void rareUrl(r.prize.gift.creature.species);
      commit(j);
      setBattle(null);
      setDone(r);
      setScreen('tower');
      if (r.won) sfx('win');
    },
    [jr, commit, setBattle, setScreen],
  );
  const stop = useCallback(
    () =>
      edit(j => {
        j.tower.run = null;
      }),
    [edit],
  );
  return { done, setDone, fight, onFloorDone, stop };
}
