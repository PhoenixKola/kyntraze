/** Fracture Tactics sound: original runtime-synthesised cues (the same recipe system as Rush) played through the shared audio graph, so the mix, mute and volume settings already apply. Each cue is fired by the scene at the beat its event lands, never by the engine. Silent when audio is locked or missing. */
import { B22Sfx, SFX } from '../../game/audio/b22Sfx';
import { sharedAbilityAudio } from '../../game/audio/abilityAudio';
Object.assign(SFX, {
  tx_hit: { f0: 420, f1: 150, dur: 0.11, noise: 0.5, decay: 20, wave: 'square', gain: 0.5 }, tx_hit_heavy: { f0: 260, f1: 70, dur: 0.24, noise: 0.6, decay: 11, wave: 'saw', gain: 0.8 }, tx_crit: { f0: 900, f1: 220, dur: 0.3, noise: 0.35, decay: 9, wave: 'bell', gain: 0.8, fm: 2.2 },
  tx_hurt: { f0: 200, f1: 90, dur: 0.2, noise: 0.55, decay: 13, wave: 'saw', gain: 0.65 }, tx_swing: { f0: 700, f1: 260, dur: 0.1, noise: 0.6, decay: 22, wave: 'saw', gain: 0.35 }, tx_dash: { f0: 300, f1: 1200, dur: 0.16, noise: 0.5, decay: 14, wave: 'saw', gain: 0.45 },
  tx_charge: { f0: 180, f1: 900, dur: 0.6, noise: 0.15, decay: 3.4, wave: 'sine', gain: 0.55, fm: 1.6 }, tx_burst: { f0: 160, f1: 40, dur: 0.5, noise: 0.7, decay: 6, wave: 'sine', gain: 0.9 }, tx_beam: { f0: 1100, f1: 500, dur: 0.38, noise: 0.25, decay: 6, wave: 'saw', gain: 0.55 },
  tx_bolt: { f0: 1300, f1: 420, dur: 0.14, noise: 0.3, decay: 16, wave: 'square', gain: 0.4 }, tx_pillar: { f0: 140, f1: 360, dur: 0.3, noise: 0.5, decay: 8, wave: 'saw', gain: 0.6 }, tx_slam: { f0: 120, f1: 36, dur: 0.5, noise: 0.8, decay: 7, wave: 'sine', gain: 0.95 },
  tx_guard: { f0: 480, f1: 300, dur: 0.22, noise: 0.3, decay: 12, wave: 'bell', gain: 0.55, fm: 1.8 }, tx_transform: { f0: 120, f1: 1600, dur: 1.1, noise: 0.25, decay: 2.4, wave: 'saw', gain: 0.85, fm: 1.4 }, tx_revert: { f0: 900, f1: 200, dur: 0.4, noise: 0.2, decay: 6, wave: 'bell', gain: 0.5, fm: 1.6 },
  tx_cue: { f0: 1000, f1: 1000, dur: 0.12, noise: 0, decay: 14, wave: 'square', gain: 0.35 }, tx_windup: { f0: 90, f1: 220, dur: 0.45, noise: 0.4, decay: 4, wave: 'saw', gain: 0.4 }, tx_dodge: { f0: 1200, f1: 400, dur: 0.18, noise: 0.5, decay: 12, wave: 'saw', gain: 0.4 },
  tx_perfect: { f0: 1500, f1: 1100, dur: 0.4, noise: 0.1, decay: 8, wave: 'bell', gain: 0.8, fm: 2.4 }, tx_good: { f0: 900, f1: 700, dur: 0.2, noise: 0.1, decay: 12, wave: 'bell', gain: 0.45, fm: 2 }, tx_break: { f0: 800, f1: 90, dur: 0.6, noise: 0.5, decay: 5, wave: 'bell', gain: 0.9, fm: 2.6 },
  tx_ko: { f0: 300, f1: 60, dur: 0.5, noise: 0.5, decay: 5, wave: 'saw', gain: 0.7 }, tx_win: { f0: 520, f1: 1560, dur: 1.0, noise: 0.03, decay: 2.6, wave: 'bell', gain: 0.8, fm: 2.4 }, tx_lose: { f0: 300, f1: 70, dur: 1.0, noise: 0.3, decay: 3, wave: 'square', gain: 0.55 },
});
const bank = new B22Sfx(), last = new Map<string, number>();
export function txPlay(name: string, gain = 1): void {
  try {
    const g = sharedAbilityAudio()?.synthGraph; if (!g || g.ctx.state !== 'running') return;
    const now = g.ctx.currentTime; if (now - (last.get(name) ?? -9) < 0.045) return; last.set(name, now);
    const buf = bank.buffer(g.ctx, name); if (!buf) return;
    const src = g.ctx.createBufferSource(), gn = g.ctx.createGain(); src.buffer = buf; gn.gain.value = gain * 0.8; src.connect(gn); gn.connect(g.sfx as AudioNode); src.start(0);
  } catch { /* audio is optional */ }
}
