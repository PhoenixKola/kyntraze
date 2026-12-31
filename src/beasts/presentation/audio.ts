/** Original procedural audio for Fracture Beasts: short synthesised effects and a quiet generative music bed per mood. No samples, no external files. Silent until the first user gesture; fully stopped on unmount. */
export type Sfx =
  | 'ui'
  | 'strike'
  | 'cast'
  | 'hit'
  | 'dull'
  | 'hold'
  | 'crit'
  | 'heal'
  | 'faint'
  | 'switch'
  | 'bind'
  | 'miss'
  | 'level'
  | 'evolve'
  | 'step'
  | 'win'
  | 'seal'
  | 'good'
  | 'perfect'
  | 'break'
  | 'combo'
  | 'joint'
  | 'ready';
let ctx: AudioContext | null = null,
  master: GainNode | null = null,
  musicGain: GainNode | null = null,
  sfxGain: GainNode | null = null,
  timer = 0,
  vols = { music: 0.7, sfx: 0.8 },
  mood = 'meadow',
  muted = false,
  beat = 0;
function ac(): AudioContext | null {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      sfxGain = ctx.createGain();
      musicGain.connect(master);
      sfxGain.connect(master);
      applyVol();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}
function applyVol() {
  if (musicGain) musicGain.gain.value = muted ? 0 : vols.music * 0.35;
  if (sfxGain) sfxGain.gain.value = muted ? 0 : vols.sfx;
}
export function setVolumes(music: number, sfxV: number, mute = false) {
  vols = { music, sfx: sfxV };
  muted = mute;
  applyVol();
}
function tone(f: number, t0: number, dur: number, type: OscillatorType, gain: number, dest: GainNode, slide?: number) {
  const c = ctx!;
  const o = c.createOscillator(),
    g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(dest);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}
function noise(t0: number, dur: number, gain: number, dest: GainNode, lp = 3000) {
  const c = ctx!;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate),
    d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource(),
    g = c.createGain(),
    f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lp;
  s.buffer = buf;
  g.gain.value = gain;
  s.connect(f);
  f.connect(g);
  g.connect(dest);
  s.start(t0);
}
export function sfx(n: Sfx) {
  if (muted || !vols.sfx) return;
  const c = ac();
  if (!c || !sfxGain) return;
  const t = c.currentTime,
    o = sfxGain;
  switch (n) {
    case 'ui':
      tone(660, t, 0.07, 'triangle', 0.12, o);
      break;
    case 'step':
      noise(t, 0.05, 0.05, o, 900);
      break;
    case 'strike':
      noise(t, 0.14, 0.22, o, 2400);
      tone(220, t, 0.14, 'sawtooth', 0.1, o, 90);
      break;
    case 'cast':
      tone(440, t, 0.4, 'sine', 0.14, o, 880);
      tone(660, t + 0.05, 0.4, 'triangle', 0.08, o, 1320);
      break;
    case 'hit':
      noise(t, 0.18, 0.3, o, 1500 + Math.random() * 400);
      tone(130 + Math.random() * 24, t, 0.18, 'square', 0.1, o, 60);
      tone(82, t, 0.16, 'sine', 0.3, o, 40);
      break;
    case 'dull':
      noise(t, 0.12, 0.18, o, 620);
      tone(100, t, 0.12, 'sine', 0.16, o, 60);
      break;
    case 'hold':
      tone(62, t, 0.16, 'sine', 0.4, o, 44);
      tone(62, t + 0.24, 0.16, 'sine', 0.4, o, 44);
      [440, 554, 659].forEach((f, i) => tone(f, t + 0.42 + i * 0.07, 0.5, 'triangle', 0.11, o));
      break;
    case 'crit':
      noise(t, 0.28, 0.38, o, 3800);
      tone(300, t, 0.3, 'sawtooth', 0.14, o, 70);
      tone(900, t, 0.12, 'triangle', 0.1, o);
      tone(74, t, 0.26, 'sine', 0.42, o, 34);
      break;
    case 'heal':
      [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.07, 0.35, 'sine', 0.12, o));
      break;
    case 'faint':
      tone(330, t, 0.7, 'triangle', 0.16, o, 80);
      break;
    case 'switch':
      tone(392, t, 0.12, 'triangle', 0.12, o);
      tone(587, t + 0.08, 0.16, 'triangle', 0.12, o);
      break;
    case 'bind':
      [392, 494, 587, 784].forEach((f, i) => tone(f, t + i * 0.1, 0.5, 'sine', 0.14, o));
      break;
    case 'seal':
      tone(220, t, 0.8, 'sine', 0.16, o, 440);
      [523, 784, 1046].forEach((f, i) => tone(f, t + 0.2 + i * 0.12, 0.7, 'triangle', 0.1, o));
      break;
    case 'good':
      tone(740, t, 0.1, 'triangle', 0.13, o);
      break;
    case 'perfect':
      tone(988, t, 0.09, 'triangle', 0.15, o);
      tone(1480, t + 0.05, 0.26, 'sine', 0.13, o);
      break;
    case 'break':
      noise(t, 0.45, 0.42, o, 5200);
      tone(180, t, 0.4, 'sawtooth', 0.16, o, 42);
      tone(1240, t, 0.18, 'square', 0.06, o, 320);
      break;
    case 'combo':
      [523, 784, 1175].forEach((f, i) => tone(f, t + i * 0.05, 0.34, 'triangle', 0.12, o));
      noise(t + 0.1, 0.2, 0.16, o, 4200);
      break;
    case 'joint':
      tone(98, t, 1.1, 'sawtooth', 0.14, o, 392);
      [392, 587, 784, 1175].forEach((f, i) => tone(f, t + 0.25 + i * 0.09, 0.8, 'triangle', 0.12, o));
      break;
    case 'ready':
      [784, 988].forEach((f, i) => tone(f, t + i * 0.1, 0.4, 'sine', 0.1, o));
      break;
    case 'miss':
      tone(300, t, 0.2, 'sine', 0.08, o, 200);
      break;
    case 'level':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.09, 0.4, 'triangle', 0.13, o));
      break;
    case 'evolve':
      for (let i = 0; i < 8; i++) tone(262 * 1.122 ** (i * 2), t + i * 0.11, 0.6, 'sine', 0.1, o);
      break;
    case 'win':
      [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.12, 0.6, 'triangle', 0.13, o));
      break;
  }
}
const SCALES: Record<string, number[]> = {
  meadow: [0, 2, 4, 7, 9],
  ember: [0, 3, 5, 7, 10],
  water: [0, 2, 5, 7, 9],
  storm: [0, 2, 3, 7, 8],
  stone: [0, 3, 5, 6, 10],
  rift: [0, 1, 5, 7, 8],
  dawn: [0, 4, 7, 9, 11],
};
const ROOT: Record<string, number> = { meadow: 196, ember: 174.6, water: 207.7, storm: 185, stone: 164.8, rift: 155.6, dawn: 220 };
function bar() {
  if (!ctx || !musicGain || muted) return;
  const sc = SCALES[mood] ?? SCALES.meadow,
    root = ROOT[mood] ?? 196,
    t = ctx.currentTime + 0.05,
    step = 0.62;
  const chordRoot = [0, 0, 3, 2][Math.floor(beat / 4) % 4];
  if (beat % 4 === 0) {
    tone(root * 0.5, t, step * 4.2, 'sine', 0.2, musicGain);
    tone(root * 2 ** (sc[(chordRoot + 2) % 5] / 12), t, step * 4.2, 'triangle', 0.07, musicGain);
  }
  for (let i = 0; i < 2; i++) {
    const deg = sc[(beat * 3 + i * 2 + chordRoot) % 5],
      oct = (beat + i) % 3 === 0 ? 2 : 1;
    if ((beat + i) % 2 === 0) tone(root * 2 ** (deg / 12) * oct, t + (i * step) / 2, step * 0.9, 'triangle', 0.06, musicGain);
  }
  beat++;
}
export function playMusic(m: string) {
  mood = m;
  if (timer) return;
  const c = ac();
  if (!c) return;
  bar();
  timer = window.setInterval(bar, 620);
}
export function setMood(m: string) {
  mood = m;
}
export function stopAll() {
  if (timer) {
    clearInterval(timer);
    timer = 0;
  }
  if (ctx) {
    void ctx.close().catch(() => undefined);
    ctx = null;
    master = musicGain = sfxGain = null;
  }
}
