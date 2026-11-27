/** Frame size of each form's east Idle strip (16 frames), for the animated previews. A unit test checks these against the sheet manifests. */
export const IDLE_FRAMES = 16;
export const IDLE_SIZE: Record<string, readonly (readonly [number, number])[]> = {
  kai: [[124, 165], [130, 168], [128, 180], [136, 180]], ren: [[132, 168], [134, 178], [146, 178]], sora: [[124, 165], [130, 178], [144, 183]], vex: [[147, 168], [147, 178], [147, 157]],
};
