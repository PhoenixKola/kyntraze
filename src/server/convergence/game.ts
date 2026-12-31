/** Server-owned Convergence tournament: the one authority for the seed, the shared pool, every private shop, the clocks, the pairings, the bots, the fights and the results. Clients only send typed intents; every view is built per seat, so no hidden shop, bench, seed or bot state ever leaves this file. */
import { createHmac, randomBytes, randomInt } from 'node:crypto';
import {
  buy,
  buyXp,
  choose,
  echoOf,
  equip,
  fight,
  pairingsFor,
  place,
  reroll,
  resolve,
  sell,
  setLock,
  unequip,
  type Done,
  type FightLog,
  type Match,
  type SeatState,
} from '../../convergence/core/match';
import { newOnlineTournament, TOURNAMENT_VERSION, type ArenaKey, type Tournament } from '../../convergence/core/tournament';
import { neutralAt } from '../../convergence/core/pace';
import { PERSONALITIES, playBot, type BotProfile, type Difficulty } from '../../convergence/core/ai';
import {
  CLOCK_DEFAULT,
  type ClockCfg,
  type FightMsg,
  type HistRow,
  type IntentBody,
  type OverMsg,
  type PairPub,
  type PrivateSeat,
  type PublicSeat,
  type ResultMsg,
  type ServerMsg,
  type Stats,
  type View,
} from '../../convergence/net/protocol';

export interface GameOpts {
  humans: { slot: number; name: string }[];
  difficulty: Difficulty;
  arena: ArenaKey;
  clock?: Partial<ClockCfg>;
  now: () => number;
  send: (slot: number, m: ServerMsg) => void;
  onEnd: (abandoned: boolean) => void;
  secret: string /** tests may pin the seats and the seeds */;
  seed?: number;
  fightKey?: number;
  shuffle?: (seats: number[]) => number[];
}
interface Ctl {
  slot: number;
  seat: number;
  name: string;
  control: 'human' | 'away';
  connected: boolean;
  ready: boolean;
  gone: number | null;
  strikes: number;
  active: boolean;
  back: boolean;
  left: boolean;
  rids: Set<string>;
  profile: BotProfile;
}
const BLANK: Stats = { damage: 0, byDef: {}, forms: 0, fusions: 0, rank3: 0 };
const INTRO_MS = 1500,
  QUICK_MS = 600,
  SKIP_PREP_MS = 4000;

export class OnlineGame {
  readonly t: Tournament;
  readonly matchId: string;
  readonly clock: ClockCfg;
  phase: View['phase'] = 'prep';
  rev = 1;
  end = false;
  abandoned = false;
  private now: () => number;
  private ctl = new Map<number, Ctl>();
  private bySeat = new Map<number, Ctl>();
  private deadline: number | null = null;
  private epochRev = 1;
  private lastAny: number;
  private pubBoards: [number, string, number][][] = Array.from({ length: 8 }, () => []);
  private hist: HistRow[][] = Array.from({ length: 8 }, () => []);
  private stats: Stats[] = Array.from({ length: 8 }, () => ({ ...BLANK, byDef: {} }));
  private pairs: { a: number; b: number | null }[] = [];
  private foes = new Map<number, { foe: number | null; echo: boolean }>();
  private planQ: number[] = [];
  private pumping = false;
  private roundFights: { f: FightLog; ticks: number; hash: number }[] = [];
  private lastFight = new Map<number, FightMsg>();
  private lastResult = new Map<number, ResultMsg>();
  private overMsgs = new Map<number, OverMsg>();

  constructor(private o: GameOpts) {
    this.now = o.now;
    this.clock = { ...CLOCK_DEFAULT, ...o.clock };
    this.lastAny = this.now();
    const chairs = (o.shuffle ?? shuffle)([0, 1, 2, 3, 4, 5, 6, 7]);
    const seed = o.seed ?? randomInt(1, 2 ** 32),
      key = o.fightKey ?? randomInt(1, 2 ** 32);
    this.matchId = `cvo-${randomBytes(5).toString('hex')}-${TOURNAMENT_VERSION}`;
    const humans = o.humans.map((h, i) => ({ seat: chairs[i], name: h.name, slot: h.slot }));
    this.t = newOnlineTournament(seed, key, o.difficulty, o.arena, humans, this.matchId);
    for (const h of humans) {
      const c: Ctl = {
        slot: h.slot,
        seat: h.seat,
        name: h.name,
        control: 'human',
        connected: true,
        ready: false,
        gone: null,
        strikes: 0,
        active: false,
        back: false,
        left: false,
        rids: new Set(),
        profile: { difficulty: o.difficulty, personality: PERSONALITIES[h.seat % PERSONALITIES.length] },
      };
      this.ctl.set(h.slot, c);
      this.bySeat.set(h.seat, c);
    }
    this.enterPrep();
  }

  /* ------------------------------------------------------------------------------ queries */
  seatOf(slot: number): number | null {
    return this.ctl.get(slot)?.seat ?? null;
  }
  get revision() {
    return this.rev;
  }
  private get m(): Match {
    return this.t.match;
  }
  private liveHumans() {
    return [...this.ctl.values()].filter(c => c.control === 'human' && !this.m.seats[c.seat].eliminated);
  }
  private send(c: Ctl, m: ServerMsg) {
    if (c.connected) this.o.send(c.slot, m);
  }
  private broadcast(f: (c: Ctl) => ServerMsg | null) {
    for (const c of this.ctl.values()) {
      const m = f(c);
      if (m) this.send(c, m);
    }
  }
  private roster(): ServerMsg {
    return {
      t: 'roster',
      rev: this.rev,
      seats: this.m.seats.map(s => {
        const c = this.bySeat.get(s.id);
        return {
          seat: s.id,
          ready: c ? c.ready : true,
          connected: c ? c.connected : true,
          control: c ? (c.control === 'human' ? 'human' : 'away') : 'bot',
        } as const;
      }),
    };
  }
  private pushRoster() {
    this.rev++;
    const r = this.roster();
    this.broadcast(() => r);
  }

  /* ------------------------------------------------------------------------------ views */
  private pub(seat: number): PublicSeat {
    const s = this.m.seats[seat],
      id = this.t.ids[seat],
      c = this.bySeat.get(seat);
    return {
      seat,
      name: id.name,
      title: id.title,
      portrait: id.portrait,
      crest: id.crest,
      human: !!c,
      control: c ? (c.control === 'human' ? 'human' : 'away') : 'bot',
      connected: c ? c.connected : true,
      ready: c ? c.ready : true,
      integrity: s.integrity,
      level: s.level,
      wins: s.wins,
      losses: s.losses,
      streakKind: s.streak.kind,
      streak: s.streak.n,
      eliminated: s.eliminated,
      out: s.out,
      doctrines: [...s.doctrines],
      board: this.pubBoards[seat],
    };
  }
  private priv(s: SeatState): PrivateSeat {
    return {
      integrity: s.integrity,
      aether: s.aether,
      level: s.level,
      xp: s.xp,
      pieces: Object.fromEntries(
        Object.entries(s.pieces).map(([k, p]) => [k, { uid: p.uid, def: p.def, rank: p.rank, gear: [...p.gear] }]),
      ),
      board: { ...s.board },
      bench: [...s.bench],
      shop: [...s.shop],
      locked: s.locked,
      wins: s.wins,
      losses: s.losses,
      streak: { ...s.streak },
      inventory: [...s.inventory],
      doctrines: [...s.doctrines],
      pending: s.pending.map(p => structuredClone(p)),
      eliminated: s.eliminated,
      freeUsed: s.freeUsed,
      out: s.out,
    };
  }
  view(slot: number): View | null {
    const c = this.ctl.get(slot);
    if (!c) return null;
    const m = this.m,
      s = m.seats[c.seat],
      relics: Record<number, string> = {};
    for (const r of [...s.inventory, ...Object.values(s.pieces).flatMap(p => p.gear)]) relics[r] = m.relics[r];
    const f = this.foes.get(c.seat);
    return {
      rev: this.rev,
      round: m.round,
      rift: m.rift ?? 0,
      roundCap: m.roundCap,
      phase: this.phase,
      deadline: this.deadline,
      serverTime: this.now(),
      seat: c.seat,
      me: this.priv(s),
      relics,
      seats: m.seats.map(x => this.pub(x.id)),
      foe: f?.foe ?? null,
      echo: f?.echo ?? false,
      neutral: this.nid,
      hist: this.hist[c.seat],
      stats: this.stats[c.seat],
      matchId: this.matchId,
      difficulty: this.o.difficulty,
      arena: this.o.arena,
    };
  }
  private nid: string | null = null;

  /** the full allowed snapshot plus, mid-battle, the fight itself: the client re-simulates it and jumps to the server clock */
  snapshot(slot: number, sync = true) {
    const c = this.ctl.get(slot),
      v = this.view(slot);
    if (!c || !v) return;
    this.send(c, { t: 'state', rev: this.rev, sync, view: v });
    if (this.phase === 'combat') {
      const f = this.lastFight.get(c.seat);
      if (f) this.send(c, { t: 'fight', ...f });
    } else if (this.phase === 'results') {
      const r = this.lastResult.get(c.seat);
      if (r) this.send(c, { t: 'result', ...r });
    } else if (this.phase === 'over') {
      const r = this.lastResult.get(c.seat);
      if (r) this.send(c, { t: 'result', ...r });
      const o = this.overMsgs.get(c.seat);
      if (o) this.send(c, { t: 'over', ...o });
    }
  }

  /* ------------------------------------------------------------------------------ presence */
  connect(slot: number) {
    const c = this.ctl.get(slot);
    if (!c) return;
    c.connected = true;
    c.gone = null;
    this.lastAny = this.now();
    if (c.control === 'away' && !c.left) c.back = true;
    this.pushRoster();
    this.snapshot(slot);
  }
  disconnect(slot: number) {
    const c = this.ctl.get(slot);
    if (!c?.connected) return;
    c.connected = false;
    c.gone = this.now();
    this.pushRoster();
  }
  /** a player who leaves for good: a bot plays the seat to the end */
  leave(slot: number) {
    const c = this.ctl.get(slot);
    if (!c) return;
    c.connected = false;
    c.left = true;
    this.takeover(c);
    this.pushRoster();
  }
  resync(slot: number) {
    this.snapshot(slot);
  }

  private takeover(c: Ctl) {
    if (c.control === 'away') return;
    c.control = 'away';
    c.back = false;
    c.ready = false;
    this.t.ids[c.seat].profile = c.profile;
    if (this.phase === 'prep' && !this.m.seats[c.seat].eliminated) this.enqueue(c.seat);
  }
  private resume(c: Ctl) {
    c.control = 'human';
    c.back = false;
    c.strikes = 0;
    this.t.ids[c.seat].profile = null;
  }

  /* ------------------------------------------------------------------------------ bots */
  private enqueue(seat: number) {
    if (!this.planQ.includes(seat)) this.planQ.push(seat);
    this.pump();
  }
  private pump() {
    if (this.pumping || !this.planQ.length) return;
    this.pumping = true;
    setImmediate(() => {
      this.pumping = false;
      const s = this.planQ.shift();
      if (s !== undefined) this.planOne(s);
      this.pump();
    });
  }
  private planOne(seat: number) {
    const id = this.t.ids[seat];
    if (!id.profile || this.phase !== 'prep' || this.m.seats[seat].eliminated) return;
    playBot(this.m, seat, id.profile);
  }
  private flush() {
    while (this.planQ.length) this.planOne(this.planQ.shift()!);
  }

  /* ------------------------------------------------------------------------------ phases */
  private enterPrep() {
    const m = this.m,
      t = this.now();
    this.phase = 'prep';
    this.rev++;
    this.epochRev = this.rev;
    for (const c of this.ctl.values()) {
      if (c.control === 'away' && c.connected && c.back && !c.left) this.resume(c);
      c.ready = false;
      c.active = false;
    }
    const live = this.liveHumans().length > 0;
    this.deadline = t + (live ? (m.round === 1 ? this.clock.prepFirst : this.clock.prep) : SKIP_PREP_MS);
    this.pairs = pairingsFor(m);
    this.foes.clear();
    this.lastFight.clear();
    const n = neutralAt(m)?.id ?? null;
    this.nid = n;
    for (const p of this.pairs) {
      if (n) {
        this.foes.set(p.a, { foe: null, echo: false });
        continue;
      }
      const other = p.b ?? echoOf(m, p.a);
      this.foes.set(p.a, { foe: other, echo: p.b === null });
      if (p.b !== null) this.foes.set(p.b, { foe: p.a, echo: false });
    }
    if (n) for (const s of m.seats) if (!s.eliminated) this.foes.set(s.id, { foe: null, echo: false });
    for (const s of m.seats) {
      if (s.eliminated) continue;
      const id = this.t.ids[s.id];
      if (id.profile) this.enqueue(s.id);
    }
    this.broadcast(c => {
      const v = this.view(c.slot);
      return v ? { t: 'state', rev: this.rev, sync: true, view: v } : null;
    });
  }

  private startCombat() {
    const m = this.m,
      t = this.now();
    this.flush();
    for (const c of this.ctl.values()) {
      if (c.control !== 'human' || m.seats[c.seat].eliminated) continue;
      if (c.ready || c.active) c.strikes = 0;
      else c.strikes++;
    }
    this.roundFights = [];
    const mineOf = (f: FightLog, seat: number) => f.specs.filter(x => x.side === (seat === f.a ? 0 : 1));
    fight(m, -1, (f, r) => {
      this.roundFights.push({ f, ticks: r.ticks, hash: r.hash });
      for (const seat of f.b === null ? [f.a] : [f.a, f.b]) {
        if (!this.bySeat.has(seat)) continue;
        const st = this.stats[seat],
          mine = mineOf(f, seat),
          uids = new Set(mine.map(x => x.uid));
        for (const sp of mine) {
          const d = r.tally[sp.uid]?.dealt ?? 0;
          st.damage += d;
          st.byDef[sp.def] = (st.byDef[sp.def] ?? 0) + d;
        }
        for (const e of r.events) {
          if (!uids.has(e.actor) && !(e.kind === 'merge' && uids.has(e.target))) continue;
          if (e.kind === 'form' && e.dur > 0) st.forms++;
          else if (e.kind === 'merge') st.fusions++;
        }
        st.rank3 = Math.max(st.rank3, Object.values(m.seats[seat].pieces).filter(x => x.rank === 3).length);
      }
    });
    this.pubBoards = m.seats.map(s =>
      s.eliminated
        ? []
        : Object.entries(s.board).map(([cell, uid]) => [Number(cell), s.pieces[uid].def, s.pieces[uid].rank] as [number, string, number]),
    );
    const live = this.liveHumans(),
      involved = this.roundFights.filter(x => live.some(c => x.f.a === c.seat || x.f.b === c.seat)),
      maxTicks = Math.max(0, ...(involved.length ? involved : this.roundFights).map(x => x.ticks));
    this.phase = 'combat';
    this.rev++;
    this.epochRev = this.rev;
    const startsAt = t + (live.length ? INTRO_MS : 0),
      dur = live.length ? Math.min(this.clock.combatMax, INTRO_MS + maxTicks * 50) + this.clock.settle : QUICK_MS;
    this.deadline = t + dur;
    for (const c of this.ctl.values()) {
      const s = m.seats[c.seat];
      if (s.eliminated) {
        const v = this.view(c.slot);
        if (v) this.send(c, { t: 'state', rev: this.rev, sync: true, view: v });
        continue;
      }
      const x = this.roundFights.find(r => r.f.a === c.seat || r.f.b === c.seat);
      const v = this.view(c.slot);
      if (v) this.send(c, { t: 'state', rev: this.rev, sync: true, view: v });
      if (!x) continue;
      const first = x.f.a === c.seat,
        fm: FightMsg = {
          rev: this.rev,
          round: m.round,
          kind: x.f.neutral ? 'neutral' : 'pvp',
          first,
          foe: x.f.neutral ? null : first ? (x.f.b ?? echoOf(m, x.f.a)) : x.f.a,
          echo: x.f.b === null && !x.f.neutral,
          neutral: x.f.neutral,
          specs: x.f.specs,
          seed: x.f.seed,
          hash: x.hash,
          ticks: x.ticks,
          startsAt,
          endsAt: startsAt + x.ticks * 50,
        };
      this.lastFight.set(c.seat, fm);
      this.send(c, { t: 'fight', ...fm });
    }
    for (const c of this.ctl.values())
      if (c.control === 'human' && c.strikes >= this.clock.afkStrikes && !m.seats[c.seat].eliminated) this.takeover(c);
  }

  private finishCombat() {
    const m = this.m,
      rf = this.roundFights;
    const round = m.round,
      foes = new Map(this.foes);
    resolve(m);
    const last = m.history[m.history.length - 1];
    for (const c of this.ctl.values()) {
      const p = last.pairs.find(x => x.a === c.seat || x.b === c.seat);
      if (!p) continue;
      const mine = p.a === c.seat ? 0 : 1,
        res = p.winner === null ? 'draw' : p.winner === c.seat ? 'win' : 'loss';
      this.hist[c.seat].push({
        round,
        kind: p.neutral ? 'neutral' : 'pvp',
        foe: foes.get(c.seat)?.foe ?? null,
        neutral: p.neutral,
        res,
        lost: p.damage[mine],
        ticks: p.ticks,
        echo: p.echo,
      });
    }
    this.rev++;
    this.epochRev = this.rev;
    const pairs: PairPub[] = last.pairs.map(p => ({
      a: p.a,
      b: p.b,
      echo: p.echo,
      winner: p.winner,
      reason: p.reason,
      hash: p.hash,
      ticks: p.ticks,
      survivors: p.survivors,
      damage: p.damage,
      neutral: p.neutral,
    }));
    const fights = rf.map(x => ({ a: x.f.a, b: x.f.b, neutral: x.f.neutral, specs: x.f.specs, seed: x.f.seed }));
    const over = m.phase === 'over';
    this.phase = over ? 'over' : 'results';
    this.deadline = over ? null : this.now() + (this.liveHumans().length ? this.clock.results : QUICK_MS);
    this.lastFight.clear();
    for (const c of this.ctl.values()) {
      const v = this.view(c.slot)!,
        rm: ResultMsg = { rev: this.rev, round, kind: last.kind, pairs, fights, damage: last.damage, income: last.income, view: v };
      this.lastResult.set(c.seat, rm);
      if (over) {
        const place = m.placements.indexOf(c.seat) + 1;
        this.overMsgs.set(c.seat, {
          rev: this.rev,
          placements: [...m.placements],
          receipt: this.receipt(c.seat, place),
          matchId: this.matchId,
          view: v,
          abandoned: false,
        });
      }
      this.send(c, { t: 'result', ...rm });
      if (over) this.send(c, { t: 'over', ...this.overMsgs.get(c.seat)! });
    }
    if (over) {
      this.end = true;
      this.o.onEnd(false);
    }
  }
  private receipt(seat: number, place: number) {
    return createHmac('sha256', this.o.secret).update(`${this.matchId}|${seat}|${place}|${TOURNAMENT_VERSION}`).digest('hex').slice(0, 24);
  }

  /** the receipt a player was given, for a server-side check */
  verify(seat: number, place: number, receipt: string) {
    return this.receipt(seat, place) === receipt;
  }

  private abandon() {
    const m = this.m;
    this.phase = 'over';
    this.deadline = null;
    this.end = true;
    this.abandoned = true;
    this.rev++;
    const live = m.seats
        .filter(s => !s.eliminated)
        .sort((x, y) => y.integrity - x.integrity || y.wins - x.wins || x.id - y.id)
        .map(s => s.id),
      out = m.seats
        .filter(s => s.eliminated)
        .sort((x, y) => y.out - x.out)
        .map(s => s.id),
      order = [...live, ...out];
    for (const c of this.ctl.values()) {
      const v = this.view(c.slot)!,
        place = order.indexOf(c.seat) + 1,
        om: OverMsg = {
          rev: this.rev,
          placements: order,
          receipt: this.receipt(c.seat, place),
          matchId: this.matchId,
          view: v,
          abandoned: true,
        };
      this.overMsgs.set(c.seat, om);
      this.send(c, { t: 'over', ...om });
    }
    this.o.onEnd(true);
  }

  /** advances the clocks; called by the room loop and, in tests, with an injected clock */
  tick() {
    if (this.end) return;
    const t = this.now(),
      humans = [...this.ctl.values()];
    if (humans.some(c => c.connected)) this.lastAny = t;
    let changed = false;
    for (const c of humans)
      if (c.control === 'human' && !c.connected && c.gone !== null && t - c.gone >= this.clock.grace) {
        this.takeover(c);
        changed = true;
      }
    if (changed) this.pushRoster();
    if (!humans.some(c => c.connected) && t - this.lastAny >= this.clock.abandon) {
      this.abandon();
      return;
    }
    if (this.phase === 'prep') {
      const present = this.liveHumans().filter(c => c.connected),
        ready = present.length > 0 && present.every(c => c.ready);
      if (t >= (this.deadline ?? 0) || ready) this.startCombat();
    } else if (this.phase === 'combat') {
      if (t >= (this.deadline ?? 0)) this.finishCombat();
    } else if (this.phase === 'results') {
      if (t >= (this.deadline ?? 0)) this.enterPrep();
    }
  }

  /* ------------------------------------------------------------------------------ intents */
  submit(slot: number, rid: string, rev: number, body: IntentBody) {
    const c = this.ctl.get(slot);
    if (!c) return;
    const rej = (code: 'stale' | 'illegal' | 'phase' | 'dup', msg: string) => this.send(c, { t: 'reject', rid, code, msg, rev: this.rev });
    if (c.rids.has(rid)) {
      rej('dup', 'That request was already handled.');
      return;
    }
    c.rids.add(rid);
    if (c.rids.size > 128) c.rids.delete(c.rids.values().next().value as string);
    if (this.phase !== 'prep') {
      rej('phase', this.phase === 'over' ? 'The tournament is over.' : 'Planning is closed until the next round.');
      return;
    }
    if (c.control !== 'human') {
      c.back = true;
      rej('phase', 'A bot is playing your seat. You resume at the start of the next round.');
      return;
    }
    const s = this.m.seats[c.seat];
    if (s.eliminated) {
      rej('illegal', 'You have been eliminated.');
      return;
    }
    if (rev < this.epochRev || rev > this.rev) {
      rej('stale', 'Your view was out of date. It has been refreshed.');
      this.snapshot(slot);
      return;
    }
    if (c.ready && body.type !== 'lockin') {
      rej('illegal', 'Cancel Ready to change your formation.');
      return;
    }
    let r: Done;
    switch (body.type) {
      case 'buy':
        r = buy(this.m, c.seat, body.slot);
        break;
      case 'sell':
        r = sell(this.m, c.seat, body.uid);
        break;
      case 'reroll':
        r = reroll(this.m, c.seat);
        break;
      case 'xp':
        r = buyXp(this.m, c.seat);
        break;
      case 'place':
        r = place(this.m, c.seat, body.uid, body.bench !== undefined ? { bench: body.bench } : { cell: body.cell! });
        break;
      case 'equip':
        r = equip(this.m, c.seat, body.inst, body.uid);
        break;
      case 'unequip':
        r = unequip(this.m, c.seat, body.uid, body.inst);
        break;
      case 'choose':
        r = choose(this.m, c.seat, body.index);
        break;
      case 'shoplock':
        r = setLock(this.m, c.seat, body.on);
        break;
      case 'lockin':
        c.ready = body.on;
        r = { ok: true };
        break;
    }
    if (!r.ok) {
      rej('illegal', r.reason);
      return;
    }
    c.active = true;
    this.rev++;
    const v = this.view(slot)!;
    this.send(c, { t: 'state', rev: this.rev, rid, view: v });
    if (body.type === 'lockin') {
      this.pushRoster();
      this.tick();
    }
  }
}

function shuffle(a: number[]): number[] {
  const o = [...a];
  for (let i = o.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
}
