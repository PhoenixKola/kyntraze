/** Fracture Legends friend-duel server module. It claims only the `/legends` path of the shared HTTP server (Rush keeps every other path), with its own protocol version, rooms, tokens, limits and health. Plain ws:// is for localhost or a TLS-terminating reverse proxy; a public endpoint must be wss://. No accounts, no ranked ladder, no rewards. */
import { guard, ROOM_FAULT } from '../guard';
import { randomBytes, randomInt } from 'node:crypto';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { CARD, CONTENT_VERSION } from '../../legends/content/cards';
import { deckProblem } from '../../legends/content/decks';
import { RULES, type Side } from '../../legends/core/types';
import { CLOCK_DEFAULT, LEGENDS_PATH, LEGENDS_PROTOCOL, MAX_FRAME, contentHash, parseClient, type ClientMsg, type RoomInfo, type RoomPlayer, type ServerMsg } from '../../legends/net/protocol';
import { attachWs, type WsConn } from '../ws';
import { LegendsGame, type GameOpts } from './game';

export interface LegendsOpts {
  /** exact browser origins allowed; empty means any browser origin, like the Rush endpoint on the same service; a list is exact and replaces that */ origins?: string[]; maxRooms?: number; maxConns?: number; maxPerIp?: number; clock?: GameOpts['clock']; now?: () => number; tickMs?: number;
  tokenTtlMs?: number; lobbyIdleMs?: number; overIdleMs?: number; burst?: number; perSec?: number; guessFails?: number; guessWindowMs?: number; guessLockMs?: number; helloMs?: number; /** read the client address from the last X-Forwarded-For entry (only behind your own proxy) */ trustProxy?: boolean;
}
interface Seat { name: string; conn: Client | null; token: string; ready: boolean; deck: string[] | null; heroes: string[]; gone: number | null }
class Room {
  seats: [Seat | null, Seat | null] = [null, null]; state: 'lobby' | 'playing' | 'over' = 'lobby'; game: LegendsGame | null = null; touched: number;
  constructor(readonly code: string, now: number) { this.touched = now; }
}
interface Client { c: WsConn; ip: string; hello: boolean; name: string; bucket: number; last: number; strikes: number; seat: { room: Room; idx: Side } | null; open: boolean }
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

export function createLegends(o: LegendsOpts = {}) {
  const now = o.now ?? Date.now, rooms = new Map<string, Room>(), tokens = new Map<string, { room: Room; idx: Side }>(), conns = new Set<Client>(), perIp = new Map<string, number>(), guesses = new Map<string, { fails: number[]; lockedUntil: number }>(), started = now();
  const cfg = {
    maxRooms: o.maxRooms ?? 50,
    maxConns: o.maxConns ?? 400,
    maxPerIp: o.maxPerIp ?? 10,
    tokenTtl: o.tokenTtlMs ?? 15 * 60_000,
    lobbyIdle: o.lobbyIdleMs ?? 15 * 60_000,
    overIdle: o.overIdleMs ?? 10 * 60_000,
    burst: o.burst ?? 40,
    perSec: o.perSec ?? 20,
    guessFails: o.guessFails ?? 6,
    guessWindow: o.guessWindowMs ?? 60_000,
    guessLock: o.guessLockMs ?? 120_000,
    hello: o.helloMs ?? 10_000,
    tick: o.tickMs ?? 1000,
  };
  const explicit = (o.origins ?? []).filter(Boolean);
  const originOk = (origin: string | undefined) => origin === undefined || origin === 'app://kyntraze' || (explicit.length ? explicit.includes(origin) : origin !== 'null');

  const send = (cl: Client | null, m: ServerMsg) => { if (cl?.open) cl.c.send(JSON.stringify(m)); };
  const err = (cl: Client, code: Extract<ServerMsg, { t: 'error' }>['code'], msg: string) => send(cl, { t: 'error', code, msg });
  const info = (room: Room, idx: Side): RoomInfo => ({ code: room.code, state: room.state, seat: idx, players: room.seats.map((s): RoomPlayer | null => (s ? { name: s.name, connected: !!s.conn, ready: s.ready, deck: !!s.deck, heroes: s.heroes } : null)) });
  const pushRoom = (room: Room, tokenFor?: Side) => { room.touched = now(); for (const idx of [0, 1] as Side[]) { const s = room.seats[idx]; if (s?.conn) send(s.conn, { t: 'room', room: info(room, idx), ...(tokenFor === idx ? { token: s.token } : {}) }); } };
  const drop = (room: Room) => { for (const s of room.seats) if (s) { tokens.delete(s.token); if (s.conn) { s.conn.seat = null; s.conn.c.close(1000); } } rooms.delete(room.code); };
  const addSeat = (room: Room, idx: Side, cl: Client) => {
    const token = randomBytes(24).toString('hex'); room.seats[idx] = { name: cl.name, conn: cl, token, ready: false, deck: null, heroes: [], gone: null }; tokens.set(token, { room, idx }); cl.seat = { room, idx };
  };
  const removeSeat = (room: Room, idx: Side) => { const s = room.seats[idx]; if (!s) return; tokens.delete(s.token); room.seats[idx] = null; if (s.conn) s.conn.seat = null; };
  const launch = (room: Room) => {
    const [a, b] = room.seats; if (!a?.deck || !b?.deck) return; room.state = 'playing'; a.ready = b.ready = false;
    room.game = new LegendsGame({ decks: [a.deck, b.deck], clock: o.clock, now, send: (seat, m) => send(room.seats[seat]?.conn ?? null, m), onEnd: () => { room.state = 'over'; room.touched = now(); } });
    for (const idx of [0, 1] as Side[]) if (!room.seats[idx]?.conn) room.game.disconnect(idx);
    pushRoom(room);
  };
  const leave = (cl: Client) => {
    const me = cl.seat; if (!me) return; const { room, idx } = me;
    if (room.state === 'playing' && room.game && !room.game.end) room.game.forfeit(idx, 'left');
    removeSeat(room, idx); if (!room.seats[0] && !room.seats[1]) { rooms.delete(room.code); return; }
    for (const s of room.seats) if (s) s.ready = false; if (room.state === 'playing') room.state = 'over'; pushRoom(room);
  };
  const guessBlocked = (ip: string) => { const g = guesses.get(ip); return !!g && g.lockedUntil > now(); };
  const noteGuess = (ip: string) => { const t = now(), g = guesses.get(ip) ?? { fails: [], lockedUntil: 0 }; g.fails = g.fails.filter(x => t - x < cfg.guessWindow); g.fails.push(t); if (g.fails.length >= cfg.guessFails) { g.lockedUntil = t + cfg.guessLock; g.fails = []; } guesses.set(ip, g); };

  const handle = (cl: Client, m: ClientMsg) => {
    if (m.t === 'ping') { send(cl, { t: 'pong', n: m.n }); return; }
    if (!cl.hello) {
      if (m.t !== 'hello') { err(cl, 'bad_state', 'say hello first'); return; }
      if (m.v !== LEGENDS_PROTOCOL) { err(cl, 'version', `Update required: this server speaks Legends protocol ${LEGENDS_PROTOCOL}`); cl.c.close(1002); return; }
      if (m.hash !== contentHash()) { err(cl, 'content', `Different card pool or rules (server: rules ${RULES.version}, content ${CONTENT_VERSION}). Update the game to duel here.`); cl.c.close(1002); return; }
      cl.hello = true; cl.name = m.name;
      const found = m.token ? tokens.get(m.token) : undefined, seat = found?.room.seats[found.idx];
      if (found && seat && rooms.get(found.room.code) === found.room) {
        const old = seat.conn; seat.conn = cl; seat.gone = null; cl.seat = { room: found.room, idx: found.idx }; cl.name = seat.name; if (old && old !== cl) { old.seat = null; old.c.close(1000); }
        send(cl, { t: 'welcome', v: LEGENDS_PROTOCOL, hash: contentHash(), id: seat.token.slice(0, 8), token: '', serverTime: now() });
        pushRoom(found.room); if (found.room.state === 'playing') found.room.game?.reconnect(found.idx); return;
      }
      send(cl, { t: 'welcome', v: LEGENDS_PROTOCOL, hash: contentHash(), id: randomBytes(4).toString('hex'), token: '', serverTime: now() }); return;
    }
    if (m.t === 'hello') { err(cl, 'bad_state', 'already connected'); return; }
    switch (m.t) {
      case 'create': {
        if (cl.seat) { err(cl, 'bad_state', 'leave your table first'); return; } if (rooms.size >= cfg.maxRooms) { err(cl, 'server_full', 'No free tables right now'); return; }
        let code = newCode(); while (rooms.has(code)) code = newCode(); const room = new Room(code, now()); rooms.set(code, room); addSeat(room, 0, cl); pushRoom(room, 0); return;
      }
      case 'join': {
        if (cl.seat) { err(cl, 'bad_state', 'leave your table first'); return; } if (guessBlocked(cl.ip)) { err(cl, 'locked', 'Too many wrong codes. Wait a little and try again.'); return; }
        const room = rooms.get(m.code); if (!room) { noteGuess(cl.ip); err(cl, 'no_room', 'No table with that code'); return; }
        const free: Side | null = room.state === 'playing' ? null : !room.seats[0] ? 0 : !room.seats[1] ? 1 : null; if (free === null) { err(cl, 'room_full', 'That table is full'); return; } const idx: Side = free;
        addSeat(room, idx, cl); for (const s of room.seats) if (s) s.ready = false; pushRoom(room, idx); return;
      }
      case 'leave': leave(cl); return;
    }
    const me = cl.seat; if (!me) { err(cl, 'bad_state', 'not at a table'); return; } const { room, idx } = me, seat = room.seats[idx]!; room.touched = now();
    switch (m.t) {
      case 'deck': {
        if (room.state === 'playing') { err(cl, 'bad_state', 'the duel is running'); return; }
        const bad = m.cards.find(id => !CARD[id]); const why = bad ? 'Unknown card in this deck.' : deckProblem(m.cards); if (why) { err(cl, 'deck', why); return; }
        seat.deck = [...m.cards]; seat.ready = false; seat.heroes = [...new Set(m.cards.map(id => CARD[id].allegiance).filter(a => a !== 'neutral'))] as string[]; pushRoom(room); return;
      }
      case 'ready': {
        if (room.state === 'playing') { err(cl, 'bad_state', 'the duel is running'); return; } if (m.ready && !seat.deck) { err(cl, 'deck', 'Pick a deck first'); return; }
        seat.ready = m.ready; if (room.state === 'over' && m.ready) room.game = null; pushRoom(room);
        if (room.seats[0]?.ready && room.seats[1]?.ready && room.seats[0].conn && room.seats[1].conn) launch(room); return;
      }
      case 'intent': {
        if (room.state !== 'playing' || !room.game) { send(cl, { t: 'reject', rid: m.rid, code: 'state', msg: 'No duel is running', rev: room.game?.revision ?? 0 }); return; }
        room.game.submit(idx, m.rid, m.rev, m.body); return;
      }
    }
  };

  const onConn = (c: WsConn, req: IncomingMessage) => {
    const ip = (o.trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').pop()?.trim() : '') || c.remote || 'unknown';
    const cl: Client = { c, ip, hello: false, name: '', bucket: cfg.burst, last: now(), strikes: 0, seat: null, open: true };
    if (conns.size >= cfg.maxConns || (perIp.get(ip) ?? 0) >= cfg.maxPerIp) { c.send(JSON.stringify({ t: 'error', code: 'server_full', msg: 'Too many connections' })); c.close(1013); return; }
    conns.add(cl); perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    const timer = setTimeout(() => { if (!cl.hello) { err(cl, 'bad_state', 'no hello'); c.close(1008); } }, cfg.hello); timer.unref?.();
    c.onMessage = text => {
      const t = now(); cl.bucket = Math.min(cfg.burst, cl.bucket + ((t - cl.last) / 1000) * cfg.perSec); cl.last = t;
      if (--cl.bucket < 0) { if (++cl.strikes > 3) { err(cl, 'rate_limit', 'slow down'); c.close(1008); } return; }
      const m = parseClient(text); if (!m) { if (++cl.strikes > 12) c.close(1003); err(cl, 'bad_message', 'malformed message'); return; }
      handle(cl, m);
    };
    c.onClose = () => {
      cl.open = false; clearTimeout(timer); conns.delete(cl); const n = (perIp.get(ip) ?? 1) - 1; if (n <= 0) perIp.delete(ip); else perIp.set(ip, n);
      const me = cl.seat; if (!me) return; const seat = me.room.seats[me.idx]; if (!seat || seat.conn !== cl) return;
      seat.conn = null; seat.gone = now(); if (me.room.state === 'playing') me.room.game?.disconnect(me.idx); pushRoom(me.room);
    };
  };

  const reap = setInterval(() => {
    const t = now();
    for (const room of [...rooms.values()]) guard('legends room', () => {
      if (room.game && room.state === 'playing') { room.game.tick(); if (room.game.end) room.state = 'over', room.touched = t; }
      for (const idx of [0, 1] as Side[]) { const s = room.seats[idx]; if (s && !s.conn && s.gone !== null && t - s.gone >= cfg.tokenTtl && room.state !== 'playing') { removeSeat(room, idx); for (const x of room.seats) if (x) x.ready = false; pushRoom(room); } }
      if (!room.seats[0] && !room.seats[1]) { rooms.delete(room.code); return; }
      if (room.state === 'over' && !room.seats.some(s => s?.conn) && t - room.touched > 30_000) { drop(room); return; }
      if ((room.state === 'lobby' && t - room.touched > cfg.lobbyIdle) || (room.state === 'over' && t - room.touched > cfg.overIdle)) drop(room);
    }, () => { for (const s of room.seats) if (s?.conn) err(s.conn, 'bad_state', ROOM_FAULT); drop(room); });
    for (const [ip, g] of guesses) if (g.lockedUntil < t && !g.fails.length) guesses.delete(ip);
  }, cfg.tick); reap.unref?.();

  return {
    /** answers GET /legends/health; returns false for every other request so Rush's own routes are untouched */
    http(req: IncomingMessage, res: ServerResponse): boolean {
      const u = new URL(req.url ?? '/', 'http://x'); if (u.pathname !== `${LEGENDS_PATH}/health`) return false;
      const origin = req.headers.origin, headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }; if (origin && originOk(origin)) headers['Access-Control-Allow-Origin'] = origin;
      res.writeHead(200, headers); res.end(JSON.stringify({ ok: true, game: 'fracture-legends', protocol: LEGENDS_PROTOCOL, rules: RULES.version, content: CONTENT_VERSION, hash: contentHash(), rooms: rooms.size, playing: [...rooms.values()].filter(r => r.state === 'playing').length, clock: { ...CLOCK_DEFAULT, ...o.clock }, uptime: Math.floor((now() - started) / 1000) })); return true;
    },
    attach(server: Server) { attachWs(server, onConn, { maxPayload: MAX_FRAME, accept: p => p === LEGENDS_PATH, originOk }); },
    close() { clearInterval(reap); for (const room of [...rooms.values()]) drop(room); },
    rooms, tokens, originOk,
  };
}
export type Legends = ReturnType<typeof createLegends>;
