/** P03: the authored flight clip names a transformed form may carry (dependency-free, so the sim-side registration can list them). */
export const FLY_CLIPS = ['FlyRise', 'FlyHover', 'FlyCruise', 'FlyBank', 'FlyBrake', 'FlySlam', 'FlyLand', 'FlyCast'] as const;
/** Pass D2: Kai's airborne combat clips (one frame per auto beat, braced and thrown air casts, the dive into a ground move); Kai's sets only */
export const KAI_AIR_CLIPS = ['FlyStrike', 'FlyBrace', 'FlyThrow', 'FlyDive'] as const;
export type FlyClip = (typeof FLY_CLIPS)[number] | (typeof KAI_AIR_CLIPS)[number];
