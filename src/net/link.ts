/** The browser side of every private room: one WebSocket that says hello, wakes a sleeping server, measures its ping, notices a silently dead connection and takes its seat back by itself. Each game adds only its own messages. The reconnect token lives in memory only and is never logged or shown. */
import { CONNECT_TIMEOUT_MS, LINK, serverSleeps } from './config';

export type Link = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';
/** What a screen needs to know about a room connection. */
export interface LinkSource {
  readonly link: Link;
  readonly error: string | null;
  readonly seq: number;
  on(f: () => void): () => void;
}
/** The messages every room server sends, whatever the game. */
type Shared<Room> =
  | { t: 'welcome'; serverTime: number }
  | { t: 'pong'; n: number }
  | { t: 'room'; room: Room; token?: string }
  | { t: 'error'; code: string; msg: string };
export interface LinkSpec {
  protocol: number;
  contentHash: () => string;
  pingMs: number;
  /** what an error code means, in the player's words */ words: Record<string, string>;
  /** error codes after which trying again cannot help */ fatal: readonly string[];
}
const WAKE = 'wake';
export const TEXT = {
  address: 'Could not open that address.',
  unreachable: 'Could not reach the server. Is it running, and is the address right?',
  lost: 'The connection to the server was lost.',
  seatGone: 'Your seat was released before the connection came back.',
} as const;
/** Wordings the games share; `place` is what the game calls a room. */
export const linkWords = (game: string, place: 'room' | 'table', own: Record<string, string> = {}): Record<string, string> => ({
  version: `This server runs a different ${game} protocol. Update the game (or the server) so they match.`,
  content: `This server has different ${game} rules or content. Update the game (or the server) so they match.`,
  no_room: `No ${place} has that code. Check it and try again.`,
  room_full: `That ${place} is full.`,
  server_full: 'The server is full right now. Try again in a few minutes.',
  locked: 'Too many wrong codes. Wait a minute and try again.',
  origin: 'This server does not accept connections from this page.',
  rate_limit: 'You are sending too fast. Slow down a little.',
  ...own,
});

export abstract class RoomLink<Out extends object, In extends { t: string }, Room> implements LinkSource {
  link: Link = 'idle';
  error: string | null = null;
  room: Room | null = null;
  /** smoothed round trip of the pings, ms */ rtt = 0;
  /** true while a first connection is still waking a sleeping server */ waking = false;
  /** when the current first connection began */ started = Date.now();
  /** server clock minus this clock, ms */ serverOffset = 0;
  /** grows with every change, for useSyncExternalStore */ seq = 0;
  protected token = '';
  private ws: WebSocket | null = null;
  private wantOpen = false;
  private resuming = false;
  private tries = 0;
  private beat: ReturnType<typeof setInterval> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private readonly pings = new Map<number, number>();
  private pingN = 0;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly spec: LinkSpec,
    private readonly url: string,
    private readonly name: string,
    private readonly Socket: typeof WebSocket = WebSocket,
  ) {}

  /** A game's own message. Return false when nothing on screen depends on it (a snapshot stream), so listeners are not told. */
  protected abstract receive(m: In): boolean | undefined;
  protected onRoom(_next: Room, _before: Room | null): void {}
  protected onLink(): void {}
  protected canResume(): boolean {
    return !!this.token && !!this.room;
  }

  on(f: () => void) {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  }
  protected emit() {
    this.seq++;
    for (const f of this.listeners) f();
  }
  private setLink(link: Link, error: string | null = this.error) {
    this.link = link;
    this.error = error;
    this.onLink();
    this.emit();
  }

  /** First connection. A sleeping free server is retried until it wakes before a failure is reported. */
  async connect(): Promise<void> {
    this.wantOpen = true;
    this.started = Date.now();
    this.setLink('connecting', null);
    const until = serverSleeps(this.url) ? this.started + LINK.wakeForMs : 0;
    for (;;) {
      this.waking = Date.now() < until;
      try {
        await this.open(serverSleeps(this.url) ? CONNECT_TIMEOUT_MS : LINK.attemptMs);
        return;
      } catch (e) {
        if (!this.wantOpen && !this.error) throw e; // closed by the player meanwhile
        const again = e instanceof Error && e.message === WAKE && this.waking && this.wantOpen && !this.error;
        if (!again) {
          this.waking = false;
          this.wantOpen = false;
          this.setLink('closed', this.error ?? TEXT.unreachable);
          throw e;
        }
        await new Promise(r => setTimeout(r, LINK.wakeRetryMs));
        if (!this.wantOpen) throw e;
      }
    }
  }
  /** One attempt: resolves on the server's welcome, rejects when the socket closes first. */
  private open(timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      let welcomed = false,
        ws: WebSocket;
      try {
        ws = new this.Socket(this.url);
      } catch {
        this.error = TEXT.address;
        reject(new Error('address'));
        return;
      }
      this.ws = ws;
      const timer = setTimeout(() => {
        if (!welcomed) ws.close();
      }, timeoutMs);
      ws.onopen = () => {
        const { protocol, contentHash } = this.spec;
        this.raw({ t: 'hello', v: protocol, name: this.name, hash: contentHash(), ...(this.token ? { token: this.token } : {}) });
      };
      ws.onmessage = e => {
        if (this.ws !== ws) return;
        let m: In;
        try {
          m = JSON.parse(String(e.data)) as In;
        } catch {
          return;
        }
        if (m.t === 'welcome') {
          welcomed = true;
          clearTimeout(timer);
        }
        this.handle(m);
        if (m.t === 'welcome') resolve();
      };
      ws.onerror = () => undefined;
      ws.onclose = () => {
        clearTimeout(timer);
        if (this.ws !== ws) {
          reject(new Error('replaced'));
          return;
        }
        this.ws = null;
        this.stopBeat();
        if (welcomed) this.dropped();
        else reject(new Error(WAKE));
      };
    });
  }
  private handle(raw: In) {
    const m = raw as unknown as Shared<Room>;
    switch (m.t) {
      case 'welcome':
        this.waking = false;
        this.resuming = !!this.token;
        this.serverOffset = m.serverTime - Date.now();
        this.startBeat();
        if (this.resuming) this.ping();
        else this.setLink('open', null);
        break;
      case 'pong':
        this.pong(m.n);
        // messages arrive in order: a resumed seat is announced before this answer, so its absence means the seat is gone
        if (this.resuming) {
          this.giveUp(TEXT.seatGone);
          return;
        }
        break;
      case 'room': {
        const before = this.room;
        if (m.token) this.token = m.token;
        this.room = m.room;
        if (this.resuming) {
          this.resuming = false;
          this.tries = 0;
          this.link = 'open';
          this.error = null;
          this.onLink();
        }
        this.onRoom(m.room, before);
        break;
      }
      case 'error':
        this.error = this.spec.words[m.code] ?? m.msg;
        if (this.spec.fatal.includes(m.code)) this.wantOpen = false;
        break;
    }
    if (this.receive(raw) !== false) this.emit();
  }

  private startBeat() {
    this.stopBeat();
    this.beat = setInterval(() => {
      if (this.pings.size >= LINK.missedPings) this.stalled();
      else this.ping();
    }, this.spec.pingMs);
  }
  private stopBeat() {
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    this.pings.clear();
  }
  private ping() {
    this.pings.set(++this.pingN, performance.now());
    this.raw({ t: 'ping', n: this.pingN });
  }
  private pong(n: number) {
    const sent = this.pings.get(n);
    if (sent === undefined) return;
    const r = performance.now() - sent;
    this.rtt = Math.round(this.rtt ? this.rtt * 0.6 + r * 0.4 : r);
    for (const k of this.pings.keys()) if (k <= n) this.pings.delete(k);
  }
  /** A dead network may not report the closed socket for minutes: let go of it and take the seat back on a new one. */
  private stalled() {
    const ws = this.ws;
    this.ws = null;
    this.stopBeat();
    ws?.close();
    this.dropped();
  }
  private dropped() {
    this.resuming = false;
    if (this.wantOpen && this.canResume()) {
      this.setLink('reconnecting');
      this.resumeSoon();
    } else {
      this.token = '';
      this.setLink('closed');
    }
  }
  private resumeSoon() {
    if (this.retry || !this.wantOpen) return;
    if (this.tries >= LINK.resumeTries) {
      this.giveUp(TEXT.lost);
      return;
    }
    const wait = Math.min(LINK.resumeMaxMs, LINK.resumeFirstMs * 2 ** this.tries++);
    this.retry = setTimeout(() => {
      this.retry = null;
      this.open(LINK.resumeAttemptMs).catch(() => {
        if (this.wantOpen) this.resumeSoon();
        else if (this.link === 'reconnecting') this.setLink('closed');
      });
    }, wait);
  }
  private giveUp(why: string) {
    this.shut();
    this.token = '';
    this.setLink('closed', why);
  }
  private shut() {
    this.wantOpen = false;
    this.resuming = false;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.stopBeat();
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }

  private raw(m: object): boolean {
    if (this.ws?.readyState !== 1) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }
  /** Returns false when there is no open connection to carry the message. */
  send(m: Out): boolean {
    return this.raw(m);
  }
  /** Give up the seat but stay connected to the server. */
  leave() {
    this.raw({ t: 'leave' });
    this.room = null;
    this.token = '';
    this.tries = 0;
    this.emit();
  }
  /** Give up the seat and the connection. */
  close() {
    this.raw({ t: 'leave' });
    this.shut();
    this.token = '';
    this.setLink('closed');
  }
  serverNow() {
    return Date.now() + this.serverOffset;
  }
}
