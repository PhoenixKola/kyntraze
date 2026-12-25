/** The deterministic match. Pure: step(inputs) advances exactly one 60 Hz tick and returns the ordered domain events. No DOM, no timers, no randomness in physics. */
import { HEROES, TUNE, formMods } from '../content/kits';
import { CORE_WALLS, PADS, PLAYER_WALLS, POSTS, attackDir, goalX, slotFor, type Seg } from './geometry';
import { Rng } from './rng';
import { helpAim, passShot, passTarget } from './aim';
import * as A from './abilities';
import {
  BUFFERED,
  CORE_MAX,
  CORE_R,
  DT,
  FIELD,
  GOAL_BOT,
  GOAL_TOP,
  HELD,
  NO_INPUT,
  PLAYER_MASS,
  PLAYER_R,
  PRESS,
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
const hyp = Math.hypot,
  T = A.T,
  unit = A.unit;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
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
  return { mx, my, ax, ay, held: (fin(i.held) | 0) & 7, press: (fin(i.press) | 0) & 1023, ping: clamp(fin(i.ping) | 0, 0, 3) };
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
      if (cfg.debugForms && s.form) {
        p.tier = Math.min(s.form, last);
        p.form = p.tier;
        p.formDur = T(999);
        p.formT = p.formDur;
      }
    });
    this.pads = PADS.map(p => ({ id: p.id, x: p.x, y: p.y, big: p.big, t: 0 }));
    this.resetKickoff();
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

  resetKickoff() {
    const per: [number, number] = [0, 0];
    for (const p of this.players) {
      const n = this.players.filter(q => q.team === p.team).length,
        [x, y] = slotFor(p.team, n, per[p.team]++),
        dir = attackDir(p.team);
      Object.assign(p, {
        x,
        y,
        vx: 0,
        vy: 0,
        fx: dir,
        fy: 0,
        ax: dir,
        ay: 0,
        boosting: false,
        charging: false,
        windT: 0,
        contactT: 0,
        charge: 0,
        heldT: 0,
        dashT: 0,
        dashCd: 0,
        recover: 0,
        buf: 0,
        bufT: 0,
        stagger: 0,
        staggerImm: 0,
        abilT: 0,
        strikeCd: 0,
        zoneSlow: 1,
        active: true,
      });
      p.abCd = [0, 0];
      p.sigCd *= 0.5;
      p.energy = Math.max(p.energy, 34);
      p.resonance *= 0.85;
      p.touchCd = 0;
      p.inp = NO_INPUT;
    }
    this.core = {
      x: FIELD.w / 2,
      y: FIELD.h / 2,
      vx: 0,
      vy: 0,
      spin: 0,
      curve: 0,
      curveX: 0,
      curveY: 0,
      lastX: FIELD.w / 2,
      lastY: FIELD.h / 2,
    };
    this.zones = [];
    this.fields = [];
    this.fams = [];
    this.touches = [];
    this.pending = null;
    this.skip.clear();
    for (const pd of this.pads) pd.t = 0;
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
          if (this.cfg.practice) this.afterGoal();
          else this.setPhase('replay', T(TUNE.replay));
        }
        break;
      case 'replay': {
        const humans = this.players.filter(p => p.human && !p.disconnected);
        if (--this.phaseT <= 0 || (humans.length > 0 && humans.every(p => this.skip.has(p.idx)))) this.afterGoal();
        break;
      }
      case 'so_result':
        if (--this.phaseT <= 0) this.nextShootoutRound();
        break;
    }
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
      const [ax, ay] = A.aimOf(p);
      p.fx = ax;
      p.fy = ay;
      p.ax = ax;
      p.ay = ay;
      p.vx = p.vy = 0;
    }
  }
  private afterGoal() {
    this.resetKickoff();
    this.setPhase('countdown', T(TUNE.countdown));
  }
  finish(winner: Team | -1, reason: string) {
    if (this.phase === 'ended') return;
    this.winner = winner;
    this.endReason = reason;
    this.setPhase('ended', 0);
    this.emit({ t: 'end', winner, reason });
  }

  // ------------------------------------------------------------------ live tick
  private live() {
    for (const p of this.players) if (p.active) this.updatePlayer(p);
    this.movePlayers();
    for (const p of this.players)
      if (p.active) {
        A.tickAction(this, p);
        this.contactWindow(p);
      }
    A.tickObjects(this);
    A.zoneCore(this);
    this.moveCore();
    if (this.phase !== 'live' && this.phase !== 'so_live') return;
    this.pads_();
    this.resonanceTick();
    for (const pd of this.pads) if (pd.t > 0) pd.t--;
    if (this.core.curve > 0) this.core.curve--;
    if (this.phase === 'so_live') {
      if (this.so && --this.so.t <= 0) this.endShootoutRound(false);
      return;
    }
    this.liveTicks++;
    if (!this.cfg.noClock && --this.clock <= 0) this.periodEnd();
  }
  private periodEnd() {
    const [a, b] = this.score;
    if (!this.ot) {
      if (a !== b) {
        this.finish(a > b ? 0 : 1, 'time');
        return;
      }
      if (this.cfg.overtime > 0) {
        this.ot = true;
        this.clock = T(this.cfg.overtime);
        this.resetKickoff();
        this.setPhase('ot_countdown', T(TUNE.countdown));
        return;
      }
      this.finish(-1, 'draw');
      return;
    }
    if (a !== b) {
      this.finish(a > b ? 0 : 1, 'overtime');
      return;
    }
    if (this.cfg.cup) {
      this.startShootout();
      return;
    }
    this.finish(-1, 'draw');
  }

  // ------------------------------------------------------------------ player update
  private updatePlayer(p: PlayerS) {
    const i = p.inp,
      M = formMods(p.hero, p.formT > 0 ? p.form : 0),
      dt = DT;
    const dec = (v: number) => (v > 0 ? Math.max(0, v - dt) : 0);
    p.strikeCd = dec(p.strikeCd);
    p.dashCd = dec(p.dashCd);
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
      }
    }
    const [ax, ay] = A.aimOf(p);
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
      nextT = hd.forms[p.tier + 1];
    p.formReady = p.formT <= 0 && nextT && p.resonance >= nextT.threshold ? p.tier + 1 : 0;
    if (press & PRESS.FORM && p.formReady && p.abilT <= 0) {
      done(PRESS.FORM);
      const f = p.formReady;
      p.tier = f;
      p.form = f;
      p.formDur = T(hd.forms[f].mods.dur);
      p.formT = p.formDur;
      p.stats.forms++;
      this.emit({ t: 'form', p: p.idx, form: f, on: true });
    }
    if (press & PRESS.PING && p.pingCd <= 0) {
      p.pingCd = TUNE.pingCd;
      p.lastPing = i.ping ?? 0;
      this.emit({ t: 'ping', p: p.idx, kind: i.ping ?? 0 });
    }
    for (const [bit, slot] of CASTS) if (press & bit && A.cast(this, p, slot)) done(bit);
    if (press & PRESS.DASH && p.dashCd <= 0 && p.energy >= TUNE.dashCost && p.stagger <= 0 && p.abilT <= 0 && p.dashT <= 0) {
      done(PRESS.DASH);
      const [dx, dy] = hyp(i.mx, i.my) > 0.1 ? unit(i.mx, i.my) : [ax, ay];
      p.dashT = T(TUNE.dashDur);
      p.dashDx = dx;
      p.dashDy = dy;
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
      if (press & PRESS.STRIKE_UP || !(i.held & HELD.STRIKE)) this.releaseStrike(p, M.strike);
    }
    if (press & PRESS.PASS && free && !p.charging) {
      done(PRESS.PASS);
      p.windT = 3;
      p.windKind = 2;
      p.strikePower = TUNE.passPower * M.strike;
      p.strikeCd = TUNE.strikeCd;
      p.strikeArc = TUNE.arcCos;
    }
    if (p.windT > 0 && --p.windT === 0) {
      const [sx, sy] = A.aimOf(p);
      p.strikeAx = sx;
      p.strikeAy = sy;
      p.contactT = TUNE.contactTicks;
      p.contactHit = false;
    }
    const moving = hyp(i.mx, i.my) > 0.1;
    p.boosting = !!(i.held & HELD.BOOST) && moving && p.energy > 0 && p.stagger <= 0 && p.dashT <= 0;
    if (p.boosting) {
      const use = TUNE.drain * M.boostDrain * dt;
      p.energy = Math.max(0, p.energy - use);
      p.stats.boostUsed += use;
      p.regenDelay = TUNE.regenDelay;
    } else if (p.regenDelay <= 0) p.energy = Math.min(TUNE.energyMax, p.energy + TUNE.regen * dt);
    p.lowEnergy = p.energy < 20;
    if (p.dashT > 0) {
      p.dashT--;
      p.vx = p.dashDx * TUNE.dashSpeed * M.speed;
      p.vy = p.dashDy * TUNE.dashSpeed * M.speed;
      if (p.dashT === 0) p.recover = TUNE.dashRecover;
      return;
    }
    if (p.abilT > 0) return;
    let maxS =
      (p.boosting ? TUNE.boostSpeed : TUNE.baseSpeed) *
      M.speed *
      p.zoneSlow *
      (p.charging ? TUNE.chargeSlow : 1) *
      (p.recover > 0 ? 0.55 : 1);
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
  private releaseStrike(p: PlayerS, strikeMod: number) {
    const held = p.heldT;
    p.charging = false;
    p.strikeCd = TUNE.strikeCd;
    p.strikeArc = TUNE.arcCos;
    if (held < TUNE.chargeMin) {
      p.windT = Math.max(1, TUNE.windTicks - Math.round(held / DT));
      p.windKind = 0;
      p.strikePower = TUNE.quickPower * strikeMod;
    } else {
      const f = clamp((p.charge - TUNE.chargeMin) / (TUNE.chargeMax - TUNE.chargeMin), 0, 1);
      p.windT = 3;
      p.windKind = 1;
      p.strikePower = (TUNE.quickPower + (TUNE.chargePower - TUNE.quickPower) * f) * strikeMod;
      p.stats.charged++;
    }
    p.charge = 0;
    p.heldT = 0;
  }
  private contactWindow(p: PlayerS) {
    if (p.contactT <= 0) return;
    p.contactT--;
    const help = !!(p.inp.held & HELD.HELP);
    if (
      !p.contactHit &&
      this.inReach(
        p,
        p.strikeAx,
        p.strikeAy,
        help ? Math.min(p.strikeArc, TUNE.helpArc) : p.strikeArc,
        TUNE.reach + formMods(p.hero, p.formT > 0 ? p.form : 0).reach,
      )
    ) {
      p.contactHit = true;
      if (p.windKind === STRIKE_KIND.dash) p.recover = 0;
      this.send(p, help);
    }
    if (p.contactT === 0 && !p.contactHit) this.emit({ t: 'whiff', p: p.idx });
  }
  /** the strike or pass has met the core: a pass finds its teammate, a strike goes where it was aimed */
  private send(p: PlayerS, help: boolean) {
    const c = this.core;
    let ax = p.strikeAx,
      ay = p.strikeAy;
    if (p.windKind === STRIKE_KIND.pass) {
      const to = passTarget(this.players, p, ax, ay, c);
      if (to >= 0) {
        const s = passShot(this.players[to], c);
        this.hit(p, s.x, s.y, s.speed, p.windKind);
        return;
      }
    } else if (help) [ax, ay] = helpAim(p.team, ax, ay, c);
    this.hit(p, ax, ay, p.strikePower, p.windKind);
  }
  private inReach(p: PlayerS, ax: number, ay: number, arcCos: number, reach: number): boolean {
    const dx = this.core.x - p.x,
      dy = this.core.y - p.y,
      d = hyp(dx, dy);
    return d <= PLAYER_R + CORE_R + reach && (d <= 0.001 || (dx * ax + dy * ay) / d >= arcCos);
  }
  /** Strike the core if it lies inside the arc and reach. */
  hitIfInReach(p: PlayerS, ax: number, ay: number, power: number, arcCos: number, reach: number, kind: number): boolean {
    if (!this.inReach(p, ax, ay, arcCos, reach)) return false;
    this.hit(p, ax, ay, power, kind);
    return true;
  }
  /** the core leaves exactly along the aim; running into it adds speed, never a slice */
  hit(p: PlayerS, ax: number, ay: number, power: number, kind: number) {
    const c = this.core,
      run = kind === STRIKE_KIND.pass ? 0 : Math.max(0, p.vx * ax + p.vy * ay) * TUNE.carry,
      speed = Math.min(CORE_MAX, power * 1.12 + 120, power + run);
    c.vx = ax * speed;
    c.vy = ay * speed;
    c.curve = 0;
    p.stats.strikes++;
    this.noteTouch(p, 1, speed);
    this.emit({ t: 'strike', p: p.idx, power, charged: kind === STRIKE_KIND.charged, kind, speed });
    this.projectShot(p, speed);
  }
  redirect(p: PlayerS | undefined, dx: number, dy: number, speed: number, kind: string) {
    const c = this.core;
    c.vx = dx * speed;
    c.vy = dy * speed;
    c.curve = 0;
    if (!p) return;
    this.noteTouch(p, 1, speed);
    this.emit({ t: 'ability', p: p.idx, slot: 2, kind: `${kind}_hit` });
    this.projectShot(p, speed, true);
  }
  touchByObject(p: PlayerS | undefined, _kind: string) {
    if (!p) return;
    this.noteTouch(p, 1, hyp(this.core.vx, this.core.vy));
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

  // ------------------------------------------------------------------ stats
  private onTarget(team: Team): boolean {
    const c = this.core,
      gx = goalX(team === 0 ? 1 : 0),
      dir = attackDir(team);
    if (c.vx * dir < 120) return false;
    const t = (gx - c.x) / c.vx;
    if (t < 0 || t > 3) return false;
    const y = c.y + c.vy * t;
    return y > GOAL_TOP + 2 && y < GOAL_BOT - 2;
  }
  private projectShot(p: PlayerS, speed: number, viaObject = false) {
    const c = this.core,
      dir = attackDir(p.team),
      heading = c.vx * dir > 250 && speed > 450;
    if (this.pending && this.pending.team !== p.team) this.pending = null;
    if (!heading) return;
    const gx = goalX(p.team === 0 ? 1 : 0),
      t = (gx - c.x) / c.vx;
    if (t < 0 || t > 3.2) return;
    const y = c.y + c.vy * t;
    if (y > GOAL_TOP - 160 && y < GOAL_BOT + 160) {
      const on = this.onTarget(p.team);
      if (on) this.pending = { team: p.team, player: p.idx, tick: this.tick };
      if (!viaObject) {
        p.stats.shots++;
        if (on) p.stats.shotsOn++;
        this.emit({ t: 'shot', p: p.idx, on });
        this.gain(p, TUNE.resShot, 'shot');
      }
    }
  }
  private checkSave(p: PlayerS) {
    const pd = this.pending;
    if (!pd || pd.team === p.team) return;
    if (!this.onTarget(pd.team)) {
      p.stats.saves++;
      this.emit({ t: 'save', p: p.idx });
      this.gain(p, TUNE.resSave, 'save');
      this.pending = null;
    }
  }
  /** Register a core touch by a player: pass detection, resonance, last-touch log, saves. */
  noteTouch(p: PlayerS, kind: number, speed: number) {
    const prev = this.touches[this.touches.length - 1];
    p.stats.touches++;
    if (prev && prev.team === p.team && prev.p !== p.idx && prev.kind === 1 && this.tick - prev.tick <= T(TUNE.passWindow)) {
      const from = this.players[prev.p];
      from.stats.passes++;
      this.emit({ t: 'pass', from: prev.p, to: p.idx });
      this.gain(from, TUNE.resPass, 'pass');
      this.gain(p, TUNE.resPass * 0.5, 'pass');
    }
    const selfGap = prev && prev.p === p.idx && this.tick - prev.tick < T(TUNE.resSelfGap);
    if (p.touchCd <= 0 && !selfGap) {
      this.gain(p, TUNE.resTouch, 'touch');
      p.touchCd = TUNE.resTouchCd;
    }
    this.touches.push({ p: p.idx, team: p.team, tick: this.tick, kind });
    if (this.touches.length > 8) this.touches.shift();
    this.emit({ t: 'touch', p: p.idx, speed });
    this.checkSave(p);
  }
  gain(p: PlayerS, amount: number, _why: string) {
    const a = Math.min(amount, p.resBudget);
    if (a <= 0) return;
    p.resBudget -= a;
    p.resonance = Math.min(100, p.resonance + a);
  }
  private resonanceTick() {
    const c = this.core;
    for (const p of this.players) {
      if (!p.active || p.disconnected) continue;
      let g = TUNE.resPassive * DT;
      if (hyp(p.vx, p.vy) > 150 && hyp(p.x - c.x, p.y - c.y) < 450) g += TUNE.resNear * DT;
      p.resonance = Math.min(100, p.resonance + g);
    }
  }

  // ------------------------------------------------------------------ movement
  private movePlayers() {
    const ps = this.players;
    for (const p of ps) {
      if (!p.active) continue;
      p.x += p.vx * DT;
      p.y += p.vy * DT;
    }
    for (let it = 0; it < 2; it++) {
      for (let i = 0; i < ps.length; i++)
        for (let j = i + 1; j < ps.length; j++) {
          const a = ps[i],
            b = ps[j];
          if (!a.active || !b.active) continue;
          let dx = b.x - a.x,
            dy = b.y - a.y,
            d = hyp(dx, dy);
          const min = PLAYER_R * 2;
          if (d >= min) continue;
          if (d < 1e-6) {
            dx = 1;
            dy = 0;
            d = 1;
          }
          const nx = dx / d,
            ny = dy / d,
            pen = (min - d) / 2;
          a.x -= nx * pen;
          a.y -= ny * pen;
          b.x += nx * pen;
          b.y += ny * pen;
          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vn < 0) {
            const j2 = (-(1 + 0.35) * vn) / 2;
            a.vx -= nx * j2;
            a.vy -= ny * j2;
            b.vx += nx * j2;
            b.vy += ny * j2;
          }
        }
      for (const p of ps) if (p.active) this.wallPlayer(p);
    }
  }
  private wallPlayer(p: PlayerS) {
    for (const s of PLAYER_WALLS) {
      const r = this.closest(s, p.x, p.y);
      if (r.d2 >= PLAYER_R * PLAYER_R) continue;
      const { nx, ny, pen } = this.contactN(s, r, PLAYER_R);
      p.x += nx * pen;
      p.y += ny * pen;
      const vn = p.vx * nx + p.vy * ny;
      if (vn < 0) {
        p.vx -= vn * nx * 1.1;
        p.vy -= vn * ny * 1.1;
      }
    }
  }
  private closest(s: Seg, x: number, y: number) {
    const t = clamp(((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.len2, 0, 1),
      px = s.ax + s.dx * t,
      py = s.ay + s.dy * t,
      ox = x - px,
      oy = y - py;
    return { t, ox, oy, d2: ox * ox + oy * oy };
  }
  private contactN(s: Seg, r: { t: number; ox: number; oy: number; d2: number }, R: number) {
    if (r.t <= 0 || r.t >= 1) {
      const d = Math.sqrt(r.d2);
      if (d > 1e-6) return { nx: r.ox / d, ny: r.oy / d, pen: R - d };
      return { nx: s.nx, ny: s.ny, pen: R };
    }
    const side = r.ox * s.nx + r.oy * s.ny;
    return { nx: s.nx, ny: s.ny, pen: R - side };
  }
  private moveCore() {
    const c = this.core,
      h = DT / TUNE.subSteps;
    c.lastX = c.x;
    c.lastY = c.y;
    for (let s = 0; s < TUNE.subSteps; s++) {
      const f = Math.exp(-TUNE.coreFriction * h);
      c.vx *= f;
      c.vy *= f;
      if (c.curve > 0) {
        c.vx += c.curveX * h;
        c.vy += c.curveY * h;
      }
      const sp = hyp(c.vx, c.vy);
      if (sp > CORE_MAX) {
        c.vx *= CORE_MAX / sp;
        c.vy *= CORE_MAX / sp;
      } else if (sp < 1.5) {
        c.vx = c.vy = 0;
      }
      const px = c.x;
      c.x += c.vx * h;
      c.y += c.vy * h;
      this.collideCore();
      for (const fl of this.fields) A.fieldCollide(this, fl);
      const inY = c.y > GOAL_TOP && c.y < GOAL_BOT;
      if (inY && px + CORE_R >= 0 && c.x + CORE_R < 0) {
        this.scoreGoal(1);
        return;
      }
      if (inY && px - CORE_R <= FIELD.w && c.x - CORE_R > FIELD.w) {
        this.scoreGoal(0);
        return;
      }
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) {
        c.x = FIELD.w / 2;
        c.y = FIELD.h / 2;
        c.vx = c.vy = 0;
      }
    }
    c.spin += (c.vx * 0.004 + c.vy * 0.0015) * DT * 6;
  }
  private collideCore() {
    const c = this.core;
    for (let pass = 0; pass < 2; pass++) {
      for (const s of CORE_WALLS) {
        const r = this.closest(s, c.x, c.y);
        if (r.d2 >= CORE_R * CORE_R) continue;
        const { nx, ny, pen } = this.contactN(s, r, CORE_R);
        c.x += nx * pen;
        c.y += ny * pen;
        const vn = c.vx * nx + c.vy * ny;
        if (vn < 0) {
          const tx = -ny,
            ty = nx,
            vt = c.vx * tx + c.vy * ty;
          c.vx = tx * vt * TUNE.wallTan + nx * -vn * TUNE.wallE;
          c.vy = ty * vt * TUNE.wallTan + ny * -vn * TUNE.wallE;
          if (-vn > 320) this.emit({ t: 'wall', x: c.x - nx * CORE_R, y: c.y - ny * CORE_R, speed: -vn });
        }
      }
      for (const q of POSTS) {
        const dx = c.x - q.x,
          dy = c.y - q.y,
          R = CORE_R + FIELD.post,
          d2 = dx * dx + dy * dy;
        if (d2 >= R * R) continue;
        const d = Math.sqrt(d2) || 1e-6,
          nx = dx / d,
          ny = dy / d;
        c.x += nx * (R - d);
        c.y += ny * (R - d);
        const vn = c.vx * nx + c.vy * ny;
        if (vn < 0) {
          c.vx -= (1 + 0.88) * vn * nx;
          c.vy -= (1 + 0.88) * vn * ny;
          this.emit({ t: 'wall', x: q.x, y: q.y, speed: -vn });
        }
      }
      let touched = false;
      for (const p of this.players) {
        if (!p.active) continue;
        const dx = c.x - p.x,
          dy = c.y - p.y,
          min = CORE_R + PLAYER_R;
        let d = hyp(dx, dy);
        if (d >= min) continue;
        let nx: number, ny: number;
        if (d < 1e-6) {
          nx = p.fx;
          ny = p.fy;
          d = 0;
        } else {
          nx = dx / d;
          ny = dy / d;
        }
        const pen = min - d;
        if (pass === 0) {
          c.x += nx * pen;
          c.y += ny * pen;
        } else {
          p.x -= nx * pen * 0.6;
          p.y -= ny * pen * 0.6;
          c.x += nx * pen * 0.4;
          c.y += ny * pen * 0.4;
        }
        const vn = (c.vx - p.vx) * nx + (c.vy - p.vy) * ny;
        if (vn < 0) {
          const j = (-(1 + TUNE.playerE) * vn) / (1 / TUNE.coreMass + 1 / PLAYER_MASS);
          c.vx += (nx * j) / TUNE.coreMass;
          c.vy += (ny * j) / TUNE.coreMass;
          p.vx -= (nx * j) / PLAYER_MASS;
          p.vy -= (ny * j) / PLAYER_MASS;
          if (-vn > 60 && !touched) {
            touched = true;
            this.noteBody(p, -vn);
          }
        }
      }
    }
  }
  private noteBody(p: PlayerS, approach: number) {
    const last = this.touches[this.touches.length - 1];
    if (last && last.p === p.idx && last.kind === 0 && this.tick - last.tick < 12) return;
    this.noteTouch(p, 0, approach);
    if (this.pending && this.pending.team === p.team) this.pending = null;
  }
  private pads_() {
    for (const pd of this.pads) {
      if (pd.t > 0) continue;
      const r = pd.big ? TUNE.padBigR : TUNE.padSmallR;
      for (const p of this.players) {
        if (!p.active || p.energy >= TUNE.energyMax) continue;
        if (hyp(p.x - pd.x, p.y - pd.y) < r + PLAYER_R * 0.5) {
          p.energy = Math.min(TUNE.energyMax, p.energy + (pd.big ? TUNE.padBig : TUNE.padSmall));
          pd.t = T(pd.big ? TUNE.padBigCd : TUNE.padSmallCd);
          this.emit({ t: 'pad', p: p.idx, pad: pd.id });
          break;
        }
      }
    }
  }

  // ------------------------------------------------------------------ goals
  private scoreGoal(scoring: Team) {
    const c = this.core,
      speed = hyp(c.vx, c.vy),
      last = this.touches[this.touches.length - 1];
    let scorer = -1,
      assist = -1,
      own = false;
    let at = this.touches.length - 1;
    if (last && last.team !== scoring && last.kind === 0) {
      let k = at;
      while (k >= 0 && this.touches[k].team !== scoring) k--;
      if (k >= 0 && this.tick - this.touches[k].tick <= T(TUNE.deflect)) at = k;
    } // a shot that brushes a defender on its way in still belongs to the shooter
    const by = this.touches[at];
    if (by) {
      scorer = by.p;
      own = by.team !== scoring;
    }
    if (!own && scorer >= 0) {
      for (let k = at - 1; k >= 0; k--) {
        const t = this.touches[k];
        if (t.team !== scoring) break;
        if (t.p !== scorer) {
          if (this.tick - t.tick <= T(TUNE.assistWindow)) assist = t.p;
          break;
        }
      }
    }
    c.vx = c.vy = 0;
    if (this.phase === 'so_live') {
      this.endShootoutRound(scoring === this.so!.att);
      return;
    }
    this.score[scoring]++;
    if (scorer >= 0) {
      if (own) this.players[scorer].stats.ownGoals++;
      else this.players[scorer].stats.goals++;
    }
    if (assist >= 0) {
      this.players[assist].stats.assists++;
      this.gain(this.players[assist], TUNE.resAssist, 'assist');
    }
    if (scorer >= 0 && !own) this.gain(this.players[scorer], TUNE.resGoal, 'goal');
    const ev = this.emit({
      t: 'goal',
      team: scoring,
      scorer,
      assist,
      own,
      speed,
      time: this.cfg.duration - this.clock * DT,
      ot: this.ot,
    }) as Extract<Ev, { t: 'goal' }>;
    this.lastGoal = ev;
    this.goalLog.push(ev);
    this.pending = null;
    const limit = this.cfg.goalLimit > 0 && this.score[scoring] >= this.cfg.goalLimit;
    if (this.ot || limit) {
      this.setPhase('goal', 0);
      this.finish(scoring, this.ot ? 'overtime' : 'goal limit');
      return;
    }
    this.setPhase('goal', T(TUNE.goalFreeze));
  }

  // ------------------------------------------------------------------ cup shoot-out (skill-shot challenge)
  private startShootout() {
    this.so = { round: 0, att: 0, attempts: [[], []], t: 0, scored: false, sudden: false, done: false, winner: -1 };
    this.setupShootoutRound();
  }
  private setupShootoutRound() {
    const so = this.so!,
      att = so.att as Team,
      def: Team = att === 0 ? 1 : 0,
      dir = attackDir(att);
    const ap = this.players.find(p => p.team === att)!,
      dp = this.players.find(p => p.team === def)!;
    for (const p of this.players) {
      p.active = p === ap || p === dp;
      p.vx = p.vy = 0;
      p.charging = false;
      p.windT = 0;
      p.contactT = 0;
      p.abilT = 0;
      p.dashT = 0;
      p.stagger = 0;
      p.energy = 60;
      p.abCd = [0, 0];
      if (!p.active) {
        p.x = -400;
        p.y = -400;
      }
    }
    const gx = goalX(def);
    ap.x = gx - dir * 600;
    ap.y = FIELD.h / 2 + (so.round % 2 ? 90 : -90);
    ap.fx = dir;
    ap.fy = 0;
    dp.x = gx + (def === 0 ? 70 : -70);
    dp.y = FIELD.h / 2;
    dp.fx = -dir;
    dp.fy = 0;
    this.core = { x: ap.x + dir * 70, y: ap.y, vx: 0, vy: 0, spin: 0, curve: 0, curveX: 0, curveY: 0, lastX: 0, lastY: 0 };
    this.zones = [];
    this.fields = [];
    this.fams = [];
    this.touches = [];
    this.pending = null;
    so.t = T(6);
    so.scored = false;
    this.setPhase('so_intro', T(2));
  }
  private endShootoutRound(scored: boolean) {
    const so = this.so;
    if (!so || so.done || this.phase === 'so_result') return;
    so.attempts[so.att].push(scored ? 1 : 0);
    so.scored = scored;
    this.emit({ t: 'so', round: so.round, team: so.att as Team, scored });
    this.setPhase('so_result', T(1.4));
  }
  private nextShootoutRound() {
    const so = this.so!,
      a = so.attempts[0],
      b = so.attempts[1],
      sa = a.reduce((x, y) => x + y, 0),
      sb = b.reduce((x, y) => x + y, 0),
      both = a.length === b.length;
    let decided = -1;
    if (a.length <= 3 && b.length <= 3) {
      const ra = 3 - a.length,
        rb = 3 - b.length;
      if (sa > sb + rb) decided = 0;
      else if (sb > sa + ra) decided = 1;
      else if (a.length === 3 && b.length === 3 && sa !== sb) decided = sa > sb ? 0 : 1;
    } else if (both && sa !== sb) decided = sa > sb ? 0 : 1;
    if (decided >= 0) {
      so.done = true;
      so.winner = decided as Team;
      this.finish(decided as Team, 'shootout');
      return;
    }
    if (both && a.length >= 6 && sa === sb) {
      so.done = true;
      this.finish(-1, 'draw');
      return;
    }
    so.round++;
    so.att = so.att === 0 ? 1 : 0;
    so.sudden = a.length >= 3 && b.length >= 3;
    this.setupShootoutRound();
  }

  // ------------------------------------------------------------------ serialisation
  hash(): number {
    let h = 2166136261 >>> 0;
    const mix = (v: number) => {
      h ^= Math.round(v * 8) | 0;
      h = Math.imul(h, 16777619) >>> 0;
    };
    mix(this.tick);
    mix(this.score[0]);
    mix(this.score[1]);
    mix(this.clock);
    mix(this.core.x);
    mix(this.core.y);
    mix(this.core.vx);
    mix(this.core.vy);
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
    return JSON.stringify({ ...o, rng: this.rng.s, skip: [...this.skip] });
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
