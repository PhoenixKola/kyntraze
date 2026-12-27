/** Who took health from the player this run, for the results screen. Written by damagePlayer and never read by the rules. */
import type { EnemyKind } from '../content/enemies';
import type { GameState } from './GameState';

/** `zone`: the arena itself. `fracture`: a Living Fractures event. `lost`: a shot or mark whose owner had already fallen. */
export type Hurter = EnemyKind | 'zone' | 'fracture' | 'lost';
export interface Toll {
  by: Partial<Record<Hurter, number>>;
  last: { who: Hurter; src: string } | null;
}
/** hits that do not carry an owner, by the only foe that lands them */
const SOLE: Record<string, EnemyKind> = { bolt: 'ranged', orb: 'cantor', prism: 'seraph', slam: 'bruiser', rush: 'warden' };

export function noteHurt(s: GameState, lost: number, src: string, owner?: number) {
  if (lost <= 0) return;
  const foe = owner ? s.enemies.find(e => e.id === owner)?.kind : undefined,
    who: Hurter = foe ?? (src.startsWith('lf_') ? 'fracture' : owner === 0 ? 'zone' : (SOLE[src] ?? 'lost'));
  s.toll ??= { by: {}, last: null };
  s.toll.by[who] = (s.toll.by[who] ?? 0) + lost;
  s.toll.last = { who, src };
}
