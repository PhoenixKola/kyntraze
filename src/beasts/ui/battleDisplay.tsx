import type { Affinity, StatusId } from '../core/types';
import { type BattleState, affOf } from '../core/battle';
import { useState, useEffect } from 'react';

export type Mood = 'meadow' | 'ember' | 'water' | 'storm' | 'stone' | 'rift';
export const MOOD_OF: Record<string, Mood> = {
  haven: 'meadow',
  canopy: 'meadow',
  ashen: 'ember',
  basin: 'water',
  spire: 'storm',
  quarry: 'stone',
  rift: 'rift',
  heart: 'rift',
};
/** What the screen shows of a battle, creature by creature. It follows the events, so it can lag behind the rules. */
export interface Disp {
  active: [number[], number[]];
  u: [UnitDisp[], UnitDisp[]];
  res: [number, number];
  turn: number;
}
export interface UnitDisp {
  hp: number;
  fainted: boolean;
  energy: number;
  st: StatusId[];
  ward: boolean;
  poise: number;
  poiseMax: number;
  broken: boolean;
  charging: string | null;
  cover: boolean;
  aff: Affinity;
  phase: number;
}
export const snap = (s: BattleState): Disp => {
  const side = (n: 0 | 1) =>
    s.sides[n].fighters.map(
      (f): UnitDisp => ({
        hp: f.hp,
        fainted: f.fainted,
        energy: f.energy,
        st: (Object.keys(f.st) as StatusId[]).filter(k => f.st[k]),
        ward: f.wardAmt > 0,
        poise: f.poise,
        poiseMax: f.poiseMax,
        broken: f.broken > 0,
        charging: f.charging,
        cover: !!f.cover,
        aff: affOf(f),
        phase: f.boss?.phase ?? 0,
      }),
    );
  return {
    active: [[...s.sides[0].active], [...s.sides[1].active]],
    u: [side(0), side(1)],
    res: [s.sides[0].res, s.sides[1].res],
    turn: s.turn,
  };
};
export const STATUS_PHRASE: Record<StatusId, string> = {
  scorch: 'is scorched',
  snare: 'is snared',
  daze: 'is dazed',
  ward: 'is warded',
  exposed: 'is exposed',
  mend: 'is mending',
  silence: 'is silenced',
};
export function Countdown({ deadline }: { deadline: number | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  return (
    <span role="img" className={`bs-clock ${left <= 8 ? 'hot' : ''}`} data-testid="bs-clock" aria-label={`${left} seconds left`}>
      {left}s
    </span>
  );
}
