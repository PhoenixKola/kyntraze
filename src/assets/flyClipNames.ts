/** P03: the authored flight clip names a transformed form may carry (dependency-free, so the sim-side registration can list them). */
export const FLY_CLIPS = ['FlyRise', 'FlyHover', 'FlyCruise', 'FlyBank', 'FlyBrake', 'FlySlam', 'FlyLand', 'FlyCast'] as const;
export type FlyClip = (typeof FLY_CLIPS)[number];
