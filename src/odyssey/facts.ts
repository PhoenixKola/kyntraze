import type { GameState } from '../sim/GameState';
/** The save-facing summary of a journey: the realms visited in order plus the finale modifier (the route key), the guardians felled and the lore ids found. */
export function odysseyFacts(s: GameState) {
  const od = s.odyssey!,
    route = od.nodes.filter(n => n.kind === 'primary').map(n => n.realm as string);
  const key = od.mod ? [...route, od.mod].join('>') : [...route, 'none'].join('>');
  return {
    route: key,
    mod: od.mod as string | null,
    archive: od.archive.done,
    guardians: od.guardians.map(g => String(g)),
    lore: od.discoveries.filter(d => /^[a-z]+:[a-z_:]{2,24}$/.test(d)).slice(0, 12),
  };
}
