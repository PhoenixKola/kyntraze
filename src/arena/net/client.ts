/** Browser side of Fracture Arena online: one WebSocket, a room lobby and a link that rejoins a running match by itself. The reconnect token lives in memory only and is never logged or shown. */
import { DEFAULT_SERVER_URL } from '../../net/defaultServer';
import {
  ARENA_PATH,
  ARENA_PROTOCOL,
  contentHash,
  type ClientMsg,
  type RoomCfg,
  type RoomInfo,
  type ServerMsg,
  type WireInput,
} from './protocol';
import type { MatchResult } from '../core/results';

export type Link = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';
const STORE = 'kyntraze-arena-server',
  NAME = 'kyntraze-arena-name',
  PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/;
export function defaultServer(): string {
  try {
    const { protocol, hostname } = window.location;
    if ((protocol === 'http:' || protocol === 'https:') && (hostname === 'localhost' || hostname === '127.0.0.1'))
      return `ws://127.0.0.1:2567${ARENA_PATH}`;
  } catch {
    /* no window */
  }
  return `${DEFAULT_SERVER_URL.replace(/\/+$/, '')}${ARENA_PATH}`;
}
export const officialServer = () => `${DEFAULT_SERVER_URL.replace(/\/+$/, '')}${ARENA_PATH}`;
export const savedServer = () => {
  try {
    return localStorage.getItem(STORE) || defaultServer();
  } catch {
    return defaultServer();
  }
};
export const savedName = () => {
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
export function checkServer(raw: string): { ok: true; url: string } | { ok: false; why: string } {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, why: `That is not a web address. Try wss://your-server${ARENA_PATH}` };
  }
  if (u.protocol !== 'wss:' && u.protocol !== 'ws:')
    return { ok: false, why: 'Use a wss:// address (or ws:// for this computer or your home network).' };
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]' || PRIVATE.test(u.hostname);
  if (u.protocol === 'ws:' && !local) return { ok: false, why: 'A public server must use wss:// so the connection is encrypted.' };
  if (u.username || u.password) return { ok: false, why: 'Do not put a password in the address.' };
  if (u.pathname === '/' || u.pathname === '') u.pathname = ARENA_PATH;
  u.hash = '';
  return { ok: true, url: u.toString() };
}
const WORDS: Record<string, string> = {
  version: 'This server speaks a different Arena protocol. Update the game or the server.',
  content: 'This server has different physics or kit tuning. Update the game or the server.',
  no_room: 'No room with that code.',
  room_full: 'That room is full or already playing.',
  server_full: 'The server is busy. Try again in a minute.',
  locked: 'Too many wrong codes. Wait a minute and try again.',
  off: 'Fracture Arena online is switched off on this server.',
  rate_limit: 'You are sending too fast. Reconnect to continue.',
};

export interface Handlers {
  onStart(m: Extract<ServerMsg, { t: 'start' }>): void;
  onSnap(m: Extract<ServerMsg, { t: 'snap' }>, at: number): void;
  onEnd(r: MatchResult, id: string): void;
}
export class ArenaNet {
  link: Link = 'idle';
  error: string | null = null;
  room: RoomInfo | null = null;
  rtt = 0;
  jitter = 0;
  handlers: Handlers | null = null;
  lastMsgAt = 0;
  bytesIn = 0;
  serverOffset = 0;
  private ws: WebSocket | null = null;
  private token = '';
  private listeners = new Set<() => void>();
  private beat: ReturnType<typeof setInterval> | null = null;
  private wantOpen = false;
  private pings = new Map<number, number>();
  private n = 0;
  private lastRtt = 0;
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
  async connect(): Promise<void> {
    const wakes = /onrender\.com/.test(this.url) && !this.token,
      until = Date.now() + 150_000;
    for (;;) {
      try {
        return await this.once(wakes && Date.now() < until);
      } catch (e) {
        if (!(e instanceof Error && e.message === 'wake') || !this.wantOpen) throw e;
        await new Promise(r => setTimeout(r, 3000));
      }
    }
  }
  private once(waking: boolean): Promise<void> {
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
        this.error = 'Could not open that address.';
        this.emit();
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
        this.send({ t: 'hello', v: ARENA_PROTOCOL, name: this.name, hash: contentHash(), ...(this.token ? { token: this.token } : {}) });
      ws.onmessage = e => {
        let m: ServerMsg;
        const raw = String(e.data);
        this.bytesIn += raw.length;
        try {
          m = JSON.parse(raw) as ServerMsg;
        } catch {
          return;
        }
        if (m.t === 'welcome') {
          welcomed = true;
          clearTimeout(timer);
          this.serverOffset = m.serverTime - Date.now();
          this.link = 'open';
          this.error = null;
          this.emit();
          this.beat = setInterval(() => {
            const n = ++this.n;
            this.pings.set(n, performance.now());
            if (this.pings.size > 8) this.pings.delete(this.pings.keys().next().value as number);
            this.send({ t: 'ping', n });
          }, 2000);
          resolve();
          return;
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
        if (!welcomed && waking && !this.error) {
          reject(new Error('wake'));
          return;
        }
        if (!welcomed) {
          this.link = 'closed';
          this.error = this.error ?? 'Could not reach the server. Is it running, and is the address right?';
          this.emit();
          reject(new Error('closed'));
          return;
        }
        if (this.wantOpen && this.token && !this.error) {
          this.link = 'reconnecting';
          this.emit();
          setTimeout(() => {
            if (this.wantOpen) this.connect().catch(() => undefined);
          }, 1500);
          return;
        }
        this.link = 'closed';
        this.emit();
      };
    });
  }
  send(m: ClientMsg) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  private onMessage(m: ServerMsg) {
    this.lastMsgAt = performance.now();
    switch (m.t) {
      case 'pong': {
        const t = this.pings.get(m.n);
        if (t !== undefined) {
          const r = performance.now() - t;
          this.jitter = this.jitter * 0.8 + Math.abs(r - this.lastRtt) * 0.2;
          this.lastRtt = r;
          this.rtt = this.rtt ? this.rtt * 0.6 + r * 0.4 : r;
          this.pings.delete(m.n);
          this.emit();
        }
        return;
      }
      case 'room':
        this.room = m.room;
        if (m.token) this.token = m.token;
        this.emit();
        return;
      case 'start':
        this.handlers?.onStart(m);
        this.emit();
        return;
      case 'snap':
        this.handlers?.onSnap(m, performance.now());
        return;
      case 'end':
        this.handlers?.onEnd(m.result, m.id);
        this.emit();
        return;
      case 'error':
        this.error = WORDS[m.code] ?? m.msg;
        this.emit();
        if (m.code === 'version' || m.code === 'content' || m.code === 'off') this.wantOpen = false;
        return;
    }
  }
  create() {
    this.error = null;
    this.send({ t: 'create' });
  }
  join(code: string) {
    this.error = null;
    this.send({ t: 'join', code: code.trim().toUpperCase() });
  }
  leave() {
    this.send({ t: 'leave' });
    this.room = null;
    this.token = '';
    this.emit();
  }
  setHero(hero: ClientMsgHero) {
    this.send({ t: 'hero', hero });
  }
  setTeam(team: 0 | 1) {
    this.send({ t: 'team', team });
  }
  setReady(ready: boolean) {
    this.send({ t: 'ready', ready });
  }
  setCfg(cfg: RoomCfg) {
    this.send({ t: 'cfg', cfg });
  }
  start() {
    this.error = null;
    this.send({ t: 'start' });
  }
  sendInput(frames: WireInput[]) {
    this.send({ t: 'in', frames });
  }
  close() {
    this.wantOpen = false;
    this.token = '';
    if (this.beat) clearInterval(this.beat);
    this.ws?.close();
    this.ws = null;
    this.link = 'closed';
    this.emit();
  }
}
type ClientMsgHero = Extract<ClientMsg, { t: 'hero' }>['hero'];

/** The live connection survives screen changes (lobby, match, results) until the player leaves online play. */
let shared: ArenaNet | null = null;
export const getNet = () => shared;
export const setNet = (n: ArenaNet | null) => {
  shared = n;
};
