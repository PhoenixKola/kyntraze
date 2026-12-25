/** Tactics adapter for the shared hero accents (src/presentation/accents.ts): each hero's Phase 03 core elements laid on the shared move styles at their real beats, so a Kai jab, a Ren claw, a Sora shard, a Vex cut and an Astra blade read as distinct families. Presentation only. */
import { accentLook, coreKey, elementLook, type Beat } from '../../presentation/accents';
import type { BattleScene } from './BattleScene';
import type { HeroView } from './views';

export type { Beat };
/** One accent at a point: `size` is its on-screen width; flat ones sit on the floor at `p`, rising ones grow up from it. Fades on its own. */
export function accent(
  sc: BattleScene,
  h: HeroView,
  beat: Beat,
  p: { x: number; y: number },
  size: number,
  o: { rot?: number; ms?: number; a?: number; flip?: boolean; name?: string } = {},
) {
  const look = o.name ? elementLook(h.hero, o.name) : accentLook(h.hero, beat),
    name = look?.name;
  if (!name || (beat === 'gather' && sc.reducedEffects)) return;
  const key = coreKey(h.hero, h.form, name);
  if (!key || !sc.textures.exists(key)) return;
  const flat = look.flat,
    rise = look.rise,
    ms = o.ms ?? (beat === 'contact' ? 240 : beat === 'cast' ? 260 : 420);
  const w0 = beat === 'gather' ? size * 1.5 : size * (beat === 'contact' ? 0.7 : 0.5),
    w1 = beat === 'gather' ? size * 0.35 : size;
  const im = sc.fx.img(key, p.x, p.y, { w: w0, a: o.a ?? 0.92, rot: o.rot ?? 0, oy: rise ? 0.92 : 0.5, depth: flat ? 5 : 36 });
  if (flat) im.scaleY *= 0.5;
  if (o.flip) im.setFlipX(true);
  const k = w1 / w0;
  sc.tweens.add({
    targets: im,
    scaleX: im.scaleX * k,
    scaleY: im.scaleY * (rise ? k * 1.15 : k),
    alpha: 0,
    duration: sc.T(ms),
    ease: beat === 'gather' ? 'Cubic.easeIn' : 'Cubic.easeOut',
    onComplete: () => im.destroy(),
  });
}
