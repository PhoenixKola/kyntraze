/** Target Pass E: the earned ultimate presenter of each hero that has one (UltFx hands its b22 events and the running act over and draws nothing itself for them). */
import type Phaser from 'phaser';
import type { GameState } from '../../../sim/GameState';
import { RenUlt } from './renUlt';
import { SoraUlt } from './soraUlt';
import { VexUlt } from './vexVfx';

/** Worldbreaker is drawn by Astra's own presenter (te/astraVfx, inside AstraFxView) from her astra:ult_* events, so UltFx draws nothing for her */
class AstraUlt implements TeUlt {
  onEvent() {}
  update() {}
  takeShake() {
    return 0;
  }
  clear() {}
  destroy() {}
}

export interface TeUlt {
  onEvent(
    kind: string,
    ev: { x: number; y: number; n?: number; x2?: number; y2?: number },
    s: GameState,
    chestY: number,
    calm: boolean,
  ): void;
  update(s: GameState, dt: number, chestY: number, calm: boolean): void;
  takeShake(): number;
  clear(): void;
  destroy(): void;
}
export function makeTeUlt(scene: Phaser.Scene, hero: string, mine: boolean): TeUlt | null {
  if (hero === 'ren') return new RenUlt(scene, mine) as TeUlt;
  if (hero === 'sora') return new SoraUlt(scene, mine) as TeUlt;
  if (hero === 'vex') return new VexUlt(scene, mine) as TeUlt;
  if (hero === 'astra') return new AstraUlt();
  return null;
}
