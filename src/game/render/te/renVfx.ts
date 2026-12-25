/** Target Pass E (art: public/art/fx/te-ren/): Ren's ability presentation for all three forms (Feral Pressure, Crimson Ascendant, Ashen Eclipse) and the earned Scarlet Cataclysm.
 *  One owner per move: every visual here is spawned from a real event (base hero events, ren_*, ash_*, b22 ult events) or read from the committed cast,
 *  and every footprint uses the sim's own radius / half-width / offsets through ./renShapes. Weight, recoil and pressure tied to the striking limb. */
import { RenLive } from './RenLive';
import { RenEvents } from './RenEvents';
import type Phaser from 'phaser';
import type { GameState, HeroCast } from '../../../sim/GameState';
import { ImpactDirector } from '../impactDirector';
import { TeStage } from './stage';
export interface TeCtx {
  dt: number;
  reduced: boolean;
  crowded: boolean;
  hand: { x: number; y: number } | null;
  feetX: number;
  feetY: number;
  lift: number;
}

export class RenVfx {
  readonly liveFx = new RenLive(this);
  readonly events = new RenEvents(this);
  readonly st: TeStage;
  readonly director = new ImpactDirector();
  private lastT = -1;
  private wasAlive = true;
  constructor(scene: Phaser.Scene, mine: boolean) {
    this.st = new TeStage(scene, 'ren', mine);
  }
  takeShake() {
    return this.st.takeShake();
  }
  takeHitstop() {
    return this.director.take();
  }
  /** the move this frame is drawn in the cast's committed form, not the live one */
  formOf(s: GameState, c?: HeroCast | null) {
    return Math.min(2, c?.form ?? s.player.form);
  }

  update(s: GameState, c: TeCtx) {
    const st = this.st,
      dt = s.phase === 'running' ? c.dt : 0,
      alive = s.player.hp > 0;
    if (s.time < this.lastT - 0.5 || (alive && !this.wasAlive)) {
      st.clear();
      st.resync();
    } // restart / retry / revive: nothing from the old run lingers
    this.lastT = s.time;
    this.wasAlive = alive;
    st.begin(dt);
    this.director.tick(dt);
    if (s.hero !== 'ren') {
      st.clear();
      st.end(dt);
      return;
    }
    for (const e of st.events(s)) this.events.onEvent(e, s, c);
    if (alive && !s.cinema) this.liveFx.live(s, c, dt);
    if (alive) this.liveFx.brands(s);
    st.end(dt);
  }
  clear() {
    this.st.clear();
  }
  destroy() {
    this.st.destroy();
  }
}
