/** Presentation only: articulated poses for idle, attack, cast, hurt and down, shaped by the creature's body plan. Every creature in the art faces right. Pure. */
import { TAU } from '../../core/Math';
import type { Bone, Rig } from './skin';
import type { Motion } from '../content/motion';
import type { StageAction } from '../ui/stageAction';

export const CLIP_SECONDS: Record<Exclude<StageAction, 'idle'>, number> = { attack: 0.9, cast: 1.1, hurt: 0.6, down: 0.9 };
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** the rotation sign that moves this bone's tip downward */
const droop = (b: Bone) => (b.end[0] - b.pivot[0] >= 0 ? 1 : -1);
const AMP: Record<Motion, { body: number; tail: number; wing: number; tempo: number }> = {
  prowl: { body: 1, tail: 1, wing: 1, tempo: 1 },
  heavy: { body: 0.7, tail: 0.8, wing: 0.8, tempo: 0.8 },
  hover: { body: 0.9, tail: 1, wing: 1.5, tempo: 1.3 },
  serpent: { body: 1, tail: 1.5, wing: 1.1, tempo: 0.9 },
  skitter: { body: 1, tail: 1, wing: 1.2, tempo: 1.8 },
  graceful: { body: 0.9, tail: 1, wing: 1.1, tempo: 0.9 },
};

function idle(b: Bone, t: number, m: Motion) {
  const a = AMP[m],
    w = (p: number, ph = 0) => Math.sin((TAU * t * a.tempo) / p + ph),
    d = droop(b);
  switch (b.role) {
    case 'hip':
      return 0;
    case 'chest':
      return 0.012 * a.body * w(2.6);
    case 'head':
      return a.body * (-0.025 * w(2.6) + 0.015 * w(3.7, 1));
    case 'tail':
      return (0.09 * a.tail * w(2.3, -b.depth * 0.8 + b.index * 1.3) * (0.6 + 0.4 * b.depth)) / (0.5 + b.len * 0.5);
    case 'wing':
      return 0.1 * a.wing * d * w(1.5, b.index * 0.4) * (b.depth ? 0.6 : 1);
    case 'fin':
      return 0.12 * a.tail * w(1.3, b.index);
    case 'sway':
      return 0.07 * a.tail * w(1.9, b.index * 1.7 + b.depth * 0.6);
    case 'arm':
      return 0.04 * a.body * w(2.6, b.index);
    case 'leg':
      return m === 'skitter' ? 0.05 * w(0.7, b.index * Math.PI) : 0;
    default:
      return 0;
  }
}

function act(b: Bone, kind: Exclude<StageAction, 'idle'>, u: number, t: number, m: Motion) {
  const a = AMP[m],
    d = droop(b),
    deep = (1 + b.depth * 0.35) / (0.5 + b.len * 0.5);
  if (kind === 'attack') {
    const wind = smooth(0, 0.32, u) * (1 - smooth(0.32, 0.45, u)),
      hit = smooth(0.3, 0.45, u) * (1 - smooth(0.55, 1, u));
    switch (b.role) {
      case 'hip':
        return a.body * (-0.07 * wind + 0.06 * hit);
      case 'chest':
        return a.body * (-0.05 * wind + 0.06 * hit);
      case 'head':
        return a.body * (-0.16 * wind + 0.22 * hit);
      case 'tail':
        return a.tail * d * (-0.16 * wind + 0.3 * hit) * deep;
      case 'leg':
        return b.front ? -0.1 * wind - 0.35 * hit * (b.depth ? 0.4 : 1) : 0.08 * wind + 0.18 * hit;
      case 'wing':
        return a.wing * d * (-0.3 * wind + 0.45 * hit);
      case 'arm':
        return -0.4 * wind + 0.6 * hit;
      case 'fin':
      case 'sway':
        return d * (-0.1 * wind + 0.18 * hit) * deep;
      default:
        return 0;
    }
  }
  if (kind === 'cast') {
    const rise = smooth(0, 0.35, u) * (1 - smooth(0.75, 1, u)),
      beat = Math.sin(u * Math.PI * 4) * rise;
    switch (b.role) {
      case 'hip':
        return -0.05 * a.body * rise;
      case 'chest':
        return -0.04 * a.body * rise;
      case 'head':
        return -0.2 * a.body * rise;
      case 'tail':
        return a.tail * d * (-0.15 * rise + 0.05 * beat) * deep;
      case 'wing':
        return a.wing * d * (-0.2 * rise + 0.22 * Math.sin(TAU * t * 2) * rise);
      case 'sway':
        return d * (-0.15 * rise + 0.08 * beat);
      case 'fin':
        return 0.2 * beat;
      case 'arm':
        return -0.5 * rise;
      default:
        return 0;
    }
  }
  if (kind === 'hurt') {
    const jolt = smooth(0, 0.08, u) * (1 - smooth(0.2, 1, u)),
      shake = Math.sin(u * 40) * jolt;
    switch (b.role) {
      case 'hip':
        return 0.04 * jolt;
      case 'chest':
        return -0.08 * jolt;
      case 'head':
        return -0.22 * jolt + 0.06 * shake;
      case 'tail':
        return d * -0.2 * jolt * deep + 0.05 * shake;
      case 'leg':
        return b.front ? 0.12 * jolt : -0.06 * jolt;
      case 'wing':
        return d * -0.3 * jolt;
      case 'sway':
      case 'fin':
        return d * -0.2 * jolt + 0.08 * shake;
      case 'arm':
        return 0.3 * jolt;
      default:
        return 0;
    }
  }
  const f = smooth(0, 1, u);
  switch (b.role) {
    case 'hip':
      return 0.06 * f;
    case 'chest':
      return 0.12 * f;
    case 'head':
      return 0.45 * f;
    case 'tail':
      return d * 0.25 * f * deep;
    case 'leg':
      return (b.front ? -0.3 : 0.3) * f;
    case 'wing':
      return d * 0.5 * f;
    case 'sway':
      return d * 0.4 * f;
    case 'fin':
      return d * 0.3 * f;
    case 'arm':
      return 0.5 * f;
    case 'horn':
      return 0;
    default:
      return 0;
  }
}

/** local bone angles for `action` at `t` seconds since the action began (`clock` is a free-running time for breathing) */
export function pose(rig: Rig, action: StageAction, t: number, clock: number, m: Motion): Float32Array {
  const out = new Float32Array(rig.bones.length);
  if (action === 'idle') {
    rig.bones.forEach((b, k) => {
      out[k] = idle(b, clock, m);
    });
    return out;
  }
  const u = Math.min(1, t / CLIP_SECONDS[action]),
    keepIdle = action === 'down' ? 1 - smooth(0, 0.6, u) : 0.5;
  rig.bones.forEach((b, k) => {
    out[k] = Math.max(-0.8, Math.min(0.8, act(b, action, u, t, m) + keepIdle * idle(b, clock, m)));
  });
  return out;
}
