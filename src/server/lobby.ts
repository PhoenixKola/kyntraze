/** What every online game on this server shares: who may connect, how fast they may talk, how often they may guess a code, and the random codes and tokens that name rooms and seats. Each game keeps its own rooms, protocol and rules. */
import { randomBytes, randomInt } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { WsConn } from './ws';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** A table code that is not in `taken`. */
export function newCode(taken: { has(code: string): boolean }, length = 6): string {
  for (;;) {
    const code = Array.from({ length }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    if (!taken.has(code)) return code;
  }
}
export const newSeatToken = () => randomBytes(24).toString('hex');
export const newId = () => randomBytes(4).toString('hex');

/** The desktop app and non-browser clients always pass; a non-empty list is exact, an empty one admits any page with a real origin. */
export function originRule(origins: string[] = []): (origin: string | undefined) => boolean {
  const list = origins.filter(Boolean);
  return origin => origin === undefined || origin === 'app://kyntraze' || (list.length ? list.includes(origin) : origin !== 'null');
}
/** JSON response headers that let exactly the asking page read the answer when its origin is allowed. */
export function jsonHeaders(req: IncomingMessage, originOk: (origin: string | undefined) => boolean): Record<string, string> {
  const origin = req.headers.origin;
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    ...(origin && originOk(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
  };
}

/** Too many wrong codes from one address inside `windowMs` lock that address out for `lockMs`. */
export function createGuessLock(o: { fails: number; windowMs: number; lockMs: number; now: () => number }) {
  const by = new Map<string, { fails: number[]; lockedUntil: number }>(),
    recent = (g: { fails: number[] }, t: number) => g.fails.filter(x => t - x < o.windowMs);
  return {
    blocked: (ip: string) => (by.get(ip)?.lockedUntil ?? 0) > o.now(),
    note(ip: string) {
      const t = o.now(),
        g = by.get(ip) ?? { fails: [], lockedUntil: 0 };
      g.fails = [...recent(g, t), t];
      if (g.fails.length >= o.fails) {
        g.lockedUntil = t + o.lockMs;
        g.fails = [];
      }
      by.set(ip, g);
    },
    /** forgets every address whose lock and recent misses have both run out */
    sweep() {
      const t = o.now();
      for (const [ip, g] of by) if (g.lockedUntil <= t && !recent(g, t).length) by.delete(ip);
    },
    get size() {
      return by.size;
    },
  };
}

export interface Client {
  c: WsConn;
  ip: string;
  hello: boolean;
  name: string;
  bucket: number;
  last: number;
  strikes: number;
  open: boolean;
}
export interface ConnectionOpts<M, C extends Client> {
  maxConns: number;
  maxPerIp: number /** message allowance: a burst and a steady rate per second */;
  burst: number;
  perSec: number;
  /** ms a new socket has to say hello */ hello: number /** malformed messages forgiven before the socket is closed */;
  malformed?: number;
  /** ms without a single message after which the peer counts as dead (off when absent) */ silence?: number;
  /** a socket with more unsent bytes than this is dropped */ maxBuffered?: number;
  /** read the client address from the last X-Forwarded-For entry (only behind your own proxy) */ trustProxy?: boolean;
  now: () => number;
  parse(text: string): M | null;
  /** the fields this game adds to a client */ extra(): Omit<C, keyof Client>;
  message(cl: C, m: M): void;
  closed(cl: C): void;
}
/** Accepts sockets for one game: caps, per-address counts, hello timeout, rate limit, malformed-message strikes, dead-peer cut-off. */
export function createConnections<M, C extends Client>(o: ConnectionOpts<M, C>) {
  const conns = new Set<C>(),
    perIp = new Map<string, number>();
  const send = (cl: C | null, m: object): number => {
    if (!cl?.open) return 0;
    if (o.maxBuffered !== undefined && cl.c.buffered > o.maxBuffered) {
      cl.open = false;
      cl.c.close(1013);
      return 0;
    }
    const text = JSON.stringify(m);
    cl.c.send(text);
    return text.length;
  };
  const err = (cl: C, code: string, msg: string) => {
    send(cl, { t: 'error', code, msg });
  };
  const accept = (c: WsConn, req: IncomingMessage) => {
    const ip =
      (o.trustProxy
        ? String(req.headers['x-forwarded-for'] ?? '')
            .split(',')
            .pop()
            ?.trim()
        : '') ||
      c.remote ||
      'unknown';
    if (conns.size >= o.maxConns || (perIp.get(ip) ?? 0) >= o.maxPerIp) return refuse(c, 'server_full', 'Too many connections');
    const cl = { c, ip, hello: false, name: '', bucket: o.burst, last: o.now(), strikes: 0, open: true, ...o.extra() } as C;
    conns.add(cl);
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    const hello = setTimeout(() => {
      if (!cl.hello) {
        err(cl, 'bad_state', 'no hello');
        c.close(1008);
      }
    }, o.hello);
    hello.unref?.();
    let heardAt = o.now();
    const quiet = o.silence;
    const silence =
      quiet === undefined
        ? null
        : setInterval(
            () => {
              if (o.now() - heardAt > quiet) c.close(1001);
            },
            Math.min(5000, quiet / 2),
          );
    silence?.unref?.();
    c.onMessage = text => {
      const t = (heardAt = o.now());
      cl.bucket = Math.min(o.burst, cl.bucket + ((t - cl.last) / 1000) * o.perSec);
      cl.last = t;
      if (--cl.bucket < 0) {
        if (++cl.strikes > 3) {
          err(cl, 'rate_limit', 'slow down');
          c.close(1008);
        }
        return;
      }
      const m = o.parse(text);
      if (!m) {
        err(cl, 'bad_message', 'malformed message');
        if (++cl.strikes > (o.malformed ?? 12)) c.close(1003);
        return;
      }
      o.message(cl, m);
    };
    c.onClose = () => {
      cl.open = false;
      clearTimeout(hello);
      if (silence) clearInterval(silence);
      conns.delete(cl);
      const n = (perIp.get(ip) ?? 1) - 1;
      if (n <= 0) perIp.delete(ip);
      else perIp.set(ip, n);
      o.closed(cl);
    };
  };
  /** the process is about to stop: everyone hears why, then every socket is closed */
  const farewell = (msg: string) => {
    for (const cl of conns) err(cl, 'bad_state', msg);
    for (const cl of [...conns]) cl.c.close(1001);
  };
  return { accept, conns, send, err, farewell };
}
/** Tells a socket why it cannot stay, then closes it. */
export function refuse(c: WsConn, code: string, msg: string) {
  c.send(JSON.stringify({ t: 'error', code, msg }));
  c.close(1013);
}
