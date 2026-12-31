/** Fracture Arena private-room server module: claims only the `/arena` path. One authoritative Match per room at a fixed 60 Hz, 20 Hz compact snapshots, bounded queues, tokens, rate limits and health. Plain ws:// is for localhost or a TLS-terminating proxy. */
import { guard, ROOM_FAULT } from '../guard';
import { randomInt } from 'node:crypto';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { ALIASES } from '../../arena/core/lineup';
import { Bot } from '../../arena/core/bot';
import { Rng } from '../../arena/core/rng';
import { summarize } from '../../arena/core/results';
import { Match } from '../../arena/core/sim';
import {
  DT,
  HERO_IDS,
  MODE_SIZE,
  defaultSeatHero,
  NO_INPUT,
  PRESS_ALL,
  RULES_VERSION,
  type Ev,
  type HeroId,
  type Input,
  type MatchCfg,
  type SeatCfg,
} from '../../arena/core/types';
import { viewOf } from '../../arena/presentation/snapshot';
import {
  ARENA_PATH,
  ARENA_PROTOCOL,
  DEFAULT_ROOM_CFG,
  MAX_FRAME,
  MAX_HUMANS,
  compactView,
  contentHash,
  maxHumans,
  parseClient,
  type ClientMsg,
  type ErrCode,
  type RoomCfg,
  type RoomInfo,
  type RoomPlayer,
  type ServerMsg,
  type StartSeat,
  type WireInput,
} from '../../arena/net/protocol';
import { attachWs } from '../ws';
import {
  createConnections,
  createGuessLock,
  jsonHeaders,
  newCode,
  newId,
  newSeatToken,
  originRule,
  refuse,
  type Client as BaseClient,
} from '../lobby';

export interface ArenaOpts {
  origins?: string[];
  maxRooms?: number;
  maxConns?: number;
  maxPerIp?: number;
  enabled?: boolean;
  trustProxy?: boolean;
  now?: () => number;
  tickMs?: number;
  botGraceMs?: number;
  tokenMs?: number;
  lobbyIdleMs?: number;
  overIdleMs?: number;
  burst?: number;
  perSec?: number;
  guessFails?: number;
  guessLockMs?: number;
}
interface Client extends BaseClient {
  seat: { room: Room; slot: number } | null;
}
interface Seat {
  name: string;
  hero: HeroId;
  team: 0 | 1;
  ready: boolean;
  conn: Client | null;
  token: string;
  gone: number | null;
  queue: WireInput[];
  lastIn: Input;
  lastSeq: number;
  ack: number;
  lastRecv: number;
  bot: Bot | null;
  mseat: number;
  closedSeat: boolean;
}
const STALE_MS = 250,
  SNAP_EVERY = 3,
  MAX_EVENTS = 48;

class Room {
  cfg: RoomCfg = { ...DEFAULT_ROOM_CFG };
  state: 'lobby' | 'playing' | 'over' = 'lobby';
  players: (Seat | null)[] = Array(MAX_HUMANS).fill(null);
  host = 0;
  match: Match | null = null;
  matchNo = 0;
  acc = 0;
  lastStep = 0;
  touched: number;
  roster: StartSeat[] = [];
  botSeed = 0;
  evBuf: Ev[] = [];
  seenEv = 0;
  snapN = 0;
  endedAt = 0;
  result: ReturnType<typeof summarize> | null = null;
  emptySince: number | null = null;
  botGraceMs = 8000;
  botsBySeat = new Map<number, Bot>();
  constructor(
    readonly code: string,
    now: number,
  ) {
    this.touched = now;
    this.lastStep = now;
  }
}

export function createArena(o: ArenaOpts = {}) {
  const now = o.now ?? Date.now,
    rooms = new Map<string, Room>(),
    tokens = new Map<string, { room: Room; slot: number }>(),
    started = now();
  const cfg = {
    maxRooms: o.maxRooms ?? 12,
    maxConns: o.maxConns ?? 120,
    maxPerIp: o.maxPerIp ?? 10,
    tick: o.tickMs ?? 8,
    botGrace: o.botGraceMs ?? 8000,
    token: o.tokenMs ?? 60_000,
    lobbyIdle: o.lobbyIdleMs ?? 15 * 60_000,
    overIdle: o.overIdleMs ?? 10 * 60_000,
    burst: o.burst ?? 80,
    perSec: o.perSec ?? 90,
    hello: 10_000,
    guessFails: o.guessFails ?? 8,
    guessLock: o.guessLockMs ?? 60_000,
  };
  const stats = { ticks: 0, tickMsSum: 0, tickMsMax: 0, bytes: 0, snaps: 0, maxSnap: 0, lateTicks: 0 };
  const originOk = originRule(o.origins),
    guesses = createGuessLock({ fails: cfg.guessFails, windowMs: 60_000, lockMs: cfg.guessLock, now });
  const net = createConnections<ClientMsg, Client>({
    ...cfg,
    trustProxy: o.trustProxy,
    now,
    parse: parseClient,
    extra: () => ({ seat: null }),
    message: (cl, m) => handle(cl, m),
    closed: cl => {
      const me = cl.seat;
      if (!me) return;
      const seat = me.room.players[me.slot];
      if (!seat || seat.conn !== cl) return;
      seat.conn = null;
      seat.gone = now();
      seat.ready = false;
      migrateHost(me.room);
      me.room.touched = now();
      pushRoom(me.room);
    },
  });
  const send = (cl: Client | null, m: ServerMsg) => {
    const n = net.send(cl, m);
    stats.bytes += n;
    if (n && m.t === 'snap') {
      stats.snaps++;
      stats.maxSnap = Math.max(stats.maxSnap, n);
    }
  };
  const err = (cl: Client, code: ErrCode, msg: string) => send(cl, { t: 'error', code, msg });
  const humans = (room: Room) => room.players.map((s, i) => [s, i] as const).filter((x): x is [Seat, number] => !!x[0]);
  const info = (room: Room, slot: number): RoomInfo => ({
    code: room.code,
    state: room.state,
    seat: slot,
    cfg: room.cfg,
    match: room.matchNo,
    players: room.players.map((s, i): RoomPlayer | null =>
      s ? { name: s.name, hero: s.hero, team: s.team, ready: s.ready, connected: !!s.conn, host: i === room.host } : null,
    ),
  });
  const pushRoom = (room: Room, tokenFor = -1) => {
    room.touched = now();
    for (const [s, slot] of humans(room))
      if (s.conn) send(s.conn, { t: 'room', room: info(room, slot), ...(tokenFor === slot ? { token: s.token } : {}) });
  };
  const teamCount = (room: Room, team: 0 | 1) => humans(room).filter(([s]) => s.team === team).length;
  const freeHero = (room: Room, team: 0 | 1, prefer: HeroId, except = -1): HeroId | null => {
    const taken = new Set(
      humans(room)
        .filter(([s, i]) => s.team === team && i !== except)
        .map(([s]) => s.hero),
    );
    return !taken.has(prefer) ? prefer : (HERO_IDS.find(h => !taken.has(h)) ?? null);
  };
  const dropRoom = (room: Room) => {
    for (const [s] of humans(room)) {
      tokens.delete(s.token);
      if (s.conn) {
        s.conn.seat = null;
        s.conn.c.close(1000);
      }
    }
    rooms.delete(room.code);
  };
  const migrateHost = (room: Room) => {
    if (room.players[room.host]?.conn) return;
    const next = humans(room).find(([s]) => s.conn);
    if (next) room.host = next[1];
  };
  const removeSeat = (room: Room, slot: number) => {
    const s = room.players[slot];
    if (!s) return;
    tokens.delete(s.token);
    room.players[slot] = null;
    if (s.conn) s.conn.seat = null;
    migrateHost(room);
  };
  const addSeat = (room: Room, slot: number, cl: Client) => {
    const team: 0 | 1 = teamCount(room, 0) <= teamCount(room, 1) && teamCount(room, 0) < MODE_SIZE[room.cfg.mode] ? 0 : 1,
      hero = freeHero(room, team, defaultSeatHero(slot)) ?? 'kai',
      token = newSeatToken();
    room.players[slot] = {
      name: cl.name,
      hero,
      team,
      ready: false,
      conn: cl,
      token,
      gone: null,
      queue: [],
      lastIn: NO_INPUT,
      lastSeq: 0,
      ack: 0,
      lastRecv: now(),
      bot: null,
      mseat: -1,
      closedSeat: false,
    };
    tokens.set(token, { room, slot });
    cl.seat = { room, slot };
    if (humans(room).length === 1) room.host = slot;
    return token;
  };

  // ---- match lifecycle -----------------------------------------------------------------------------------------------
  const buildCfg = (room: Room): { cfg: MatchCfg; roster: StartSeat[] } => {
    const n = MODE_SIZE[room.cfg.mode],
      rng = new Rng(room.botSeed ^ 0x2545f491),
      pool = rng.shuffle(ALIASES);
    let ai = 0;
    const seats: SeatCfg[] = [],
      roster: StartSeat[] = [];
    for (const team of [0, 1] as const) {
      const hs = humans(room)
          .filter(([s]) => s.team === team)
          .sort((a, b) => a[1] - b[1]),
        used = new Set<HeroId>();
      for (const [s] of hs) {
        s.mseat = seats.length;
        used.add(s.hero);
        seats.push({ team, hero: s.hero, name: s.name, human: true });
        roster.push({ team, hero: s.hero, name: s.name, human: true });
      }
      while (seats.filter(x => x.team === team).length < n) {
        const hero = HERO_IDS.filter(h => !used.has(h))[rng.int(HERO_IDS.length - used.size)] ?? HERO_IDS[0];
        used.add(hero);
        const name = pool[ai++ % pool.length];
        seats.push({ team, hero, name, human: false, bot: room.cfg.difficulty });
        roster.push({ team, hero, name, human: false });
      }
    }
    return {
      cfg: {
        mode: room.cfg.mode,
        seats,
        seed: room.botSeed,
        duration: room.cfg.duration,
        overtime: 120,
        goalLimit: room.cfg.goalLimit,
        cup: false,
        practice: false,
        arena: room.cfg.arena,
      },
      roster,
    };
  };
  const startMatch = (room: Room) => {
    room.botSeed = randomInt(1, 2 ** 31 - 1);
    const { cfg: mc, roster } = buildCfg(room);
    room.match = new Match(mc);
    room.roster = roster;
    room.matchNo++;
    room.state = 'playing';
    room.acc = 0;
    room.lastStep = now();
    room.evBuf = [];
    room.seenEv = 0;
    room.snapN = 0;
    room.result = null;
    room.endedAt = 0;
    for (const [s] of humans(room)) {
      s.ready = false;
      s.queue = [];
      s.lastIn = NO_INPUT;
      s.lastSeq = 0;
      s.ack = 0;
      s.lastRecv = now();
      s.bot = null;
      s.closedSeat = false;
    }
    room.botsBySeat = new Map();
    mc.seats.forEach((st, i) => {
      if (!st.human) room.botsBySeat.set(i, new Bot(i, st.bot ?? 'adept', mc.seed));
    });
    for (const [s, slot] of humans(room)) if (s.conn) sendStart(room, s, slot, false);
    pushRoom(room);
  };
  const sendStart = (room: Room, s: Seat, _slot: number, resync: boolean) =>
    send(s.conn, {
      t: 'start',
      seat: s.mseat,
      seats: room.roster,
      cfg: room.cfg,
      seed: room.botSeed,
      match: room.matchNo,
      ...(resync ? { resync: true } : {}),
    });
  const sendSnap = (room: Room) => {
    const m = room.match;
    if (!m) return;
    const k = compactView(viewOf(m)),
      ev = room.evBuf.splice(0).slice(-MAX_EVENTS);
    for (const [s] of humans(room)) if (s.conn) send(s.conn, { t: 'snap', k, ack: s.ack, ms: now(), ev, ids: room.seenEv });
  };
  const finish = (room: Room) => {
    const m = room.match!;
    room.result = summarize(m, m.cfg);
    room.state = 'over';
    room.endedAt = now();
    room.touched = now();
    sendSnap(room);
    for (const [s] of humans(room)) {
      s.ready = false;
      if (s.conn) send(s.conn, { t: 'end', result: room.result, match: room.matchNo, id: `${room.code}-${room.matchNo}` });
    }
    pushRoom(room);
  };
  const stepInputs = (room: Room): Input[] => {
    const m = room.match!,
      t = now(),
      out: Input[] = m.players.map(() => NO_INPUT);
    for (const [i, bot] of room.botsBySeat) out[i] = bot.think(m);
    for (const [s] of humans(room)) {
      if (s.mseat < 0) continue;
      if (!s.conn && s.gone !== null && !s.bot && t - s.gone >= room.botGraceMs) s.bot = new Bot(s.mseat, room.cfg.difficulty, m.cfg.seed);
      if (s.bot && !s.conn) {
        out[s.mseat] = s.bot.think(m);
        continue;
      }
      if (s.bot && s.conn) s.bot = null;
      const f = s.queue.shift();
      if (f) {
        s.lastIn = { mx: f.mx, my: f.my, ax: f.ax, ay: f.ay, held: f.h, press: f.p };
        s.ack = f.s;
        s.lastRecv = t;
        out[s.mseat] = s.lastIn;
        s.lastIn = { ...s.lastIn, press: 0 };
      } else if (s.conn && t - s.lastRecv < STALE_MS) out[s.mseat] = s.lastIn;
      else out[s.mseat] = NO_INPUT;
    }
    return out;
  };
  const advance = (room: Room, t: number, maxSteps = 6) => {
    const m = room.match;
    if (!m || room.state !== 'playing') return;
    const dt = Math.min(0.25, Math.max(0, (t - room.lastStep) / 1000));
    room.lastStep = t;
    room.acc += dt;
    let n = 0;
    const t0 = performance.now();
    while (room.acc >= DT && n < maxSteps) {
      room.acc -= DT;
      n++;
      const evs = m.step(stepInputs(room));
      stats.ticks++;
      for (const e of evs) {
        room.evBuf.push(e);
        room.seenEv = Math.max(room.seenEv, e.id);
      }
      if (++room.snapN % SNAP_EVERY === 0) sendSnap(room);
      if (m.phase === 'ended') {
        finish(room);
        break;
      }
    }
    if (n >= maxSteps && room.acc >= DT) {
      room.acc = 0;
      stats.lateTicks++;
    }
    const ms = performance.now() - t0;
    stats.tickMsSum += ms;
    stats.tickMsMax = Math.max(stats.tickMsMax, ms);
  };

  // ---- connection handling -------------------------------------------------------------------------------------------
  const leave = (cl: Client) => {
    const me = cl.seat;
    if (!me) return;
    const { room, slot } = me;
    const s = room.players[slot];
    if (room.state === 'playing' && s) {
      s.conn = null;
      s.gone = now();
      s.bot = null;
      tokens.delete(s.token);
      s.closedSeat = true;
      cl.seat = null;
      room.touched = now();
      migrateHost(room);
      pushRoom(room);
      return;
    }
    removeSeat(room, slot);
    for (const [x] of humans(room)) x.ready = false;
    if (!humans(room).length) rooms.delete(room.code);
    else pushRoom(room);
  };
  const handle = (cl: Client, m: ClientMsg) => {
    if (m.t === 'ping') {
      send(cl, { t: 'pong', n: m.n });
      return;
    }
    if (!cl.hello) {
      if (m.t !== 'hello') {
        err(cl, 'bad_state', 'say hello first');
        return;
      }
      if (m.v !== ARENA_PROTOCOL) {
        err(cl, 'version', `Update required: this server speaks Arena protocol ${ARENA_PROTOCOL}`);
        cl.c.close(1002);
        return;
      }
      if (m.hash !== contentHash()) {
        err(cl, 'content', 'Different physics or kit tuning. Update the game to play here.');
        cl.c.close(1002);
        return;
      }
      cl.hello = true;
      cl.name = m.name;
      const found = m.token ? tokens.get(m.token) : undefined,
        seat = found?.room.players[found.slot];
      if (found && seat && rooms.get(found.room.code) === found.room && !seat.closedSeat) {
        const old = seat.conn;
        seat.conn = cl;
        seat.gone = null;
        seat.bot = null;
        cl.seat = { room: found.room, slot: found.slot };
        cl.name = seat.name;
        if (old && old !== cl) {
          old.seat = null;
          old.c.close(1000);
        }
        send(cl, { t: 'welcome', v: ARENA_PROTOCOL, hash: contentHash(), id: seat.token.slice(0, 8), token: '', serverTime: now() });
        pushRoom(found.room);
        if (found.room.match && found.room.state === 'playing') {
          sendStart(found.room, seat, found.slot, true);
          sendSnap(found.room);
        }
        return;
      }
      send(cl, { t: 'welcome', v: ARENA_PROTOCOL, hash: contentHash(), id: newId(), token: '', serverTime: now() });
      return;
    }
    if (m.t === 'hello') {
      err(cl, 'bad_state', 'already connected');
      return;
    }
    switch (m.t) {
      case 'create': {
        if (cl.seat) {
          err(cl, 'bad_state', 'leave your room first');
          return;
        }
        if (rooms.size >= cfg.maxRooms) {
          err(cl, 'server_full', 'No free rooms right now');
          return;
        }
        const code = newCode(rooms);
        const room = new Room(code, now());
        room.botGraceMs = cfg.botGrace;
        rooms.set(code, room);
        addSeat(room, 0, cl);
        pushRoom(room, 0);
        return;
      }
      case 'join': {
        if (cl.seat) {
          err(cl, 'bad_state', 'leave your room first');
          return;
        }
        if (guesses.blocked(cl.ip)) {
          err(cl, 'locked', 'Too many wrong codes. Wait a little and try again.');
          return;
        }
        const room = rooms.get(m.code);
        if (!room) {
          guesses.note(cl.ip);
          err(cl, 'no_room', 'No room with that code');
          return;
        }
        if (room.state === 'playing') {
          err(cl, 'room_full', 'That match has already started');
          return;
        }
        const slot = room.players.findIndex(s => !s);
        if (slot < 0 || humans(room).length >= maxHumans(room.cfg.mode)) {
          err(cl, 'room_full', 'That room is full');
          return;
        }
        addSeat(room, slot, cl);
        for (const [x] of humans(room)) x.ready = false;
        pushRoom(room, slot);
        return;
      }
      case 'leave':
        leave(cl);
        return;
    }
    const me = cl.seat;
    if (!me) {
      err(cl, 'bad_state', 'not in a room');
      return;
    }
    const { room, slot } = me,
      seat = room.players[slot];
    if (!seat) {
      err(cl, 'bad_state', 'not in a room');
      return;
    }
    room.touched = now();
    switch (m.t) {
      case 'in': {
        if (room.state !== 'playing') return;
        if (seat.mseat < 0 || seat.closedSeat) return;
        for (const f of m.frames) {
          if (f.s <= seat.lastSeq || f.s > seat.lastSeq + 240) continue;
          seat.lastSeq = f.s;
          seat.queue.push({ ...f, p: f.p & PRESS_ALL });
          if (seat.queue.length > 10) {
            const [a, b] = seat.queue.splice(0, 2);
            seat.queue.unshift({ ...b, p: a.p | b.p });
          }
        }
        return;
      }
      case 'hero': {
        if (room.state === 'playing') {
          err(cl, 'bad_state', 'the match is running');
          return;
        }
        const h = freeHero(room, seat.team, m.hero, slot);
        if (h !== m.hero) {
          err(cl, 'invalid', 'A teammate already plays that hero');
          return;
        }
        seat.hero = h;
        seat.ready = false;
        pushRoom(room);
        return;
      }
      case 'team': {
        if (room.state === 'playing') {
          err(cl, 'bad_state', 'the match is running');
          return;
        }
        if (seat.team === m.team) return;
        if (teamCount(room, m.team) >= MODE_SIZE[room.cfg.mode]) {
          err(cl, 'invalid', 'That team is full');
          return;
        }
        seat.team = m.team;
        const h = freeHero(room, m.team, seat.hero, slot);
        if (!h) {
          seat.team = seat.team === 0 ? 1 : 0;
          err(cl, 'invalid', 'That team has no free hero');
          return;
        }
        seat.hero = h;
        for (const [x] of humans(room)) x.ready = false;
        pushRoom(room);
        return;
      }
      case 'ready': {
        if (room.state === 'playing') return;
        seat.ready = m.ready;
        pushRoom(room);
        return;
      }
      case 'cfg': {
        if (room.state === 'playing') {
          err(cl, 'bad_state', 'Settings are locked while a match runs');
          return;
        }
        if (slot !== room.host) {
          err(cl, 'forbidden', 'Only the host can change settings');
          return;
        }
        const n = MODE_SIZE[m.cfg.mode];
        if (teamCount(room, 0) > n || teamCount(room, 1) > n) {
          err(cl, 'invalid', 'A team has more players than that format allows');
          return;
        }
        room.cfg = m.cfg;
        for (const [x] of humans(room)) x.ready = false;
        pushRoom(room);
        return;
      }
      case 'start': {
        if (room.state === 'playing') return;
        if (slot !== room.host) {
          err(cl, 'forbidden', 'Only the host can start the match');
          return;
        }
        const hs = humans(room).filter(([s]) => s.conn);
        if (hs.length < 2) {
          err(cl, 'invalid', 'Two players are needed. Wait for a friend to join.');
          return;
        }
        if (hs.some(([s, i]) => i !== room.host && !s.ready)) {
          err(cl, 'invalid', 'Everyone must be ready first');
          return;
        }
        const n = MODE_SIZE[room.cfg.mode];
        if (teamCount(room, 0) > n || teamCount(room, 1) > n) {
          err(cl, 'invalid', 'A team has too many players for this format');
          return;
        }
        startMatch(room);
        return;
      }
    }
  };
  const tickAll = () => {
    const t = now();
    for (const room of [...rooms.values()])
      guard(
        'arena room',
        () => {
          if (room.state === 'playing') advance(room, t);
          for (const [s, slot] of humans(room)) {
            if (!s.conn && s.gone !== null && t - s.gone >= cfg.token) {
              if (room.state === 'playing') {
                tokens.delete(s.token);
                s.closedSeat = true;
              } else {
                removeSeat(room, slot);
                for (const [x] of humans(room)) x.ready = false;
                pushRoom(room);
              }
            }
          }
          const live = humans(room).some(([s]) => s.conn);
          if (live) room.emptySince = null;
          else room.emptySince ??= t;
          if (!humans(room).length || (room.emptySince !== null && t - room.emptySince > (room.state === 'playing' ? 30_000 : cfg.token))) {
            dropRoom(room);
            return;
          }
          if ((room.state === 'lobby' && t - room.touched > cfg.lobbyIdle) || (room.state === 'over' && t - room.touched > cfg.overIdle))
            dropRoom(room);
        },
        () => {
          for (const [s] of humans(room)) if (s.conn) err(s.conn, 'bad_state', ROOM_FAULT);
          dropRoom(room);
        },
      );
    guesses.sweep();
  };
  const loop = setInterval(tickAll, cfg.tick);
  loop.unref?.();
  const enabled = o.enabled !== false;
  return {
    http(req: IncomingMessage, res: ServerResponse): boolean {
      const u = new URL(req.url ?? '/', 'http://x');
      if (u.pathname !== `${ARENA_PATH}/health`) return false;
      const headers = jsonHeaders(req, originOk);
      const all = [...rooms.values()];
      res.writeHead(200, headers);
      res.end(
        JSON.stringify({
          ok: enabled,
          game: 'fracture-arena',
          enabled,
          protocol: ARENA_PROTOCOL,
          rules: RULES_VERSION,
          hash: contentHash(),
          rooms: rooms.size,
          maxRooms: cfg.maxRooms,
          playing: all.filter(r => r.state === 'playing').length,
          humans: all.reduce((n, r) => n + humans(r).filter(([s]) => s.conn).length, 0),
          ticks: stats.ticks,
          tickMsAvg: stats.ticks ? Math.round((stats.tickMsSum / stats.ticks) * 1000) / 1000 : 0,
          tickMsMax: Math.round(stats.tickMsMax * 100) / 100,
          lateTicks: stats.lateTicks,
          bytesOut: stats.bytes,
          maxSnapBytes: stats.maxSnap,
          uptime: Math.floor((now() - started) / 1000),
        }),
      );
      return true;
    },
    attach(server: Server) {
      attachWs(server, enabled ? net.accept : c => refuse(c, 'off', 'Fracture Arena online is switched off on this server.'), {
        maxPayload: MAX_FRAME,
        accept: p => p === ARENA_PATH,
        originOk,
      });
    },
    close() {
      clearInterval(loop);
      for (const room of [...rooms.values()]) dropRoom(room);
    },
    /** the process is about to stop: everyone is told before their socket closes */
    shutdown(msg: string) {
      net.farewell(msg);
      this.close();
    },
    /** Test hook: run the room loop for `ms` of fake time. */
    tick: tickAll,
    rooms,
    tokens,
    stats,
    originOk,
  };
}
