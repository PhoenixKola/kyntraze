/** Kai's four visual stories as one palette registry. Every Kai effect picks its colours here by the form the cast started in (never the live form), so a transformation mid-effect cannot repaint history.
 *  core: the white-hot focal point (used sparingly) · hot: bright emissive edge · mid: the body of the energy · deep: secondary, lower value · shadow: dark separation / void (normal blend) · accent: a contrasting secondary hue. */
export interface KaiStyle {
  readonly id: 'base' | 'flare' | 'comet' | 'still';
  readonly core: number;
  readonly hot: number;
  readonly mid: number;
  readonly deep: number;
  readonly shadow: number;
  readonly accent: number;
}
const KAI_STYLE: readonly KaiStyle[] = [
  /** Base: deliberate martial artist. Cool azure / white-blue, kinetic teal tails. */
  { id: 'base', core: 0xf2fbff, hot: 0xb8ecff, mid: 0x3cb6f2, deep: 0x1a5fae, shadow: 0x061a38, accent: 0x4ff2d8 },
  /** Flarebound: molten amber, shaped solar flame, dark red roots, clean gold highlights. */
  { id: 'flare', core: 0xfff4d6, hot: 0xffd46a, mid: 0xff8a1e, deep: 0xc2360e, shadow: 0x3a0904, accent: 0xffc43c },
  /** Cometheart: electric gold and hot ivory, lightning; warm dark between the arcs. */
  { id: 'comet', core: 0xfffdf0, hot: 0xfff1a8, mid: 0xffcf3a, deep: 0xb07a12, shadow: 0x24160a, accent: 0xe6f4ff },
  /** Stillfire Apex: cold platinum, silver-white, pale ice blue against deep ink-violet void. */
  { id: 'still', core: 0xffffff, hot: 0xe6f0ff, mid: 0xa8ccff, deep: 0x6a78c0, shadow: 0x150f2c, accent: 0x9a7cff },
];
export const kaiStyle = (form: number): KaiStyle => KAI_STYLE[Math.max(0, Math.min(3, form | 0))];
