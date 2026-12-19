/** KYNTRAZE co-op game server. Run: `node dist/server.mjs` (see docs/b22/SERVER.md). Env: PORT (2567), KYNT_DATA (results file), KYNT_ORIGINS (comma list of allowed browser origins), KYNT_MAX_ROOMS (100). Plain ws:// is for localhost and for a TLS-terminating reverse proxy; the public endpoint must be wss://. */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { faults, guard } from './guard';
import { randomBytes } from 'node:crypto';
import { attachWs, type WsConn } from './ws';
import { Room, newCode, ROOM_TIMING, type Player } from './room';
import { roomPlan } from '../net/roomRules';
import { Store } from './store';
import { PROTOCOL_VERSION, parseClient, type ResumeRefusal, type ServerMsg } from '../net/protocol';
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
  /** `convergence: false` keeps the path but answers every connection with a plain "switched off" error */ convergence?: ConvergenceOpts | false;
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
  const store = new Store(o.dataFile ?? null), rooms = new Map<string, Room>(), maxRooms = o.maxRooms ?? 100, started = Date.now();
  const tokens = new Map<string, { room: Room; player: Player }>();
  const timing = { graceS: o.runGraceS ?? ROOM_TIMING.graceS, lobbyGraceMs: o.lobbyGraceMs ?? ROOM_TIMING.lobbyGraceMs, endedKeepMs: o.endedKeepMs ?? ROOM_TIMING.endedKeepMs };
  /** why a token stopped working, so a resume gets a precise refusal; bounded (oldest dropped) and never holds a seat */
  const revoked = new Map<string, ResumeRefusal>(); const revoke = (t: string, why: ResumeRefusal) => { tokens.delete(t); revoked.delete(t); revoked.set(t, why); if (revoked.size > 4000) revoked.delete(revoked.keys().next().value as string); };
  const cfg = { maxConns: o.maxConns ?? 400, maxPerIp: o.maxPerIp ?? 10, hello: o.helloMs ?? 10_000, guessFails: o.guessFails ?? 6, guessWindow: o.guessWindowMs ?? 60_000, guessLock: o.guessLockMs ?? 120_000, lobbyIdle: o.lobbyIdleMs ?? 900_000, reap: o.reapMs ?? 30_000, silence: o.silenceMs ?? 20_000 };
  const perIp = new Map<string, number>(), guesses = new Map<string, { fails: number[]; lockedUntil: number }>(); let conns = 0;
  // idempotent: leave, finish and the reaper may all drop the same room, and its code may already belong to a newer room
  const drop = (r: Room) => { if (rooms.get(r.code) === r) rooms.delete(r.code); for (const [k, v] of tokens) if (v.room === r) revoke(k, 'ended'); r.destroy(); };
  const seatGone = (p: Player, why: 'expired' | 'left') => revoke(p.token, why);
  const live = (t: { room: Room; player: Player }) => rooms.get(t.room.code) === t.room && t.room.seatHeld(t.player);
  const guessBlocked = (ip: string) => (guesses.get(ip)?.lockedUntil ?? 0) > Date.now();
  const noteGuess = (ip: string) => { const t = Date.now(), g = guesses.get(ip) ?? { fails: [], lockedUntil: 0 }; g.fails = g.fails.filter(x => t - x < cfg.guessWindow); g.fails.push(t); if (g.fails.length >= cfg.guessFails) { g.lockedUntil = t + cfg.guessLock; g.fails = []; } guesses.set(ip, g); };
  const lg = o.legends === false ? null : createLegends({ origins: o.origins, ...o.legends });
  const cv = createConvergence({ origins: o.origins, ...(o.convergence || {}), enabled: o.convergence !== false });
  const ar = createArena({ origins: o.origins, ...(o.arena || {}), enabled: o.arena !== false });
  const bs = createBeasts({ origins: o.origins, ...(o.beasts || {}), enabled: o.beasts !== false });
  const http = createServer((req, res) => { if (!URL.canParse(req.url ?? '/', 'http://x')) { res.writeHead(400); res.end(); return; } guard('request', () => answer(req, res), () => { if (!res.headersSent) res.writeHead(500); res.end(); }); });
  const answer = (req: IncomingMessage, res: ServerResponse) => {
    if (lg?.http(req, res) || cv.http(req, res) || bs.http(req, res) || ar.http(req, res)) return;
    const u = new URL(req.url ?? '/', 'http://x'); const cors = { 'Access-Control-Allow-Origin': o.origins?.length ? o.origins[0] : '*', 'Cache-Control': 'no-store' };
    if (u.pathname === '/health') { res.writeHead(200, { 'Content-Type': 'application/json', ...cors }); res.end(JSON.stringify({ ok: true, v: PROTOCOL_VERSION, rooms: rooms.size, uptime: Math.floor((Date.now() - started) / 1000), results: store.size(), faults: faults.count })); return; }
    if (u.pathname === '/leaderboard') {
      const mode = u.searchParams.get('mode') ?? 'classic',
        party = u.searchParams.get('party') === '1' ? 1 : 2;
      const rows = store.list(mode.slice(0, 24), party, Number(u.searchParams.get('limit')) || 20, Number(u.searchParams.get('offset')) || 0);
      res.writeHead(200, { 'Content-Type': 'application/json', ...cors });
      res.end(
        JSON.stringify({
          verified: true,
          rules: 1,
          rows: rows.map(r => ({ names: r.names, heroes: r.heroes, won: r.won, seconds: r.seconds, kills: r.kills, score: r.score, at: r.at })),
        }),
      );
      return;
    }
    res.writeHead(404); res.end();
  };
  const send = (c: WsConn, m: ServerMsg) => c.send(JSON.stringify(m));
  attachWs(http, (c, req) => {
    const ip = (o.trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').pop()?.trim() : '') || c.remote || 'unknown';
    if (conns >= cfg.maxConns || (perIp.get(ip) ?? 0) >= cfg.maxPerIp) { send(c, { t: 'error', code: 'server_full', msg: 'Too many connections' }); c.close(1013); return; }
    conns++; perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    let name = '', unlock = false, me: { room: Room; player: Player } | null = null, hello = false, bucket = 200, last = Date.now(), strikes = 0;
    let heardAt = Date.now(); const silence = setInterval(() => { if (Date.now() - heardAt > cfg.silence) c.close(1001); }, Math.min(5000, cfg.silence / 2)); silence.unref?.();
    const helloTimer = setTimeout(() => { if (!hello) { send(c, { t: 'error', code: 'bad_state', msg: 'no hello' }); c.close(1008); } }, cfg.hello); helloTimer.unref?.();
    c.onMessage = text => {
      heardAt = Date.now();
      const now = Date.now(); bucket = Math.min(200, bucket + ((now - last) / 1000) * 140); last = now; if (--bucket < 0) { if (++strikes > 3) { send(c, { t: 'error', code: 'rate_limit', msg: 'slow down' }); c.close(1008); } return; }
      const m = parseClient(text); if (!m) { if (++strikes > 20) c.close(1003); send(c, { t: 'error', code: 'bad_message', msg: 'malformed message' }); return; }
      // a socket that was replaced by a reconnect, or whose player left or was removed, has no authority over the room any more
      if (me && (me.player.conn !== c || !live(me))) me = null;
      if (me) me.room.idle = 0;
      if (m.t === 'ping') { send(c, { t: 'pong', n: m.n }); return; }
      if (!hello) {
        if (m.t !== 'hello') return; if (m.v !== PROTOCOL_VERSION) { send(c, { t: 'error', code: 'version', msg: `Update required: server protocol ${PROTOCOL_VERSION}` }); c.close(1002); return; }
        name = m.name; hello = true; unlock = !!m.unlock;
        if (m.token) {   // a resume: either the exact held seat comes back, or an explicit refusal (never a fresh welcome that looks like success)
          const t = tokens.get(m.token);
          if (t && t.player.token === m.token && live(t)) { me = t; t.room.rebind(t.player, c); send(c, { t: 'welcome', v: PROTOCOL_VERSION, id: t.player.id, token: t.player.token, serverTime: Date.now(), resumed: true, ack: t.player.lastSeq }); t.room.afterResume(t.player); return; }
          const why: ResumeRefusal = t ? (t.room.state === 'lobby' ? 'expired' : t.room.state === 'ended' ? 'ended' : 'expired') : revoked.get(m.token) ?? 'unknown'; if (t) revoke(m.token, why);
          send(c, { t: 'error', code: 'resume_refused', reason: why, msg: why === 'left' ? 'You left that room.' : why === 'expired' ? 'Your seat was not held any longer.' : why === 'ended' ? 'That run has ended.' : 'The server does not know that session (it may have restarted).' }); return;
        }
        send(c, { t: 'welcome', v: PROTOCOL_VERSION, id: randomBytes(8).toString('hex'), token: '', serverTime: Date.now() }); return;
      }
      if (m.t === 'create') {
        if (me || rooms.size >= maxRooms) { send(c, { t: 'error', code: me ? 'bad_state' : 'room_full', msg: 'cannot create' }); return; }
        const opts = { mode: m.mode, arena: m.arena, lf: !!m.lf, ma: !!m.ma, ba: !!m.ba, ...(m.rival ? { rival: m.rival } : {}), ...(m.tier ? { tier: m.tier } : {}) };
        if (!roomPlan(opts)) { send(c, { t: 'error', code: 'bad_options', msg: 'Those room options are not a legal combination.' }); return; }   // the server builds the plan; a client never supplies one
        let code = newCode(); while (rooms.has(code)) code = newCode();
        const room = new Room(code, opts, store, drop, timing, seatGone);
        rooms.set(code, room); const p = room.add(name, m.hero, c, unlock, m.bond)!; me = { room, player: p }; tokens.set(p.token, me); send(c, { t: 'welcome', v: PROTOCOL_VERSION, id: p.id, token: p.token, serverTime: Date.now() }); return;
      }
      if (m.t === 'join') {
        if (guessBlocked(ip)) { send(c, { t: 'error', code: 'locked', msg: 'Too many wrong codes. Wait a little and try again.' }); return; }
        const room = rooms.get(m.code); if (!room) { noteGuess(ip); send(c, { t: 'error', code: 'no_room', msg: 'no such room' }); return; } if (me) { send(c, { t: 'error', code: 'bad_state', msg: 'already in a room' }); return; }
        const p = room.add(name, m.hero, c, unlock, m.bond); if (!p) { send(c, { t: 'error', code: 'room_full', msg: 'room is full or already started' }); return; } me = { room, player: p }; tokens.set(p.token, me); send(c, { t: 'welcome', v: PROTOCOL_VERSION, id: p.id, token: p.token, serverTime: Date.now() }); return;
      }
      if (m.t === 'leave') { if (me) { revoke(me.player.token, 'left'); me.room.leave(me.player); me = null; } return; }
      if (me) me.room.handle(me.player, m); else send(c, { t: 'error', code: 'bad_state', msg: 'not in a room' });
    };
    c.onClose = () => { clearTimeout(helloTimer); clearInterval(silence); conns--; const n = (perIp.get(ip) ?? 1) - 1; if (n <= 0) perIp.delete(ip); else perIp.set(ip, n); if (me && me.player.conn === c) { const { room, player } = me; room.detach(player); if (!room.players.includes(player)) revoke(player.token, 'expired'); } me = null; };
  }, { origins: o.origins, maxPayload: 4096, accept: p => p !== LEGENDS_PATH && p !== CV_PATH && p !== BEASTS_PATH && p !== ARENA_PATH });
  lg?.attach(http); cv.attach(http); bs.attach(http); ar.attach(http);
  // a lobby nobody has spoken in for lobbyIdleMs is closed: its sockets, tokens and code all go (running and ended rooms end themselves)
  const reap = setInterval(() => {
    for (const r of [...rooms.values()]) if (r.state === 'lobby') guard('lobby', () => { r.idle += cfg.reap; if (r.idle > cfg.lobbyIdle) { for (const p of r.players) p.conn?.close(1000); drop(r); } }, () => drop(r));
    const t = Date.now(); for (const [k, g] of guesses) if (g.lockedUntil < t && !g.fails.some(x => t - x < cfg.guessWindow)) guesses.delete(k);
  }, cfg.reap); reap.unref?.();
  return new Promise<{
    port: number;
    close: () => void;
    rooms: Map<string, Room>;
    tokens: Map<string, { room: Room; player: Player }>;
    store: Store;
    legends: ReturnType<typeof createLegends> | null;
    convergence: ReturnType<typeof createConvergence>;
    beasts: ReturnType<typeof createBeasts>;
    arena: ReturnType<typeof createArena>;
  }>(resolve =>
    http.listen(o.port ?? 2567, () => {
      const addr = http.address();
      resolve({
        port: typeof addr === 'object' && addr ? addr.port : 0,
        legends: lg,
        convergence: cv,
        beasts: bs,
        arena: ar,
        close: () => {
          clearInterval(reap);
          lg?.close();
          cv.close();
          bs.close();
          ar.close();
          for (const r of rooms.values()) r.destroy();
          http.close();
          http.closeAllConnections?.();
        },
        rooms,
        tokens,
        store,
      });
    }),
  );
}
