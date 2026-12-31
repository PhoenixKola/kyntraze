/** Original synthesised audio for Fracture Arena (WebAudio): separate master / music / sfx / ui buses, a voice cap, an arena-flavoured looping score, and cues for every sport event. Unlocks on the first user gesture and tears down when the mode closes. */
export interface Levels {
  master: number;
  music: number;
  sfx: number;
  ui: number;
  muted: boolean;
}
export const DEFAULT_LEVELS: Levels = { master: 0.8, music: 0.5, sfx: 0.8, ui: 0.7, muted: false };
type Bus = 'sfx' | 'ui';
const SCALES: Record<string, number[]> = {
  aetherfall: [0, 4, 7, 11, 12, 16],
  gloam: [0, 3, 7, 10, 12, 15],
  ashen: [0, 3, 7, 8, 12, 15],
  paradox: [0, 2, 7, 9, 12, 14],
};
const ROOT: Record<string, number> = { aetherfall: 55, gloam: 49, ashen: 46.25, paradox: 52 };

export class ArenaAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses: Record<'music' | 'sfx' | 'ui', GainNode> | null = null;
  private voices = 0;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextAt = 0;
  private arena = 'aetherfall';
  private intensity = 0;
  private crowd: { src: AudioBufferSourceNode; g: GainNode } | null = null;
  private levels: Levels = { ...DEFAULT_LEVELS };
  private noise: AudioBuffer | null = null;
  setLevels(l: Levels) {
    this.levels = l;
    this.apply();
  }
  private apply() {
    if (!this.ctx || !this.buses) return;
    const t = this.ctx.currentTime,
      m = this.levels.muted ? 0 : this.levels.master;
    this.master.gain.setTargetAtTime(m * m, t, 0.03);
    this.buses.music.gain.setTargetAtTime(this.levels.music * this.levels.music * 0.35, t, 0.05);
    this.buses.sfx.gain.setTargetAtTime(this.levels.sfx * this.levels.sfx, t, 0.03);
    this.buses.ui.gain.setTargetAtTime(this.levels.ui * this.levels.ui, t, 0.03);
  }
  /** Call from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      this.master.connect(comp);
      comp.connect(c.destination);
      this.buses = { music: c.createGain(), sfx: c.createGain(), ui: c.createGain() };
      for (const b of Object.values(this.buses)) b.connect(this.master);
      const buf = c.createBuffer(1, c.sampleRate, c.sampleRate),
        d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this.apply();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  private ok() {
    return !!this.ctx && this.ctx.state !== 'closed' && !!this.buses && this.voices < 22;
  }
  private calm = false;
  /** Quiet looping score for menus; starts only after the first gesture. */
  menuMusic() {
    if (!this.ctx || this.musicTimer || this.levels.muted) return;
    this.music('aetherfall', true);
  }
  private tone(bus: Bus | 'music', f0: number, f1: number, dur: number, type: OscillatorType, vol: number, delay = 0, attack = 0.005) {
    if (!this.ok() && bus !== 'music') return;
    const c = this.ctx!,
      t = c.currentTime + delay,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.buses![bus]);
    o.start(t);
    o.stop(t + dur + 0.05);
    this.voices++;
    o.onended = () => {
      this.voices--;
    };
  }
  private hiss(bus: Bus | 'music', dur: number, vol: number, f0: number, f1: number, delay = 0, q = 1) {
    if (!this.ok() && bus !== 'music') return;
    const c = this.ctx!,
      t = c.currentTime + delay,
      s = c.createBufferSource(),
      fl = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    fl.type = 'bandpass';
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(this.buses![bus]);
    s.start(t);
    s.stop(t + dur + 0.05);
    this.voices++;
    s.onended = () => {
      this.voices--;
    };
  }
  /** the weight under a hit: deeper, longer and louder the faster the core leaves */
  thump(k: number) {
    this.tone('sfx', 190 - 50 * k, 42, 0.12 + 0.2 * k, 'sine', 0.45 + 0.5 * k);
    this.hiss('sfx', 0.03 + 0.03 * k, 0.3 + 0.35 * k, 5200, 1500);
    if (k > 0.45) this.tone('sfx', 1250, 380, 0.09, 'square', 0.1 * k);
  }
  /** a bright step up the scale for every new trick in a row, and a full chord when the chain is complete */
  trick(n: number, full: boolean) {
    const f = 587 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, n - 1)] / 12);
    this.tone('sfx', f, f, 0.3, 'triangle', 0.26);
    this.tone('sfx', f * 2, f * 2, 0.22, 'sine', 0.14, 0.035);
    if (n > 1) this.tone('sfx', f * 1.5, f * 1.5, 0.26, 'triangle', 0.14, 0.05);
    if (full) for (const [i, k] of [1, 1.26, 1.5, 2].entries()) this.tone('sfx', f * k, f * k, 0.6, 'triangle', 0.15, 0.09 + i * 0.045);
  }
  sfx(name: string, v = 1) {
    switch (name) {
      case 'strike':
        this.tone('sfx', 220, 70, 0.14, 'triangle', 0.5 * v);
        this.hiss('sfx', 0.08, 0.35 * v, 3000, 900);
        break;
      case 'charged':
        this.tone('sfx', 160, 40, 0.3, 'sawtooth', 0.5 * v);
        this.tone('sfx', 520, 120, 0.22, 'triangle', 0.35 * v);
        this.hiss('sfx', 0.18, 0.5 * v, 2400, 500);
        break;
      case 'touch':
        this.tone('sfx', 300, 180, 0.06, 'sine', 0.18 * v);
        break;
      case 'flick':
        this.tone('sfx', 420 * v, 940 * v, 0.13, 'sine', 0.3);
        this.tone('sfx', 210, 320, 0.07, 'triangle', 0.24);
        break;
      case 'over':
        for (const [i, f] of [784, 988, 1318].entries()) this.tone('sfx', f, f * 1.01, 0.24, 'triangle', 0.17 * v, i * 0.05);
        break;
      case 'tackle':
        this.tone('sfx', 260, 70, 0.16, 'square', 0.26 * v);
        this.hiss('sfx', 0.12, 0.4 * v, 3600, 700);
        break;
      case 'parry':
        for (const [i, f] of [1480, 2220, 2960].entries())
          this.tone('sfx', f, f * 0.99, 0.45 - i * 0.1, 'triangle', (0.3 - i * 0.07) * v, i * 0.012);
        this.tone('sfx', 200, 60, 0.2, 'sine', 0.6 * v);
        this.hiss('sfx', 0.08, 0.45 * v, 6200, 2200);
        break;
      case 'trap':
        this.tone('sfx', 240, 110, 0.12, 'sine', 0.42 * v);
        this.hiss('sfx', 0.07, 0.16 * v, 1200, 500);
        break;
      case 'fake':
        this.hiss('sfx', 0.13, 0.3 * v, 2600, 700, 0, 2);
        this.tone('sfx', 520, 390, 0.09, 'triangle', 0.16 * v);
        break;
      case 'bank':
        this.tone('sfx', 330, 720, 0.13, 'triangle', 0.32 * v);
        this.hiss('sfx', 0.07, 0.3 * v, 2600, 900);
        break;
      case 'clash':
        this.tone('sfx', 120, 34, 0.42, 'sine', 0.95 * v);
        this.tone('sfx', 1900, 1240, 0.3, 'square', 0.13 * v);
        this.hiss('sfx', 0.26, 0.6 * v, 5200, 700);
        this.tone('sfx', 300, 1100, 0.5, 'triangle', 0.2 * v, 0.05);
        break;
      case 'arm':
        this.tone('sfx', 392, 784, 0.24, 'sawtooth', 0.16 * v);
        this.tone('sfx', 588, 1176, 0.3, 'triangle', 0.22 * v, 0.07);
        break;
      case 'whiff':
        this.hiss('sfx', 0.12, 0.14 * v, 900, 2200, 0, 2);
        break;
      case 'wall':
        this.tone('sfx', 140, 90, 0.07, 'square', 0.1 * v);
        this.hiss('sfx', 0.05, 0.12 * v, 1800, 800);
        break;
      case 'post':
        for (const [i, f] of [1180, 1770, 2930].entries()) this.tone('sfx', f, f * 0.985, 0.7 - i * 0.18, 'sine', (0.34 - i * 0.09) * v);
        this.tone('sfx', 170, 90, 0.14, 'square', 0.22 * v);
        this.hiss('sfx', 0.05, 0.3 * v, 4200, 1600);
        break;
      case 'pad':
        this.tone('sfx', 520, 1040, 0.16, 'sine', 0.22 * v);
        this.tone('sfx', 780, 1560, 0.16, 'triangle', 0.12 * v, 0.04);
        break;
      case 'dash':
        this.hiss('sfx', 0.22, 0.4 * v, 600, 3200, 0, 2);
        break;
      case 'sonic':
        this.tone('sfx', 150, 34, 0.5, 'sine', 0.95 * v);
        this.hiss('sfx', 0.07, 0.7 * v, 7000, 1800);
        this.hiss('sfx', 0.6, 0.4 * v, 2600, 300, 0.03, 0.8);
        break;
      case 'slide':
        this.hiss('sfx', 0.38, 0.42 * v, 3400, 700, 0, 1.4);
        this.tone('sfx', 170, 90, 0.2, 'triangle', 0.24 * v);
        break;
      case 'fly':
        this.hiss('sfx', 0.45, 0.4 * v, 380, 2600, 0, 1.6);
        this.tone('sfx', 130, 390, 0.42, 'triangle', 0.3 * v);
        break;
      case 'flyfast':
        this.hiss('sfx', 0.3, 0.55 * v, 500, 5200, 0, 1.6);
        this.tone('sfx', 160, 740, 0.26, 'triangle', 0.36 * v);
        this.tone('sfx', 90, 45, 0.2, 'sine', 0.6 * v);
        break;
      case 'land':
        this.tone('sfx', 130, 55, 0.13, 'sine', 0.5 * v);
        this.hiss('sfx', 0.1, 0.2 * v, 1100, 400);
        break;
      case 'dive':
        this.tone('sfx', 900, 180, 0.26, 'triangle', 0.28 * v);
        this.hiss('sfx', 0.26, 0.45 * v, 4200, 900, 0, 1.6);
        break;
      case 'slam':
        this.tone('sfx', 110, 28, 0.5, 'sine', v);
        this.tone('sfx', 260, 60, 0.18, 'square', 0.2 * v);
        this.hiss('sfx', 0.32, 0.55 * v, 2200, 260);
        break;
      case 'ko':
        this.tone('sfx', 95, 26, 0.6, 'sine', v);
        this.tone('sfx', 1500, 240, 0.2, 'square', 0.14 * v);
        this.hiss('sfx', 0.24, 0.7 * v, 6000, 500);
        for (const [i, f] of [1568, 1318, 1046].entries()) this.tone('sfx', f, f * 0.97, 0.16, 'sine', 0.14 * v, 0.2 + i * 0.1);
        break;
      case 'corerise':
        this.tone('sfx', 260, 1040, 0.4, 'sine', 0.24 * v);
        this.tone('sfx', 390, 1560, 0.42, 'triangle', 0.12 * v, 0.04);
        break;
      case 'coreland':
        this.tone('sfx', 210, 62, 0.16, 'sine', 0.55 * v);
        this.tone('sfx', 740, 520, 0.09, 'triangle', 0.16 * v);
        break;
      case 'launchpad':
        this.tone('sfx', 220, 1320, 0.32, 'triangle', 0.34 * v);
        this.tone('sfx', 90, 40, 0.24, 'sine', 0.6 * v);
        this.hiss('sfx', 0.3, 0.4 * v, 700, 6000, 0, 2);
        break;
      case 'skygoal':
        for (const [i, f] of [1046, 1318, 1568, 2093, 2637].entries())
          this.tone('sfx', f, f * 1.003, 0.9, 'triangle', 0.15 * v, 0.12 + i * 0.07);
        break;
      case 'guest_come':
        this.tone('sfx', 70, 210, 0.7, 'sawtooth', 0.22 * v);
        this.tone('sfx', 420, 210, 0.6, 'sine', 0.2 * v, 0.1);
        this.hiss('sfx', 0.6, 0.35 * v, 300, 2600, 0, 2);
        break;
      case 'guest_warn':
        for (const i of [0, 1]) this.tone('sfx', 620, 560, 0.1, 'triangle', 0.2 * v, i * 0.16);
        break;
      case 'guest_cinder_mortar':
      case 'guest_rift_burrower':
        this.tone('sfx', 130, 30, 0.45, 'sine', 0.9 * v);
        this.hiss('sfx', 0.4, 0.6 * v, 2600, 240);
        break;
      case 'guest_chain_warden':
        this.hiss('sfx', 0.24, 0.45 * v, 1200, 6200, 0, 4);
        for (let i = 0; i < 5; i++) this.tone('sfx', 1700 - i * 130, 1500 - i * 130, 0.05, 'square', 0.09 * v, i * 0.045);
        this.tone('sfx', 150, 60, 0.2, 'square', 0.22 * v, 0.2);
        break;
      case 'guest_null_herald':
        for (const [i, f] of [233, 466, 701, 1170].entries()) this.tone('sfx', f, f * 0.995, 1.5 - i * 0.25, 'sine', (0.34 - i * 0.07) * v);
        break;
      case 'guest_pulse_mender':
        for (const [i, f] of [523, 784, 1046].entries()) this.tone('sfx', f, f, 0.5, 'sine', 0.18 * v, i * 0.07);
        break;
      case 'guest_gift':
        this.tone('sfx', 880, 1760, 0.22, 'triangle', 0.26 * v);
        break;
      case 'guest_shard_brood':
        for (let i = 0; i < 3; i++) this.tone('sfx', 900 + i * 220, 1500 + i * 220, 0.09, 'triangle', 0.2 * v, i * 0.09);
        break;
      case 'guest_hit':
        this.tone('sfx', 1250, 480, 0.09, 'triangle', 0.24 * v);
        this.hiss('sfx', 0.08, 0.3 * v, 5000, 1500);
        break;
      case 'guest_fall':
        this.tone('sfx', 140, 34, 0.5, 'sine', 0.85 * v);
        this.hiss('sfx', 0.3, 0.55 * v, 5200, 400);
        for (const [i, f] of [784, 988, 1318].entries()) this.tone('sfx', f, f * 1.004, 0.5, 'triangle', 0.17 * v, 0.14 + i * 0.08);
        break;
      case 'stagger':
        this.tone('sfx', 180, 80, 0.16, 'square', 0.25 * v);
        break;
      case 'save':
        this.tone('sfx', 880, 1320, 0.25, 'sine', 0.3 * v);
        this.tone('sfx', 1320, 1760, 0.3, 'triangle', 0.18 * v, 0.06);
        break;
      case 'pass':
        this.tone('sfx', 660, 990, 0.12, 'sine', 0.22 * v);
        break;
      case 'ability':
        this.hiss('sfx', 0.32, 0.4 * v, 400, 4200, 0, 3);
        this.tone('sfx', 330, 660, 0.3, 'sawtooth', 0.18 * v);
        break;
      case 'signature':
        this.hiss('sfx', 0.5, 0.5 * v, 300, 5200, 0, 3);
        this.tone('sfx', 220, 880, 0.5, 'sawtooth', 0.28 * v);
        this.tone('sfx', 440, 1760, 0.5, 'triangle', 0.2 * v, 0.08);
        break;
      case 'form':
        for (let i = 0; i < 6; i++)
          this.tone('sfx', 196 * 2 ** (i / 3), 196 * 2 ** (i / 3 + 1.2), 0.55, i % 2 ? 'triangle' : 'sawtooth', 0.17 * v, i * 0.055);
        this.hiss('sfx', 0.38, 0.45 * v, 180, 7000, 0, 2);
        this.tone('sfx', 90, 28, 0.9, 'sine', 0.8 * v, 0.34);
        this.hiss('sfx', 0.9, 0.5 * v, 6000, 500, 0.34, 0.8);
        for (let i = 0; i < 4; i++) this.tone('sfx', 784 * 2 ** (i / 4), 784 * 2 ** (i / 4), 0.9, 'triangle', 0.1 * v, 0.38 + i * 0.07);
        break;
      case 'hover':
        this.tone('ui', 1250, 1250, 0.025, 'sine', 0.05 * v);
        break;
      case 'goal':
        for (const [i, f] of [262, 330, 392, 523].entries()) this.tone('sfx', f, f * 1.01, 1.2, 'sawtooth', 0.22 * v, i * 0.06, 0.02);
        this.tone('sfx', 130, 65, 0.9, 'sine', 0.6 * v);
        this.hiss('sfx', 1.4, 0.45 * v, 800, 4000, 0.05);
        this.hiss('sfx', 2.6, 0.5 * v, 500, 1600, 0.1, 0.6);
        this.tone('sfx', 196, 196, 1.6, 'square', 0.12 * v, 0.2);
        break;
      case 'ownGoal':
        this.tone('sfx', 392, 196, 0.8, 'triangle', 0.3 * v);
        break;
      case 'tick':
        this.tone('sfx', 880, 880, 0.08, 'square', 0.18 * v);
        break;
      case 'go':
        this.tone('sfx', 1320, 1320, 0.35, 'square', 0.22 * v);
        this.tone('sfx', 880, 880, 0.35, 'triangle', 0.22 * v);
        this.hiss('sfx', 0.3, 0.3 * v, 1500, 6000);
        break;
      case 'whistle':
        this.tone('sfx', 2300, 2250, 0.5, 'sine', 0.3 * v);
        this.tone('sfx', 2420, 2380, 0.5, 'sine', 0.25 * v, 0.02);
        break;
      case 'win':
        for (const [i, f] of [392, 494, 587, 784, 988].entries()) {
          this.tone('sfx', f, f, 0.7, 'triangle', 0.26 * v, i * 0.13);
          this.tone('sfx', f / 2, f / 2, 0.7, 'sawtooth', 0.08 * v, i * 0.13);
        }
        this.hiss('sfx', 1.6, 0.3 * v, 900, 3000, 0.4, 0.6);
        break;
      case 'lose':
        for (const [i, f] of [330, 294, 262].entries()) this.tone('sfx', f, f * 0.98, 0.6, 'triangle', 0.22 * v, i * 0.2);
        break;
      case 'ping':
        this.tone('ui', 1100, 1500, 0.12, 'sine', 0.3 * v);
        break;
      case 'ui':
        this.tone('ui', 700, 820, 0.05, 'sine', 0.16 * v);
        break;
      case 'ok':
        this.tone('ui', 520, 780, 0.09, 'triangle', 0.22 * v);
        this.tone('ui', 780, 1040, 0.1, 'triangle', 0.18 * v, 0.06);
        break;
      case 'back':
        this.tone('ui', 520, 390, 0.09, 'triangle', 0.2 * v);
        break;
      case 'error':
        this.tone('ui', 200, 150, 0.16, 'square', 0.18 * v);
        break;
    }
  }
  // ------------------------------------------------------------------ music: a loop of chord-tone arpeggio over a bass, scheduled ahead of time
  music(arena: string, calm = false) {
    this.stopMusic();
    this.calm = calm;
    if (!this.ctx || this.levels.muted) return;
    this.arena = arena in SCALES ? arena : 'aetherfall';
    this.step = 0;
    this.nextAt = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => this.schedule(), 120);
    this.schedule();
    const c = this.ctx,
      s = c.createBufferSource(),
      g = c.createGain(),
      f = c.createBiquadFilter();
    s.buffer = this.noise;
    s.loop = true;
    f.type = 'lowpass';
    f.frequency.value = 700;
    g.gain.value = calm ? 0.012 : 0.03;
    s.connect(f);
    f.connect(g);
    g.connect(this.buses!.music);
    s.start();
    this.crowd = { src: s, g };
  }
  setIntensity(i: number) {
    this.intensity = Math.max(0, Math.min(1, i));
    if (this.crowd && this.ctx && this.ctx.currentTime > this.roarUntil)
      this.crowd.g.gain.setTargetAtTime(0.025 + this.intensity * 0.09, this.ctx.currentTime, 0.3);
  }
  private roarUntil = 0;
  /** the crowd reacts: a quick swell that settles back to the match's own level */
  crowdRise(k: number) {
    if (!this.crowd || !this.ctx) return;
    const g = this.crowd.g.gain,
      t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.06 + 0.13 * k, t, 0.09);
    g.setTargetAtTime(0.025 + this.intensity * 0.09, t + 0.45 + 0.5 * k, 0.6);
    this.roarUntil = t + 2 + 0.5 * k;
  }
  private schedule() {
    if (!this.ctx) return;
    const c = this.ctx,
      scale = SCALES[this.arena],
      root = ROOT[this.arena],
      bpm = this.calm ? 82 : 104 + this.intensity * 16,
      sp = 60 / bpm / 2;
    const chords = [0, 5, 3, 7];
    while (this.nextAt < c.currentTime + 0.45) {
      const bar = Math.floor(this.step / 16) % 4,
        st = this.step % 16,
        ch = chords[bar],
        t = this.nextAt - c.currentTime;
      if (st % 4 === 0) this.tone('music', root * 2 ** (ch / 12), root * 2 ** (ch / 12) * 0.98, sp * 3.4, 'sawtooth', 0.34, t, 0.01);
      if (st % 2 === 0 || this.intensity > 0.5) {
        const n = scale[(st * 3 + bar * 2) % scale.length] + ch;
        this.tone(
          'music',
          root * 4 * 2 ** (n / 12),
          root * 4 * 2 ** (n / 12),
          sp * 1.7,
          'triangle',
          0.14 + this.intensity * 0.05,
          t,
          0.006,
        );
      }
      if (!this.calm && st % 8 === 0) this.tone('music', 90, 40, 0.18, 'sine', 0.55, t);
      if (!this.calm && st % 4 === 2) this.hiss('music', 0.05, 0.1 + this.intensity * 0.06, 6000, 7000, t);
      this.nextAt += sp;
      this.step++;
    }
  }
  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    try {
      this.crowd?.src.stop();
    } catch {
      /* already stopped */
    }
    this.crowd = null;
  }
  /** Release everything when the mode closes: nothing keeps playing after exit. */
  dispose() {
    this.stopMusic();
    void this.ctx?.close();
    this.ctx = null;
    this.buses = null;
    this.voices = 0;
  }
}
