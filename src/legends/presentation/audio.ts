/** Legends sound: short synth cues on the shared audio graph, so the player's volume and mute settings apply. Silent when audio is locked or sound is off. Cues follow events; they never decide anything. */
import { B22Sfx, SFX } from '../../game/audio/b22Sfx';
import { sharedAbilityAudio } from '../../game/audio/abilityAudio';
import type { MusicCue } from '../../game/audio/music';

Object.assign(SFX, {
  lg_draw: { f0: 1200, f1: 700, dur: 0.09, noise: 0.7, decay: 30, wave: 'sine', gain: 0.22 }, lg_summon: { f0: 180, f1: 920, dur: 0.55, noise: 0.18, decay: 4.2, wave: 'bell', gain: 0.6, fm: 2.1 },
  lg_cast: { f0: 420, f1: 1250, dur: 0.34, noise: 0.25, decay: 7, wave: 'bell', gain: 0.5, fm: 1.6 }, lg_swing: { f0: 640, f1: 220, dur: 0.12, noise: 0.65, decay: 20, wave: 'saw', gain: 0.34 },
  lg_hit: { f0: 190, f1: 70, dur: 0.22, noise: 0.6, decay: 12, wave: 'saw', gain: 0.7 }, lg_core: { f0: 120, f1: 42, dur: 0.6, noise: 0.45, decay: 5, wave: 'square', gain: 0.75 },
  lg_ward: { f0: 760, f1: 520, dur: 0.3, noise: 0.15, decay: 9, wave: 'bell', gain: 0.5, fm: 1.8 }, lg_heal: { f0: 620, f1: 1240, dur: 0.4, noise: 0.05, decay: 6, wave: 'sine', gain: 0.4 },
  lg_death: { f0: 360, f1: 60, dur: 0.55, noise: 0.5, decay: 6, wave: 'saw', gain: 0.5 }, lg_round: { f0: 330, f1: 660, dur: 0.5, noise: 0.02, decay: 5, wave: 'bell', gain: 0.45, fm: 2.4 },
  lg_win: { f0: 520, f1: 1560, dur: 1.0, noise: 0.03, decay: 2.6, wave: 'bell', gain: 0.75, fm: 2.4 }, lg_lose: { f0: 300, f1: 70, dur: 1.0, noise: 0.3, decay: 3, wave: 'square', gain: 0.5 },
});
const bank = new B22Sfx(), live = new Set<AudioBufferSourceNode>(), last = new Map<string, number>();
let enabled = true;
export const lgSound = (on: boolean) => { enabled = on; if (!on) lgStop(); };
export function lgCue(name: string, gain = 1): void {
  try {
    const g = enabled ? sharedAbilityAudio()?.synthGraph : null; if (!g || g.ctx.state !== 'running') return;
    const now = g.ctx.currentTime; if (now - (last.get(name) ?? -9) < 0.06 || live.size >= 8) return;
    const buf = bank.buffer(g.ctx, `lg_${name}`); if (!buf) return; last.set(name, now);
    const src = g.ctx.createBufferSource(), vol = g.ctx.createGain(); src.buffer = buf; vol.gain.value = gain * 0.8; src.connect(vol); vol.connect(g.sfx as AudioNode);
    live.add(src); src.onended = () => { live.delete(src); try { src.disconnect(); vol.disconnect(); } catch { /* gone */ } }; src.start(0);
  } catch { /* audio is optional */ }
}
export function lgStop(): void { for (const s of [...live]) { try { s.stop(); } catch { /* stopped */ } } live.clear(); }
export const lgMusic = (cue: MusicCue): void => { sharedAbilityAudio()?.setCue(cue, 1.2); };
