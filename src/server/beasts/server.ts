/** Fracture Beasts friend-duel server module: claims only the `/beasts` path (Rush keeps every other path), with its own protocol, rooms, tokens, limits and health. Plain ws:// is for localhost or a TLS-terminating proxy; a public endpoint must be wss://. No accounts, no ranking, no rewards. */
import { guard, ROOM_FAULT } from '../guard';
import { randomInt } from 'node:crypto';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import {
  BEASTS_PATH,
  BEASTS_PROTOCOL,
  CLOCK_DEFAULT,
  MAX_FRAME,
  contentHash,
  parseClient,
  teamProblem,
  viewEvents,
  viewState,
  type ClientMsg,
  type ClockCfg,
  type RoomInfo,
  type RoomPlayer,
  type ServerMsg,
  type TeamEntry,
} from '../../beasts/net/protocol';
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
import { DuelGame } from './game';

export interface BeastsOpts {
  origins?: string[];
  maxRooms?: number;
  maxConns?: number;
  maxPerIp?: number;
  clock?: Partial<ClockCfg>;
  now?: () => number;
  tickMs?: number;
  lobbyIdleMs?: number;
  overIdleMs?: number;
  burst?: number;
  perSec?: number;
  guessFails?: number;
  guessLockMs?: number;
  trustProxy?: boolean;
  enabled?: boolean;
}
interface Seat {
  name: string;
  conn: Client | null;
  token: string;
  ready: boolean;
  team: TeamEntry[] | null;
  gone: number | null;
}
class Room {
  seats: [Seat | null, Seat | null] = [null, null];
  state: 'lobby' | 'playing' | 'over' = 'lobby';
  game: DuelGame | null = null;
  touched: number;
  constructor(
    readonly code: string,
    now: number,
  ) {
    this.touched = now;
  }
}
interface Client extends BaseClient {
  seat: { room: Room; idx: 0 | 1 } | null;
}

export function createBeasts(o: BeastsOpts = {}) {
  const now = o.now ?? Date.now,
    rooms = new Map<string, Room>(),
    tokens = new Map<string, { room: Room; idx: 0 | 1 }>(),
    started = now();
  const cfg = {
    maxRooms: o.maxRooms ?? 50,
    maxConns: o.maxConns ?? 300,
    maxPerIp: o.maxPerIp ?? 10,
    lobbyIdle: o.lobbyIdleMs ?? 15 * 60_000,
    overIdle: o.overIdleMs ?? 10 * 60_000,
    burst: o.burst ?? 30,
    perSec: o.perSec ?? 12,
    hello: 10_000,
    guessFails: o.guessFails ?? 6,
    guessLock: o.guessLockMs ?? 120_000,
    tick: o.tickMs ?? 500,
  };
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
      const seat = me.room.seats[me.idx];
      if (!seat || seat.conn !== cl) return;
      seat.conn = null;
      seat.gone = now();
      if (me.room.state === 'playing') me.room.game?.disconnect(me.idx);
      pushRoom(me.room);
    },
  });
  const send = (cl: Client | null, m: ServerMsg) => {
    net.send(cl, m);
  };
  const err = (cl: Client, code: Extract<ServerMsg, { t: 'error' }>['code'], msg: string) => send(cl, { t: 'error', code, msg });
  const info = (room: Room, idx: 0 | 1): RoomInfo => ({
    code: room.code,
    state: room.state,
    seat: idx,
    players: room.seats.map((s): RoomPlayer | null => (s ? { name: s.name, connected: !!s.conn, ready: s.ready, team: !!s.team } : null)),
  });
  const pushRoom = (room: Room, tokenFor?: 0 | 1) => {
    room.touched = now();
    for (const idx of [0, 1] as const) {
      const s = room.seats[idx];
      if (s?.conn) send(s.conn, { t: 'room', room: info(room, idx), ...(tokenFor === idx ? { token: s.token } : {}) });
    }
  };
  const drop = (room: Room) => {
    for (const s of room.seats)
      if (s) {
        tokens.delete(s.token);
        if (s.conn) {
          s.conn.seat = null;
          s.conn.c.close(1000);
        }
      }
    rooms.delete(room.code);
  };
  const addSeat = (room: Room, idx: 0 | 1, cl: Client) => {
    const token = newSeatToken();
    room.seats[idx] = { name: cl.name, conn: cl, token, ready: false, team: null, gone: null };
    tokens.set(token, { room, idx });
    cl.seat = { room, idx };
  };
  const removeSeat = (room: Room, idx: 0 | 1) => {
    const s = room.seats[idx];
    if (!s) return;
    tokens.delete(s.token);
    room.seats[idx] = null;
    if (s.conn) s.conn.seat = null;
  };
  const launch = (room: Room) => {
    const [a, b] = room.seats;
    if (!a?.team || !b?.team) return;
    room.state = 'playing';
    a.ready = b.ready = false;
    const game = new DuelGame({
      now,
      seed: randomInt(1, 2 ** 31 - 1),
      names: [a.name, b.name],
      teams: [a.team, b.team],
      clock: o.clock,
      send: (seat, m) =>
        send(room.seats[seat]?.conn ?? null, {
          t: 'update',
          state: viewState(m.state, seat),
          events: viewEvents(m.events, seat),
          deadline: m.deadline,
        }),
      onEnd: () => {
        room.state = 'over';
        room.touched = now();
      },
    });
    room.game = game;
    for (const idx of [0, 1] as const) {
      const cn = room.seats[idx]?.conn ?? null;
      if (cn)
        send(cn, {
          t: 'start',
          state: viewState(game.state, idx),
          names: idx === 0 ? game.names : [game.names[1], game.names[0]],
          deadline: game.deadline!,
        });
      else game.disconnect(idx);
    }
    pushRoom(room);
  };
  const leave = (cl: Client) => {
    const me = cl.seat;
    if (!me) return;
    const { room, idx } = me;
    if (room.state === 'playing' && room.game && !room.game.end) room.game.forfeit(idx, 'left');
    removeSeat(room, idx);
    if (!room.seats[0] && !room.seats[1]) {
      rooms.delete(room.code);
      return;
    }
    for (const s of room.seats) if (s) s.ready = false;
    pushRoom(room);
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
      if (m.v !== BEASTS_PROTOCOL) {
        err(cl, 'version', `Update required: this server speaks Beasts protocol ${BEASTS_PROTOCOL}`);
        cl.c.close(1002);
        return;
      }
      if (m.hash !== contentHash()) {
        err(cl, 'content', 'Different creature or technique pool. Update the game to duel here.');
        cl.c.close(1002);
        return;
      }
      cl.hello = true;
      cl.name = m.name;
      const found = m.token ? tokens.get(m.token) : undefined,
        seat = found?.room.seats[found.idx];
      if (found && seat && rooms.get(found.room.code) === found.room) {
        const old = seat.conn;
        seat.conn = cl;
        seat.gone = null;
        cl.seat = { room: found.room, idx: found.idx };
        cl.name = seat.name;
        if (old && old !== cl) {
          old.seat = null;
          old.c.close(1000);
        }
        send(cl, { t: 'welcome', v: BEASTS_PROTOCOL, hash: contentHash(), id: seat.token.slice(0, 8), token: '', serverTime: now() });
        pushRoom(found.room);
        const g = found.room.game;
        if (found.room.state !== 'lobby' && g) {
          g.reconnect(found.idx);
          send(cl, {
            t: 'sync',
            state: viewState(g.state, found.idx),
            names: found.idx === 0 ? g.names : [g.names[1], g.names[0]],
            deadline: g.deadline,
          });
        }
        return;
      }
      send(cl, { t: 'welcome', v: BEASTS_PROTOCOL, hash: contentHash(), id: newId(), token: '', serverTime: now() });
      return;
    }
    if (m.t === 'hello') {
      err(cl, 'bad_state', 'already connected');
      return;
    }
    switch (m.t) {
      case 'create': {
        if (cl.seat) {
          err(cl, 'bad_state', 'leave your table first');
          return;
        }
        if (rooms.size >= cfg.maxRooms) {
          err(cl, 'server_full', 'No free tables right now');
          return;
        }
        const code = newCode(rooms);
        const room = new Room(code, now());
        rooms.set(code, room);
        addSeat(room, 0, cl);
        pushRoom(room, 0);
        return;
      }
      case 'join': {
        if (cl.seat) {
          err(cl, 'bad_state', 'leave your table first');
          return;
        }
        if (guesses.blocked(cl.ip)) {
          err(cl, 'locked', 'Too many wrong codes. Wait a little and try again.');
          return;
        }
        const room = rooms.get(m.code);
        if (!room) {
          guesses.note(cl.ip);
          err(cl, 'no_room', 'No table with that code');
          return;
        }
        const free: 0 | 1 | null = room.state === 'playing' ? null : !room.seats[0] ? 0 : !room.seats[1] ? 1 : null;
        if (free === null) {
          err(cl, 'room_full', 'That table is full');
          return;
        }
        addSeat(room, free, cl);
        for (const s of room.seats) if (s) s.ready = false;
        pushRoom(room, free);
        return;
      }
      case 'leave':
        leave(cl);
        return;
    }
    const me = cl.seat;
    if (!me) {
      err(cl, 'bad_state', 'not at a table');
      return;
    }
    const { room, idx } = me,
      seat = room.seats[idx]!;
    room.touched = now();
    switch (m.t) {
      case 'team': {
        if (room.state === 'playing') {
          err(cl, 'bad_state', 'the duel is running');
          return;
        }
        const why = teamProblem(m.team);
        if (why) {
          err(cl, 'team', why);
          return;
        }
        seat.team = m.team.map(e => ({ species: e.species, moves: [...e.moves] }));
        seat.ready = false;
        pushRoom(room);
        return;
      }
      case 'ready': {
        if (room.state === 'playing') {
          err(cl, 'bad_state', 'the duel is running');
          return;
        }
        if (m.ready && !seat.team) {
          err(cl, 'team', 'Pick a team first');
          return;
        }
        seat.ready = m.ready;
        if (room.state === 'over' && m.ready) room.game = null;
        pushRoom(room);
        if (room.seats[0]?.ready && room.seats[1]?.ready && room.seats[0].conn && room.seats[1].conn) launch(room);
        return;
      }
      case 'cmd': {
        if (room.state !== 'playing' || !room.game) {
          err(cl, 'bad_state', 'No duel is running');
          return;
        }
        const why = room.game.submit(idx, m.turn, m.cmd);
        if (why) err(cl, 'reject', why);
        return;
      }
      case 'replace': {
        if (room.state !== 'playing' || !room.game) {
          err(cl, 'bad_state', 'No duel is running');
          return;
        }
        const why = room.game.replace(idx, m.idx);
        if (why) err(cl, 'reject', why);
        return;
      }
    }
  };
  const reap = setInterval(() => {
    const t = now();
    for (const room of [...rooms.values()])
      guard(
        'beasts room',
        () => {
          if (room.game && room.state === 'playing') {
            room.game.tick();
            if (room.game.end) {
              room.state = 'over';
              room.touched = t;
            }
          }
          for (const idx of [0, 1] as const) {
            const s = room.seats[idx];
            if (s && !s.conn && s.gone !== null && t - s.gone >= (o.clock?.token ?? CLOCK_DEFAULT.token) && room.state !== 'playing') {
              removeSeat(room, idx);
              for (const x of room.seats) if (x) x.ready = false;
              pushRoom(room);
            }
          }
          if (!room.seats[0] && !room.seats[1]) {
            rooms.delete(room.code);
            return;
          }
          if (room.state === 'over' && !room.seats.some(s => s?.conn) && t - room.touched > 30_000) {
            drop(room);
            return;
          }
          if ((room.state === 'lobby' && t - room.touched > cfg.lobbyIdle) || (room.state === 'over' && t - room.touched > cfg.overIdle))
            drop(room);
        },
        () => {
          for (const s of room.seats) if (s?.conn) err(s.conn, 'bad_state', ROOM_FAULT);
          drop(room);
        },
      );
    guesses.sweep();
  }, cfg.tick);
  reap.unref?.();
  const enabled = o.enabled !== false;
  return {
    http(req: IncomingMessage, res: ServerResponse): boolean {
      const u = new URL(req.url ?? '/', 'http://x');
      if (u.pathname !== `${BEASTS_PATH}/health`) return false;
      const headers = jsonHeaders(req, originOk);
      res.writeHead(200, headers);
      res.end(
        JSON.stringify({
          ok: enabled,
          game: 'fracture-beasts',
          enabled,
          protocol: BEASTS_PROTOCOL,
          hash: contentHash(),
          rooms: rooms.size,
          playing: [...rooms.values()].filter(r => r.state === 'playing').length,
          clock: { ...CLOCK_DEFAULT, ...o.clock },
          uptime: Math.floor((now() - started) / 1000),
        }),
      );
      return true;
    },
    attach(server: Server) {
      attachWs(server, enabled ? net.accept : c => refuse(c, 'server_full', 'Fracture Beasts duels are switched off on this server.'), {
        maxPayload: MAX_FRAME,
        accept: p => p === BEASTS_PATH,
        originOk,
      });
    },
    close() {
      clearInterval(reap);
      for (const room of [...rooms.values()]) drop(room);
    },
    /** the process is about to stop: everyone is told before their socket closes */
    shutdown(msg: string) {
      net.farewell(msg);
      this.close();
    },
    rooms,
    tokens,
    originOk,
  };
}
