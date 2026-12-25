/** KYNTRAZE co-op game server. Run: `node dist/server.mjs` (see docs/b22/SERVER.md). Env: PORT (2567), KYNT_DATA (results file), KYNT_ORIGINS (comma list of allowed browser origins), KYNT_MAX_ROOMS (100). Plain ws:// is for localhost and for a TLS-terminating reverse proxy; the public endpoint must be wss://. */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { fault, faults, guard } from './guard';
import { randomBytes } from 'node:crypto';
import { attachWs } from './ws';
import { createConnections, createGuessLock, jsonHeaders, newCode, originRule, type Client as BaseClient } from './lobby';
import { Room, ROOM_TIMING, type Player } from './room';
import { LOCAL_SERVER_PORT } from '../net/config';
import { roomPlan } from '../net/roomRules';
import { Store } from './store';
import { PROTOCOL_VERSION, parseClient, type ClientMsg, type ResumeRefusal, type ServerMsg } from '../net/protocol';
import { LEGENDS_PATH } from '../legends/net/protocol';
import { createLegends, type LegendsOpts } from './legends/server';
import { CV_PATH } from '../convergence/net/protocol';
import { BEASTS_PATH } from '../beasts/net/protocol';
import { createBeasts, type BeastsOpts } from './beasts/server';
import { createConvergence, type ConvergenceOpts } from './convergence/server';
import { ARENA_PATH } from '../arena/net/protocol';
import { createArena, type ArenaOpts } from './arena/server';

/** `legends: false` turns the Fracture Legends friend-duel module (path /legends) off. */
export interface ServerOpts {
  port?: number;
  dataFile?: string | null;
  origins?: string[];
  maxRooms?: number;
  legends?: LegendsOpts | false;
  /** `convergence: false` keeps the path but answers every connection with a plain "switched off" error */ convergence?:
    | ConvergenceOpts
    | false;
  /** `beasts: false` answers the /beasts path with a plain "switched off" error */ beasts?: BeastsOpts | false;
  /** `arena: false` answers the /arena path with a plain "switched off" error */ arena?: ArenaOpts | false;
  /** Rush endpoint limits, matching the other modes */ maxConns?: number;
  maxPerIp?: number;
  helloMs?: number;
  guessFails?: number;
  guessWindowMs?: number;
  guessLockMs?: number;
  lobbyIdleMs?: number;
  /** P02: a socket that sends nothing (not even the client's 3 s ping) for this long is a dead peer and is closed */ silenceMs?: number;
  reapMs?: number;
  /** P02 seat reservations: simulation seconds in a run, wall ms in the lobby, wall ms a finished room keeps its result (tests shorten them) */ runGraceS?: number;
  lobbyGraceMs?: number;
  endedKeepMs?: number;
  /** read the client address from the last X-Forwarded-For entry (only behind a trusted proxy) */ trustProxy?: boolean;
}
export function startServer(o: ServerOpts = {}) {
  const store = new Store(o.dataFile ?? null),
    rooms = new Map<string, Room>(),
    maxRooms = o.maxRooms ?? 100,
    started = Date.now();
  const tokens = new Map<string, { room: Room; player: Player }>();
  const timing = {
    graceS: o.runGraceS ?? ROOM_TIMING.graceS,
    lobbyGraceMs: o.lobbyGraceMs ?? ROOM_TIMING.lobbyGraceMs,
    endedKeepMs: o.endedKeepMs ?? ROOM_TIMING.endedKeepMs,
  };
  /** why a token stopped working, so a resume gets a precise refusal; bounded (oldest dropped) and never holds a seat */
  const revoked = new Map<string, ResumeRefusal>();
  const revoke = (t: string, why: ResumeRefusal) => {
    tokens.delete(t);
    revoked.delete(t);
    revoked.set(t, why);
    if (revoked.size > 4000) revoked.delete(revoked.keys().next().value as string);
  };
  const cfg = {
    maxConns: o.maxConns ?? 400,
    maxPerIp: o.maxPerIp ?? 10,
    hello: o.helloMs ?? 10_000,
    guessFails: o.guessFails ?? 6,
    guessWindow: o.guessWindowMs ?? 60_000,
    guessLock: o.guessLockMs ?? 120_000,
    lobbyIdle: o.lobbyIdleMs ?? 900_000,
    reap: o.reapMs ?? 30_000,
    silence: o.silenceMs ?? 20_000,
  };
  const guesses = createGuessLock({ fails: cfg.guessFails, windowMs: cfg.guessWindow, lockMs: cfg.guessLock, now: Date.now }),
    originOk = o.origins?.some(Boolean) ? originRule(o.origins) : () => true;
  // idempotent: leave, finish and the reaper may all drop the same room, and its code may already belong to a newer room
  const drop = (r: Room) => {
    if (rooms.get(r.code) === r) rooms.delete(r.code);
    for (const [k, v] of tokens) if (v.room === r) revoke(k, 'ended');
    r.destroy();
  };
  const seatGone = (p: Player, why: 'expired' | 'left') => revoke(p.token, why);
  const live = (t: { room: Room; player: Player }) => rooms.get(t.room.code) === t.room && t.room.seatHeld(t.player);
  const lg = o.legends === false ? null : createLegends({ origins: o.origins, ...o.legends });
  const cv = createConvergence({ origins: o.origins, ...(o.convergence || {}), enabled: o.convergence !== false });
  const ar = createArena({ origins: o.origins, ...(o.arena || {}), enabled: o.arena !== false });
  const bs = createBeasts({ origins: o.origins, ...(o.beasts || {}), enabled: o.beasts !== false });
  const http = createServer((req, res) => {
    if (!URL.canParse(req.url ?? '/', 'http://x')) {
      res.writeHead(400);
      res.end();
      return;
    }
    guard(
      'request',
      () => answer(req, res),
      () => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      },
    );
  });
  const answer = (req: IncomingMessage, res: ServerResponse) => {
    if (lg?.http(req, res) || cv.http(req, res) || bs.http(req, res) || ar.http(req, res)) return;
    const u = new URL(req.url ?? '/', 'http://x');
    const headers = jsonHeaders(req, originOk);
    if (u.pathname === '/health') {
      res.writeHead(200, headers);
      res.end(
        JSON.stringify({
          ok: true,
          v: PROTOCOL_VERSION,
          rooms: rooms.size,
          uptime: Math.floor((Date.now() - started) / 1000),
          results: store.size(),
          faults: faults.count,
        }),
      );
      return;
    }
    if (u.pathname === '/leaderboard') {
      const mode = u.searchParams.get('mode') ?? 'classic',
        party = u.searchParams.get('party') === '1' ? 1 : 2;
      const rows = store.list(
        mode.slice(0, 24),
        party,
        Number(u.searchParams.get('limit')) || 20,
        Number(u.searchParams.get('offset')) || 0,
      );
      res.writeHead(200, headers);
      res.end(
        JSON.stringify({
          verified: true,
          rules: 1,
          rows: rows.map(r => ({
            names: r.names,
            heroes: r.heroes,
            won: r.won,
            seconds: r.seconds,
            kills: r.kills,
            score: r.score,
            at: r.at,
          })),
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  };
  interface Client extends BaseClient {
    unlock: boolean;
    me: { room: Room; player: Player } | null;
  }
  const net = createConnections<ClientMsg, Client>({
    ...cfg,
    burst: 200,
    perSec: 140,
    malformed: 20,
    trustProxy: o.trustProxy,
    now: Date.now,
    parse: parseClient,
    extra: () => ({ unlock: false, me: null }),
    message: (cl, m) => handle(cl, m),
    closed: cl => {
      const me = cl.me;
      cl.me = null;
      if (!me || me.player.conn !== cl.c) return;
      me.room.detach(me.player);
      if (!me.room.players.includes(me.player)) revoke(me.player.token, 'expired');
    },
  });
  const send = (cl: Client, m: ServerMsg) => {
    net.send(cl, m);
  };
  const handle = (cl: Client, m: ClientMsg) => {
    // a socket that was replaced by a reconnect, or whose player left or was removed, has no authority over the room any more
    if (cl.me && (cl.me.player.conn !== cl.c || !live(cl.me))) cl.me = null;
    if (cl.me) cl.me.room.idle = 0;
    if (m.t === 'ping') {
      send(cl, { t: 'pong', n: m.n });
      return;
    }
    if (!cl.hello) {
      if (m.t !== 'hello') return;
      if (m.v !== PROTOCOL_VERSION) {
        send(cl, { t: 'error', code: 'version', msg: `Update required: server protocol ${PROTOCOL_VERSION}` });
        cl.c.close(1002);
        return;
      }
      cl.name = m.name;
      cl.hello = true;
      cl.unlock = !!m.unlock;
      if (m.token) {
        // a resume: either the exact held seat comes back, or an explicit refusal (never a fresh welcome that looks like success)
        const t = tokens.get(m.token);
        if (t && t.player.token === m.token && live(t)) {
          cl.me = t;
          t.room.rebind(t.player, cl.c);
          send(cl, {
            t: 'welcome',
            v: PROTOCOL_VERSION,
            id: t.player.id,
            token: t.player.token,
            serverTime: Date.now(),
            resumed: true,
            ack: t.player.lastSeq,
          });
          t.room.afterResume(t.player);
          return;
        }
        const why: ResumeRefusal = t
          ? t.room.state === 'lobby'
            ? 'expired'
            : t.room.state === 'ended'
              ? 'ended'
              : 'expired'
          : (revoked.get(m.token) ?? 'unknown');
        if (t) revoke(m.token, why);
        send(cl, {
          t: 'error',
          code: 'resume_refused',
          reason: why,
          msg:
            why === 'left'
              ? 'You left that room.'
              : why === 'expired'
                ? 'Your seat was not held any longer.'
                : why === 'ended'
                  ? 'That run has ended.'
                  : 'The server does not know that session (it may have restarted).',
        });
        return;
      }
      send(cl, { t: 'welcome', v: PROTOCOL_VERSION, id: randomBytes(8).toString('hex'), token: '', serverTime: Date.now() });
      return;
    }
    const seated = (room: Room, player: Player) => {
      cl.me = { room, player };
      tokens.set(player.token, cl.me);
      send(cl, { t: 'welcome', v: PROTOCOL_VERSION, id: player.id, token: player.token, serverTime: Date.now() });
    };
    if (m.t === 'create') {
      if (cl.me || rooms.size >= maxRooms) {
        send(cl, { t: 'error', code: cl.me ? 'bad_state' : 'room_full', msg: 'cannot create' });
        return;
      }
      const opts = {
        mode: m.mode,
        arena: m.arena,
        lf: !!m.lf,
        ma: !!m.ma,
        ba: !!m.ba,
        ...(m.rival ? { rival: m.rival } : {}),
        ...(m.tier ? { tier: m.tier } : {}),
      };
      if (!roomPlan(opts)) {
        send(cl, { t: 'error', code: 'bad_options', msg: 'Those room options are not a legal combination.' });
        return;
      } // the server builds the plan; a client never supplies one
      const code = newCode(rooms, 5),
        room = new Room(code, opts, store, drop, timing, seatGone);
      rooms.set(code, room);
      seated(room, room.add(cl.name, m.hero, cl.c, cl.unlock, m.bond)!);
      return;
    }
    if (m.t === 'join') {
      if (guesses.blocked(cl.ip)) {
        send(cl, { t: 'error', code: 'locked', msg: 'Too many wrong codes. Wait a little and try again.' });
        return;
      }
      const room = rooms.get(m.code);
      if (!room) {
        guesses.note(cl.ip);
        send(cl, { t: 'error', code: 'no_room', msg: 'no such room' });
        return;
      }
      if (cl.me) {
        send(cl, { t: 'error', code: 'bad_state', msg: 'already in a room' });
        return;
      }
      const p = room.add(cl.name, m.hero, cl.c, cl.unlock, m.bond);
      if (!p) {
        send(cl, { t: 'error', code: 'room_full', msg: 'room is full or already started' });
        return;
      }
      seated(room, p);
      return;
    }
    if (m.t === 'leave') {
      if (cl.me) {
        revoke(cl.me.player.token, 'left');
        cl.me.room.leave(cl.me.player);
        cl.me = null;
      }
      return;
    }
    if (cl.me) cl.me.room.handle(cl.me.player, m);
    else send(cl, { t: 'error', code: 'bad_state', msg: 'not in a room' });
  };
  attachWs(http, net.accept, {
    originOk,
    maxPayload: 4096,
    accept: p => p !== LEGENDS_PATH && p !== CV_PATH && p !== BEASTS_PATH && p !== ARENA_PATH,
  });
  lg?.attach(http);
  cv.attach(http);
  bs.attach(http);
  ar.attach(http);
  // a lobby nobody has spoken in for lobbyIdleMs is closed: its sockets, tokens and code all go (running and ended rooms end themselves)
  const reap = setInterval(() => {
    for (const r of [...rooms.values()])
      if (r.state === 'lobby')
        guard(
          'lobby',
          () => {
            r.idle += cfg.reap;
            if (r.idle > cfg.lobbyIdle) {
              for (const p of r.players) p.conn?.close(1000);
              drop(r);
            }
          },
          () => drop(r),
        );
    guesses.sweep();
  }, cfg.reap);
  reap.unref?.();
  return new Promise<{
    port: number;
    close: () => void;
    /** Tells every player in every game that the server is going away, then closes. */ shutdown: (msg: string) => void;
    rooms: Map<string, Room>;
    tokens: Map<string, { room: Room; player: Player }>;
    store: Store;
    legends: ReturnType<typeof createLegends> | null;
    convergence: ReturnType<typeof createConvergence>;
    beasts: ReturnType<typeof createBeasts>;
    arena: ReturnType<typeof createArena>;
  }>((resolve, reject) => {
    http.once('error', reject);
    http.listen(o.port ?? LOCAL_SERVER_PORT, () => {
      http.off('error', reject);
      http.on('error', e => fault('http server', e));
      const addr = http.address();
      const close = () => {
        clearInterval(reap);
        lg?.close();
        cv.close();
        bs.close();
        ar.close();
        for (const r of rooms.values()) r.destroy();
        http.close();
        http.closeAllConnections?.();
      };
      resolve({
        port: typeof addr === 'object' && addr ? addr.port : 0,
        legends: lg,
        convergence: cv,
        beasts: bs,
        arena: ar,
        close,
        shutdown: msg => {
          for (const g of [lg, cv, bs, ar]) g?.shutdown(msg);
          net.farewell(msg);
          close();
        },
        rooms,
        tokens,
        store,
      });
    });
  });
}
