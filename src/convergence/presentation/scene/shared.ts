import { artBase } from '../art';
import { famPalette } from '../../../content/familiars';

export const BASE_URL = (p: string) => `${artBase}${p}`;
export const HERO_COL: Record<string, number> = { kai: 0xffb347, ren: 0xff5a3c, sora: 0x7fd8ff, vex: 0xb56bff, astra: 0xe0b24a };
export const FORM_COL: Record<string, number[]> = {
  kai: [0x6fd8ff, 0xffb347, 0xffd12a, 0xdfe8f2],
  ren: [0xff6a3a, 0xff3a2a, 0xc8793a],
  sora: [0x35c2ff, 0x5a8cff, 0xf6c8e2],
  vex: [0x8a7be8, 0xa06af0, 0x8a929e],
  astra: [0xe0b24a, 0x7fe0d6, 0xffc94a],
};
/** a recruit without its own colours wears its companion's registry palette */
export const heroCol = (h: string) => HERO_COL[h] ?? famPalette(h, 0).accent;
export const formCol = (h: string, f: number) => FORM_COL[h]?.[f] ?? HERO_COL[h] ?? famPalette(h, f).accent;
