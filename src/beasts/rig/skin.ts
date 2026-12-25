/** Presentation only: a 2D bone rig derived from a creature's authored landmarks, and CPU skinning of a grid mesh cut from its picture. Pure, no DOM. */
export type Pt = [number, number];
export type ChainKind = 'tail' | 'leg' | 'wing' | 'fin' | 'sway' | 'horn' | 'arm';
export interface Landmarks {
  hip: Pt;
  chest: Pt;
  head: Pt;
  snout?: Pt;
  chains: [ChainKind, Pt[]][];
}
export type Role = 'hip' | 'chest' | 'head' | ChainKind;
export interface Bone {
  role: Role;
  parent: number;
  pivot: Pt;
  end: Pt;
  /** position along its chain from the body (0 = root joint) and how many joints the chain has */
  depth: number;
  len: number;
  /** which chain of its kind (front legs, second tail, ...), for phase offsets */
  index: number;
  front: boolean;
}
export interface Rig {
  w: number;
  h: number;
  bones: Bone[];
}
export interface Mesh {
  rest: Float32Array;
  uv: Float32Array;
  tris: Uint16Array;
  bone: Uint8Array;
  weight: Float32Array;
}

const px = (p: Pt, w: number, h: number): Pt => [p[0] * w, p[1] * h];
const dist2 = (a: Pt, b: Pt) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

/** bones in parent-before-child order: hip, chest, head, then every chain joint */
export function buildRig(l: Landmarks, w: number, h: number): Rig {
  const hip = px(l.hip, w, h),
    chest = px(l.chest, w, h),
    head = px(l.head, w, h),
    snout = l.snout ? px(l.snout, w, h) : ([head[0] + (head[0] - chest[0]) * 0.25, head[1]] as Pt);
  const bones: Bone[] = [
    { role: 'hip', parent: -1, pivot: hip, end: chest, depth: 0, len: 1, index: 0, front: false },
    { role: 'chest', parent: 0, pivot: chest, end: head, depth: 0, len: 1, index: 0, front: true },
    { role: 'head', parent: 1, pivot: head, end: snout, depth: 0, len: 1, index: 0, front: true },
  ];
  const count: Partial<Record<ChainKind, number>> = {};
  for (const [kind, raw] of l.chains) {
    const pts = raw.map(p => px(p, w, h));
    if (pts.length < 2) continue;
    const near = (ids: number[]) => ids.reduce((b, i) => (dist2(bones[i].pivot, pts[0]) < dist2(bones[b].pivot, pts[0]) ? i : b), ids[0]);
    const anchor = kind === 'tail' ? 0 : kind === 'wing' || kind === 'arm' ? 1 : kind === 'leg' ? near([0, 1]) : near([0, 1, 2]);
    const index = count[kind] ?? 0;
    count[kind] = index + 1;
    let parent = anchor;
    for (let i = 0; i < pts.length - 1; i++) {
      bones.push({ role: kind, parent, pivot: pts[i], end: pts[i + 1], depth: i, len: pts.length - 1, index, front: anchor !== 0 });
      parent = bones.length - 1;
    }
  }
  return { w, h, bones };
}

function segDist2(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l = dx * dx + dy * dy,
    t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return dist2(p, [a[0] + dx * t, a[1] + dy * t]);
}

/** a grid over the picture, keeping only cells that hold paint (alpha sampled at `cols`x`rows`), each vertex bound to its three nearest bones */
export function buildMesh(rig: Rig, filled: (u: number, v: number) => boolean, cols = 28, rows = 28, pad = 0): Mesh {
  const keep: boolean[] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      let any = false;
      for (let sy = 0; sy <= 2 && !any; sy++)
        for (let sx = 0; sx <= 2 && !any; sx++) any = filled((i + sx / 2) / cols, (j + sy / 2) / rows);
      keep.push(any || (pad > 0 && neighbour(filled, i, j, cols, rows)));
    }
  const id = new Map<number, number>(),
    rest: number[] = [],
    uv: number[] = [],
    tris: number[] = [];
  const vert = (i: number, j: number) => {
    const k = j * (cols + 1) + i;
    let v = id.get(k);
    if (v === undefined) {
      v = rest.length / 2;
      id.set(k, v);
      rest.push((i / cols) * rig.w, (j / rows) * rig.h);
      uv.push(i / cols, j / rows);
    }
    return v;
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      if (keep[j * cols + i]) {
        const a = vert(i, j),
          b = vert(i + 1, j),
          c = vert(i, j + 1),
          d = vert(i + 1, j + 1);
        tris.push(a, b, c, b, d, c);
      }
  const n = rest.length / 2,
    bone = new Uint8Array(n * 3),
    weight = new Float32Array(n * 3),
    scale = Math.max(rig.w, rig.h);
  for (let v = 0; v < n; v++) {
    const p: Pt = [rest[v * 2], rest[v * 2 + 1]];
    const ds = rig.bones
      .map((b, k) => [k, Math.max(1e-6, segDist2(p, b.pivot, b.end) / (scale * scale))] as [number, number])
      .sort((x, y) => x[1] - y[1])
      .slice(0, 3);
    const ws = ds.map(([, d]) => 1 / (d * d + 1e-9)),
      sum = ws.reduce((a, b) => a + b, 0);
    ds.forEach(([k], i) => {
      bone[v * 3 + i] = k;
      weight[v * 3 + i] = ws[i] / sum;
    });
  }
  return { rest: new Float32Array(rest), uv: new Float32Array(uv), tris: new Uint16Array(tris), bone, weight };
}
function neighbour(filled: (u: number, v: number) => boolean, i: number, j: number, cols: number, rows: number) {
  for (const [di, dj] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ]) {
    const u = (i + di + 0.5) / cols,
      v = (j + dj + 0.5) / rows;
    if (u > 0 && u < 1 && v > 0 && v < 1 && filled(u, v)) return true;
  }
  return false;
}

/** world transform per bone from local angles (radians, screen y down) and a root offset */
export function solve(rig: Rig, angle: Float32Array, root: Pt = [0, 0]) {
  const n = rig.bones.length,
    rot = new Float32Array(n),
    pos = new Float32Array(n * 2);
  rig.bones.forEach((b, k) => {
    if (b.parent < 0) {
      rot[k] = angle[k];
      pos[k * 2] = b.pivot[0] + root[0];
      pos[k * 2 + 1] = b.pivot[1] + root[1];
      return;
    }
    const p = b.parent,
      r = rot[p],
      c = Math.cos(r),
      s = Math.sin(r),
      pp = rig.bones[p].pivot,
      dx = b.pivot[0] - pp[0],
      dy = b.pivot[1] - pp[1];
    pos[k * 2] = pos[p * 2] + c * dx - s * dy;
    pos[k * 2 + 1] = pos[p * 2 + 1] + s * dx + c * dy;
    rot[k] = r + angle[k];
  });
  return { rot, pos };
}

/** linear blend skinning into `out` (same layout as mesh.rest) */
export function skin(rig: Rig, mesh: Mesh, pose: { rot: Float32Array; pos: Float32Array }, out: Float32Array) {
  const n = mesh.rest.length / 2,
    cos = pose.rot.map(Math.cos),
    sin = pose.rot.map(Math.sin);
  for (let v = 0; v < n; v++) {
    const x = mesh.rest[v * 2],
      y = mesh.rest[v * 2 + 1];
    let ox = 0,
      oy = 0;
    for (let i = 0; i < 3; i++) {
      const k = mesh.bone[v * 3 + i],
        w = mesh.weight[v * 3 + i];
      if (!w) continue;
      const pv = rig.bones[k].pivot,
        dx = x - pv[0],
        dy = y - pv[1];
      ox += w * (pose.pos[k * 2] + cos[k] * dx - sin[k] * dy);
      oy += w * (pose.pos[k * 2 + 1] + sin[k] * dx + cos[k] * dy);
    }
    out[v * 2] = ox;
    out[v * 2 + 1] = oy;
  }
  return out;
}
