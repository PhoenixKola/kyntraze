/** The browser/desktop side of a Convergence online table: one WebSocket, a lobby, then the tournament link. It sends typed intents with request ids, keeps the reconnect token in memory only, rejoins a running table by itself when the link drops, and never decides a result: everything shown comes from the server's frames. */
import { DEFAULT_SERVER_URL } from '../../net/defaultServer';
import type { ArenaKey } from '../core/tournament';
import type { Difficulty } from '../core/ai';
import {
  CV_PATH,
  CV_PROTOCOL,
  contentHash,
  type FightMsg,
  type IntentBody,
  type OverMsg,
  type ResultMsg,
  type RoomInfo,
  type ServerMsg,
  type View,
} from './protocol';
import { ClockSync } from './clock';

export type Link = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';
const STORE = 'kyntraze-convergence-server',
  NAME = 'kyntraze-convergence-name';
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/;

/** Where to connect when nothing has been saved: this machine's server when developing locally, otherwise the same official server Rush co-op and Legends use. Nothing here claims that the official server has been updated: the lobby shows the real result of connecting. */
export function defaultServer(): string {
  try {
    const { protocol, hostname } = window.location;
    if ((protocol === 'http:' || protocol === 'https:') && (hostname === 'localhost' || hostname === '127.0.0.1'))
      return `ws://127.0.0.1:2567${CV_PATH}`;
  } catch {
    /* no window */
  }
  return `${DEFAULT_SERVER_URL.replace(/\/+$/, '')}${CV_PATH}`;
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
/** A server address is accepted only as wss://, or ws:// to this machine or a private network; the path defaults to /convergence. */
export function checkServer(raw: string): { ok: true; url: string } | { ok: false; why: string } {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, why: 'That is not a web address. Try wss://your-server/convergence' };
  }
  if (u.protocol !== 'wss:' && u.protocol !== 'ws:')
    return { ok: false, why: 'Use a wss:// address (or ws:// for this computer or your home network).' };
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]' || PRIVATE.test(u.hostname);
  if (u.protocol === 'ws:' && !local) return { ok: false, why: 'A public server must use wss:// so the connection is encrypted.' };
  if (u.username || u.password) return { ok: false, why: 'Do not put a password in the address.' };
  if (u.pathname === '/' || u.pathname === '') u.pathname = CV_PATH;
  u.hash = '';
  return { ok: true, url: u.toString() };
}
export const WORDS: Record<string, string> = {
  version: 'This server runs a different Convergence protocol. Update the game (or the server) so they match.',
  content: 'This server has different rules or content. Update the game (or the server) so they match.',
  no_room: 'No table has that code. Check it and try again.',
  room_full: 'That table is full.',
  locked: 'Too many wrong codes. Wait a minute and try again.',
  server_full: 'The server is full right now. Try again in a few minutes.',
  not_host: 'Only the host can do that.',
  few: 'At least two connected players are needed. AI conductors fill the rest.',
  started: 'That tournament has already started.',
  rate_limit: 'You are sending too fast. Slow down a little.',
  disabled: 'Online Convergence is switched off on this server.',
  origin: 'This server does not accept connections from this page.',
  bad_message: 'The server did not understand that.',
  bad_state: 'That cannot be done right now.',
};
export interface RejectNote {
  rid: string;
  code: string;
  msg: string;
  n: number;
}

export class ConvergenceNet {
  link: Link = 'idle';
  error: string | null = null;
  room: RoomInfo | null = null;
  view: View | null = null;
  fight: FightMsg | null = null;
  result: ResultMsg | null = null;
  over: OverMsg | null = null;
  reject: RejectNote | null = null;
  roster: Extract<ServerMsg, { t: 'roster' }>['seats'] | null = null;
  /** round-trip time of the last ping, ms */ rtt = 0;
  rev = 0;
  seq = 0;
  readonly sync = new ClockSync();
  started = Date.now(); /** true while a first connection is still waking a sleeping free server */
  waking = false;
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
  private rejects = 0;
  readonly pending = new Map<string, IntentBody>();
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
    this.seq++;
    this.listeners.forEach(f => f());
  }
  private fail(msg: string) {
    this.error = msg;
    this.emit();
  }
  serverNow() {
    return this.sync.serverNow(Date.now());
  }

  /** Free hosting sleeps and a proxy may refuse the first sockets while it wakes, so a first failed attempt is retried for about two and a half minutes before it is reported. */
  async connect(): Promise<void> {
    const wakes = /onrender\.com/.test(this.url) && !this.token,
      until = Date.now() + 150_000;
    this.started = Date.now();
    for (;;) {
      this.waking = wakes && Date.now() < until;
      try {
        return await this.connectOnce();
      } catch (e) {
        if (!(e instanceof Error && e.message === 'wake') || !this.wantOpen) {
          this.waking = false;
          throw e;
        }
        await new Promise(r => setTimeout(r, 3000));
      }
    }
  }
  private connectOnce(): Promise<void> {
    this.wantOpen = true;
    return new Promise((resolve, reject) => {
      this.link = this.token ? 'reconnecting' : 'connecting';
      this.error = null;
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
          if (!welcomed) ws.close();
        },
        /onrender\.com/.test(this.url) ? 120_000 : 12_000,
      );
      ws.onopen = () =>
        this.send({ t: 'hello', v: CV_PROTOCOL, name: this.name, hash: contentHash(), ...(this.token ? { token: this.token } : {}) });
      ws.onmessage = e => {
        let m: ServerMsg;
        try {
          m = JSON.parse(String(e.data)) as ServerMsg;
        } catch {
          return;
        }
        if (m.t === 'welcome') {
          welcomed = true;
          this.waking = false;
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
        if (this.wantOpen && this.token && this.room) {
          this.link = 'reconnecting';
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
        this.sync.sample(m.serverTime, Date.now());
        if (!this.beat)
          this.beat = setInterval(() => {
            const n = ++this.n;
            this.pings.set(n, performance.now());
            this.send({ t: 'ping', n });
          }, 8000);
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
        const was = this.room?.state;
        this.room = m.room;
        if (m.room.state === 'lobby' && was && was !== 'lobby') {
          this.view = null;
          this.fight = null;
          this.result = null;
          this.over = null;
          this.roster = null;
          this.pending.clear();
        }
        break;
      }
      case 'state':
        if (m.view.serverTime) this.sync.sample(m.view.serverTime, Date.now());
        if (m.rev >= this.rev) {
          this.rev = m.rev;
          this.view = m.view;
        }
        if (m.rid) this.pending.delete(m.rid);
        this.roster = null;
        break;
      case 'roster':
        this.rev = Math.max(this.rev, m.rev);
        this.roster = m.seats;
        break;
      case 'fight':
        this.rev = Math.max(this.rev, m.rev);
        if (!this.fight || m.rev >= this.fight.rev) this.fight = m;
        break;
      case 'result':
        this.rev = Math.max(this.rev, m.rev);
        if (!this.result || m.rev >= this.result.rev) {
          this.result = m;
          this.view = m.view;
        }
        this.fight = null;
        break;
      case 'over':
        this.rev = Math.max(this.rev, m.rev);
        this.over = m;
        this.view = m.view;
        break;
      case 'reject':
        this.pending.delete(m.rid);
        this.reject = { rid: m.rid, code: m.code, msg: m.msg, n: ++this.rejects };
        this.rev = Math.max(this.rev, m.rev);
        break;
      case 'error':
        this.error = WORDS[m.code] ?? m.msg;
        if (m.code === 'version' || m.code === 'content' || m.code === 'disabled') this.wantOpen = false;
        break;
    }
    this.emit();
  }
  send(m: object) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  create(arena: ArenaKey, difficulty: Difficulty) {
    this.send({ t: 'create', arena, difficulty });
  }
  join(code: string) {
    this.send({ t: 'join', code: code.trim().toUpperCase() });
  }
  config(arena: ArenaKey, difficulty: Difficulty) {
    this.send({ t: 'config', arena, difficulty });
  }
  ready(ready: boolean) {
    this.send({ t: 'ready', ready });
  }
  start() {
    this.send({ t: 'start' });
  }
  rematch() {
    this.send({ t: 'rematch' });
  }
  resync() {
    this.send({ t: 'resync' });
  }
  leave() {
    this.send({ t: 'leave' });
    this.room = null;
    this.view = null;
    this.fight = null;
    this.result = null;
    this.over = null;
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
  /** Send what the player chose, as a typed intent: a request id and the revision it was made against. Nothing about results, prices or timing ever leaves here. Returns an error when the link is down. */
  intent(body: IntentBody): { rid: string } | { error: string } {
    if (this.link !== 'open') return { error: 'Reconnecting to the server…' };
    const rid = `${this.tag}-${++this.rid}`;
    this.pending.set(rid, body);
    this.send({ t: 'intent', rid, rev: this.rev, body });
    return { rid };
  }
}
