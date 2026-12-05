/** Frame size of each form's east Idle strip (16 frames), for the animated previews. A unit test checks these against the sheet manifests. */
export const IDLE_FRAMES = 16;
export const IDLE_SIZE: Record<string, readonly (readonly [number, number])[]> = {
  kai: [[126, 158], [128, 168], [128, 167], [134, 181]], ren: [[134, 157], [136, 167], [142, 163]], sora: [[126, 162], [130, 178], [144, 185]], vex: [[150, 162], [150, 170], [148, 157]], astra: [[87, 154], [92, 171], [100, 152]],
};
