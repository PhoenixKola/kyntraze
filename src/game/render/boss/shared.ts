import type { B17_NAMES } from '../bossPresentation';
import { bossFxKey } from '../bossAssets';

export const b17 = (n: (typeof B17_NAMES)[number]) => bossFxKey(`b17/${n}`);
export const PURPLE = 0xb08cff;
export const CRIMSON = 0xff3a6e;
