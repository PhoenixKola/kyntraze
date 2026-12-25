/** Browser side of a Fracture Beasts friend duel: one WebSocket, a table lobby, and a link that re-joins a running duel by itself. The reconnect token lives in memory only. */
import { DEFAULT_SERVER_URL } from '../../net/defaultServer';
import { BEASTS_PATH, BEASTS_PROTOCOL, contentHash, type ClientMsg, type RoomInfo, type ServerMsg } from './protocol';

export type Link = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';
const STORE = 'kyntraze-beasts-server',
  NAME = 'kyntraze-beasts-name',
  PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/;
export function defaultServer(): string {
  try {
    const { protocol, hostname } = window.location;
    if ((protocol === 'http:' || protocol === 'https:') && (hostname === 'localhost' || hostname === '127.0.0.1'))
      return `ws://127.0.0.1:2567${BEASTS_PATH}`;
  } catch {
    /* no window */
  }
  return `${DEFAULT_SERVER_URL.replace(/\/+$/, '')}${BEASTS_PATH}`;
}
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
    return { ok: false, why: `That is not a web address. Try wss://your-server${BEASTS_PATH}` };
  }
  if (u.protocol !== 'wss:' && u.protocol !== 'ws:')
    return { ok: false, why: 'Use a wss:// address (or ws:// for this computer or your home network).' };
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]' || PRIVATE.test(u.hostname);
  if (u.protocol === 'ws:' && !local) return { ok: false, why: 'A public server must use wss:// so the connection is encrypted.' };
  if (u.username || u.password) return { ok: false, why: 'Do not put a password in the address.' };
  if (u.pathname === '/' || u.pathname === '') u.pathname = BEASTS_PATH;
  u.hash = '';
  return { ok: true, url: u.toString() };
}
const WORDS: Record<string, string> = {
  version: 'This server speaks a different Beasts protocol. Update the game or the server.',
  content: 'This server has a different creature or technique pool. Update the game or the server.',
  no_room: 'No table with that code.',
  room_full: 'That table is full.',
  server_full: 'The server is busy or has duels switched off.',
  locked: 'Too many wrong codes. Wait a moment and try again.',
  rate_limit: 'Slow down a little.',
};

export class Mailbox<T> {
  private q: T[] = [];
  private w: ((v: T) => void)[] = [];
  push(v: T) {
    const f = this.w.shift();
    if (f) f(v);
    else this.q.push(v);
  }
  next(): Promise<T> {
    return new Promise(r => {
      const v = this.q.shift();
      if (v !== undefined) r(v);
      else this.w.push(r);
    });
  }
  clear() {
    this.q = [];
  }
}

export class BeastsNet {
  link: Link = 'idle';
  error: string | null = null;
  room: RoomInfo | null = null;
  rtt = 0;
  names: [string, string] = ['You', 'Rival'];
  deadline: number | null = null;
  duel: {
    onStart(m: Extract<ServerMsg, { t: 'start' }> | Extract<ServerMsg, { t: 'sync' }>): void;
    onUpdate(m: Extract<ServerMsg, { t: 'update' }>): void;
  } | null = null;
  private ws: WebSocket | null = null;
  private token = '';
  private pending: ClientMsg[] = [];
  private listeners = new Set<() => void>();
  private beat: ReturnType<typeof setInterval> | null = null;
  private wantOpen = false;
  private pings = new Map<number, number>();
  private n = 0;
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
        this.send({ t: 'hello', v: BEASTS_PROTOCOL, name: this.name, hash: contentHash(), ...(this.token ? { token: this.token } : {}) });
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
          this.link = 'open';
          this.emit();
          {
            const q = this.pending;
            this.pending = [];
            for (const p of q) this.send(p);
          }
          this.beat = setInterval(() => {
            const n = ++this.n;
            this.pings.set(n, Date.now());
            this.send({ t: 'ping', n });
          }, 10_000);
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
    else if (this.token && (m.t === 'cmd' || m.t === 'replace')) this.pending = [m];
  }
  private onMessage(m: ServerMsg) {
    switch (m.t) {
      case 'pong': {
        const t = this.pings.get(m.n);
        if (t) {
          this.rtt = Date.now() - t;
          this.pings.delete(m.n);
        }
        return;
      }
      case 'room':
        this.room = m.room;
        if (m.token) this.token = m.token;
        this.emit();
        return;
      case 'start':
        this.names = m.names;
        this.deadline = m.deadline;
        this.duel?.onStart(m);
        this.emit();
        return;
      case 'sync':
        this.names = m.names;
        this.deadline = m.deadline;
        this.duel?.onStart(m);
        this.emit();
        return;
      case 'update':
        this.deadline = m.deadline;
        this.duel?.onUpdate(m);
        this.emit();
        return;
      case 'error':
        this.error = WORDS[m.code] ?? m.msg;
        this.emit();
        if (m.code === 'version' || m.code === 'content') this.wantOpen = false;
        return;
    }
  }
  create() {
    this.error = null;
    this.send({ t: 'create' });
  }
  join(code: string) {
    this.error = null;
    this.send({ t: 'join', code });
  }
  leave() {
    this.send({ t: 'leave' });
    this.room = null;
    this.token = '';
    this.pending = [];
    this.emit();
  }
  close() {
    this.wantOpen = false;
    this.token = '';
    this.pending = [];
    if (this.beat) clearInterval(this.beat);
    this.ws?.close();
    this.ws = null;
    this.link = 'closed';
    this.emit();
  }
}
