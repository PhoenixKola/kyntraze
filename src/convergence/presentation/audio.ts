/** Small synthesized audio bus: master x (music | sfx), mute, and a bound on simultaneous effects so a crowded fight cannot get loud. */
let ctx: AudioContext | null = null,
  master: GainNode | null = null,
  sfxBus: GainNode | null = null,
  musicBus: GainNode | null = null,
  pad: OscillatorNode[] = [];
const level = { master: 0.8, music: 0.5, sfx: 0.8, mute: false };
const recent: number[] = [];
const ensure = (): AudioContext | null => {
  if (ctx) return ctx;
  const A = globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const C = A.AudioContext ?? A.webkitAudioContext;
  if (!C) return null;
  try {
    ctx = new C();
    master = ctx.createGain();
    sfxBus = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus.connect(master);
    musicBus.connect(master);
    master.connect(ctx.destination);
    apply();
  } catch {
    ctx = null;
  }
  return ctx;
};
function apply() {
  if (!master || !sfxBus || !musicBus) return;
  master.gain.value = level.mute ? 0 : level.master;
  sfxBus.gain.value = level.sfx;
  musicBus.gain.value = level.music * 0.35;
}
export function cvVolume(v: { master: number; music: number; sfx: number; mute: boolean }) {
  Object.assign(level, v);
  apply();
}
export type Sfx =
  | 'buy'
  | 'sell'
  | 'reroll'
  | 'place'
  | 'deny'
  | 'ready'
  | 'lock'
  | 'hit'
  | 'cast'
  | 'heal'
  | 'death'
  | 'win'
  | 'lose'
  | 'tick'
  | 'transform'
  | 'overdrive'
  | 'call'
  | 'rank2'
  | 'rank3'
  | 'trait';
const SPEC: Record<Sfx, [number, number, OscillatorType, number][]> = {
  buy: [
    [660, 0.07, 'triangle', 0.18],
    [990, 0.1, 'triangle', 0.16],
  ],
  sell: [
    [520, 0.07, 'triangle', 0.16],
    [330, 0.1, 'triangle', 0.14],
  ],
  reroll: [
    [440, 0.05, 'square', 0.07],
    [587, 0.05, 'square', 0.07],
    [740, 0.06, 'square', 0.07],
  ],
  trait: [
    [523, 0.08, 'triangle', 0.13],
    [784, 0.09, 'triangle', 0.13],
    [1047, 0.2, 'sine', 0.14],
  ],
  place: [[300, 0.06, 'sine', 0.2]],
  deny: [[180, 0.12, 'sawtooth', 0.09]],
  ready: [
    [392, 0.09, 'triangle', 0.16],
    [587, 0.14, 'triangle', 0.16],
  ],
  lock: [[260, 0.1, 'square', 0.08]],
  hit: [[150, 0.05, 'square', 0.07]],
  transform: [
    [196, 0.3, 'sawtooth', 0.07],
    [392, 0.35, 'triangle', 0.1],
    [784, 0.45, 'sine', 0.1],
  ],
  overdrive: [
    [130, 0.5, 'sawtooth', 0.08],
    [261, 0.5, 'triangle', 0.12],
    [523, 0.55, 'triangle', 0.12],
    [1046, 0.6, 'sine', 0.1],
  ],
  call: [
    [660, 0.12, 'sine', 0.09],
    [880, 0.2, 'sine', 0.08],
  ],
  cast: [
    [880, 0.16, 'sine', 0.1],
    [1320, 0.2, 'sine', 0.07],
  ],
  heal: [
    [784, 0.14, 'sine', 0.08],
    [1047, 0.16, 'sine', 0.07],
  ],
  death: [[220, 0.2, 'sawtooth', 0.08]],
  win: [
    [523, 0.14, 'triangle', 0.2],
    [659, 0.14, 'triangle', 0.2],
    [784, 0.3, 'triangle', 0.2],
  ],
  lose: [
    [330, 0.2, 'triangle', 0.16],
    [262, 0.34, 'triangle', 0.16],
  ],
  tick: [[1200, 0.03, 'sine', 0.05]],
  rank2: [
    [587, 0.08, 'triangle', 0.15],
    [880, 0.1, 'triangle', 0.15],
    [1175, 0.3, 'sine', 0.13],
  ],
  rank3: [
    [196, 0.16, 'sawtooth', 0.07],
    [392, 0.12, 'triangle', 0.15],
    [587, 0.12, 'triangle', 0.16],
    [784, 0.14, 'triangle', 0.17],
    [1175, 0.6, 'sine', 0.14],
  ],
};
export function cvSfx(k: Sfx) {
  const c = ensure();
  if (!c || !sfxBus || level.mute) return;
  const now = performance.now();
  while (recent.length && now - recent[0] > 90) recent.shift();
  if (recent.length >= 6 && (k === 'hit' || k === 'cast' || k === 'heal' || k === 'death')) return;
  recent.push(now);
  if (c.state === 'suspended') void c.resume();
  let t = c.currentTime;
  for (const [f, d, type, v] of SPEC[k]) {
    const o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(sfxBus);
    o.start(t);
    o.stop(t + d + 0.02);
    t += d * 0.8;
  }
}
export function cvMusic(on: boolean) {
  const c = ensure();
  if (!c || !musicBus) return;
  for (const o of pad) {
    try {
      o.stop();
    } catch {
      /* already stopped */
    }
  }
  pad = [];
  if (!on) return;
  if (c.state === 'suspended') void c.resume();
  [110, 164.8, 220, 277.2].forEach((f, i) => {
    const o = c.createOscillator(),
      g = c.createGain(),
      l = c.createOscillator(),
      lg = c.createGain();
    o.type = 'sine';
    o.frequency.value = f * (1 + i * 0.002);
    g.gain.value = 0.05;
    l.frequency.value = 0.07 + i * 0.03;
    lg.gain.value = 0.03;
    l.connect(lg);
    lg.connect(g.gain);
    o.connect(g);
    g.connect(musicBus!);
    o.start();
    l.start();
    pad.push(o, l);
  });
}
export const cvStop = () => cvMusic(false);
