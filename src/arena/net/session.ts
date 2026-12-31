/** Online match session: sends normalised input at the tick rate, interpolates remote players and the core ~100 ms behind, and predicts only the local player's own movement with a small reconciliation blend. The server stays the only authority for contacts, goals, score and clock. */
import { Match } from '../core/sim';
import { DT, FIELD, HELD, HELD_ALL, NO_INPUT, PRESS, PRESS_ALL, type Input, type MatchCfg } from '../core/types';
import type { MatchResult } from '../core/results';
import type { ArenaAudio } from '../presentation/audio';
import type { Device } from '../presentation/input';
import { Presenter } from '../presentation/presenter';
import type { Frame, Session } from '../presentation/controller';
import { blend, type RView } from '../presentation/snapshot';
import type { ArenaNet } from './client';
import { expandView, type RosterEntry, type ServerMsg, type WireInput } from './protocol';

const INTERP_MS = 100;
type Start = Extract<ServerMsg, { t: 'start' }>;
export class NetSession implements Session {
  readonly online = true;
  readonly cfg: MatchCfg;
  readonly localSeats: number[];
  paused = false;
  result: MatchResult | null = null;
  end: Session['end'] = null;
  onEvents: Session['onEvents'] = null;
  toWorld: Session['toWorld'] = null;
  help = false;
  presenter: Presenter;
  private roster: RosterEntry[];
  private snaps: { rv: RView; at: number }[] = [];
  private lastEv = 0;
  private seq = 0;
  private pending: WireInput[] = [];
  private unacked: { seq: number; inp: Input }[] = [];
  private acc = 0;
  private lastSend = 0;
  private ghost: Match;
  private pred: { x: number; y: number; vx: number; vy: number; alt: number } | null = null;
  private off = { x: 0, y: 0 };
  private recAcc = 0;
  private recN = 0;
  private skipNext = false;
  private sentSkip = false;
  private lastSnapAt = performance.now();
  private aim = { x: 1, y: 0 };
  /** diagnostics for the QA overlay and tests */
  stats = { snaps: 0, corrections: 0, maxCorrection: 0, dropped: 0 };
  constructor(
    readonly net: ArenaNet,
    start: Start,
    private device: Device,
    audio: ArenaAudio | null,
    opts: { replays: boolean },
  ) {
    this.roster = start.seats.map((s, idx) => ({ idx, ...s }));
    this.localSeats = [start.seat];
    this.cfg = {
      mode: start.cfg.mode,
      seats: start.seats.map(s => ({ ...s })),
      seed: start.seed,
      duration: start.cfg.duration,
      overtime: 120,
      goalLimit: start.cfg.goalLimit,
      cup: false,
      practice: false,
      arena: start.cfg.arena,
    };
    this.ghost = new Match(this.cfg);
    this.presenter = new Presenter(
      audio,
      i => this.roster[i] && { name: this.roster[i].name, team: this.roster[i].team },
      opts.replays,
      false,
      i => i === start.seat,
    );
    net.handlers = {
      onStart: m => this.onStart(m),
      onSnap: (m, at) => this.onSnap(m, at),
      onEnd: r => {
        this.result = r;
        this.end?.(r);
      },
    };
  }
  get feed() {
    return this.presenter.feed;
  }
  get tricks() {
    return this.presenter.tricks;
  }
  get reel() {
    return this.presenter.reel;
  }
  get goalBanner() {
    return this.presenter.goalBanner;
  }
  get replayLeft() {
    return this.presenter.replayLeft;
  }
  get replayProgress() {
    return this.presenter.replayProgress;
  }
  get lastGoal() {
    return this.presenter.lastGoal;
  }
  get rtt() {
    return Math.round(this.net.rtt);
  }
  get lag() {
    return Math.max(0, performance.now() - this.lastSnapAt);
  }
  pause() {
    /* online matches never pause */
  }
  resume() {
    /* nothing to resume */
  }
  skip() {
    this.skipNext = true;
  }
  keys() {
    return this.device.keys();
  }
  dispose() {
    this.device.dispose();
    if (this.net.handlers) this.net.handlers = null;
    if (!this.result) this.net.leave();
  }

  private onStart(m: Start) {
    if (m.match && m.resync) {
      this.snaps = [];
      this.unacked = [];
      this.pending = [];
      this.pred = null;
      this.off = { x: 0, y: 0 };
    }
  }
  private latest() {
    return this.snaps[this.snaps.length - 1]?.rv ?? null;
  }
  private onSnap(m: Extract<ServerMsg, { t: 'snap' }>, at: number) {
    const rv = expandView(m.k, this.roster),
      evs = m.ev.filter(e => e.id > this.lastEv);
    for (const e of evs) this.lastEv = Math.max(this.lastEv, e.id);
    this.snaps.push({ rv, at });
    if (this.snaps.length > 40) this.snaps.shift();
    this.lastSnapAt = at;
    this.stats.snaps++;
    this.unacked = this.unacked.filter(u => u.seq > m.ack);
    this.reconcile(rv);
    const r = this.presenter.events(evs);
    if (r.replay && !this.presenter.replaying) {
      this.sentSkip = false;
      this.presenter.startReplay();
    }
    if (rv.phase !== 'replay') this.sentSkip = false;
    this.onEvents?.(evs, rv);
    this.presenter.intensity(rv.phase === 'live', rv.clock < 1800);
  }
  private reconcile(rv: RView) {
    const seat = this.localSeats[0],
      me = rv.players[seat];
    if (!me) return;
    if (rv.phase !== 'live') {
      this.pred = null;
      this.off = { x: 0, y: 0 };
      return;
    }
    const before = this.pred ? { x: this.pred.x + this.off.x, y: this.pred.y + this.off.y } : null,
      g = this.ghost,
      gp = g.players[seat];
    g.phase = 'live';
    g.phaseT = 0;
    Object.assign(gp, {
      x: me.x,
      y: me.y,
      vx: me.vx,
      vy: me.vy,
      fx: me.fx,
      fy: me.fy,
      energy: me.energy,
      boosting: me.boosting,
      dashT: me.dashT,
      dashCd: me.dashCd,
      stagger: me.stagger,
      strikeCd: me.strikeCd,
      buf: me.buf,
      bufT: me.bufT,
      charging: me.charging,
      charge: me.charge,
      windT: me.windT,
      contactT: me.contactT,
      abilT: me.abilT,
      abilKind: me.abilKind,
      abilDx: me.abilDx,
      abilDy: me.abilDy,
      abilHit: true,
      abCd: [...me.abCd],
      sigCd: me.sigCd,
      form: me.form,
      formT: me.formT,
      tier: me.tier,
      resonance: me.resonance,
      magT: me.magT,
      fakeT: me.fakeT,
      fin: me.fin,
      heldT: me.heldT,
      air: me.air,
      alt: me.alt,
      airT: me.airT,
      climb: me.climb,
      holdT: me.holdT,
      rush: me.rush,
      sonic: me.sonic,
      fadeT: me.fadeT,
      slideT: me.slideT,
      slideCd: me.slideCd,
      slideV: me.slideV,
      slideDx: me.slideDx,
      slideDy: me.slideDy,
      slideAgo: me.slideAgo,
      wallT: me.wallT,
      wallX: me.wallX,
      wallY: me.wallY,
      ko: me.ko,
      koImm: me.koImm,
      resetCd: me.resetCd,
      recover: me.recover,
      chain: me.chain,
      chainSeen: me.chainSeen,
      chainT: me.chainT,
      flyPaid: me.flyPaid,
      active: true,
    });
    g.zones = [];
    g.fields = [];
    g.fams = [];
    rv.players.forEach((p, i) => {
      if (i !== seat) Object.assign(g.players[i], { x: p.x, y: p.y, vx: p.vx, vy: p.vy, alt: p.alt, air: p.air });
    });
    g.pads.forEach((p, i) => {
      p.t = rv.pads[i] ?? 0;
    });
    const { x, y, vx, vy, z, holder, deck, alt, skyT } = rv.core;
    Object.assign(g.core, { x, y, vx, vy, z, holder, deck, alt, skyT });
    for (const u of this.unacked) this.stepGhost(u.inp);
    this.pred = { x: gp.x, y: gp.y, vx: gp.vx, vy: gp.vy, alt: gp.alt };
    if (before) {
      const dx = before.x - this.pred.x,
        dy = before.y - this.pred.y,
        d = Math.hypot(dx, dy);
      this.stats.corrections++;
      this.stats.maxCorrection = Math.max(this.stats.maxCorrection, d);
      if (d > 90) this.off = { x: 0, y: 0 };
      else this.off = { x: dx, y: dy };
    }
  }
  private stepGhost(inp: Input) {
    const g = this.ghost,
      ins = g.players.map(() => NO_INPUT);
    ins[this.localSeats[0]] = inp;
    g.phase = 'live';
    g.step(ins);
    const gp = g.players[this.localSeats[0]];
    if (this.pred) {
      this.pred.x = gp.x;
      this.pred.y = gp.y;
      this.pred.vx = gp.vx;
      this.pred.vy = gp.vy;
      this.pred.alt = gp.alt;
    }
  }
  private flush(force = false) {
    const t = performance.now();
    if (!this.pending.length || (!force && this.pending.length < 2 && t - this.lastSend < 40)) return;
    this.lastSend = t;
    while (this.pending.length) this.net.sendInput(this.pending.splice(0, 8));
  }
  private tickInput(rv: RView | null) {
    const seat = this.localSeats[0],
      p = rv?.players[seat],
      pos = this.pred ? { x: this.pred.x + this.off.x, y: this.pred.y + this.off.y } : p ? { x: p.x, y: p.y } : null;
    let inp = this.device.read(pos, this.toWorld ?? (() => ({ x: 0, y: 0 })));
    if (this.help) inp.held |= HELD.HELP;
    if (this.skipNext) {
      inp = { ...inp, press: inp.press | PRESS.SKIP };
      this.skipNext = false;
    }
    if (inp.ax || inp.ay) {
      const l = Math.hypot(inp.ax, inp.ay);
      this.aim = { x: inp.ax / l, y: inp.ay / l };
    }
    const s = ++this.seq,
      w: WireInput = {
        s,
        mx: clampU(inp.mx),
        my: clampU(inp.my),
        ax: clampU(inp.ax),
        ay: clampU(inp.ay),
        h: inp.held & HELD_ALL,
        p: inp.press & PRESS_ALL,
      };
    this.pending.push(w);
    this.unacked.push({ seq: s, inp: { ...inp, press: inp.press } });
    if (this.unacked.length > 180) this.unacked.shift();
    if (this.pred && rv?.phase === 'live') this.stepGhost(inp);
  }
  frame(dtRaw: number): Frame {
    const dt = Math.min(0.1, dtRaw),
      latest = this.latest();
    this.presenter.timers(dt);
    if (this.presenter.replaying) {
      const r = this.presenter.replayFrame(dt, this.skipNext)!;
      this.skipNext = false;
      if (r.done && !this.sentSkip) {
        this.sentSkip = true;
        this.pending.push({ s: ++this.seq, mx: 0, my: 0, ax: 0, ay: 0, h: 0, p: PRESS.SKIP });
        this.flush(true);
      }
      return {
        rv: { ...r.rv, phase: 'replay', ...(latest ? { score: latest.score, clock: latest.clock, ot: latest.ot } : {}) },
        replay: true,
        focus: { x: r.rv.core.x, y: r.rv.core.y },
        aim: new Map(),
        rate: 1,
      };
    }
    this.acc += dt;
    let n = 0;
    while (this.acc >= DT && n < 6) {
      this.acc -= DT;
      n++;
      this.tickInput(latest);
    }
    if (n >= 6) this.acc = 0;
    this.flush();
    const rv = this.render(dt, latest);
    this.recAcc += dt;
    while (this.recAcc >= 1 / 30) {
      this.recAcc -= 1 / 30;
      this.presenter.record({ ...rv, tick: ++this.recN * 2 });
    }
    const me = rv.players[this.localSeats[0]];
    return {
      rv,
      replay: false,
      focus: null,
      rate: 1,
      aim: new Map(me ? [[me.idx, { x: this.aim.x || me.aimX, y: this.aim.y || me.aimY }]] : []),
    };
  }
  private render(dt: number, latest: RView | null): RView {
    if (!latest)
      return {
        tick: 0,
        phase: 'countdown',
        phaseT: 0,
        clock: 0,
        ot: false,
        score: [0, 0],
        players: this.roster.map(
          r =>
            ({
              idx: r.idx,
              team: r.team,
              hero: r.hero,
              name: r.name,
              human: r.human,
              x: FIELD.w / 2,
              y: FIELD.h / 2,
              alt: 0,
            }) as unknown as RView['players'][number],
        ),
        core: {
          x: FIELD.w / 2,
          y: FIELD.h / 2,
          vx: 0,
          vy: 0,
          spin: 0,
          z: 0,
          deck: 0,
          alt: 0,
          skyT: 0,
          heat: '',
          heatP: -1,
          holder: -1,
          fin: false,
          lively: false,
          loose: false,
        },
        pads: [],
        zones: [],
        fields: [],
        fams: [],
        so: null,
        winner: -1,
        endReason: '',
      };
    const target = performance.now() - INTERP_MS;
    let rv = latest;
    const s = this.snaps;
    if (target < s[s.length - 1].at) {
      for (let i = s.length - 2; i >= 0; i--)
        if (s[i].at <= target) {
          rv = blend(s[i].rv, s[i + 1].rv, (target - s[i].at) / Math.max(1, s[i + 1].at - s[i].at));
          break;
        }
      if (rv === latest) rv = s[0].rv;
    }
    const seat = this.localSeats[0],
      me = latest.players[seat];
    this.off.x *= Math.exp(-dt / 0.12);
    this.off.y *= Math.exp(-dt / 0.12);
    if (this.pred && me) {
      const players = rv.players.slice();
      players[seat] = {
        ...me,
        x: this.pred.x + this.off.x,
        y: this.pred.y + this.off.y,
        vx: this.pred.vx,
        vy: this.pred.vy,
        alt: this.pred.alt,
      };
      rv = { ...rv, players, phase: latest.phase, phaseT: latest.phaseT, clock: latest.clock, score: latest.score };
    } else if (me) {
      const players = rv.players.slice();
      players[seat] = { ...me, x: rv.players[seat]?.x ?? me.x, y: rv.players[seat]?.y ?? me.y };
      rv = { ...rv, players, phase: latest.phase, phaseT: latest.phaseT, clock: latest.clock, score: latest.score };
    }
    return rv;
  }
}
const clampU = (v: number) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, Math.round(v * 1000) / 1000)) : 0);
