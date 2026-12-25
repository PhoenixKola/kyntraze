/** Fracture Tactics sound: the project's own Rush samples and synth recipes, played through the shared audio graph, so the mix, mute and volume settings already apply. Cues are fired by the scene at the beat its event lands, never by the engine. Voices are capped, a cue cannot restart on top of itself, and everything is cut on pause and exit. Silent when audio is locked or a file is missing. */
import { ASSET_BASE } from '../../app/assetBase';
import { B22Sfx, SFX } from '../../game/audio/b22Sfx';
import { sharedAbilityAudio } from '../../game/audio/abilityAudio';
import type { MusicCue } from '../../game/audio/music';
Object.assign(SFX, {
  tx_swing: { f0: 700, f1: 260, dur: 0.1, noise: 0.6, decay: 22, wave: 'saw', gain: 0.35 },
  tx_dash: { f0: 300, f1: 1200, dur: 0.16, noise: 0.5, decay: 14, wave: 'saw', gain: 0.45 },
  tx_charge: { f0: 180, f1: 900, dur: 0.6, noise: 0.15, decay: 3.4, wave: 'sine', gain: 0.55, fm: 1.6 },
  tx_guard: { f0: 480, f1: 300, dur: 0.22, noise: 0.3, decay: 12, wave: 'bell', gain: 0.55, fm: 1.8 },
  tx_hurt: { f0: 200, f1: 90, dur: 0.2, noise: 0.55, decay: 13, wave: 'saw', gain: 0.65 },
  tx_cue: { f0: 1000, f1: 1000, dur: 0.12, noise: 0, decay: 14, wave: 'square', gain: 0.35 },
  tx_perfect: { f0: 1500, f1: 1100, dur: 0.4, noise: 0.1, decay: 8, wave: 'bell', gain: 0.8, fm: 2.4 },
  tx_good: { f0: 900, f1: 700, dur: 0.2, noise: 0.1, decay: 12, wave: 'bell', gain: 0.45, fm: 2 },
  tx_rise: { f0: 240, f1: 1250, dur: 0.6, noise: 0.12, decay: 0.6, wave: 'sine', gain: 0.5, fm: 1.2 },
  tx_win: { f0: 520, f1: 1560, dur: 1.0, noise: 0.03, decay: 2.6, wave: 'bell', gain: 0.8, fm: 2.4 },
  tx_lose: { f0: 300, f1: 70, dur: 1.0, noise: 0.3, decay: 3, wave: 'square', gain: 0.55 },
});
const MAX_VOICES = 10,
  MIN_GAP = 0.06;
function parseCue(cue: string): { synth: boolean; name: string; gain: number } {
  const [id, g] = cue.split('*'),
    synth = id.startsWith('syn:');
  return { synth, name: synth ? id.slice(4) : id, gain: g ? Number(g) : 1 };
}
const sampleUrl = (name: string) => `${ASSET_BASE}audio/${name}.wav`;
const bank = new B22Sfx(),
  samples = new Map<string, AudioBuffer>(),
  loading = new Map<string, Promise<void>>(),
  last = new Map<string, number>(),
  live = new Set<AudioBufferSourceNode>();
const graph = () => sharedAbilityAudio()?.synthGraph ?? null;
function load(name: string): Promise<void> {
  const g = graph();
  if (!g || samples.has(name)) return Promise.resolve();
  let p = loading.get(name);
  if (!p) {
    p = fetch(sampleUrl(name))
      .then(r => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.arrayBuffer();
      })
      .then(b => g.ctx.decodeAudioData(b))
      .then(b => {
        samples.set(name, b);
      })
      .catch(() => {
        console.warn(`[tactics] sound unavailable: ${name}`);
      })
      .finally(() => {
        loading.delete(name);
      });
    loading.set(name, p);
  }
  return p;
}
/** Decode the samples a battle will need before they are asked for. */
export function txPreload(cues: string[]): void {
  for (const c of cues) {
    const p = parseCue(c);
    if (!p.synth) void load(p.name);
  }
}
export function txCue(cue: string, gain = 1, rate = 1): void {
  try {
    const g = graph();
    if (!g || g.ctx.state !== 'running') return;
    const p = parseCue(cue),
      now = g.ctx.currentTime;
    if (now - (last.get(p.name) ?? -9) < MIN_GAP || live.size >= MAX_VOICES) return;
    const buf = p.synth ? bank.buffer(g.ctx, p.name) : samples.get(p.name);
    if (!buf) {
      if (!p.synth) void load(p.name);
      return;
    }
    last.set(p.name, now);
    const src = g.ctx.createBufferSource(),
      gn = g.ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = rate;
    gn.gain.value = gain * p.gain * 0.8;
    src.connect(gn);
    gn.connect(g.sfx as AudioNode);
    live.add(src);
    src.onended = () => {
      live.delete(src);
      try {
        src.disconnect();
        gn.disconnect();
      } catch {
        /* already gone */
      }
    };
    src.start(0);
  } catch {
    /* audio is optional */
  }
}
/** Cut every effect voice (pause, exit, retry). */
export function txStop(): void {
  for (const s of [...live]) {
    try {
      s.stop();
    } catch {
      /* already stopped */
    }
  }
  live.clear();
}
export const txMusic = (cue: MusicCue, fadeS = 1.2): void => {
  sharedAbilityAudio()?.setCue(cue, fadeS);
};
/** 1 = full score; lower under big moments and the pause menu. */
export const txDuck = (level: number): void => {
  sharedAbilityAudio()?.music?.setDuck(level, level < 1 ? 0.1 : 0.5);
};
