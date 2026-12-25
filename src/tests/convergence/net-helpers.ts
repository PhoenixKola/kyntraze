/** Shared helpers for the Convergence online tests: real sockets, an injected logical clock and a small scripted player. */
import {
  CV_PROTOCOL,
  contentHash,
  type ServerMsg,
  type View,
  type FightMsg,
  type ResultMsg,
  type OverMsg,
} from '../../convergence/net/protocol';
import { NEAR_CELLS } from '../../convergence/core/hex';

export type Msg = ServerMsg & Record<string, any>;
export interface Cl {
  ws: WebSocket;
  msgs: Msg[];
  raw: string[];
  send: (m: object) => void;
  sendRaw: (s: string) => void;
  wait: (f: (m: Msg) => boolean, ms?: number) => Promise<Msg>;
  last: (t: string) => Msg | undefined;
  view: View | null;
  rev: number;
  closed: boolean;
  token: string;
  room: any;
  fights: FightMsg[];
  results: ResultMsg[];
  over: OverMsg | null;
  rids: number;
  close: () => void;
  bytes: number;
}
export async function client(port: number, name = 'Conductor', hello: object | null = {}, path = '/convergence'): Promise<Cl> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  const c: Cl = {
    ws,
    msgs: [],
    raw: [],
    send: m => ws.send(JSON.stringify(m)),
    sendRaw: s => ws.send(s),
    wait: null as never,
    last: t => [...c.msgs].reverse().find(m => m.t === t),
    view: null,
    rev: 0,
    closed: false,
    token: '',
    room: null,
    fights: [],
    results: [],
    over: null,
    rids: 0,
    close: () => ws.close(),
    bytes: 0,
  };
  ws.onmessage = e => {
    const text = String(e.data);
    c.raw.push(text);
    c.bytes += text.length;
    const m = JSON.parse(text) as Msg;
    c.msgs.push(m);
    if (m.t === 'room') {
      c.room = m.room;
      if (m.token) c.token = m.token;
    }
    if (m.t === 'state') {
      c.view = m.view;
      c.rev = Math.max(c.rev, m.rev);
    }
    if (m.t === 'fight') c.fights.push(m as unknown as FightMsg);
    if (m.t === 'result') {
      c.results.push(m as unknown as ResultMsg);
      c.view = (m as any).view;
      c.rev = Math.max(c.rev, m.rev);
    }
    if (m.t === 'over') {
      c.over = m as unknown as OverMsg;
      c.view = (m as any).view;
      c.rev = Math.max(c.rev, m.rev);
    }
  };
  ws.onclose = () => {
    c.closed = true;
  };
  c.wait = async (f, ms = 8000) => {
    const t0 = Date.now();
    for (;;) {
      const m = c.msgs.find(f);
      if (m) return m;
      if (c.closed && Date.now() - t0 > 50)
        throw new Error(
          'closed while waiting; got ' +
            c.msgs
              .slice(-4)
              .map(x => x.t + ((x as any).code ? ':' + (x as any).code : ''))
              .join(','),
        );
      if (Date.now() - t0 > ms)
        throw new Error(
          'timeout; got ' +
            c.msgs
              .slice(-4)
              .map(x => x.t + ((x as any).code ? ':' + (x as any).code : ''))
              .join(','),
        );
      await new Promise(r => setTimeout(r, 2));
    }
  };
  await new Promise<void>((res, rej) => {
    ws.onopen = () => res();
    ws.onerror = () => rej(new Error('ws error'));
  });
  if (hello) {
    c.send({ t: 'hello', v: CV_PROTOCOL, name, hash: contentHash(), ...hello });
    await c.wait(m => m.t === 'welcome' || m.t === 'error');
  }
  return c;
}
export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
export async function until(f: () => boolean, ms = 10000, what = 'condition') {
  const t0 = Date.now();
  while (!f()) {
    if (Date.now() - t0 > ms) throw new Error('timeout waiting for ' + what);
    await sleep(3);
  }
}

/** an injected logical clock: the server reads `now()`, a driver moves it forward faster than real time */
export function makeClock(start = 1_000_000) {
  let t = start,
    h: ReturnType<typeof setInterval> | null = null;
  return {
    now: () => t,
    set: (v: number) => {
      t = v;
    },
    add: (d: number) => {
      t += d;
    },
    start(step = 250, every = 3) {
      if (!h)
        h = setInterval(() => {
          t += step;
        }, every);
    },
    stop() {
      if (h) clearInterval(h);
      h = null;
    },
  };
}
export const FAST = { prepFirst: 6000, prep: 4000, results: 800, settle: 400, grace: 20_000, abandon: 60_000 };

export async function lobby(port: number, n: number, names?: string[], cfg: { arena?: string; difficulty?: string } = {}) {
  const host = await client(port, names?.[0] ?? 'Host');
  host.send({ t: 'create', arena: cfg.arena ?? 'aether', difficulty: cfg.difficulty ?? 'initiate' });
  await host.wait(m => m.t === 'room');
  const code = host.room.code as string,
    cs = [host];
  for (let i = 1; i < n; i++) {
    const c = await client(port, names?.[i] ?? `Guest${i}`);
    c.send({ t: 'join', code });
    await c.wait(m => m.t === 'room');
    cs.push(c);
  }
  return { code, cs, host };
}
export async function startRoom(cs: Cl[]) {
  for (const c of cs.slice(1)) c.send({ t: 'ready', ready: true });
  await until(() => cs[0].room?.canStart, 5000, 'canStart');
  cs[0].send({ t: 'start' });
  for (const c of cs) await c.wait(m => m.t === 'state' && (m as any).view?.round === 1, 8000);
}
/** one round of a modest scripted turn: try every shop slot, deploy what fits, take the first reward, press Ready */
export function playTurn(c: Cl, ready = true) {
  const v = c.view;
  if (!v || v.phase !== 'prep' || v.me.eliminated) return;
  const rid = () => `${c.rids++}-${Math.random().toString(36).slice(2, 8)}`;
  const send = (body: object) => c.send({ t: 'intent', rid: rid(), rev: c.rev, body });
  if (v.me.pending.length) send({ type: 'choose', index: 0 });
  for (let s = 0; s < 5; s++) send({ type: 'buy', slot: s });
  const taken = new Set(Object.keys(v.me.board).map(Number));
  let cells = NEAR_CELLS.filter(x => !taken.has(x));
  for (const uid of Object.keys(v.me.pieces).map(Number)) {
    if (Object.values(v.me.board).includes(uid) || !cells.length) continue;
    send({ type: 'place', uid, cell: cells[0] });
    cells = cells.slice(1);
  }
  if (ready) send({ type: 'lockin', on: true });
}
/** plays every prep of a client automatically; returns a stopper */
export function autoplay(c: Cl, ready = true) {
  let lastRound = -1,
    lastPhase = '';
  const t = setInterval(() => {
    const v = c.view;
    if (!v || c.closed) return;
    if (v.phase === 'prep' && (v.round !== lastRound || lastPhase !== 'prep')) {
      lastRound = v.round;
      lastPhase = 'prep';
      playTurn(c, ready);
    } else if (v.phase !== 'prep') lastPhase = v.phase;
  }, 4);
  return () => clearInterval(t);
}
/** every JSON key path in a frame, to scan for fields a seat must never receive */
export function keyPaths(x: unknown, p = '', out: string[] = []): string[] {
  if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x as object)) {
      const q = Array.isArray(x) ? p : p ? `${p}.${k}` : k;
      out.push(q);
      keyPaths(v, q, out);
    }
  return out;
}
