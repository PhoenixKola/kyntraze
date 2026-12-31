/** Practice academy: state-checked drills. Every objective is verified from sim events and positions, never from timers alone. */
import { HEROES } from '../content/kits';
import type { Match } from './sim';
import { LESSONS, LESSON_DEFS } from './lessons';
import { buildLineup } from './lineup';
import { Rng } from './rng';
import { FIELD, GOAL_BOT, GOAL_TOP, STRIKE_KIND, type Ev, type HeroId, type Input, type MatchCfg } from './types';

export interface DrillDef {
  id: string;
  group?: 'ground' | 'sky' | 'final';
  name: string;
  blurb: string;
  steps: string;
  unit: string;
  target: number;
  limit: number;
  gold: number;
  silver: number;
  mode: '1v1' | '2v2';
  opponents: 'none' | 'idle' | 'bot';
}
export const DRILLS: DrillDef[] = [
  {
    id: 'move_aim',
    name: 'Move and Aim',
    blurb: 'Learn your movement and boost.',
    steps: 'Touch each lit beacon in order. Hold Shift to boost between them.',
    unit: 'beacons',
    target: 6,
    limit: 45,
    gold: 22,
    silver: 32,
    mode: '1v1',
    opponents: 'none',
  },
  {
    id: 'strikes',
    name: 'Strike Timing',
    blurb: 'Quick taps and charged strikes.',
    steps: 'Strike the core through the ring. Tap for a quick strike, hold to charge power.',
    unit: 'rings',
    target: 5,
    limit: 60,
    gold: 30,
    silver: 45,
    mode: '1v1',
    opponents: 'none',
  },
  {
    id: 'banks',
    name: 'Bank Shots',
    blurb: 'Use the walls to beat the keeper.',
    steps: 'Score after the core bounces off a wall. Direct goals do not count.',
    unit: 'bank goals',
    target: 3,
    limit: 100,
    gold: 50,
    silver: 75,
    mode: '1v1',
    opponents: 'idle',
  },
  {
    id: 'pass_receive',
    name: 'Pass and Receive',
    blurb: 'Move the core to a teammate.',
    steps: 'Pass (C or K) to your teammate. They relocate after each completed pass.',
    unit: 'passes',
    target: 5,
    limit: 80,
    gold: 40,
    silver: 60,
    mode: '2v2',
    opponents: 'idle',
  },
  {
    id: 'over_top',
    name: 'Over the Top',
    blurb: 'Lift the core past a rival.',
    steps: 'Run at the rival with the core and lift it over them (V, or press the right stick).',
    unit: 'lifts',
    target: 4,
    limit: 80,
    gold: 32,
    silver: 52,
    mode: '1v1',
    opponents: 'idle',
  },
  {
    id: 'skill_moves',
    name: 'Skill Moves',
    blurb: 'Fake, flick, wall pass and spike.',
    steps: 'Four moves, one after the other. The line above the pitch says which keys to press.',
    unit: 'moves',
    target: 4,
    limit: 120,
    gold: 40,
    silver: 70,
    mode: '1v1',
    opponents: 'none',
  },
  {
    id: 'boost_intercept',
    name: 'Boost and Intercept',
    blurb: 'Cut off incoming shots.',
    steps: 'The core is fired at your goal. Boost across and touch it before it gets past the line.',
    unit: 'intercepts',
    target: 5,
    limit: 60,
    gold: 30,
    silver: 45,
    mode: '1v1',
    opponents: 'none',
  },
  {
    id: 'saves',
    name: 'Goalkeeping',
    blurb: 'Defend your goal.',
    steps: 'Shots come from all over. Block each one with your body or a strike. Four goals conceded fails the drill.',
    unit: 'saves',
    target: 5,
    limit: 100,
    gold: 45,
    silver: 70,
    mode: '1v1',
    opponents: 'none',
  },
  {
    id: 'perfect_block',
    name: 'Perfect Block',
    blurb: 'Send a shot back where it came from.',
    steps: 'Shots fly straight at you. Press X (or the left stick) right as one arrives. Too early only stops it.',
    unit: 'blocks',
    target: 4,
    limit: 80,
    gold: 25,
    silver: 45,
    mode: '1v1',
    opponents: 'idle',
  },
  {
    id: 'abilities_forms',
    name: 'Abilities and Awakening',
    blurb: 'Your whole kit in one run.',
    steps: 'Use Ability 1, Ability 2 and your Signature, then press F to awaken. Resonance is pre-charged.',
    unit: 'steps',
    target: 4,
    limit: 90,
    gold: 30,
    silver: 55,
    mode: '1v1',
    opponents: 'none',
  },
  {
    id: 'scrimmage',
    name: 'Scrimmage',
    blurb: 'A short match against a beginner bot.',
    steps: 'Score two goals before the clock runs out. Passing and abilities all count.',
    unit: 'goals',
    target: 2,
    limit: 150,
    gold: 60,
    silver: 100,
    mode: '1v1',
    opponents: 'bot',
  },
  ...LESSON_DEFS,
];
export const DRILL_BY_ID: Record<string, DrillDef> = Object.fromEntries(DRILLS.map(d => [d.id, d]));
export interface Marker {
  x: number;
  y: number;
  r: number;
  col: string;
  label?: string;
  on?: boolean;
  /** the floor it lies on */ alt?: number;
}
export type DrillState = 'ready' | 'running' | 'done' | 'failed';
const M = FIELD.h / 2,
  CY = (GOAL_TOP + GOAL_BOT) / 2;

export function drillConfig(def: DrillDef | null, hero: HeroId, seed: number, arena: string): MatchCfg {
  const base = buildLineup({
    mode: def?.mode ?? '1v1',
    hero,
    difficulty: 'initiate',
    seed,
    clubName: 'Practice',
    arena,
    duration: 600,
    goalLimit: def?.id === 'scrimmage' ? 2 : 0,
    practice: true,
    humanName: 'You',
  });
  const seats = base.seats.map(s => {
    if (s.human) return { ...s, resonance: def?.id === 'abilities_forms' ? HEROES[hero].forms[1].threshold + 2 : 0 };
    const mate = s.team === 0;
    if (mate) return { ...s, idle: true, bot: undefined };
    return def?.opponents === 'bot' ? s : { ...s, idle: true, bot: undefined };
  });
  return { ...base, seats, duration: def?.id === 'scrimmage' ? 180 : 600, noClock: def?.id !== 'scrimmage', overtime: 0 };
}

export class Drill {
  state: DrillState = 'ready';
  elapsed = 0;
  progress = 0;
  hint = '';
  markers: Marker[] = [];
  misses = 0;
  flash = 0;
  wait = 0;
  /** seconds since this situation was set up */ beat = 0;
  private rng: Rng;
  private since = 0;
  private beacon = 0;
  private touched = false;
  private wall = 0;
  private spot = 0;
  private steps = new Set<string>();
  private fired = false;
  private idle = 0;
  constructor(
    readonly def: DrillDef,
    seed: number,
  ) {
    this.rng = new Rng(seed ^ 0x77aa31);
    this.hint = def.steps;
  }
  get target() {
    return this.def.target;
  }
  get left() {
    return Math.max(0, this.def.limit - this.elapsed);
  }
  get medal(): 0 | 1 | 2 | 3 {
    if (this.state !== 'done') return 0;
    return this.elapsed <= this.def.gold ? 3 : this.elapsed <= this.def.silver ? 2 : 1;
  }

  /** Called after every sim step. Mutates only practice-owned objects (core placement, idle seats, energy). */
  step(m: Match, evs: Ev[]) {
    if (this.state === 'done' || this.state === 'failed') return;
    const me = m.players.find(p => p.human);
    // a goal ends live play in the same step, and still counts
    if (!me || (m.phase !== 'live' && !evs.some(e => e.t === 'goal' || e.t === 'end'))) return;
    if (this.state === 'ready') {
      this.state = 'running';
      this.setup(m);
    }
    this.elapsed += 1 / 60;
    this.beat += 1 / 60;
    me.energy = 100;
    if (this.elapsed >= this.def.limit) {
      this.state = 'failed';
      this.hint = 'Out of time. Try again.';
      this.markers = [];
      return;
    }
    switch (this.def.id) {
      case 'move_aim':
        this.moveAim(m, me);
        break;
      case 'strikes':
        this.strikes(m, me, evs);
        break;
      case 'banks':
        this.banks(evs);
        break;
      case 'pass_receive':
        this.pass(m, me, evs);
        break;
      case 'over_top':
        this.overTop(m, me, evs);
        break;
      case 'skill_moves':
        this.skills(m, me, evs);
        break;
      case 'perfect_block':
        this.blocks(m, me, evs);
        break;
      case 'boost_intercept':
        this.intercept(m, evs);
        break;
      case 'saves':
        this.saves(m, evs);
        break;
      case 'abilities_forms':
        this.kit(m, me, evs);
        break;
      case 'scrimmage':
        this.scrimmage(m, evs);
        break;
      default:
        LESSONS[this.def.id].tick(this, m, me, evs);
    }
    if (this.progress >= this.def.target) {
      this.state = 'done';
      this.markers = [];
      this.hint = 'Drill complete.';
    }
  }
  /** one more done */
  score() {
    this.progress++;
    this.flash = 1;
    this.since = 0;
    this.hint = this.def.steps;
  }
  /** true once, when this many seconds have passed since the last success */
  waited(seconds: number) {
    this.since += 1 / 60;
    return this.since >= seconds && this.since < seconds + 1 / 60;
  }
  range(a: number, b: number) {
    return this.rng.range(a, b);
  }
  /** what the rival of this drill does; null when they just stand there */
  drive(m: Match): { seat: number; input: Input } | null {
    const me = m.players.find(p => p.human),
      foe = m.players.find(p => p.team === 1),
      act = LESSONS[this.def.id]?.drive;
    return act && me && foe && this.state === 'running' && m.phase === 'live' ? { seat: foe.idx, input: act(this, m, foe, me) } : null;
  }
  place(m: Match, x: number, y: number) {
    const c = m.core;
    c.x = x;
    c.y = y;
    c.vx = 0;
    c.vy = 0;
    c.spin = 0;
    c.curve = 0;
    c.curveX = 0;
    c.curveY = 0;
    c.z = 0;
    c.vz = 0;
    c.bank = -1;
    c.loose = false;
    c.deck = 0;
    c.alt = 0;
    c.skyT = 0;
    c.wallBy = -1;
    c.doubles = 0;
    c.holder = -1;
    c.lastX = x;
    c.lastY = y;
  }
  private fire(m: Match, x: number, y: number, tx: number, ty: number, speed: number) {
    this.place(m, x, y);
    const dx = tx - x,
      dy = ty - y,
      d = Math.hypot(dx, dy) || 1;
    m.core.vx = (dx / d) * speed;
    m.core.vy = (dy / d) * speed;
  }
  private setup(m: Match) {
    const me = m.players.find(p => p.human)!;
    switch (this.def.id) {
      case 'move_aim':
        this.place(m, FIELD.w / 2, M);
        this.beacons();
        break;
      case 'strikes':
        this.ring(m);
        break;
      case 'banks':
        this.place(m, 1200, M);
        break;
      case 'pass_receive': {
        this.place(m, me.x + 80, me.y);
        this.moveMate(m);
        break;
      }
      case 'over_top':
        this.moveRival(m, me);
        break;
      case 'skill_moves':
        this.place(m, me.x + 60, me.y);
        break;
      case 'perfect_block': {
        Object.assign(me, { x: 520, y: M });
        this.wait = 1.2;
        break;
      }
      case 'boost_intercept':
        this.place(m, 1700, M);
        break;
      case 'saves':
        this.place(m, FIELD.w / 2, M);
        me.x = 240;
        me.y = M;
        this.wait = 1.5;
        break;
      default:
        LESSONS[this.def.id]?.setup(this, m, me);
    }
  }
  private beacons() {
    const pts = [
      [900, 330],
      [1700, 330],
      [1700, 1020],
      [900, 1020],
      [1300, 675],
      [2050, 675],
    ];
    this.markers = pts.map(([x, y], i) => ({ x, y, r: 36, col: '#ffd070', label: String(i + 1), on: i === this.beacon }));
  }
  private moveAim(_m: Match, me: { x: number; y: number }) {
    const b = this.markers[this.beacon];
    if (!b) return;
    if (Math.hypot(me.x - b.x, me.y - b.y) < b.r + 26) {
      this.progress++;
      this.beacon++;
      this.flash = 1;
      this.markers.forEach((k, i) => (k.on = i === this.beacon));
      if (this.beacon >= this.markers.length) this.markers = [];
    }
  }
  private ring(m: Match) {
    const x = 1450 + this.rng.range(0, 450),
      y = 260 + this.rng.range(0, 830);
    this.markers = [{ x, y, r: 74, col: '#8ff0ff', label: '◎' }];
    this.place(m, 950 + this.rng.range(0, 200), 320 + this.rng.range(0, 710));
    this.touched = false;
    this.idle = 0;
  }
  private strikes(m: Match, _me: unknown, evs: Ev[]) {
    for (const e of evs) if (e.t === 'strike') this.touched = true;
    const r = this.markers[0],
      c = m.core;
    if (!r) return;
    if (this.touched && Math.hypot(c.x - r.x, c.y - r.y) < r.r && Math.hypot(c.vx, c.vy) > 120) {
      this.progress++;
      this.flash = 1;
      if (this.progress < this.def.target) this.ring(m);
      return;
    }
    if (Math.hypot(c.vx, c.vy) < 25) {
      this.idle += 1 / 60;
      if (this.idle > (this.touched ? 2.2 : 12)) this.ring(m);
    } else this.idle = 0;
  }
  private banks(evs: Ev[]) {
    for (const e of evs) {
      if (e.t === 'strike') this.wall = 0;
      if (e.t === 'wall') this.wall++;
      if (e.t === 'goal') {
        if (e.team === 0 && this.wall > 0 && !e.own) {
          this.progress++;
          this.flash = 1;
          this.hint = `Bank goal ${this.progress} of ${this.def.target}.`;
        } else if (e.team === 0) this.hint = 'That went straight in. Bounce it off a wall first.';
        this.wall = 0;
      }
    }
  }
  private moveMate(m: Match) {
    const mate = m.players.find(p => !p.human && p.team === 0)!,
      spots = [
        [1350, 320],
        [1350, 1030],
        [1800, 675],
        [950, 250],
        [950, 1100],
        [1650, 450],
      ],
      s = spots[this.spot++ % spots.length];
    mate.x = s[0];
    mate.y = s[1];
    mate.vx = 0;
    mate.vy = 0;
    this.markers = [{ x: s[0], y: s[1], r: 44, col: '#7dffb0', label: '↯' }];
  }
  private pass(m: Match, me: { idx: number; x: number; y: number }, evs: Ev[]) {
    for (const e of evs)
      if (e.t === 'pass') {
        const mate = m.players.find(p => !p.human && p.team === 0)!;
        if (e.from === me.idx && e.to === mate.idx) {
          this.progress++;
          this.flash = 1;
          if (this.progress < this.def.target) {
            this.moveMate(m);
            this.place(m, me.x + 70, me.y);
          }
        }
      }
    const c = m.core;
    if (Math.hypot(c.vx, c.vy) < 20 && Math.hypot(c.x - me.x, c.y - me.y) > 800) this.place(m, me.x + 70, me.y);
  }
  /** the rival steps in front of you again, and the core comes back to your feet */
  private moveRival(m: Match, me: { x: number; y: number }) {
    const rival = m.players.find(p => p.team === 1)!,
      x = me.x < FIELD.w / 2 ? me.x + 330 : me.x - 330,
      y = Math.max(160, Math.min(FIELD.h - 160, me.y + this.rng.range(-90, 90)));
    Object.assign(rival, { x, y, vx: 0, vy: 0 });
    this.markers = [{ x, y, r: 44, col: '#ff8fc0', label: '⌃' }];
    this.place(m, me.x + (x > me.x ? 60 : -60), me.y);
    this.wait = 0;
  }
  private overTop(m: Match, me: { idx: number; x: number; y: number }, evs: Ev[]) {
    for (const e of evs)
      if (e.t === 'over' && e.p === me.idx) {
        this.progress++;
        this.flash = 1;
        this.hint = `Over the top: ${this.progress} of ${this.def.target}.`;
        this.wait = 0.9;
      }
    if (this.wait > 0) {
      this.wait -= 1 / 60;
      if (this.wait <= 0 && this.progress < this.def.target) this.moveRival(m, me);
      return;
    }
    const c = m.core;
    if (Math.hypot(c.x - me.x, c.y - me.y) > 420 || c.deck === 1 || m.touches[m.touches.length - 1]?.team === 1) {
      this.misses++;
      this.hint = c.deck ? 'One lift is enough. A second one sends it up to the sky.' : 'Closer: lift it one step in front of them.';
      this.moveRival(m, me);
    }
  }
  private skills(m: Match, me: { idx: number; x: number; y: number }, evs: Ev[]) {
    const order = ['fake', 'flick', 'wall', 'spike'],
      say: Record<string, string> = {
        fake: 'Fake: hold the strike, then press Pass (C or K) to break it off.',
        flick: 'Flick: run with the core, dash (Space) and strike during the dash.',
        wall: 'Wall pass: strike into a wall at an angle and get to the core first.',
        spike: 'Spike: lift the core (V), hold the strike and let go while it is in the air.',
      },
      at = order[this.progress];
    for (const e of evs) {
      const done =
        (e.t === 'fake' && e.p === me.idx && at === 'fake') ||
        (e.t === 'strike' && e.p === me.idx && e.kind === STRIKE_KIND.flip && at === 'flick') ||
        (e.t === 'wallpass' && e.p === me.idx && at === 'wall') ||
        (e.t === 'strike' && e.p === me.idx && e.kind === STRIKE_KIND.spike && at === 'spike');
      if (!done) continue;
      this.progress++;
      this.flash = 1;
      break;
    }
    this.hint = say[order[this.progress]] ?? '';
    const c = m.core,
      still = Math.hypot(c.vx, c.vy) < 40 && c.z <= 0;
    this.idle = still && Math.hypot(c.x - me.x, c.y - me.y) > 240 ? this.idle + 1 / 60 : 0;
    if (this.idle > 0.8) {
      this.place(m, me.x + (me.x < FIELD.w / 2 ? 60 : -60), me.y);
      this.idle = 0;
    }
  }
  private blocks(m: Match, me: { idx: number; x: number; y: number }, evs: Ev[]) {
    const met = evs.some(e => e.t === 'parry' && e.p === me.idx);
    for (const e of evs) {
      if (e.t === 'parry' && e.p === me.idx) {
        this.progress++;
        this.flash = 1;
        this.fired = false;
        this.wait = 1.3;
        this.hint = `Perfect: ${this.progress} of ${this.def.target}.`;
      } else if (this.fired && !met && (e.t === 'trap' || e.t === 'touch' || e.t === 'goal')) {
        this.misses++;
        this.fired = false;
        this.wait = e.t === 'goal' ? 0.8 : 1.1;
        this.hint = e.t === 'trap' ? 'A little too early. Wait until it is almost at your feet.' : 'Press X right as the core arrives.';
      }
    }
    if (this.wait > 0) {
      this.wait -= 1 / 60;
      if (this.wait > 0) return;
      const rival = m.players.find(p => p.team === 1)!,
        x = Math.min(FIELD.w - 120, me.x + 560 + this.rng.range(0, 90)),
        y = Math.max(120, Math.min(FIELD.h - 120, me.y + this.rng.range(-220, 220)));
      Object.assign(rival, { x, y, vx: 0, vy: 0 });
      this.markers = [{ x, y, r: 44, col: '#ff8fc0', label: '⌁' }];
      this.fire(m, x - 130, y, me.x, me.y, 1250);
      m.touches.push({ p: rival.idx, team: 1, tick: m.tick, kind: 1 });
      this.fired = true;
      return;
    }
    if (this.fired && Math.hypot(m.core.vx, m.core.vy) < 60) {
      this.fired = false;
      this.wait = 0.4;
    }
  }
  private intercept(m: Match, evs: Ev[]) {
    const c = m.core;
    for (const e of evs)
      if (e.t === 'touch' && m.players[e.p]?.human && this.fired) {
        this.progress++;
        this.flash = 1;
        this.fired = false;
        this.wait = 0.9;
      }
    if (this.wait > 0) {
      this.wait -= 1 / 60;
      if (this.wait <= 0) this.launchIntercept(m);
      return;
    }
    if (!this.fired) {
      this.launchIntercept(m);
      return;
    }
    if (c.x < 180 || Math.hypot(c.vx, c.vy) < 40) {
      this.misses++;
      this.fired = false;
      this.wait = 0.8;
      this.hint = 'Missed. Boost earlier to cut across.';
    }
  }
  private launchIntercept(m: Match) {
    const y = 200 + this.rng.range(0, 950);
    this.fire(m, 1500, y, 0, CY + this.rng.range(-110, 110), 760 + this.rng.range(0, 160));
    this.fired = true;
    this.hint = 'Shot incoming. Boost and touch the core.';
  }
  private saves(m: Match, evs: Ev[]) {
    if (this.wait > 0) {
      this.wait -= 1 / 60;
      if (this.wait <= 0) {
        const sx = 750 + this.rng.range(0, 800),
          sy = 200 + this.rng.range(0, 950);
        this.fire(m, sx, sy, 30, CY + this.rng.range(-95, 95), 900 + this.rng.range(0, 160));
        this.fired = true;
      }
      return;
    }
    if (!this.fired) {
      this.wait = 1.2;
      return;
    }
    for (const e of evs) {
      if (e.t === 'touch' && m.players[e.p]?.human) {
        this.progress++;
        this.flash = 1;
        this.fired = false;
        this.wait = 1.2;
        this.hint = `Blocked ${this.progress} of ${this.def.target}.`;
        return;
      }
      if (e.t === 'goal') {
        this.misses++;
        this.fired = false;
        this.wait = 0.8;
        this.hint = `Conceded ${this.misses} of 4.`;
        if (this.misses >= 4) {
          this.state = 'failed';
          this.hint = 'Four conceded. Try again.';
        }
        return;
      }
    }
    if (Math.hypot(m.core.vx, m.core.vy) < 30) {
      this.fired = false;
      this.wait = 0.6;
    }
  }
  private kit(m: Match, me: { idx: number }, evs: Ev[]) {
    for (const e of evs) {
      if (e.t === 'ability' && e.p === me.idx && !e.kind.endsWith('_hit') && !e.kind.startsWith('rift_')) this.steps.add(`s${e.slot}`);
      if (e.t === 'form' && e.p === me.idx && e.on) this.steps.add('form');
    }
    this.progress = this.steps.size;
    const next = !this.steps.has('s0')
      ? 'Use Ability 1 (Q)'
      : !this.steps.has('s1')
        ? 'Use Ability 2 (E)'
        : !this.steps.has('s2')
          ? 'Use your Signature (R)'
          : 'Press F to awaken';
    this.hint = next;
    for (const p of m.players)
      if (p.human) {
        p.abCd[0] = Math.min(p.abCd[0], 0);
        p.abCd[1] = Math.min(p.abCd[1], 0);
        p.sigCd = Math.min(p.sigCd, 0);
      }
  }
  private scrimmage(_m: Match, evs: Ev[]) {
    for (const e of evs) {
      if (e.t === 'goal') {
        if (e.team === 0 && !e.own) this.progress++;
      }
      if (e.t === 'end' && e.winner !== 0 && this.progress < this.def.target) {
        this.state = 'failed';
        this.hint = 'The bot won this one. Try again.';
      }
    }
  }
}

export type DrillPart = 'basics' | 'ground' | 'sky';
export const DRILL_PARTS: { id: DrillPart; name: string; has: (d: DrillDef) => boolean }[] = [
  { id: 'basics', name: 'Basics', has: d => !d.group },
  { id: 'ground', name: 'Tricks on the ground', has: d => d.group === 'ground' },
  { id: 'sky', name: 'In the sky', has: d => d.group === 'sky' || d.group === 'final' },
];
