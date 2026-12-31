/** The results screen's account of what the player's damage came from, biggest share first. */
import type { GameState } from '../sim/GameState';
import type { Means } from '../sim/dealt';

export interface DealtRow {
  id: Means;
  name: string;
  /** the key it is cast with, or null where a picture says it better */ key: string | null;
  art: string | null;
  dmg: number;
  /** share of everything dealt, 0..1 */ part: number;
}
const SAY: Record<Means, Pick<DealtRow, 'name' | 'key' | 'art'>> = {
  auto: { name: 'Basic attacks', key: null, art: 'ui/icons/impact.png' },
  q: { name: 'Q abilities', key: 'Q', art: null },
  e: { name: 'E abilities', key: 'E', art: null },
  r: { name: 'R abilities', key: 'R', art: null },
  v: { name: 'V technique', key: 'V', art: null },
  ult: { name: 'Ultimate', key: null, art: 'ui/icons/comet.png' },
  fam: { name: 'Familiar', key: null, art: 'ui/icons/gear_bond_knot.png' },
  tech: { name: 'Technique cards', key: null, art: 'ui/upgrades/starchain.png' },
  extra: { name: 'Relics and upgrades', key: null, art: 'ui/icons/gear_prism_edge.png' },
};
export function dealtView(s: GameState, most = 5): DealtRow[] {
  const all = (Object.entries(s.dealtBy ?? {}) as [Means, number][]).sort((a, b) => b[1] - a[1]),
    total = all.reduce((n, [, v]) => n + v, 0);
  return all
    .map(([id, v]) => ({ id, ...SAY[id], dmg: Math.round(v), part: v / total }))
    .filter(r => r.dmg > 0)
    .slice(0, most);
}
