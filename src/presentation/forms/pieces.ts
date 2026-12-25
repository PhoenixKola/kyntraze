/** Written by art/forms/build.py: frame size, frame count and root point of every transformation piece in public/art/forms. */
export interface PieceArt {
  w: number;
  h: number;
  frames: number;
  ox: number;
  oy: number;
}
export const PIECES = {
  'kai1-mantle': { w: 212, h: 191, frames: 8, ox: 0.8854, oy: 0.1107 },
  'kai2-wing': { w: 229, h: 224, frames: 8, ox: 0.9037, oy: 0.8375 },
  'kai3-moon': { w: 214, h: 213, frames: 1, ox: 0.5, oy: 0.5 },
  'kai3-ribbon': { w: 256, h: 73, frames: 8, ox: 0.9223, oy: 0.5 },
  'ren1-tail': { w: 113, h: 187, frames: 8, ox: 0.5, oy: 0.9235 },
  'ren2-tail': { w: 114, h: 210, frames: 8, ox: 0.5, oy: 0.9343 },
  'ren2-eclipse': { w: 154, h: 153, frames: 1, ox: 0.5, oy: 0.5 },
  'sora1-blade': { w: 41, h: 124, frames: 1, ox: 0.5, oy: 0.9645 },
  'sora2-wing': { w: 251, h: 249, frames: 8, ox: 0.9213, oy: 0.7152 },
  'vex1-claw': { w: 227, h: 229, frames: 8, ox: 0.9035, oy: 0.1057 },
  'vex2-cloak': { w: 234, h: 230, frames: 8, ox: 0.8859, oy: 0.1059 },
  'vex2-ring': { w: 178, h: 194, frames: 1, ox: 0.5, oy: 0.5 },
  'astra1-ring': { w: 208, h: 214, frames: 1, ox: 0.5, oy: 0.5 },
  'astra1-crescent': { w: 58, h: 53, frames: 1, ox: 0.5, oy: 0.5 },
  'astra2-wheel': { w: 244, h: 244, frames: 1, ox: 0.5, oy: 0.5 },
  'astra2-panel': { w: 39, h: 134, frames: 1, ox: 0.5, oy: 0.9657 },
} as const satisfies Record<string, PieceArt>;
export type PieceId = keyof typeof PIECES;
