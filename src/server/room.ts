/** One co-op room: a lobby of at most two players, then an authoritative fixed-step Simulation with two real fighters. Clients send input and choices only; the room owns enemies, bosses, damage, XP, level-up offers, revives, results and the RNG seed. */
import { guard, ROOM_FAULT } from './guard';
import { randomBytes } from 'node:crypto';
import { Simulation } from '../sim/Simulation';
import { NO_CONFIG } from '../sim/RunConfig';
import type { RunPlan } from '../b22/plan';
import { endLiving } from '../sim/LivingFractures';
import { type ArenaId } from '../content/arenas';
import type { HeroId } from '../content/heroes';
import type { InputState } from '../sim/GameState';
import { toSnapshot } from '../net/snapshot';
import { toInputState, type ClientMsg, type ServerMsg, type WireInput } from '../net/protocol';
import { roomLabel, roomPlan, seatBond, NO_BOND, type RoomMode, type RoomOpts, type SeatBond } from '../net/roomRules';
import type { RivalId, Tier } from '../nemesis/types';
import { inSlot } from '../sim/CoopSystem';
import { UNLOCK_ALL_PROGRESS } from '../sim/heroProgress';
import type { WsConn } from './ws';
import type { Store } from './store';

/** GRACE_S: simulation seconds a disconnected fighter is held in a running run (then it is out). Lobby seats are held LOBBY_GRACE_MS of wall time; a finished room keeps its result ENDED_KEEP_MS for a late resume or a rematch. */
export const GRACE_S = 30,
  LOBBY_GRACE_MS = 30_000,
  ENDED_KEEP_MS = 60_000,
  PICK_TIMEOUT_S = 25,
  SNAP_EVERY = 3,
  DT = 1 / 60;
export interface RoomTiming {
  graceS: number;
  lobbyGraceMs: number;
  endedKeepMs: number;
}
export const ROOM_TIMING: RoomTiming = { graceS: GRACE_S, lobbyGraceMs: LOBBY_GRACE_MS, endedKeepMs: ENDED_KEEP_MS };
const NO_PULSE = {
  dash: false,
  q: false,
  f: false,
  beam: false,
  sphere: false,
  sig: false,
  od: false,
  sigAbort: false,
  flyToggle: false,
  selPick: 0 as 0 | 1 | 2 | 3,
};
export interface Player {
  id: string;
  token: string;
  name: string;
  hero: HeroId;
  ready: boolean;
  conn: WsConn | null;
  lastSeq: number;
  input: WireInput | null;
  pulse: {
    dash: boolean;
    q: boolean;
    f: boolean;
    beam: boolean;
    sphere: boolean;
    sig: boolean;
    od: boolean;
    sigAbort: boolean;
    flyToggle: boolean;
    selPick: 0 | 1 | 2 | 3;
  };
  absentFor: number;
  slot: number;
  unlock: boolean;
  /** P02: companion look and Bond Art for this room (validated) */ bond: SeatBond /** P02: asked for a rematch after the result */;
  rematch: boolean /** P02: wall time the transport was lost (0 while connected) */;
  dropAt: number;
}
export class Room {
  players: Player[] = [];
  state: 'lobby' | 'running' | 'ended' = 'lobby';
  sim: Simulation | null = null;
  tick = 0;
  private acc = 0;
  private last = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private pickClock = 0;
  idle = 0;
  runId = randomBytes(9).toString('hex');
  private seed = randomBytes(4).readUInt32BE(0);
  readonly mode: RoomMode;
  readonly arena: ArenaId;
  readonly lf: boolean;
  readonly ma: boolean;
  readonly ba: boolean;
  readonly rival?: RivalId;
  readonly tier?: Tier;
  readonly plan: RunPlan;
  readonly label: string;
  private result: Extract<ServerMsg, { t: 'result' }> | null = null;
  private endedAt = 0;
  private endTimer: ReturnType<typeof setTimeout> | null = null;
  private seatTimers = new Set<ReturnType<typeof setTimeout>>();
  /** `opts` must already be a legal combination (roomPlan); the plan is fixed for the life of the room. */
  constructor(
    readonly code: string,
    opts: RoomOpts,
    private readonly store: Store,
    private readonly onEmpty: (r: Room) => void,
    private readonly timing: RoomTiming = ROOM_TIMING,
    private readonly onSeatGone: (p: Player, why: 'expired' | 'left') => void = () => undefined,
  ) {
    const r = roomPlan(opts);
    if (!r) throw new Error('illegal room options');
    this.mode = opts.mode;
    this.arena = r.arena;
    this.plan = r.plan;
    this.lf = !!opts.lf;
    this.ma = !!opts.ma;
    this.ba = !!opts.ba;
    this.rival = opts.rival;
    this.tier = opts.tier;
    this.label = roomLabel(this);
  }
  private send(p: Player, m: ServerMsg) {
    p.conn?.send(JSON.stringify(m));
  }
  /** a seat still belongs to its player: connected, or inside the reservation of the room's current state */
  seatHeld(p: Player, now = Date.now()): boolean {
    if (!this.players.includes(p)) return false;
    if (p.conn) return true;
    return this.state === 'lobby'
      ? now - p.dropAt < this.timing.lobbyGraceMs
      : this.state === 'running'
        ? p.absentFor < this.timing.graceS
        : now - this.endedAt < this.timing.endedKeepMs;
  }
  private grace(p: Player, now: number): number | undefined {
    if (p.conn) return undefined;
    const left =
      this.state === 'lobby'
        ? (this.timing.lobbyGraceMs - (now - p.dropAt)) / 1000
        : this.state === 'running'
          ? this.timing.graceS - p.absentFor
          : (this.timing.endedKeepMs - (now - this.endedAt)) / 1000;
    return Math.max(0, Math.ceil(left));
  }
  broadcastRoom() {
    const now = Date.now();
    const players = this.players.map(q => ({
      name: q.name,
      hero: q.hero,
      ready: q.ready,
      connected: !!q.conn,
      bond: { ...q.bond },
      rematch: q.rematch,
      ...(q.conn ? {} : { grace: this.grace(q, now) }),
    }));
    for (const p of this.players)
      this.send(p, {
        t: 'room',
        code: this.code,
        mode: this.mode,
        arena: this.arena,
        lf: this.lf,
        ma: this.ma,
        ba: this.ba,
        ...(this.rival ? { rival: this.rival, tier: this.tier } : {}),
        label: this.label,
        ranked: this.plan.ranked,
        state: this.state,
        you: p.slot,
        players,
      });
  }
  add(name: string, hero: HeroId, conn: WsConn, unlock = false, bond?: { look?: unknown; art?: unknown }): Player | null {
    if (this.players.length >= 2 || this.state !== 'lobby') return null;
    const p: Player = {
      id: randomBytes(8).toString('hex'),
      token: randomBytes(24).toString('hex'),
      name,
      hero,
      ready: false,
      conn,
      lastSeq: 0,
      input: null,
      pulse: { ...NO_PULSE },
      absentFor: 0,
      slot: this.players.length,
      unlock,
      bond: bond ? seatBond(hero, bond, this.ba) : seatBond(hero, NO_BOND, this.ba),
      rematch: false,
      dropAt: 0,
    };
    this.players.push(p);
    this.broadcastRoom();
    return p;
  }
  /** The new socket becomes the player's only command source at once; the old one is closed, and its late close/messages are ignored because it is no longer `p.conn`. Held input and queued one-shot actions are dropped, so nothing from before the drop is replayed. */
  rebind(p: Player, conn: WsConn) {
    if (!this.players.includes(p)) return;
    const old = p.conn;
    p.conn = conn;
    p.absentFor = 0;
    p.dropAt = 0;
    p.input = null;
    p.pulse = { ...NO_PULSE };
    if (old && old !== conn) old.close(1000);
  }
  /** After a resume welcome: everyone sees the seat return, and the returning player gets the current world (or the kept result) at once. */
  afterResume(p: Player) {
    this.broadcastRoom();
    if (this.state === 'running' && this.sim?.state.party)
      this.send(p, { t: 'snap', tick: this.tick, ack: p.lastSeq, s: toSnapshot(this.sim.state, this.tick, p.slot) });
    if (this.state === 'ended' && this.result && this.sim) {
      this.send(p, { t: 'snap', tick: this.tick, ack: p.lastSeq, s: toSnapshot(this.sim.state, this.tick, p.slot) });
      this.send(p, this.result);
    }
  }
  private removeSeat(p: Player, why: 'expired' | 'left') {
    if (!this.players.includes(p)) return;
    this.players = this.players.filter(q => q !== p);
    this.players.forEach((q, i) => (q.slot = i));
    for (const q of this.players) {
      q.ready = false;
      q.rematch = false;
    }
    this.onSeatGone(p, why);
    if (!this.players.length) this.onEmpty(this);
    else this.broadcastRoom();
  }
  /** An unexpected transport loss. The seat is held (lobby: a short wall-clock reservation with the ready flag cleared; running: the simulation grace; ended: the kept result). */
  detach(p: Player) {
    if (!this.players.includes(p)) return;
    p.conn = null;
    p.dropAt = Date.now();
    p.input = null;
    p.pulse = { ...NO_PULSE };
    if (this.state === 'lobby') {
      p.ready = false;
      const at = p.dropAt;
      const t = setTimeout(() => {
        this.seatTimers.delete(t);
        if (!p.conn && p.dropAt === at && this.state === 'lobby') this.removeSeat(p, 'expired');
      }, this.timing.lobbyGraceMs);
      t.unref?.();
      this.seatTimers.add(t);
    } else if (this.state === 'ended') p.rematch = false;
    this.broadcastRoom();
  }
  /** An intentional leave: never resumable. In the lobby (or after the result) the seat goes at once; in a running game the shared run ends for both and the partner is sent back to the waiting room. */
  leave(p: Player) {
    if (!this.players.includes(p)) return;
    if (this.state !== 'running') {
      p.conn = null;
      this.removeSeat(p, 'left');
      return;
    }
    this.state = 'ended';
    if (this.timer) clearInterval(this.timer);
    p.conn = null;
    this.onSeatGone(p, 'left');
    for (const q of this.players)
      if (q !== p) {
        this.send(q, { t: 'error', code: 'partner_left', msg: 'Your partner left the run.' });
        setTimeout(() => q.conn?.close(), 1500);
      }
    setTimeout(() => this.onEmpty(this), 2000);
  }
  handle(p: Player, m: ClientMsg) {
    if (!p.conn || !this.players.includes(p)) return;
    switch (m.t) {
      case 'ready': {
        if (this.state !== 'lobby') return;
        const hero = m.hero ?? p.hero,
          bond = seatBond(hero, m.bond ?? p.bond, this.ba),
          changed = hero !== p.hero || bond.look !== p.bond.look || bond.art !== p.bond.art;
        p.hero = hero;
        p.bond = bond;
        p.ready = m.ready;
        if (changed) for (const q of this.players) if (q !== p) q.ready = false; // nobody starts with choices they have not seen
        this.broadcastRoom();
        if (this.players.length === 2 && this.players.every(q => q.ready && q.conn)) this.start();
        break;
      }
      case 'rematch': {
        if (this.state !== 'ended' || this.players.length !== 2) return;
        p.rematch = true;
        this.broadcastRoom();
        if (this.players.every(q => q.rematch && q.conn)) this.reset();
        break;
      }
      case 'input':
        if (this.state !== 'running' || m.seq <= p.lastSeq) return;
        p.lastSeq = m.seq;
        p.input = m.i;
        p.pulse.dash ||= m.i.dash;
        p.pulse.q ||= m.i.q;
        p.pulse.f ||= m.i.f;
        p.pulse.beam ||= m.i.beam;
        p.pulse.sphere ||= m.i.sphere;
        p.pulse.sig ||= !!m.i.sig;
        p.pulse.od ||= !!m.i.od;
        p.pulse.sigAbort ||= !!m.i.sigAbort;
        p.pulse.flyToggle ||= !!m.i.flyToggle;
        if (m.i.selPick) p.pulse.selPick = m.i.selPick;
        break;
      case 'pause': {
        const s = this.sim?.state;
        if (!s || this.state !== 'running' || (s.phase !== 'running' && s.phase !== 'paused')) return;
        s.phase = m.on === undefined ? (s.phase === 'running' ? 'paused' : 'running') : m.on ? 'paused' : 'running';
        break;
      }
      case 'pick':
        this.pick(p, m.kind, m.id);
        break;
      case 'ody':
        this.ody(p, m.c);
        break;
      default:
        break;
    }
  }
  /** Both players asked for another run: the same room, rules and seats go back to the lobby with a fresh run id and seed; nothing of the old run carries over. */
  private reset() {
    if (this.endTimer) clearTimeout(this.endTimer);
    this.endTimer = null;
    this.sim = null;
    this.result = null;
    this.tick = 0;
    this.acc = 0;
    this.pickClock = 0;
    this.endedAt = 0;
    this.runId = randomBytes(9).toString('hex');
    this.seed = randomBytes(4).readUInt32BE(0);
    this.state = 'lobby';
    this.idle = 0;
    for (const q of this.players) {
      q.ready = false;
      q.rematch = false;
      q.absentFor = 0;
      q.input = null;
      q.pulse = { ...NO_PULSE };
    }
    this.broadcastRoom();
  }
  /** Odyssey commands: slot authority comes from the connection, never from the message; every pick / vote / ready names the stage epoch, so a stale or replayed message is a no-op. */
  private ody(p: Player, c: import('../net/protocol').OdyCmd) {
    const sim = this.sim;
    if (!sim || this.state !== 'running' || !sim.state.odyssey) return;
    switch (c.a) {
      case 'depart':
        sim.odyDepart();
        break; // either fighter standing in the portal may confirm: the world is shared
      case 'stay':
        sim.odyStay();
        break;
      case 'pick':
        sim.odyPick(p.slot, c.id, c.epoch);
        break;
      case 'vote':
        sim.odyVote(p.slot, c.id, c.epoch);
        break;
      case 'abstain':
        sim.odyAbstain(p.slot);
        break;
      case 'ready':
        sim.odyReady(p.slot, c.epoch);
        break;
    }
  }
  /** A disconnected fighter must never hold the journey hostage: it abstains from the vote and counts as ready for the stage swap. */
  private odyAbsent(sim: Simulation) {
    const od = sim.state.odyssey;
    if (!od) return;
    for (const p of this.players)
      if (!p.conn) {
        if (od.stage === 'route_select') sim.odyAbstain(p.slot);
        else if (od.stage === 'transferring') sim.odyReady(p.slot, od.ix);
      }
  }
  private pick(p: Player, kind: string, id: string) {
    const sim = this.sim;
    if (!sim || this.state !== 'running' || sim.state.phase !== 'upgrade' || sim.state.party?.chooser !== p.slot) return;
    const ok =
      kind === 'upgrade'
        ? (sim.state.upgradeOffers as string[]).includes(id) && sim.chooseUpgrade(id as never)
        : kind === 'branch'
          ? sim.chooseBranch(id as never)
          : kind === 'relic'
            ? sim.chooseRelic(id as never)
            : sim.chooseLegendary(id as never);
    if (ok) this.pickClock = 0;
  }
  start() {
    const [a, b] = this.players,
      plan = this.plan,
      arena = this.arena;
    const cfg = (q: Player) => ({
      ...NO_CONFIG,
      hero: q.hero,
      bondLook: q.bond.look,
      ...(this.ba && q.bond.art ? { bondArt: q.bond.art } : {}),
      ...(q.unlock ? { ...UNLOCK_ALL_PROGRESS, vexForms: [true, true] as [boolean, boolean] } : {}),
    });
    this.sim = new Simulation(this.seed, arena, a.unlock, a.unlock, {
      ...cfg(a),
      plan,
      ...(this.mode === 'odyssey'
        ? { odyssey: { entry: arena === 'ashen' ? ('ashen' as const) : ('gloam' as const), runId: this.runId } }
        : {}),
    });
    this.sim.joinPartner(cfg(b), 'online', [a.name, b.name]);
    {
      const bag = this.sim.state.party!.slots[1].bag;
      bag.cometUnlocked = b.unlock;
      bag.apexUnlocked = b.unlock;
    }
    this.state = 'running';
    this.last = performance.now();
    this.broadcastRoom();
    this.timer = setInterval(
      () =>
        guard(
          `rush room ${this.mode}`,
          () => this.loop(),
          () => this.fail(),
        ),
      8,
    );
  }
  private inputFor(p: Player): InputState {
    const base =
      p.input && p.conn
        ? toInputState(p.input)
        : ({ x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false } as InputState);
    const out: InputState = {
      ...base,
      dash: p.pulse.dash,
      q: p.pulse.q,
      f: p.pulse.f,
      beam: p.pulse.beam || !!base.beam,
      sphere: p.pulse.sphere,
      ...(p.pulse.sig ? { sig: true } : {}),
      ...(p.pulse.od ? { od: true } : {}),
      ...(p.pulse.sigAbort ? { sigAbort: true } : {}),
      ...(p.pulse.flyToggle ? { flyToggle: true } : {}),
      ...(p.pulse.selPick ? { selPick: p.pulse.selPick } : {}),
    };
    p.pulse = { ...NO_PULSE };
    return out;
  }
  private loop() {
    const sim = this.sim;
    if (!sim || this.state !== 'running') return;
    const now = performance.now();
    this.acc += Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    while (this.acc >= DT) {
      this.acc -= DT;
      const s = sim.state;
      if (s.phase === 'upgrade') {
        this.pickClock += DT;
        if (this.pickClock > PICK_TIMEOUT_S) {
          this.pickClock = 0;
          sim.autoPick();
        }
      }
      for (const p of this.players)
        if (!p.conn) {
          const was = p.absentFor;
          p.absentFor += DT;
          if (p.absentFor < this.timing.graceS)
            inSlot(s, p.slot, () => {
              s.player.invulnerable = Math.max(s.player.invulnerable, 0.2);
            });
          else if (s.party && !s.party.slots[p.slot].down.out) {
            s.party.slots[p.slot].down.downed = true;
            s.party.slots[p.slot].down.out = true;
            s.party.slots[p.slot].bag.player.hp = 0;
          }
          if (Math.floor(was) !== Math.floor(p.absentFor)) this.broadcastRoom();
        }
      this.odyAbsent(sim);
      sim.step(DT, this.inputFor(this.players[0]), this.inputFor(this.players[1]));
      this.tick++;
      if (this.tick % SNAP_EVERY === 0)
        for (const p of this.players)
          if (p.conn) this.send(p, { t: 'snap', tick: this.tick, ack: p.lastSeq, s: toSnapshot(s, this.tick, p.slot) });
      if (s.phase === 'victory' || s.phase === 'dead') {
        this.finish();
        return;
      }
      if (this.players.every(p => !p.conn && p.absentFor > this.timing.graceS)) {
        this.finish(true);
        return;
      }
    }
  }
  /** The authoritative end of a run: one result, written once. Ranking is decided by the plan alone (`plan.ranked` is false for every exhibition rule: Living Fractures, Mastery, Bond Arts, Odyssey, Rival Hunt) plus abandonment and unlock-all seats. */
  finish(abandoned = false) {
    if (this.state === 'ended' || !this.sim) return;
    abandoned ||= this.players.every(p => !p.conn); // nobody is left to have played the ending: a disconnect wipe is never a ranked loss
    this.state = 'ended';
    if (this.timer) clearInterval(this.timer);
    const s = this.sim.state,
      won = s.phase === 'victory' && !abandoned,
      score = this.sim.stats().score;
    endLiving(s);
    const ranked = this.plan.ranked && !abandoned && !this.players.some(p => p.unlock);
    const rank = ranked
      ? this.store.add({
          runId: this.runId,
          mode: this.mode,
          arena: s.arenaId,
          party: 2,
          names: this.players.map(p => p.name),
          heroes: this.players.map(p => p.hero),
          won,
          seconds: Math.floor(s.time),
          kills: s.kills,
          score,
          at: Date.now(),
        })
      : null;
    this.result = {
      t: 'result',
      won,
      seconds: Math.floor(s.time),
      kills: s.kills,
      score,
      runId: this.runId,
      verified: true,
      ...(rank ? { rank } : {}),
      label: this.label,
      ranked,
    };
    this.endedAt = Date.now();
    for (const p of this.players) {
      p.rematch = false;
      if (!p.conn) p.dropAt = this.endedAt;
    }
    for (const p of this.players) this.send(p, { t: 'snap', tick: this.tick, ack: p.lastSeq, s: toSnapshot(s, this.tick, p.slot) });
    for (const p of this.players) this.send(p, this.result);
    this.broadcastRoom();
    this.endTimer = setTimeout(() => {
      this.endTimer = null;
      if (this.state !== 'ended') return;
      for (const p of this.players) p.conn?.close();
      this.onEmpty(this);
    }, this.timing.endedKeepMs);
    this.endTimer.unref?.();
  }
  /** A fault inside the run: both players are told and let go, the room is dropped, and nothing is recorded. */
  private fail() {
    this.state = 'ended';
    if (this.timer) clearInterval(this.timer);
    for (const p of this.players) {
      this.send(p, { t: 'error', code: 'partner_left', msg: ROOM_FAULT });
      p.conn?.close(1000);
    }
    this.onEmpty(this);
  }
  destroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.endTimer) clearTimeout(this.endTimer);
    for (const t of this.seatTimers) clearTimeout(t);
    this.seatTimers.clear();
  }
}
