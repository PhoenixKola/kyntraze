/** The deterministic match. Pure: step(inputs) advances exactly one 60 Hz tick and returns the ordered domain events. No DOM, no timers, no randomness in physics. */
import { releaseStrike, contactWindow, closeControl, lungeAt, inReach, hit, projectShot } from './contact';
import { movePlayers, moveCore, pads_ } from './motion';
import { afterGoal, periodEnd, endShootoutRound, nextShootoutRound, resetKickoff } from './flow';
import { callFor } from './calls';
import { awakenBurst, flick, heatCore, moveHeight } from './flair';
import { fake, magnet, magnetKey } from './tricks';
import { kindle, noteTouch } from './touch';
import { coreOf, eachCore, firstCore, type Ball } from './special';
import { aimOf, hyp, T, unit } from './units';
import { FNV_SEED, fnvStep } from '../../core/random';
import { HEROES, TUNE, formMods, nextForm } from '../content/kits';
import { PADS, attackDir, slotFor } from './geometry';
import { Rng } from './rng';
import * as A from './abilities';
import {
  BUFFERED,
  DT,
  HELD,
  HELD_ALL,
  NO_INPUT,
  PRESS,
  PRESS_ALL,
  STRIKE_KIND,
  newStats,
  type CoreS,
  type Ev,
  type EvBody,
  type FamS,
  type FieldS,
  type Input,
  type MatchCfg,
  type Pad,
  type PendingShot,
  type Phase,
  type PlayerS,
  type SoState,
  type Team,
  type Touch,
  type ZoneS,
} from './types';
const fin = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
function sanitize(i: Input | undefined): Input {
  if (!i) return NO_INPUT;
  let mx = fin(i.mx),
    my = fin(i.my),
    ax = fin(i.ax),
    ay = fin(i.ay);
  const m = hyp(mx, my),
    a = hyp(ax, ay);
  if (m > 1) {
    mx /= m;
    my /= m;
  }
  if (a > 1.0001) {
    ax /= a;
    ay /= a;
  }
  return { mx, my, ax, ay, held: (fin(i.held) | 0) & HELD_ALL, press: (fin(i.press) | 0) & PRESS_ALL };
}

const CASTS = [
  [PRESS.A, 0],
  [PRESS.B, 1],
  [PRESS.SIG, 2],
] as const;

export class Match {
  cfg: MatchCfg;
  rng: Rng;
  tick = 0;
  phase: Phase = 'countdown';
  phaseT = 0;
  clock: number;
  ot = false;
  score: [number, number] = [0, 0];
  players: PlayerS[] = [];
  core!: CoreS;
  pads: Pad[];
  zones: ZoneS[] = [];
  fields: FieldS[] = [];
  fams: FamS[] = [];
  touches: Touch[] = [];
  pending: PendingShot | null = null;
  /** the second core of a two-core match, and whether the two have changed places for the moment */
  spare: Ball | null = null;
  swapped = false;
  evId = 0;
  events: Ev[] = [];
  winner: Team | -1 = -1;
  endReason = '';
  so: SoState | null = null;
  endAfterGoal = false;
  nextObj = 1;
  liveTicks = 0;
  skip = new Set<number>();
  lastGoal: Extract<Ev, { t: 'goal' }> | null = null;
  goalLog: Extract<Ev, { t: 'goal' }>[] = [];
  constructor(cfg: MatchCfg) {
    this.cfg = cfg;
    this.rng = new Rng(cfg.seed);
    this.clock = T(cfg.noClock ? 1 : cfg.duration);
    const per: [number, number] = [0, 0];
    cfg.seats.forEach((s, idx) => {
      const i = per[s.team]++,
        n = Math.max(cfg.seats.filter(q => q.team === s.team).length, 1),
        [x, y] = slotFor(s.team, n, i),
        dir = attackDir(s.team);
      this.players.push({
        idx,
        team: s.team,
        hero: s.hero,
        name: s.name,
        human: s.human,
        x,
        y,
        vx: 0,
        vy: 0,
        fx: dir,
        fy: 0,
        ax: dir,
        ay: 0,
        energy: 34,
        boosting: false,
        lowEnergy: false,
        regenDelay: 0,
        strikeCd: 0,
        windT: 0,
        windKind: 0,
        contactT: 0,
        contactHit: false,
        charge: 0,
        charging: false,
        heldT: 0,
        strikeArc: TUNE.arcCos,
        strikePower: 0,
        strikeAx: dir,
        strikeAy: 0,
        dashT: 0,
        dashCd: 0,
        flickCd: 0,
        magT: 0,
        magArm: 0,
        magCd: 0,
        fakeT: 0,
        dashCarry: false,
        fin: 0,
        dashDx: 0,
        dashDy: 0,
        recover: 0,
        buf: 0,
        bufT: 0,
        stagger: 0,
        staggerImm: 0,
        abT: [0, 0],
        abCd: [0, 0],
        sigCd: 0,
        abilT: 0,
        abilKind: '',
        abilDx: dir,
        abilDy: 0,
        abilHit: false,
        abilPow: 0,
        abilArc: 0,
        abilReach: 0,
        feintT: 0,
        curveT: 0,
        curveX: 0,
        curveY: 0,
        form: 0,
        tier: 0,
        formT: 0,
        formDur: 0,
        resonance: s.resonance ?? 0,
        resBudget: 8,
        formReady: 0,
        touchCd: 0,
        pingCd: 0,
        lastPing: 0,
        inp: NO_INPUT,
        zoneSlow: 1,
        aiRole: 0,
        disconnected: false,
        away: 0,
        active: true,
        stats: newStats(),
      });
      const p = this.players[idx],
        last = HEROES[s.hero].forms.length - 1;
      const form = cfg.rule === 'awakened' ? last : cfg.debugForms ? s.form : 0;
      if (form) {
        p.tier = Math.min(form, last);
        p.form = p.tier;
        p.formDur = T(999);
        p.formT = p.formDur;
      }
    });
    this.pads = PADS.map(p => ({ id: p.id, x: p.x, y: p.y, big: p.big, t: 0 }));
    resetKickoff(this);
    this.phase = 'countdown';
    this.phaseT = T(TUNE.countdown);
    this.pushPhase();
  }
  emit(b: EvBody) {
    const e = { ...b, id: ++this.evId, tick: this.tick } as Ev;
    this.events.push(e);
    return e;
  }
  private pushPhase() {
    this.emit({ t: 'phase', phase: this.phase });
  }
  setPhase(p: Phase, ticks: number) {
    this.phase = p;
    this.phaseT = ticks;
    this.pushPhase();
  }
  get seconds() {
    return this.clock * DT;
  }

  /** Advance one tick. inputs[i] drives players[i]. */
  step(inputs: readonly (Input | undefined)[]): Ev[] {
    this.events = [];
    if (this.phase === 'ended') return this.events;
    this.tick++;
    for (const p of this.players) {
      p.inp = p.disconnected ? NO_INPUT : sanitize(inputs[p.idx]);
      p.zoneSlow = 1;
      if (p.inp.press & PRESS.SKIP) this.skip.add(p.idx);
      this.remember(p);
    }
    switch (this.phase) {
      case 'countdown':
      case 'ot_countdown':
      case 'so_intro': {
        this.aimOnly();
        if (this.phaseT % T(1) === 0) this.emit({ t: 'countdown', n: Math.ceil(this.phaseT / T(1)) });
        if (--this.phaseT <= 0) {
          this.setPhase(this.phase === 'so_intro' ? 'so_live' : 'live', 0);
          this.emit({ t: 'kickoff' });
        }
        break;
      }
      case 'live':
      case 'so_live':
        this.live();
        break;
      case 'goal':
        if (--this.phaseT <= 0) {
          if (this.cfg.practice) afterGoal(this);
          else this.setPhase('replay', T(TUNE.replay));
        }
        break;
      case 'replay': {
        const humans = this.players.filter(p => p.human && !p.disconnected);
        if (--this.phaseT <= 0 || (humans.length > 0 && humans.every(p => this.skip.has(p.idx)))) afterGoal(this);
        break;
      }
      case 'so_result':
        if (--this.phaseT <= 0) nextShootoutRound(this);
        break;
    }
    firstCore(this);
    return this.events;
  }
  /** an early press waits for its moment instead of being lost; the newest press replaces an older one */
  private remember(p: PlayerS) {
    const wish = p.inp.press & BUFFERED;
    if (wish) {
      p.buf = wish;
      p.bufT = T(TUNE.buffer);
    } else if (p.bufT > 0 && --p.bufT === 0) p.buf = 0;
  }
  private aimOnly() {
    for (const p of this.players) {
      if (!p.active) continue;
      const [ax, ay] = aimOf(p);
      p.fx = ax;
      p.fy = ay;
      p.ax = ax;
      p.ay = ay;
      p.vx = p.vy = 0;
    }
  }

  // ------------------------------------------------------------------ live tick
  private live() {
    for (const p of this.players)
      if (p.active) {
        coreOf(this, p);
        this.updatePlayer(p);
      }
    movePlayers(this);
    for (const p of this.players)
      if (p.active) {
        coreOf(this, p);
        A.tickAction(this, p);
        contactWindow(this, p);
      }
    A.tickObjects(this);
    eachCore(this, () => {
      A.zoneCore(this);
      heatCore(this);
      closeControl(this);
      magnet(this);
      moveHeight(this);
      moveCore(this);
      if ((this.phase === 'live' || this.phase === 'so_live') && this.core.curve > 0) this.core.curve--;
    });
    if (this.phase !== 'live' && this.phase !== 'so_live') return;
    pads_(this);
    this.resonanceTick();
    for (const pd of this.pads) if (pd.t > 0) pd.t--;
    if (this.phase === 'so_live') {
      if (this.so && --this.so.t <= 0) endShootoutRound(this, false);
      return;
    }
    this.liveTicks++;
    if (!this.cfg.noClock && --this.clock <= 0) periodEnd(this);
  }

  // ------------------------------------------------------------------ player update
  private updatePlayer(p: PlayerS) {
    const i = p.inp,
      M = formMods(p.hero, p.formT > 0 ? p.form : 0),
      dt = DT;
    const dec = (v: number) => (v > 0 ? Math.max(0, v - dt) : 0);
    p.strikeCd = dec(p.strikeCd);
    p.dashCd = dec(p.dashCd);
    p.flickCd = dec(p.flickCd);
    p.magCd = dec(p.magCd);
    p.fakeT = dec(p.fakeT);
    p.recover = dec(p.recover);
    p.stagger = dec(p.stagger);
    p.staggerImm = dec(p.staggerImm);
    p.touchCd = dec(p.touchCd);
    p.pingCd = dec(p.pingCd);
    p.abCd[0] = dec(p.abCd[0]);
    p.abCd[1] = dec(p.abCd[1]);
    p.sigCd = dec(p.sigCd);
    p.regenDelay = dec(p.regenDelay);
    p.resBudget = Math.min(8, p.resBudget + TUNE.resCap * dt);
    if (p.formT > 0) {
      p.formT -= 1;
      if (p.formT <= 0 && p.form > 0) {
        this.emit({ t: 'form', p: p.idx, form: p.form, on: false });
        p.form = 0;
        p.fin = 0;
        const top = HEROES[p.hero].forms;
        if (!top[p.tier + 1]) p.resonance = Math.min(p.resonance, top[p.tier].threshold - TUNE.resAgain);
      }
    }
    const [ax, ay] = aimOf(p);
    if (hyp(i.ax, i.ay) > 0.01 || hyp(i.mx, i.my) > 0.01) {
      p.ax = ax;
      p.ay = ay;
    }
    if (p.abilT <= 0 && p.dashT <= 0 && p.stagger <= 0) {
      p.fx = ax;
      p.fy = ay;
    }
    const press = p.stagger > 0 ? 0 : (i.press & ~BUFFERED) | p.buf,
      done = (bit: number) => {
        p.buf &= ~bit;
      };
    const hd = HEROES[p.hero],
      nextF = nextForm(p.hero, p.tier);
    p.formReady = p.formT <= 0 && p.resonance >= hd.forms[nextF].threshold ? nextF : 0;
    if (press & PRESS.FORM && p.formReady && p.abilT <= 0) {
      done(PRESS.FORM);
      const f = p.formReady;
      p.tier = f;
      p.form = f;
      p.formDur = T(hd.forms[f].mods.dur);
      p.formT = p.formDur;
      p.stats.forms++;
      p.fin = 1;
      this.emit({ t: 'form', p: p.idx, form: f, on: true });
      awakenBurst(this, p);
    } else if (press & PRESS.FORM && p.fin === 1) {
      done(PRESS.FORM);
      p.fin = 2;
      this.emit({ t: 'finarm', p: p.idx });
    }
    magnetKey(p);
    if (press & PRESS.PASS && p.charging) {
      done(PRESS.PASS);
      fake(this, p);
    }
    if (press & PRESS.PING && p.pingCd <= 0) {
      const call = callFor(this.players, this.core, p);
      if (call !== null) {
        p.pingCd = TUNE.pingCd;
        p.lastPing = call;
        this.emit({ t: 'ping', p: p.idx, kind: call });
      }
    }
    for (const [bit, slot] of CASTS) if (press & bit && A.cast(this, p, slot)) done(bit);
    if (press & PRESS.FLICK && p.stagger <= 0 && flick(this, p)) done(PRESS.FLICK);
    if (press & PRESS.DASH && p.dashCd <= 0 && p.energy >= TUNE.dashCost && p.stagger <= 0 && p.abilT <= 0 && p.dashT <= 0) {
      done(PRESS.DASH);
      const [dx, dy] = hyp(i.mx, i.my) > 0.1 ? unit(i.mx, i.my) : [ax, ay];
      p.dashT = T(TUNE.dashDur);
      p.dashDx = dx;
      p.dashDy = dy;
      p.dashCarry = this.core.holder === p.idx;
      p.energy -= TUNE.dashCost;
      p.stats.boostUsed += TUNE.dashCost;
      p.dashCd = TUNE.dashCd;
      p.regenDelay = TUNE.regenDelay;
      this.emit({ t: 'dash', p: p.idx });
    }
    const free = p.stagger <= 0 && p.abilT <= 0 && p.windT <= 0 && p.contactT <= 0 && p.strikeCd <= 0,
      rushing = p.dashT > 0 || p.recover > TUNE.dashRecover - TUNE.dashLate;
    if (p.charging && p.stagger > 0) {
      p.charging = false;
      p.charge = 0;
    }
    if (press & PRESS.STRIKE && free && !p.charging) {
      done(PRESS.STRIKE);
      if (rushing) {
        p.windT = 2;
        p.windKind = STRIKE_KIND.dash;
        p.strikePower = TUNE.dashPower * M.strike;
        p.strikeCd = TUNE.strikeCd;
        p.strikeArc = TUNE.dashArc;
        p.charge = 0;
      } // the dash itself is the wind-up
      else {
        p.charging = true;
        p.heldT = 0;
        p.charge = 0;
      }
    }
    if (p.charging) {
      if (i.held & HELD.STRIKE) {
        p.heldT += dt;
        p.charge = Math.min(TUNE.chargeMax, p.heldT);
      }
      if (press & PRESS.STRIKE_UP || !(i.held & HELD.STRIKE)) releaseStrike(p, M.strike);
    }
    if (press & PRESS.PASS && p.buf & PRESS.PASS && free && !p.charging) {
      done(PRESS.PASS);
      p.windT = 3;
      p.windKind = 2;
      p.strikePower = TUNE.passPower * M.strike;
      p.strikeCd = TUNE.strikeCd;
      p.strikeArc = TUNE.arcCos;
    }
    if (p.windT > 0 && --p.windT === 0) {
      const [sx, sy] = aimOf(p);
      p.strikeAx = sx;
      p.strikeAy = sy;
      p.contactT = i.held & HELD.HELP ? TUNE.armTicks : TUNE.contactTicks;
      p.contactHit = false;
    }
    const moving = hyp(i.mx, i.my) > 0.1;
    p.boosting = !!(i.held & HELD.BOOST) && moving && p.energy > 0 && p.stagger <= 0 && p.dashT <= 0;
    if (p.boosting) {
      const use = TUNE.drain * M.boostDrain * dt;
      p.energy = Math.max(0, p.energy - use);
      p.stats.boostUsed += use;
      p.regenDelay = TUNE.regenDelay;
    } else if (p.magT > 0) p.energy = Math.max(0, p.energy - TUNE.magnetDrain * dt);
    else if (p.regenDelay <= 0) p.energy = Math.min(TUNE.energyMax, p.energy + TUNE.regen * dt);
    p.lowEnergy = p.energy < 20;
    if (p.dashT > 0) {
      p.dashT--;
      p.vx = p.dashDx * TUNE.dashSpeed * M.speed;
      p.vy = p.dashDy * TUNE.dashSpeed * M.speed;
      if (p.dashT === 0) p.recover = TUNE.dashRecover;
      return;
    }
    if (p.abilT > 0) return;
    const lunge = lungeAt(this, p);
    if (lunge) {
      p.vx = lunge[0] * TUNE.lungeSpeed;
      p.vy = lunge[1] * TUNE.lungeSpeed;
      return;
    }
    let maxS =
      (p.boosting ? TUNE.boostSpeed : TUNE.baseSpeed) *
      M.speed *
      p.zoneSlow *
      (p.charging ? (i.held & HELD.HELP ? TUNE.chargeSlowHelp : TUNE.chargeSlow) : 1) *
      (p.recover > 0 ? 0.55 : 1) *
      (p.magT > 0 ? TUNE.magnetSlow : 1) *
      (p.fakeT > 0 ? TUNE.fakeSpeed : 1);
    if (p.stagger > 0) maxS = 0;
    const dx = i.mx * maxS,
      dy = i.my * maxS,
      ddx = dx - p.vx,
      ddy = dy - p.vy,
      dl = hyp(ddx, ddy),
      accelerating = hyp(dx, dy) > hyp(p.vx, p.vy) * 0.95 && maxS > 0;
    const step = (p.stagger > 0 ? TUNE.decel * 0.3 : accelerating ? (p.boosting ? TUNE.boostAccel : TUNE.accel) : TUNE.decel) * dt;
    if (dl <= step) {
      p.vx = dx;
      p.vy = dy;
    } else {
      p.vx += (ddx / dl) * step;
      p.vy += (ddy / dl) * step;
    }
    const sp = hyp(p.vx, p.vy),
      cap = maxS * 1.0001;
    if (sp > cap && p.stagger <= 0) {
      p.vx *= cap / sp;
      p.vy *= cap / sp;
    }
  }
  /** Strike the core if it lies inside the arc and reach. */
  hitIfInReach(p: PlayerS, ax: number, ay: number, power: number, arcCos: number, reach: number, kind: number): boolean {
    if (!inReach(this, p, ax, ay, arcCos, reach)) return false;
    hit(this, p, ax, ay, power, kind);
    return true;
  }
  redirect(p: PlayerS | undefined, dx: number, dy: number, speed: number, kind: string) {
    const c = this.core;
    c.vx = dx * speed;
    c.vy = dy * speed;
    c.curve = 0;
    c.vz = Math.min(c.vz, 0);
    if (!p) return;
    kindle(this, p, 1.8);
    noteTouch(this, p, 1, speed);
    this.emit({ t: 'ability', p: p.idx, slot: 2, kind: `${kind}_hit` });
    projectShot(this, p, speed, true);
  }
  touchByObject(p: PlayerS | undefined, _kind: string) {
    if (!p) return;
    noteTouch(this, p, 1, hyp(this.core.vx, this.core.vy));
  }
  stagger(q: PlayerS, dur: number, px: number, py: number) {
    if (q.staggerImm > 0 || q.dashT > 0) return;
    q.stagger = Math.min(TUNE.staggerMax, dur);
    q.staggerImm = TUNE.staggerImm + q.stagger;
    q.vx += px;
    q.vy += py;
    q.charging = false;
    q.windT = 0;
    q.contactT = 0;
    q.abilT = 0;
    this.emit({ t: 'stagger', p: q.idx });
  }
  private resonanceTick() {
    for (const p of this.players) {
      if (!p.active || p.disconnected) continue;
      coreOf(this, p);
      const c = this.core;
      let g = TUNE.resPassive * DT;
      if (hyp(p.vx, p.vy) > 150 && hyp(p.x - c.x, p.y - c.y) < 450) g += TUNE.resNear * DT;
      p.resonance = Math.min(100, p.resonance + g);
    }
  }

  // ------------------------------------------------------------------ serialisation
  hash(): number {
    let h = FNV_SEED;
    const mix = (v: number) => {
      h = fnvStep(h, Math.round(v * 8) | 0);
    };
    mix(this.tick);
    mix(this.score[0]);
    mix(this.score[1]);
    mix(this.clock);
    mix(this.core.x);
    mix(this.core.y);
    mix(this.core.vx);
    mix(this.core.vy);
    mix(this.core.z);
    if (this.spare) {
      mix(this.spare.core.x);
      mix(this.spare.core.y);
    }
    for (const p of this.players) {
      mix(p.x);
      mix(p.y);
      mix(p.vx);
      mix(p.vy);
      mix(p.energy);
      mix(p.resonance);
    }
    return h >>> 0;
  }
  serialize(): string {
    const o = { ...(this as unknown as Record<string, unknown>) };
    delete o.events;
    return JSON.stringify({ ...o, rng: this.rng.state, skip: [...this.skip] });
  }
  static restore(json: string): Match {
    const o = JSON.parse(json) as Record<string, unknown>;
    const m = Object.create(Match.prototype) as Match;
    Object.assign(m, o);
    m.rng = new Rng(o.rng as number);
    m.skip = new Set(o.skip as number[]);
    m.events = [];
    return m;
  }
}
