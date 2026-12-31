import { describe, expect, it } from 'vitest';
import { HUNT_IDS } from '../../tactics/content/encounters';
import { AREAS, REACH, move, route, walkable } from '../../tactics/campaign/areas';
import { AREA_IDS, QUESTS, STEPS, TRIALS } from '../../tactics/campaign/steps';
import { ENCOUNTERS } from '../../tactics/content';
import { SPEAKER } from '../../tactics/campaign/state';

describe('campaign maps', () => {
  it('lets the party walk from every entrance to everything in the area', () => {
    for (const id of AREA_IDS) {
      const a = AREAS[id];
      expect(walkable(a, a.spawn[0], a.spawn[1]), `${id} spawn`).toBe(true);
      const points = [
        ['gate', a.gate],
        ['rest', a.rest],
        ...Object.entries(a.npcs),
        ...Object.entries(a.markers),
        ...Object.entries(a.parts),
      ] as [string, [number, number]][];
      for (const [name, p] of points) expect(route(a, a.spawn, p, REACH - 24), `${id}: no route to ${name}`).not.toBeNull();
    }
  });
  it('has a place for every story fight, trial, quest part and quest giver', () => {
    for (const s of STEPS)
      if (s.kind === 'battle') {
        expect(AREAS[s.area].markers[s.encounter], s.encounter).toBeDefined();
      }
    for (const t of TRIALS) expect(AREAS[t.area].markers[t.encounter], t.encounter).toBeDefined();
    for (const q of QUESTS) {
      for (const p of q.parts) expect(AREAS[q.area].parts[p], p).toBeDefined();
      if (q.giver) {
        expect(AREAS[q.area].npcs[q.giver]).toBeDefined();
        expect(SPEAKER[q.giver]).toBeDefined();
      }
    }
    const placed = new Set([...STEPS.flatMap(s => (s.kind === 'battle' ? [s.encounter] : [])), ...TRIALS.map(t => t.encounter)]);
    expect([...placed].sort()).toEqual(
      Object.keys(ENCOUNTERS)
        .filter(id => !HUNT_IDS.includes(id))
        .sort(),
    );
  });
  it('never walks off the floor', () => {
    for (const id of AREA_IDS) {
      const a = AREAS[id];
      for (let dir = 0; dir < 16; dir++) {
        let [x, y] = a.spawn;
        for (let i = 0; i < 400; i++) {
          [x, y] = move(a, x, y, Math.cos((dir / 16) * Math.PI * 2) * 7, Math.sin((dir / 16) * Math.PI * 2) * 7);
          expect(walkable(a, x, y)).toBe(true);
        }
      }
    }
  });
});
