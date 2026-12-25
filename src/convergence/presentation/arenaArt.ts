/** The painted arenas: each is a scene whose platform is the board, a floor laid over it, and one set of carved tiles. art/convergence/board/build.py cuts them to these sizes. */
import type { ArenaId } from '../save/save';
import { artBase } from './art';

export const boardArt = (name: string) => `${artBase}art/convergence/board/${name}.webp`;
export const arenaCard = (id: ArenaId) => boardArt(`${id}-card`);
/** pixels per cell and the board centre, as a share of the picture's height */
export const SCENE_ART = { cw: 130, cy: 6.55 / 13.4 },
  FLOOR_ART = { cw: 224, cy: 2.75 / 6 };
/** the four lamps on the corner pillars, in cells from the board centre, and their size */
export const LAMPS: readonly (readonly [number, number, number])[] = [
  [-3.51, -3.13, 0.62],
  [3.6, -3.13, 0.62],
  [-4.69, 1.93, 0.85],
  [4.7, 1.93, 0.85],
];
export interface ArenaLook {
  lamp: number /** the light a chosen or lit tile gives off */;
  tile: number;
}
export const ARENA_LOOK: Record<ArenaId, ArenaLook> = {
  aether: { lamp: 0xffb347, tile: 0xffe08a },
  gloam: { lamp: 0x59f0e0, tile: 0x9ff5e6 },
  ashen: { lamp: 0xff7a3a, tile: 0xffc27a },
  paradox: { lamp: 0xb98aff, tile: 0xffe3b0 },
};
