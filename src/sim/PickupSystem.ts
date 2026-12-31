import type { GameState } from './GameState';
import { distanceSquared, normalize } from '../core/Math';
import { gainXp } from './UpgradeSystem';
import { techShard } from './techniques';
import { STREAK } from './Streak';
import { slotPlayer, standing } from './CoopSystem';
/** Co-op magnet, once per tick: every crystal ages and drifts to the nearest standing fighter whose own pickup range reaches it. */
export function partyMagnet(state: GameState, dt: number) {
  const n = state.party!.slots.length;
  for (const pickup of state.pickups) {
    pickup.age += dt;
    let to: GameState['player'] | null = null,
      best = Infinity;
    for (let i = 0; i < n; i++) {
      if (!standing(state, i)) continue;
      const q = slotPlayer(state, i),
        d = distanceSquared(q.x, q.y, pickup.x, pickup.y);
      if ((pickup.pull || d <= (q.pickupRadius + 55) ** 2) && d < best) {
        best = d;
        to = q;
      }
    }
    if (to) {
      const dir = normalize(to.x - pickup.x, to.y - pickup.y);
      const travel = (pickup.pull ? STREAK.pull : 420) * dt;
      pickup.x += dir.x * travel;
      pickup.y += dir.y * travel;
    }
  }
}
export function collectPickups(state: GameState, dt: number, onLevelUp: () => void) {
  const p = state.player;
  for (const pickup of state.pickups) {
    pickup.age += dt;
    if (pickup.pull || distanceSquared(p.x, p.y, pickup.x, pickup.y) <= (p.pickupRadius + 55) ** 2) {
      const dir = normalize(p.x - pickup.x, p.y - pickup.y);
      const travel = (pickup.pull ? STREAK.pull : 420) * dt;
      pickup.x += dir.x * travel;
      pickup.y += dir.y * travel;
    }
    if (distanceSquared(p.x, p.y, pickup.x, pickup.y) <= (p.radius + 13) ** 2) {
      pickup.age = 999;
      state.impacts.push({ id: state.nextId++, kind: 'xp', x: pickup.x, y: pickup.y, ttl: 0.2, life: 0.2 });
      techShard(state);
      gainXp(state, pickup.xp, onLevelUp);
      if (state.phase !== 'running') break;
    }
  }
  state.pickups = state.pickups.filter(pickup => pickup.age < 45);
}
