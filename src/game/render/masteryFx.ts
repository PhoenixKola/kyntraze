/** B69 Mastery presentation: a pure projection of the sim's bounded Mastery event ring. It decides nothing. Rings at the evade / finisher / launch point, a soft screen accent and a stinger from the existing cue bank; reduced effects keeps the rings and drops flash and shake. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import type { MasteryEv } from '../../sim/mastery/state';
import type { AbilityAudio, B21Sound } from '../audio/abilityAudio';

const LOOK: Partial<Record<MasteryEv['k'], { c: number; r: number; ms: number; snd?: [B21Sound, number, number]; flash?: [number, number, number]; shake?: number }>> = {
  evade: { c: 0x8ff4ff, r: 70, ms: 380, snd: ['evo_spark', 0.55, 1.35], flash: [90, 140, 220] },
  counter: { c: 0xff9a5c, r: 54, ms: 320, snd: ['shield_shatter', 0.35, 1.25] },
  finisher: { c: 0xffc35c, r: 92, ms: 440, snd: ['impact_frame', 0.7, 1.1], flash: [200, 150, 60], shake: 0.004 },
  launch: { c: 0xc9a6ff, r: 40, ms: 300, snd: ['evo_echo', 0.4, 1.4] },
  air: { c: 0xe1d0ff, r: 34, ms: 260 },
};

export class MasteryFx {
  private cur = -1;
  constructor(private readonly scene: Phaser.Scene) {}
  update(s: GameState, reduced: boolean, audio: AbilityAudio | null | undefined) {
    const m = s.mastery; if (!m) return;
    if (this.cur < 0) { this.cur = m.ev.length ? m.ev[m.ev.length - 1].id : 0; return; }
    for (const ev of m.ev) {
      if (ev.id <= this.cur) continue; this.cur = ev.id;
      const L = LOOK[ev.k]; if (!L) continue;
      const g = this.scene.add.circle(ev.x, ev.y - 10, L.r * 0.35, L.c, 0).setStrokeStyle(3, L.c, 0.95).setDepth(10.6).setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({ targets: g, radius: L.r, alpha: 0, duration: L.ms, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
      if (L.snd) audio?.cue(L.snd[0], L.snd[1], L.snd[2]);
      if (!reduced) { const cam = this.scene.cameras.main; if (L.flash) cam.flash(110, ...L.flash, false); if (L.shake) cam.shake(120, L.shake); }
    }
  }
}
