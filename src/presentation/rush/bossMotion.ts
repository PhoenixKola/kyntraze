/** Boss sheets (scripts/build-boss-motion.py): 32 poses per view (east, south, north) for the Warden and the Seraph, and the one mapping from the boss timeline to a pose. */
import type { EnemyView } from './enemyMotion';
export interface BossManifest {
  frame_width: number;
  frame_height: number;
  origin_px: [number, number];
  frames: number;
  fps: number;
  views: EnemyView[];
  clips: Record<string, number[]>;
  named: Record<string, number | number[]> /** chest glow of every pose, relative to the origin */;
  core: Record<EnemyView, [number, number][]>;
}
export interface BossPose {
  mode: string;
  atk: string | null /** 0..1 through the wind-up */;
  prog: number /** seconds in this mode */;
  age: number /** seconds left in this mode */;
  left: number /** intro seconds spent */;
  into: number;
  walkT: number;
  hurt: number;
}
const at = (m: Pick<BossManifest, 'named'>, name: string, i: number) => {
  const v = m.named[name];
  return Array.isArray(v) ? v[Math.max(0, Math.min(v.length - 1, i))] : (v ?? 0);
};
/** index of the span `u` falls in, for spans that start at `starts` */
const span = (u: number, ...starts: number[]) => {
  let i = 0;
  while (i < starts.length && u >= starts[i]) i++;
  return i;
};
const walk = (m: BossManifest, t: number) => m.clips.move[Math.floor(t * m.fps) % m.clips.move.length];

export function pickBossFrame(kind: string, m: BossManifest, i: BossPose): number {
  const warden = kind === 'warden',
    show = warden ? 'roar' : 'phase';
  if (i.mode === 'intro') {
    const from = warden ? 1.4 : 0.8;
    return i.into < from ? walk(m, i.walkT) : at(m, show, span(i.into, from + 0.25));
  }
  if (i.mode === 'phase') return at(m, show, span(i.age, 0.35));
  if (i.mode === 'recover') return i.left < 0.12 ? walk(m, i.walkT) : at(m, 'recover', 0);
  if (i.mode === 'windup') {
    if (warden)
      return i.atk === 'rupture'
        ? at(m, 'rupture_windup', span(i.prog, 0.25, 0.55))
        : i.atk === 'sweep'
          ? at(m, 'sweep_windup', span(i.prog, 0.35))
          : at(m, 'charge_windup', 0);
    if (i.atk === 'blink') return at(m, 'blink_out', span(i.prog, 0.5));
    if (i.atk === 'blink_volley') return i.age < 0.14 ? at(m, 'blink_in', 0) : at(m, 'volley_windup', span(i.prog, 0.5, 0.7));
    return i.atk === 'volley' ? at(m, 'volley_windup', span(i.prog, 0.25, 0.55)) : at(m, 'ring_windup', span(i.prog, 0.4));
  }
  if (i.mode === 'strike') {
    if (warden)
      return i.atk === 'rupture'
        ? at(m, 'rupture_release', span(i.age, 0.12))
        : i.atk === 'sweep'
          ? at(m, 'sweep_strike', span(i.age, 0.11))
          : at(m, 'charge_strike', Math.floor(i.age / 0.11) % 2);
    return i.atk === 'volley' || i.atk === 'blink_volley'
      ? at(m, 'volley_release', span(i.age, 0.08))
      : at(m, 'ring_release', i.atk === 'spiral' ? Math.floor(i.age / 0.24) % 2 : span(i.age, 0.09));
  }
  return i.mode === 'move' && i.hurt > 0 ? at(m, 'hurt', 0) : walk(m, i.walkT);
}
/** When each of the 8 death poses starts, as a share of the death. The bursts of the scripted death (bossRenderer.deathScript) land on poses 4 and 5. */
export const BOSS_DEATH_AT = {
  warden: [0, 0.056, 0.169, 0.281, 0.416, 0.472, 0.546, 0.78],
  seraph: [0, 0.12, 0.24, 0.34, 0.55, 0.62, 0.72, 0.86],
} as const;
export function bossDeathFrame(kind: string, m: BossManifest, u: number): number {
  return at(m, 'death', span(u, ...BOSS_DEATH_AT[kind === 'warden' ? 'warden' : 'seraph'].slice(1)));
}
