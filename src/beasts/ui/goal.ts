/** What to do next, for the goal line, the glowing marker and the glowing exit. Presentation only: it reads the journal and changes nothing. */
import type { ZoneId } from '../core/types';
import type { Journal } from '../core/progress';
import { zoneOpen } from '../core/session';
import { ZONE_BY_ID } from '../content/campaign';
import { QUESTS } from '../content/quests';
import { OPPONENT_BY_ID } from '../content/opponents';
import { areaOf } from '../world/areaData';

const ROAD = [
  'guardian_canopy',
  'guardian_ashen',
  'guardian_basin',
  'guardian_spire',
  'guardian_quarry',
  'guardian_rift',
  'heart_avatar',
  'heart_seraph',
];
const SEAL: Record<string, string> = { canopy: 'Canopy Seal', ashen: 'Ashen Seal', basin: 'Tide Seal', spire: 'Storm Seal' };
export interface Goal {
  text: string;
  zone?: ZoneId;
  opponent?: string;
}
export function goalOf(j: Journal): Goal {
  const id = ROAD.find(o => !j.beaten.includes(o)),
    o = id ? OPPONENT_BY_ID[id] : undefined;
  if (o) return { text: o.seal ? `Win the ${SEAL[o.seal]} from the ${o.name}` : `Face the ${o.name}`, zone: o.zone, opponent: o.id };
  const q = QUESTS.find(x => j.quests[x.id] === 'open');
  return q ? { text: `${q.name}: ${q.goal}`, zone: q.zone } : { text: 'Every realm is mended. Wander, bind and train.' };
}
/** The exit of `from` that starts the shortest open road to `to`. */
export function exitToward(j: Journal, from: ZoneId, to: ZoneId): string | null {
  const seen = new Set<ZoneId>([from]);
  let front: { zone: ZoneId; exit: string | null }[] = [{ zone: from, exit: null }];
  while (front.length) {
    const next: typeof front = [];
    for (const f of front)
      for (const e of areaOf(f.zone).exits) {
        if (seen.has(e.to) || !zoneOpen(j, e.to).open) continue;
        seen.add(e.to);
        const exit = f.exit ?? e.id;
        if (e.to === to) return exit;
        next.push({ zone: e.to, exit });
      }
    front = next;
  }
  return null;
}
export const zoneName = (z: ZoneId) => ZONE_BY_ID[z].name;
