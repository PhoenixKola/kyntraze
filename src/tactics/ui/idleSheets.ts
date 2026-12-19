/** Frame size of each form's east Idle strip (16 frames), for the animated previews. A unit test checks these against the sheet manifests. */
export const IDLE_FRAMES = 16;
export const IDLE_SIZE: Record<string, readonly (readonly [number, number])[]> = {
  kai: [[126, 158], [128, 168], [128, 167], [134, 181]], ren: [[143, 157], [143, 167], [152, 163]], sora: [[137, 167], [136, 181], [148, 187]], vex: [[182, 162], [184, 170], [182, 157]], astra: [[90, 154], [94, 171], [102, 152]],
};
