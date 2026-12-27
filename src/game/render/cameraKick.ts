import type Phaser from 'phaser';

/** One shake budget per camera: a weaker kick never replaces a stronger shake that is still running, so micro-kicks cannot cut a boss or ability shake short. */
const active = new WeakMap<object, { until: number; k: number }>();
export function kick(cam: Phaser.Cameras.Scene2D.Camera, ms: number, intensity: number, reduced: boolean) {
  if (reduced) return;
  const now = performance.now(),
    cur = active.get(cam);
  if (cur && now < cur.until && intensity < cur.k) return;
  active.set(cam, { until: now + ms, k: intensity });
  cam.shake(ms, intensity, true);
}

/** P03 camera policy: the one owner of every camera shake in a Rush scene. Every renderer keeps calling `camera.shake`, and this shim enforces the budget:
 *  Reduced Effects / prefers-reduced-motion means no shake at all; co-op and online play are calmer (shared framing); intensity and length are capped;
 *  a weaker shake never cuts a stronger one short; repeated light shakes are rate-limited so ordinary hits never buzz the screen. */
export const SHAKE_POLICY = { cap: 0.0075, maxMs: 450, light: 0.0022, lightGapMs: 120, coopScale: 0.6 } as const;
export interface ShakeGate {
  reduced(): boolean;
  shared(): boolean;
  /** the player's effect strength, 0..1 */ strength?(): number;
}
export function shakeDecision(
  prev: { until: number; k: number; lightAt: number },
  now: number,
  ms: number,
  intensity: number,
  gate: { reduced: boolean; shared: boolean; strength?: number },
) {
  const strength = gate.strength ?? 1;
  if (gate.reduced || strength <= 0) return null;
  const k = Math.min(SHAKE_POLICY.cap, intensity * (gate.shared ? SHAKE_POLICY.coopScale : 1)) * strength,
    d = Math.min(SHAKE_POLICY.maxMs, ms);
  if (now < prev.until && k < prev.k) return null;
  if (k < SHAKE_POLICY.light) {
    if (now - prev.lightAt < SHAKE_POLICY.lightGapMs) return null;
    prev.lightAt = now;
  }
  prev.until = now + d;
  prev.k = k;
  return { ms: d, k };
}
export function installShakePolicy(cam: Phaser.Cameras.Scene2D.Camera, gate: ShakeGate) {
  const orig = cam.shake.bind(cam),
    st = { until: 0, k: 0, lightAt: -1e9 };
  (cam as unknown as { shake: typeof cam.shake }).shake = ((
    duration?: number,
    intensity?: number | Phaser.Math.Vector2,
    _force?: boolean,
    cb?: Phaser.Types.Cameras.Scene2D.CameraShakeCallback,
    ctx?: unknown,
  ) => {
    const i = typeof intensity === 'number' ? intensity : intensity ? Math.max(intensity.x, intensity.y) : 0.005;
    const d = shakeDecision(st, performance.now(), duration ?? 100, i, {
      reduced: gate.reduced(),
      shared: gate.shared(),
      strength: gate.strength?.(),
    });
    return d ? orig(d.ms, d.k, true, cb, ctx) : cam;
  }) as typeof cam.shake;
  // a flash is drawn at full cover in its own colour, so a weaker one is a darker and shorter one
  const flash = cam.flash.bind(cam);
  (cam as unknown as { flash: typeof cam.flash }).flash = ((ms = 250, r = 255, g = 255, b = 255, ...rest: []) => {
    const k = gate.reduced() ? 0 : (gate.strength?.() ?? 1);
    return k > 0 ? flash(ms * (0.4 + 0.6 * k), r, g, b, ...rest) : cam;
  }) as typeof cam.flash;
}
