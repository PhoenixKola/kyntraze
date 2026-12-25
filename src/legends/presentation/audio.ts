/** Legends sound: short synth cues on the shared audio graph, so the player's volume and mute settings apply. Silent when audio is locked or sound is off. Cues follow events; they never decide anything. */
import { B22Sfx, SFX } from '../../game/audio/b22Sfx';
import { sharedAbilityAudio } from '../../game/audio/abilityAudio';
import type { MusicCue } from '../../game/audio/music';

Object.assign(SFX, {
  lg_draw: { f0: 1200, f1: 700, dur: 0.09, noise: 0.7, decay: 30, wave: 'sine', gain: 0.22 },
  lg_summon: { f0: 180, f1: 920, dur: 0.55, noise: 0.18, decay: 4.2, wave: 'bell', gain: 0.6, fm: 2.1 },
  lg_cast: { f0: 420, f1: 1250, dur: 0.34, noise: 0.25, decay: 7, wave: 'bell', gain: 0.5, fm: 1.6 },
  lg_swing: { f0: 640, f1: 220, dur: 0.12, noise: 0.65, decay: 20, wave: 'saw', gain: 0.34 },
  lg_hit: { f0: 190, f1: 70, dur: 0.22, noise: 0.6, decay: 12, wave: 'saw', gain: 0.7 },
  lg_core: { f0: 120, f1: 42, dur: 0.6, noise: 0.45, decay: 5, wave: 'square', gain: 0.75 },
  lg_ward: { f0: 760, f1: 520, dur: 0.3, noise: 0.15, decay: 9, wave: 'bell', gain: 0.5, fm: 1.8 },
  lg_heal: { f0: 620, f1: 1240, dur: 0.4, noise: 0.05, decay: 6, wave: 'sine', gain: 0.4 },
  lg_death: { f0: 360, f1: 60, dur: 0.55, noise: 0.5, decay: 6, wave: 'saw', gain: 0.5 },
  lg_round: { f0: 330, f1: 660, dur: 0.5, noise: 0.02, decay: 5, wave: 'bell', gain: 0.45, fm: 2.4 },
  lg_charge: { f0: 140, f1: 980, dur: 0.55, noise: 0.12, decay: 2.6, wave: 'saw', gain: 0.45 },
  lg_awaken: { f0: 220, f1: 1480, dur: 1.1, noise: 0.08, decay: 2.2, wave: 'bell', gain: 0.8, fm: 2.8 },
  lg_fuse: { f0: 90, f1: 1760, dur: 1.2, noise: 0.18, decay: 2, wave: 'bell', gain: 0.85, fm: 3.4 },
  lg_guard: { f0: 240, f1: 130, dur: 0.22, noise: 0.45, decay: 15, wave: 'square', gain: 0.5 },
  lg_crack: { f0: 2100, f1: 420, dur: 0.24, noise: 0.75, decay: 14, wave: 'bell', gain: 0.4, fm: 2 },
  lg_burn: { f0: 520, f1: 90, dur: 0.5, noise: 0.85, decay: 6, wave: 'saw', gain: 0.35 },
  lg_slam: { f0: 150, f1: 32, dur: 0.75, noise: 0.55, decay: 4.5, wave: 'sine', gain: 0.95 },
  lg_beam: { f0: 520, f1: 120, dur: 0.9, noise: 0.35, decay: 3, wave: 'saw', gain: 0.75 },
  lg_cut: { f0: 2400, f1: 260, dur: 0.28, noise: 0.5, decay: 11, wave: 'saw', gain: 0.6 },
  lg_boss: { f0: 70, f1: 38, dur: 1.2, noise: 0.45, decay: 2.4, wave: 'saw', gain: 0.9 },
  lg_field: { f0: 260, f1: 520, dur: 0.8, noise: 0.08, decay: 3, wave: 'sine', gain: 0.55 },
  lg_equip: { f0: 880, f1: 1320, dur: 0.3, noise: 0.05, decay: 8, wave: 'bell', gain: 0.45, fm: 2.2 },
  lg_ui_hover: { f0: 1500, f1: 1700, dur: 0.04, noise: 0.05, decay: 60, wave: 'sine', gain: 0.1 },
  lg_ui_click: { f0: 900, f1: 600, dur: 0.07, noise: 0.1, decay: 40, wave: 'sine', gain: 0.25 },
  lg_ui_confirm: { f0: 660, f1: 1320, dur: 0.22, noise: 0.03, decay: 12, wave: 'bell', gain: 0.35, fm: 2 },
  lg_ui_back: { f0: 700, f1: 380, dur: 0.12, noise: 0.05, decay: 25, wave: 'sine', gain: 0.25 },
  lg_ui_error: { f0: 220, f1: 150, dur: 0.2, noise: 0.15, decay: 14, wave: 'square', gain: 0.25 },
  lg_ui_reward: { f0: 700, f1: 1760, dur: 0.6, noise: 0.02, decay: 5, wave: 'bell', gain: 0.45, fm: 2.6 },
  lg_win: { f0: 520, f1: 1560, dur: 1.0, noise: 0.03, decay: 2.6, wave: 'bell', gain: 0.75, fm: 2.4 },
  lg_lose: { f0: 300, f1: 70, dur: 1.0, noise: 0.3, decay: 3, wave: 'square', gain: 0.5 },
});
const bank = new B22Sfx(),
  live = new Set<AudioBufferSourceNode>(),
  last = new Map<string, number>();
let enabled = true,
  level = 1;
export const lgVolume = (v: number) => {
  level = v;
};
export const lgSound = (on: boolean) => {
  enabled = on;
  if (!on) lgStop();
};
export function lgCue(name: string, gain = 1): void {
  try {
    const g = enabled ? sharedAbilityAudio()?.synthGraph : null;
    if (!g || g.ctx.state !== 'running') return;
    const now = g.ctx.currentTime;
    if (now - (last.get(name) ?? -9) < 0.06 || live.size >= 8) return;
    const buf = bank.buffer(g.ctx, `lg_${name}`);
    if (!buf) return;
    last.set(name, now);
    const src = g.ctx.createBufferSource(),
      vol = g.ctx.createGain();
    src.buffer = buf;
    vol.gain.value = gain * 0.8 * level;
    src.connect(vol);
    vol.connect(g.sfx as AudioNode);
    live.add(src);
    src.onended = () => {
      live.delete(src);
      try {
        src.disconnect();
        vol.disconnect();
      } catch {
        /* gone */
      }
    };
    src.start(0);
  } catch {
    /* audio is optional */
  }
}
export function lgStop(): void {
  lgUnduck();
  for (const s of [...live]) {
    try {
      s.stop();
    } catch {
      /* stopped */
    }
  }
  live.clear();
}
/** The score steps back while a showpiece plays, then returns to where the player set it. */
let ducked: { node: GainNode; base: number; until: number } | null = null;
export function lgDuck(ms: number): void {
  try {
    const g = enabled ? sharedAbilityAudio()?.synthGraph : null;
    if (!g || g.ctx.state !== 'running') return;
    const node = g.music as GainNode,
      now = g.ctx.currentTime,
      until = now + ms / 1000;
    if (!ducked || ducked.node !== node || now > ducked.until + 0.5) ducked = { node, base: node.gain.value, until };
    else ducked.until = Math.max(ducked.until, until);
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(node.gain.value, now);
    node.gain.linearRampToValueAtTime(ducked.base * 0.35, now + 0.15);
    node.gain.setValueAtTime(ducked.base * 0.35, ducked.until);
    node.gain.linearRampToValueAtTime(ducked.base, ducked.until + 0.45);
  } catch {
    /* audio is optional */
  }
}
function lgUnduck(): void {
  try {
    if (!ducked) return;
    const g = sharedAbilityAudio()?.synthGraph;
    if (g) {
      ducked.node.gain.cancelScheduledValues(g.ctx.currentTime);
      ducked.node.gain.setValueAtTime(ducked.base, g.ctx.currentTime);
    }
    ducked = null;
  } catch {
    /* audio is optional */
  }
}
export const lgMusic = (cue: MusicCue): void => {
  sharedAbilityAudio()?.setCue(cue, 1.2);
};

/** One delegated listener gives every Legends button a hover, click, confirm or back cue; volume and mute still apply. */
export function lgUiSounds(root: Document = document): () => void {
  const pick = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLButtonElement>('button:not(:disabled)') : null),
    boardless = (b: Element | null) => !!b && (!b.closest('[data-testid="lg-duel"]') || b.matches('.lg-btn') || !!b.closest('.lg-overlay'));
  const over = (e: PointerEvent) => {
    const b = pick(e.target);
    if (boardless(b) && !b!.contains(e.relatedTarget as Node | null)) lgCue('ui_hover');
  };
  const click = (e: Event) => {
    const b = pick(e.target);
    if (b && boardless(b))
      lgCue(b.hasAttribute('data-pad-cancel') ? 'ui_back' : b.classList.contains('primary') ? 'ui_confirm' : 'ui_click');
  };
  root.addEventListener('pointerover', over as EventListener);
  root.addEventListener('click', click);
  return () => {
    root.removeEventListener('pointerover', over as EventListener);
    root.removeEventListener('click', click);
  };
}
