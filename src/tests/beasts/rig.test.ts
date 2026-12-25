import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import RIGS from '../../beasts/content/rigs.json';
import { SPECIES } from '../../beasts/content/species';
import { motionOf } from '../../beasts/content/motion';
import { buildMesh, buildRig, skin, solve, type Landmarks } from '../../beasts/rig/skin';
import { CLIP_SECONDS, pose } from '../../beasts/rig/clips';

const rigs = RIGS as unknown as Record<string, Landmarks>;
const art = [...readdirSync('public/art/beasts/sp'), ...readdirSync('public/art/beasts/gd')]
  .filter(f => f.endsWith('.webp'))
  .map(f => f.replace('.webp', ''));

describe('Beasts creature rigs', () => {
  it('every species and guardian picture has a rig, and every rig has a picture', () => {
    for (const a of art) expect(rigs[a], a).toBeTruthy();
    for (const id of Object.keys(rigs)) expect(art, id).toContain(id);
    for (const s of SPECIES) expect(rigs[s.art], s.id).toBeTruthy();
  });
  it('landmarks are inside the picture and chains are joints, not points', () => {
    for (const [id, l] of Object.entries(rigs)) {
      const pts = [l.hip, l.chest, l.head, ...(l.snout ? [l.snout] : []), ...l.chains.flatMap(([, p]) => p)];
      for (const p of pts) {
        expect(p[0], id).toBeGreaterThanOrEqual(0);
        expect(p[0], id).toBeLessThanOrEqual(1);
        expect(p[1], id).toBeGreaterThanOrEqual(0);
        expect(p[1], id).toBeLessThanOrEqual(1);
      }
      for (const [kind, p] of l.chains) {
        expect(['tail', 'leg', 'wing', 'fin', 'sway', 'horn', 'arm'], id).toContain(kind);
        expect(p.length, `${id} ${kind}`).toBeGreaterThanOrEqual(2);
      }
      expect(buildRig(l, 900, 700).bones.length, id).toBeLessThan(255);
    }
  });
  it('the rest pose reproduces the picture exactly and weights sum to one', () => {
    for (const [id, l] of Object.entries(rigs)) {
      const rig = buildRig(l, 900, 700),
        mesh = buildMesh(rig, () => true, 12, 12);
      for (let v = 0; v < mesh.weight.length; v += 3) expect(mesh.weight[v] + mesh.weight[v + 1] + mesh.weight[v + 2]).toBeCloseTo(1, 5);
      const out = skin(rig, mesh, solve(rig, new Float32Array(rig.bones.length)), new Float32Array(mesh.rest.length));
      for (let i = 0; i < out.length; i++) expect(Math.abs(out[i] - mesh.rest[i]), id).toBeLessThan(1e-3);
    }
  });
  it('every action moves the creature, stays within sane bends, and keeps the body planted', () => {
    for (const s of SPECIES) {
      const rig = buildRig(rigs[s.art], 900, 700),
        m = motionOf(s.id, s.family);
      for (const action of ['idle', 'attack', 'cast', 'hurt', 'down'] as const) {
        let moved = 0;
        for (let t = 0; t <= (action === 'idle' ? 3 : CLIP_SECONDS[action]); t += 0.05) {
          const a = pose(rig, action, t, t, m);
          for (let k = 0; k < a.length; k++) {
            expect(Math.abs(a[k]), `${s.id} ${action}`).toBeLessThan(0.9);
            moved = Math.max(moved, Math.abs(a[k]));
          }
          expect(Math.abs(a[0]), `${s.id} ${action} hip`).toBeLessThan(0.15);
        }
        expect(moved, `${s.id} ${action}`).toBeGreaterThan(0.03);
      }
    }
  });
  it('an attack starts and ends at rest, so beats join without a jump', () => {
    const rig = buildRig(rigs.cinderling, 900, 700);
    for (const action of ['attack', 'cast', 'hurt'] as const) {
      const end = pose(rig, action, CLIP_SECONDS[action], 0, 'prowl'),
        idle = pose(rig, 'idle', 0, 0, 'prowl');
      end.forEach((v, k) => expect(v).toBeCloseTo(idle[k] * 0.5, 2));
    }
  });
});
