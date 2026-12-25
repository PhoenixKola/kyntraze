/** The browser/desktop side of a Legends friend duel: one WebSocket, a table lobby, and a duel link. It sends typed intents and request ids, keeps the reconnect token in memory only, and re-joins a running duel by itself when the link drops. */
import { DEFAULT_SERVER_URL } from '../../net/defaultServer';
import type { Action } from '../core/types';
import { LEGENDS_PATH, LEGENDS_PROTOCOL, contentHash, type IntentBody, type RoomInfo, type ServerMsg } from './protocol';

export type Link = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';
const STORE = 'kyntraze-legends-server',
  NAME = 'kyntraze-legends-name';
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/;

/** Where to connect when nothing has been saved: this machine's server when developing locally, otherwise the same official server Rush co-op uses. */
export function defaultServer(): string {
  try {
    const { protocol, hostname } = window.location;
    if ((protocol === 'http:' || protocol === 'https:') && (hostname === 'localhost' || hostname === '127.0.0.1'))
      return `ws://127.0.0.1:2567${LEGENDS_PATH}`;
  } catch {
    /* no window */
  }
  return `${DEFAULT_SERVER_URL.replace(/\/+$/, '')}${LEGENDS_PATH}`;
}
export const savedServer = (): string => {
  try {
    return localStorage.getItem(STORE) || defaultServer();
  } catch {
    return defaultServer();
  }
};
export const savedName = (): string => {
  try {
    return localStorage.getItem(NAME) || '';
  } catch {
    return '';
  }
};
export function remember(url: string, name: string) {
  try {
    localStorage.setItem(STORE, url);
    localStorage.setItem(NAME, name);
  } catch {
    /* storage blocked */
  }
}
/** A server address is accepted only as wss://, or ws:// to this machine or a private network; the path defaults to /legends. */
export function checkServer(raw: string): { ok: true; url: string } | { ok: false; why: string } {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, why: 'That is not a web address. Try wss://your-server/legends' };
  }
  if (u.protocol !== 'wss:' && u.protocol !== 'ws:')
    return { ok: false, why: 'Use a wss:// address (or ws:// for this computer or your home network).' };
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]' || PRIVATE.test(u.hostname);
  if (u.protocol === 'ws:' && !local) return { ok: false, why: 'A public server must use wss:// so the connection is encrypted.' };
  if (u.username || u.password) return { ok: false, why: 'Do not put a password in the address.' };
  if (u.pathname === '/' || u.pathname === '') u.pathname = LEGENDS_PATH;
  u.hash = '';
  return { ok: true, url: u.toString() };
}
const WORDS: Record<string, string> = {
  version: 'This server runs a different Legends protocol. Update the game (or the server) so they match.',
  content: 'This server has a different card pool or rules. Update the game (or the server) so they match.',
  no_room: 'No table has that code. Check it and try again.',
  room_full: 'That table is already full.',
  locked: 'Too many wrong codes. Wait a couple of minutes.',
  server_full: 'The server has no free tables right now.',
  origin: 'The server does not allow this page to connect.',
  rate_limit: 'You are sending too fast.',
};

export interface DuelFeed {
  start(m: Extract<ServerMsg, { t: 'start' }>): void;
  update(m: Extract<ServerMsg, { t: 'update' }>): void;
  sync(m: Extract<ServerMsg, { t: 'sync' }>): void;
  over(m: Extract<ServerMsg, { t: 'over' }>): void;
  link(l: Link, foe: boolean): void;
}
export class LegendsNet {
  link: Link = 'idle';
  error: string | null = null;
  room: RoomInfo | null = null; /** round-trip time of the last ping, ms */
  rtt = 0;
  seat: 0 | 1 = 0;
  serverOffset = 0;
  last: { rev: number } = { rev: 0 };
  feed: DuelFeed | null = null;
  private ws: WebSocket | null = null;
  private token = '';
  private listeners = new Set<() => void>();
  private beat: ReturnType<typeof setInterval> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private tries = 0;
  private n = 0;
  private pings = new Map<number, number>();
  private readonly tag = Math.random().toString(36).slice(2, 8);
  private wantOpen = false;
  private rid = 0;
  private pendingIntent: { rid: string; body: IntentBody } | null = null;
  foeHere = true;
  constructor(
    private readonly url: string,
    private readonly name: string,
    private readonly Socket: typeof WebSocket = WebSocket,
  ) {}
  on(f: () => void) {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  }
  private emit() {
    this.listeners.forEach(f => f());
  }
  private fail(msg: string) {
    this.error = msg;
    this.emit();
  }

  /** Free hosting sleeps and a proxy may refuse the first sockets while it wakes, so a first failed attempt is retried for about two and a half minutes before it is reported. */
  async connect(): Promise<void> {
    const wakes = /onrender\.com/.test(this.url) && !this.token,
      until = Date.now() + 150_000;
    for (;;) {
      this.waking = wakes && Date.now() < until;
      try {
        return await this.connectOnce();
      } catch (e) {
        if (!(e instanceof Error && e.message === 'wake') || !this.wantOpen) throw e;
        await new Promise(r => setTimeout(r, 3000));
      }
    }
  }
  private waking = false;
  private connectOnce(): Promise<void> {
    this.wantOpen = true;
    return new Promise((resolve, reject) => {
      this.link = this.token ? 'reconnecting' : 'connecting';
      this.emit();
      let welcomed = false,
        ws: WebSocket;
      try {
        ws = new this.Socket(this.url);
      } catch {
        this.link = 'closed';
        this.fail('Could not open that address.');
        reject(new Error('address'));
        return;
      }
      this.ws = ws;
      const timer = setTimeout(
        () => {
          if (!welcomed) {
            ws.close();
          }
        },
        /onrender\.com/.test(this.url) ? 120_000 : 12_000,
      );
      ws.onopen = () =>
        this.send({ t: 'hello', v: LEGENDS_PROTOCOL, name: this.name, hash: contentHash(), ...(this.token ? { token: this.token } : {}) });
      ws.onmessage = e => {
        let m: ServerMsg;
        try {
          m = JSON.parse(String(e.data)) as ServerMsg;
        } catch {
          return;
        }
        if (m.t === 'welcome') {
          welcomed = true;
          clearTimeout(timer);
          resolve();
        }
        this.onMessage(m);
      };
      ws.onerror = () => undefined;
      ws.onclose = () => {
        clearTimeout(timer);
        if (this.ws !== ws) return;
        this.ws = null;
        if (this.beat) clearInterval(this.beat);
        this.beat = null;
        this.pings.clear();
        if (!welcomed && this.waking && !this.error) {
          this.link = 'connecting';
          this.emit();
          reject(new Error('wake'));
          return;
        }
        if (!welcomed) {
          this.link = 'closed';
          this.fail(this.error ?? 'Could not reach the server. Is it running, and is the address right?');
          reject(new Error('closed'));
          return;
        }
        if (this.wantOpen && this.token && this.room && this.room.state !== 'over') {
          this.link = 'reconnecting';
          this.feed?.link('reconnecting', this.foeHere);
          this.emit();
          this.again();
        } else {
          this.link = 'closed';
          this.emit();
        }
      };
    });
  }
  /** Rejoin the same seat with the opaque token. Gives up after about two minutes. */
  private again() {
    if (this.retry || !this.wantOpen) return;
    if (this.tries >= 12) {
      this.link = 'closed';
      this.feed?.link('closed', this.foeHere);
      this.fail('The connection to the server was lost.');
      return;
    }
    const wait = Math.min(8000, 400 * 2 ** this.tries++);
    this.retry = setTimeout(() => {
      this.retry = null;
      this.connect().then(
        () => {
          this.tries = 0;
        },
        () => {
          if (this.link !== 'closed' || this.tries < 12) this.again();
        },
      );
    }, wait);
  }
  private onMessage(m: ServerMsg) {
    switch (m.t) {
      case 'welcome':
        this.link = 'open';
        this.error = null;
        this.serverOffset = m.serverTime - Date.now();
        if (!this.beat)
          this.beat = setInterval(() => {
            const n = ++this.n;
            this.pings.set(n, performance.now());
            this.send({ t: 'ping', n });
          }, 8000);
        this.feed?.link('open', this.foeHere);
        break;
      case 'pong': {
        const t0 = this.pings.get(m.n);
        if (t0 !== undefined) {
          this.pings.delete(m.n);
          this.rtt = Math.round(performance.now() - t0);
        }
        break;
      }
      case 'room': {
        if (m.token) this.token = m.token;
        this.seat = m.room.seat;
        this.room = m.room;
        const foe = m.room.players[m.room.seat === 0 ? 1 : 0];
        this.foeHere = !!foe?.connected;
        this.feed?.link(this.link, this.foeHere);
        break;
      }
      case 'start':
        this.last = { rev: m.rev };
        this.pendingIntent = null;
        this.feed?.start(m);
        break;
      case 'update':
        this.last = { rev: m.rev };
        if (m.rid && this.pendingIntent?.rid === m.rid) this.pendingIntent = null;
        this.feed?.update(m);
        break;
      case 'sync':
        this.last = { rev: m.rev };
        this.feed?.sync(m);
        break;
      case 'over':
        this.last = { rev: m.rev };
        this.pendingIntent = null;
        this.feed?.over(m);
        break;
      case 'reject': {
        const p = this.pendingIntent;
        if (p?.rid === m.rid) {
          this.pendingIntent = null;
          if (m.code === 'stale' && p.body.type === 'mulligan') this.intent(p.body, m.rev);
        }
        break;
      }
      case 'error':
        this.error = WORDS[m.code] ?? m.msg;
        if (
          m.code === 'version' ||
          m.code === 'content' ||
          m.code === 'no_room' ||
          m.code === 'room_full' ||
          m.code === 'locked' ||
          m.code === 'server_full'
        )
          this.wantOpen = m.code === 'no_room' || m.code === 'room_full' || m.code === 'locked' || m.code === 'server_full';
        break;
    }
    this.emit();
  }
  send(m: object) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  create() {
    this.send({ t: 'create' });
  }
  join(code: string) {
    this.send({ t: 'join', code: code.trim().toUpperCase() });
  }
  setDeck(cards: string[]) {
    this.send({ t: 'deck', cards });
  }
  ready(ready: boolean) {
    this.send({ t: 'ready', ready });
  }
  leave() {
    this.send({ t: 'leave' });
    this.room = null;
    this.token = '';
    this.emit();
  }
  close() {
    this.wantOpen = false;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.send({ t: 'leave' });
    this.ws?.close();
    this.ws = null;
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    this.link = 'closed';
    this.emit();
  }
  /** Send what the player chose, as a typed intent: the id and the revision it was made against. Nothing about results or timing ever leaves here. */
  intent(body: IntentBody, rev = this.last.rev): string | null {
    if (this.link !== 'open') return 'Reconnecting to the server…';
    const rid = `${this.tag}-${++this.rid}`;
    this.pendingIntent = { rid, body };
    this.send({ t: 'intent', rid, rev, body });
    return null;
  }
  /** The duel screen's actions are `Action`s from seat 0's point of view; the server needs only the intent. */
  act(a: Action): string | null {
    const { side: _s, ...body } = a as Action & { side: unknown };
    return this.intent(body as unknown as IntentBody);
  }
  /** Server time now, from the offset measured at welcome. */
  serverNow() {
    return Date.now() + this.serverOffset;
  }
}
