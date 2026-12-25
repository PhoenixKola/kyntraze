/** Constants and types every part of the battle view uses. */
import { UI_FONT } from '../../../ui/fonts';
import type { HitEv } from '../moves';

export const FONT = UI_FONT;
/** hits that follow an action (shown after its own strikes) */
export const extra = (h: HitEv) =>
  !!(h.counter || h.dot || h.det || h.consume || h.echo || h.pulse || h.execute || h.assist || h.reflected);
