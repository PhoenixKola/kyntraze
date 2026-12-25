import type { GameState } from './GameState';
import { asAuto } from './mastery/transient';
import { heroActivateQ, updateHeroAuto } from './HeroSystem';
import { kaiQ } from './KaiKit';
import { kaiAuto } from './KaiCombat';
import { tickPerfectDodge } from './perfectDodge';
import { heroCounter, tickCounterAfter } from './heroCounters';
export function updateAutoWeapon(state: GameState, dt: number) {
  tickPerfectDodge(state, dt);
  if (state.hero !== 'kai') {
    tickCounterAfter(state, dt);
    const last = state.hx.strike;
    asAuto(state, () => updateHeroAuto(state, dt));
    heroCounter(state, state.hx.strike !== last);
    return;
  }
  if (state.cast) return; // signature abilities own Kai's hands; the basic attack resumes afterwards
  asAuto(state, () => kaiAuto(state, dt));
}
export function activateQ(state: GameState) {
  if (state.hero !== 'kai') return heroActivateQ(state);
  return kaiQ(state);
}
