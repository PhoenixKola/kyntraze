/** Loads the traced zone files (src/beasts/world/areas/*.json, 1536x1024 art space) into typed areas. */
import type { ZoneId } from '../core/types';
import type { Area, Exit, Spot } from './areas';
type Raw = {
  walk: number[][][];
  grass: number[][][];
  spawn: number[];
  exits: { id: string; at: number[]; to: ZoneId; arrive: number[]; label: string }[];
  spots: (Omit<Spot, 'at'> & { at: number[] })[];
};
const files = import.meta.glob('./areas/*.json', { eager: true, import: 'default' }) as Record<string, Raw>;
const pt = (a: number[]) => ({ x: a[0], y: a[1] });
export const AREAS: Partial<Record<ZoneId, Area>> = {};
for (const [path, r] of Object.entries(files)) {
  const zone = path.split('/').pop()!.replace('.json', '') as ZoneId;
  AREAS[zone] = {
    zone,
    walk: r.walk.map(p => p.map(pt)),
    grass: r.grass.map(p => p.map(pt)),
    spawn: pt(r.spawn),
    exits: r.exits.map((e): Exit => ({ id: e.id, at: pt(e.at), to: e.to, arrive: pt(e.arrive), label: e.label })),
    spots: r.spots.map((s): Spot => ({ ...s, at: pt(s.at) })),
  };
}
export const areaOf = (z: ZoneId): Area => AREAS[z] ?? AREAS.haven!;
