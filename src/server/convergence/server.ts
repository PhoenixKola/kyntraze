/** Fracture Convergence online module. It claims only the `/convergence` path of the shared HTTP server (Rush keeps `/`, Legends keeps `/legends`) and
 * has its own protocol, rooms, tokens, caps and health. Plain ws:// is for localhost or a TLS-terminating reverse proxy; a public endpoint must be
 * wss://. Rooms live in memory only: a server restart ends every table. No accounts, no ranked ladder, no rewards. */
import { guard, ROOM_FAULT } from '../guard';
import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { RULES } from '../../convergence/core/match';
import { TOURNAMENT_VERSION, type ArenaKey } from '../../convergence/core/tournament';
import { AI_VERSION, type Difficulty } from '../../convergence/core/ai';
import {
  CLOCK_DEFAULT,
  CV_PATH,
  CV_PROTOCOL,
  MAX_FRAME,
  MAX_HUMANS,
  contentHash,
  parseClient,
  type ClientMsg,
  type ClockCfg,
  type RoomInfo,
  type ServerMsg,
  type Slot,
} from '../../convergence/net/protocol';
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
import { OnlineGame } from './game';

export interface ConvergenceOpts {
  /** exact browser origins allowed; empty means any browser origin, like the Rush endpoint on the same service; a list is exact and replaces that */ origins?: string[];
  enabled?: boolean;
  maxRooms?: number;
  maxConns?: number;
  maxPerIp?: number;
  clock?: Partial<ClockCfg>;
  now?: () => number;
  tickMs?: number;
  tokenTtlMs?: number;
  lobbyIdleMs?: number;
  overIdleMs?: number;
  lobbyGoneMs?: number;
  burst?: number;
  perSec?: number;
  guessFails?: number;
  guessWindowMs?: number;
  guessLockMs?: number;
  helloMs?: number;
  maxBuffered?: number;
  secret?: string /** read the client address from the last X-Forwarded-For entry (only behind your own proxy) */;
  trustProxy?: boolean;
}
interface Human {
  name: string;
  conn: Client | null;
  token: string;
  tokenAt: number;
  ready: boolean;
  gone: number | null;
}
class Room {
  humans: (Human | null)[] = Array(MAX_HUMANS).fill(null);
  host = 0;
  state: 'lobby' | 'playing' | 'over' = 'lobby';
  game: OnlineGame | null = null;
  touched: number;
  arena: ArenaKey = 'aether';
  difficulty: Difficulty = 'adept';
  constructor(
    readonly code: string,
    now: number,
  ) {
    this.touched = now;
  }
}
interface Client extends BaseClient {
  at: { room: Room; idx: number } | null;
}
const MIN_HUMANS = 2;

export function createConvergence(o: ConvergenceOpts = {}) {
  const now = o.now ?? Date.now,
    rooms = new Map<string, Room>(),
    tokens = new Map<string, { room: Room; idx: number }>(),
    started = now();
  const secret = o.secret ?? randomBytes(32).toString('hex'),
    enabled = o.enabled !== false;
  const cfg = {
    maxRooms: o.maxRooms ?? 40,
    maxConns: o.maxConns ?? 400,
    maxPerIp: o.maxPerIp ?? 10,
    tokenTtl: o.tokenTtlMs ?? CLOCK_DEFAULT.token,
    lobbyIdle: o.lobbyIdleMs ?? 15 * 60_000,
    overIdle: o.overIdleMs ?? 10 * 60_000,
    lobbyGone: o.lobbyGoneMs ?? 60_000,
    burst: o.burst ?? 60,
    perSec: o.perSec ?? 25,
    guessFails: o.guessFails ?? 6,
    guessWindow: o.guessWindowMs ?? 60_000,
    guessLock: o.guessLockMs ?? 120_000,
    hello: o.helloMs ?? 10_000,
    tick: o.tickMs ?? 500,
    maxBuffered: o.maxBuffered ?? 1_000_000,
  };
  const originOk = originRule(o.origins),
    guesses = createGuessLock({ fails: cfg.guessFails, windowMs: cfg.guessWindow, lockMs: cfg.guessLock, now });
  const net = createConnections<ClientMsg, Client>({
    ...cfg,
    trustProxy: o.trustProxy,
    now,
    parse: parseClient,
    extra: () => ({ at: null }),
    message: (cl, m) => handle(cl, m),
    closed: cl => {
      const me = cl.at;
      if (!me) return;
      const h = me.room.humans[me.idx];
      if (!h || h.conn !== cl) return;
      h.conn = null;
      h.gone = now();
      if (me.room.state === 'playing') me.room.game?.disconnect(me.idx);
      else if (me.idx === me.room.host) me.room.host = hostFor(me.room);
      pushRoom(me.room);
    },
  });
  const send = (cl: Client | null, m: ServerMsg) => {
    net.send(cl, m);
  };
  const err = (cl: Client, code: Extract<ServerMsg, { t: 'error' }>['code'], msg: string) => send(cl, { t: 'error', code, msg });
  const connected = (room: Room) => room.humans.map((h, i) => (h?.conn ? i : -1)).filter(i => i >= 0);
  const count = (room: Room) => room.humans.filter(Boolean).length;
  const canStart = (room: Room) => {
    if (room.state !== 'lobby') return false;
    const on = connected(room);
    return on.length >= MIN_HUMANS && on.every(i => i === room.host || room.humans[i]!.ready);
  };
  const info = (room: Room, you: number): RoomInfo => ({
    code: room.code,
    state: room.state,
    you,
    host: room.host,
    arena: room.arena,
    difficulty: room.difficulty,
    humans: count(room),
    canStart: you === room.host && canStart(room),
    slots: room.humans.map(
      (h, i): Slot =>
        h
          ? { kind: 'human', name: h.name, connected: !!h.conn, ready: i === room.host ? true : h.ready, host: i === room.host }
          : { kind: 'bot', name: 'AI Conductor', connected: true, ready: true, host: false },
    ),
  });
  const newToken = (room: Room, idx: number) => {
    const h = room.humans[idx]!;
    tokens.delete(h.token);
    h.token = newSeatToken();
    h.tokenAt = now();
    tokens.set(h.token, { room, idx });
  };
  const pushRoom = (room: Room, tokenFor?: number) => {
    room.touched = now();
    room.humans.forEach((h, i) => {
      if (h?.conn) send(h.conn, { t: 'room', room: info(room, i), ...(tokenFor === i ? { token: h.token } : {}) });
    });
  };
  const drop = (room: Room) => {
    for (const h of room.humans)
      if (h) {
        tokens.delete(h.token);
        if (h.conn) {
          h.conn.at = null;
          h.conn.c.close(1000);
        }
      }
    rooms.delete(room.code);
  };
  const hostFor = (room: Room) => {
    const on = connected(room);
    if (on.length) return on[0];
    const any = room.humans.findIndex(Boolean);
    return any < 0 ? 0 : any;
  };
  const addHuman = (room: Room, cl: Client): number => {
    const idx = room.humans.findIndex(h => !h);
    room.humans[idx] = { name: cl.name, conn: cl, token: '', tokenAt: now(), ready: false, gone: null };
    cl.at = { room, idx };
    newToken(room, idx);
    if (count(room) === 1) room.host = idx;
    return idx;
  };
  const removeHuman = (room: Room, idx: number) => {
    const h = room.humans[idx];
    if (!h) return;
    tokens.delete(h.token);
    room.humans[idx] = null;
    if (h.conn) h.conn.at = null;
    if (room.host === idx || !room.humans[room.host]) room.host = hostFor(room);
  };
  const toLobby = (room: Room) => {
    room.state = 'lobby';
    room.game = null;
    room.humans.forEach((h, i) => {
      if (h && !h.conn) removeHuman(room, i);
      else if (h) h.ready = false;
    });
    room.host = hostFor(room);
    pushRoom(room);
  };
  const launch = (room: Room) => {
    room.humans.forEach((h, i) => {
      if (h && !h.conn) removeHuman(room, i);
    });
    const humans = room.humans
      .map((h, i) => (h ? { slot: i, name: h.name } : null))
      .filter((x): x is { slot: number; name: string } => !!x);
    room.state = 'playing';
    room.humans.forEach(h => {
      if (h) h.ready = false;
    });
    room.game = new OnlineGame({
      humans,
      difficulty: room.difficulty,
      arena: room.arena,
      clock: o.clock,
      now,
      secret,
      send: (slot, m) => send(room.humans[slot]?.conn ?? null, m),
      onEnd: () => {
        room.state = 'over';
        room.touched = now();
      },
    });
    pushRoom(room);
    for (const h of humans) room.game.snapshot(h.slot, true);
  };
  const leave = (cl: Client) => {
    const me = cl.at;
    if (!me) return;
    const { room, idx } = me;
    if (room.state === 'playing' && room.game && !room.game.end) {
      room.game.leave(idx);
      removeHuman(room, idx);
      if (!count(room)) {
        rooms.delete(room.code);
        return;
      }
      pushRoom(room);
      return;
    }
    removeHuman(room, idx);
    if (!count(room)) {
      rooms.delete(room.code);
      return;
    }
    for (const h of room.humans) if (h && room.state === 'lobby') h.ready = false;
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
      if (m.v !== CV_PROTOCOL) {
        err(cl, 'version', `Update required: this server speaks Convergence protocol ${CV_PROTOCOL}`);
        cl.c.close(1002);
        return;
      }
      if (m.hash !== contentHash()) {
        err(
          cl,
          'content',
          `Different rules or content (server: rules ${RULES.version}, tournament ${TOURNAMENT_VERSION}, AI ${AI_VERSION}). Update the game to play here.`,
        );
        cl.c.close(1002);
        return;
      }
      cl.hello = true;
      cl.name = m.name;
      const found = m.token ? tokens.get(m.token) : undefined,
        h = found?.room.humans[found.idx];
      if (
        found &&
        h &&
        h.token === m.token &&
        rooms.get(found.room.code) === found.room &&
        (h.gone === null || now() - h.gone < cfg.tokenTtl)
      ) {
        const old = h.conn;
        h.conn = cl;
        h.gone = null;
        cl.at = { room: found.room, idx: found.idx };
        cl.name = h.name;
        if (old && old !== cl) {
          old.at = null;
          old.c.close(1000);
        }
        newToken(found.room, found.idx);
        send(cl, { t: 'welcome', v: CV_PROTOCOL, hash: contentHash(), id: h.token.slice(0, 8), serverTime: now() });
        if (found.room.state === 'lobby' || found.room.state === 'over')
          found.room.host = found.room.humans[found.room.host]?.conn ? found.room.host : hostFor(found.room);
        pushRoom(found.room, found.idx);
        if (found.room.state === 'playing') found.room.game?.connect(found.idx);
        return;
      }
      send(cl, { t: 'welcome', v: CV_PROTOCOL, hash: contentHash(), id: newId(), serverTime: now() });
      return;
    }
    if (m.t === 'hello') {
      err(cl, 'bad_state', 'already connected');
      return;
    }
    switch (m.t) {
      case 'create': {
        if (cl.at) {
          err(cl, 'bad_state', 'leave your table first');
          return;
        }
        if (rooms.size >= cfg.maxRooms) {
          err(cl, 'server_full', 'No free tables right now. Try again in a few minutes.');
          return;
        }
        const code = newCode(rooms);
        const room = new Room(code, now());
        room.arena = m.arena;
        room.difficulty = m.difficulty;
        rooms.set(code, room);
        const idx = addHuman(room, cl);
        pushRoom(room, idx);
        return;
      }
      case 'join': {
        if (cl.at) {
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
          err(cl, 'no_room', 'No table with that code.');
          return;
        }
        if (room.state !== 'lobby') {
          err(cl, 'started', 'That tournament has already started. Ask for the next one.');
          return;
        }
        if (count(room) >= MAX_HUMANS) {
          err(cl, 'room_full', 'That table is full.');
          return;
        }
        const idx = addHuman(room, cl);
        for (const h of room.humans) if (h) h.ready = false;
        pushRoom(room, idx);
        return;
      }
      case 'leave':
        leave(cl);
        return;
    }
    const me = cl.at;
    if (!me) {
      err(cl, 'bad_state', 'not at a table');
      return;
    }
    const { room, idx } = me,
      h = room.humans[idx]!;
    room.touched = now();
    switch (m.t) {
      case 'config': {
        if (idx !== room.host) {
          err(cl, 'not_host', 'Only the host can change the table.');
          return;
        }
        if (room.state !== 'lobby') {
          err(cl, 'started', 'The tournament has started.');
          return;
        }
        room.arena = m.arena;
        room.difficulty = m.difficulty;
        for (const x of room.humans) if (x) x.ready = false;
        pushRoom(room);
        return;
      }
      case 'ready': {
        if (room.state !== 'lobby') {
          err(cl, 'bad_state', 'The tournament is not in the lobby.');
          return;
        }
        h.ready = m.ready;
        pushRoom(room);
        return;
      }
      case 'start': {
        if (idx !== room.host) {
          err(cl, 'not_host', 'Only the host can start.');
          return;
        }
        if (room.state !== 'lobby') {
          err(cl, 'started', 'Already started.');
          return;
        }
        if (!canStart(room)) {
          err(
            cl,
            'few',
            connected(room).length < MIN_HUMANS
              ? 'At least two connected players are needed. AI conductors fill the rest.'
              : 'Everyone must be ready first.',
          );
          return;
        }
        launch(room);
        return;
      }
      case 'rematch': {
        if (room.state !== 'over') {
          err(cl, 'bad_state', 'The tournament is not over.');
          return;
        }
        toLobby(room);
        return;
      }
      case 'resync': {
        if (room.state !== 'playing' && room.state !== 'over') {
          err(cl, 'bad_state', 'No tournament is running.');
          return;
        }
        room.game?.resync(idx);
        return;
      }
      case 'intent': {
        if (room.state !== 'playing' || !room.game) {
          send(cl, { t: 'reject', rid: m.rid, code: 'phase', msg: 'No tournament is running.', rev: room.game?.revision ?? 0 });
          return;
        }
        room.game.submit(idx, m.rid, m.rev, m.body);
        return;
      }
    }
  };

  const reap = setInterval(() => {
    const t = now();
    for (const room of [...rooms.values()])
      guard(
        'convergence room',
        () => {
          if (room.game && room.state === 'playing') {
            room.game.tick();
            if (room.game.end) {
              room.state = 'over';
              room.touched = t;
            }
          }
          room.humans.forEach((h, i) => {
            if (
              h &&
              !h.conn &&
              h.gone !== null &&
              room.state !== 'playing' &&
              t - h.gone >= (room.state === 'lobby' ? cfg.lobbyGone : cfg.tokenTtl)
            ) {
              removeHuman(room, i);
              for (const x of room.humans) if (x && room.state === 'lobby') x.ready = false;
              pushRoom(room);
            } else if (h && !h.conn && h.gone !== null && room.state === 'playing' && t - h.gone >= cfg.tokenTtl) {
              tokens.delete(h.token);
            }
          });
          if (!count(room) && room.state !== 'playing') {
            rooms.delete(room.code);
            return;
          }
          if (room.state === 'over' && !connected(room).length && t - room.touched > 30_000) {
            drop(room);
            return;
          }
          if ((room.state === 'lobby' && t - room.touched > cfg.lobbyIdle) || (room.state === 'over' && t - room.touched > cfg.overIdle))
            drop(room);
        },
        () => {
          for (const h of room.humans) if (h?.conn) err(h.conn, 'bad_state', ROOM_FAULT);
          drop(room);
        },
      );
    guesses.sweep();
  }, cfg.tick);
  reap.unref?.();

  const digest = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 8);
  return {
    /** answers GET /convergence/health with aggregate counts and versions only (no codes, names or room details); returns false for every other request */
    http(req: IncomingMessage, res: ServerResponse): boolean {
      const u = new URL(req.url ?? '/', 'http://x');
      if (u.pathname !== `${CV_PATH}/health`) return false;
      const headers = jsonHeaders(req, originOk);
      const all = [...rooms.values()];
      res.writeHead(200, headers);
      res.end(
        JSON.stringify({
          ok: true,
          enabled,
          game: 'fracture-convergence',
          protocol: CV_PROTOCOL,
          rules: RULES.version,
          tournament: TOURNAMENT_VERSION,
          ai: AI_VERSION,
          hash: contentHash(),
          rooms: rooms.size,
          lobbies: all.filter(r => r.state === 'lobby').length,
          playing: all.filter(r => r.state === 'playing').length,
          connections: net.conns.size,
          caps: { rooms: cfg.maxRooms, connections: cfg.maxConns, perIp: cfg.maxPerIp },
          clock: { ...CLOCK_DEFAULT, ...o.clock },
          uptime: Math.floor((now() - started) / 1000),
          build: digest(contentHash()),
        }),
      );
      return true;
    },
    attach(server: Server) {
      attachWs(server, enabled ? net.accept : c => refuse(c, 'disabled', 'Online Convergence is switched off on this server.'), {
        maxPayload: MAX_FRAME,
        accept: p => p === CV_PATH,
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
    conns: net.conns,
    originOk,
  };
}
