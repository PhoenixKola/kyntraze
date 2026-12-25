// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { connect, type Socket } from 'node:net';
import { randomBytes } from 'node:crypto';
import { startServer } from '../../server';
import { PROTOCOL_VERSION } from '../../net/protocol';

type Msg = { t: string; [k: string]: unknown };
type Srv = Awaited<ReturnType<typeof startServer>>;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
async function client(port: number) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`),
    msgs: Msg[] = [];
  let closed = false;
  ws.onmessage = e => msgs.push(JSON.parse(String(e.data)));
  ws.onclose = () => {
    closed = true;
  };
  await new Promise<void>((res, rej) => {
    ws.onopen = () => res();
    ws.onerror = () => rej(new Error('ws error'));
  });
  const send = (m: object) => ws.send(JSON.stringify(m));
  const until = async (f: () => boolean, ms = 4000) => {
    const t0 = Date.now();
    while (!f()) {
      if (Date.now() - t0 > ms) throw new Error(`timeout; got ${msgs.map(x => x.t + (x.code ? ':' + x.code : '')).join(',')}`);
      await sleep(15);
    }
  };
  const wait = async (f: (m: Msg) => boolean, ms = 4000) => {
    await until(() => msgs.some(f), ms);
    return msgs.find(f)!;
  };
  return { ws, msgs, send, wait, until, isClosed: () => closed };
}
type C = Awaited<ReturnType<typeof client>>;
const hello = async (c: C, name: string, token?: string) => {
  c.send({ t: 'hello', v: PROTOCOL_VERSION, name, ...(token ? { token } : {}) });
  return (await c.wait(m => m.t === 'welcome')).token as string;
};
/** P02: a resume that cannot bind gets an explicit refusal with a reason, never a fresh welcome that looks like success. */
const refused = async (c: C, name: string, token: string) => {
  c.send({ t: 'hello', v: PROTOCOL_VERSION, name, token });
  const e = await c.wait(m => m.t === 'error' && m.code === 'resume_refused');
  expect(c.msgs.some(m => m.t === 'welcome')).toBe(false);
  return e.reason as string;
};
const lastToken = (c: C) => c.msgs.filter(m => m.t === 'welcome' && m.token).pop()!.token as string;

/** A raw RFC 6455 client that keeps writing after the server closed it: the only way to deliver "late" frames from a replaced socket. */
async function rawClient(port: number) {
  const sock: Socket = connect(port, '127.0.0.1');
  await new Promise<void>(r => sock.once('connect', () => r()));
  sock.write(
    `GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
  );
  let buf = '';
  await new Promise<void>(r => {
    const on = (d: Buffer) => {
      buf += d.toString('latin1');
      if (buf.includes('\r\n\r\n')) {
        sock.off('data', on);
        r();
      }
    };
    sock.on('data', on);
  });
  sock.on('error', () => undefined);
  const send = (m: object) => {
    const p = Buffer.from(JSON.stringify(m)),
      mask = randomBytes(4),
      h = p.length < 126 ? Buffer.from([0x81, 0x80 | p.length]) : Buffer.from([0x81, 0x80 | 126, p.length >> 8, p.length & 255]);
    for (let i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
    if (!sock.destroyed) sock.write(Buffer.concat([h, mask, p]));
  };
  return { sock, send };
}

async function lobby(srv: Srv) {
  const a = await client(srv.port);
  await hello(a, 'Ana');
  a.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
  const code = (await a.wait(m => m.t === 'room')).code as string;
  const b = await client(srv.port);
  await hello(b, 'Ben');
  b.send({ t: 'join', code, hero: 'ren' });
  await b.wait(m => m.t === 'room');
  return { a, b, code, room: srv.rooms.get(code)!, ta: lastToken(a), tb: lastToken(b) };
}
async function running(srv: Srv) {
  const l = await lobby(srv);
  l.a.send({ t: 'ready', ready: true });
  l.b.send({ t: 'ready', ready: true });
  await l.a.wait(m => m.t === 'snap');
  await l.b.wait(m => m.t === 'snap');
  expect(l.room.state).toBe('running');
  return l;
}
const opts = { port: 0, legends: false as const };

describe('P01 closeout: Rush reconnect authority', () => {
  it('an explicit lobby leave revokes the token; a replay is refused as left and cannot touch the room or a later member', async () => {
    const srv = await startServer(opts);
    try {
      const { a, b, code, room, tb } = await lobby(srv);
      b.send({ t: 'leave' });
      await a.until(() => room.players.length === 1);
      expect(srv.tokens.has(tb)).toBe(false);
      const ghost = await client(srv.port);
      expect(await refused(ghost, 'Ghost', tb)).toBe('left');
      ghost.send({ t: 'ready', ready: true });
      expect((await ghost.wait(m => m.t === 'error' && m.code === 'bad_state')).code).toBe('bad_state');
      const c = await client(srv.port);
      await hello(c, 'Cid');
      c.send({ t: 'join', code, hero: 'sora' });
      await c.wait(m => m.t === 'room');
      expect(room.players.map(p => p.name)).toEqual(['Ana', 'Cid']);
      expect(room.players[1].slot).toBe(1);
      a.send({ t: 'ready', ready: true });
      c.send({ t: 'ready', ready: true });
      await c.wait(m => m.t === 'snap');
      ghost.send({ t: 'pause', on: true });
      await sleep(150);
      expect(room.sim!.state.phase).toBe('running');
    } finally {
      srv.close();
    }
  });

  it('a lobby disconnect holds the seat (ready cleared) for the lobby grace; past it the seat goes and the token is refused as expired (P02 policy)', async () => {
    const srv = await startServer({ ...opts, lobbyGraceMs: 400 });
    try {
      const { a, b, room, tb } = await lobby(srv);
      b.ws.close();
      await a.until(() => room.players[1]?.conn === null);
      expect(room.players.length).toBe(2);
      expect(srv.tokens.has(tb)).toBe(true);
      await a.until(() => room.players.length === 1, 3000);
      expect(srv.tokens.has(tb)).toBe(false);
      const back = await client(srv.port);
      expect(await refused(back, 'Ben', tb)).toBe('expired');
      expect(room.players.length).toBe(1);
    } finally {
      srv.close();
    }
  });

  it('a running player who loses the connection reconnects into the same slot and receives snapshots again', async () => {
    const srv = await startServer(opts);
    try {
      const { b, room, tb } = await running(srv);
      b.ws.close();
      await b.until(() => room.players[1].conn === null);
      const b2 = await client(srv.port);
      expect(await hello(b2, 'Ben', tb)).toBe(tb);
      expect(room.players.length).toBe(2);
      expect(room.players[1].conn).not.toBeNull();
      const n = b2.msgs.length;
      await b2.until(() => b2.msgs.slice(n).some(m => m.t === 'snap'));
      expect((b2.msgs.filter(m => m.t === 'snap').pop()!.s as { you?: number }).you ?? 1).toBe(1);
    } finally {
      srv.close();
    }
  });

  it('a replacing socket takes over at once; the replaced socket is closed and its late close and frames are ignored', async () => {
    const srv = await startServer(opts);
    try {
      const { room, tb } = await running(srv);
      // put Ben on a raw socket we control, then replace it
      const old = await rawClient(srv.port);
      old.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Ben', token: tb });
      await sleep(150);
      const oldConn = room.players[1].conn;
      expect(oldConn).not.toBeNull();
      const b2 = await client(srv.port);
      expect(await hello(b2, 'Ben', tb)).toBe(tb);
      const cur = room.players[1].conn;
      expect(cur).not.toBe(oldConn);
      expect(oldConn!.closed).toBe(true);
      // frames that still arrive on the replaced socket: pause, a leave and a pick must all do nothing
      old.send({ t: 'pause', on: true });
      old.send({ t: 'input', seq: 9e6, i: { x: 1, y: 0, dash: true, q: true, f: true, beam: false, sphere: false } });
      old.send({ t: 'leave' });
      await sleep(200);
      expect(room.sim!.state.phase).toBe('running');
      expect(room.state).toBe('running');
      expect(room.players[1].conn).toBe(cur);
      expect(room.players[1].lastSeq).toBeLessThan(9e6);
      old.sock.destroy();
      await sleep(100);
      expect(room.players[1].conn).toBe(cur);
      expect(srv.tokens.has(tb)).toBe(true);
      const n = b2.msgs.length;
      await b2.until(() => b2.msgs.slice(n).some(m => m.t === 'snap'));
    } finally {
      srv.close();
    }
  });

  it('two concurrent reconnects with one token leave exactly one active command source and no duplicate slot', async () => {
    const srv = await startServer(opts);
    try {
      const { b, room, tb } = await running(srv);
      b.ws.close();
      await b.until(() => room.players[1].conn === null);
      const x = await client(srv.port),
        y = await client(srv.port);
      x.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Ben', token: tb });
      y.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Ben', token: tb });
      await x.wait(m => m.t === 'welcome');
      await y.wait(m => m.t === 'welcome');
      await sleep(200);
      expect(room.players.length).toBe(2);
      expect([x.isClosed(), y.isClosed()].filter(Boolean).length).toBe(1);
      const live = x.isClosed() ? y : x;
      const n = live.msgs.length;
      await live.until(() => live.msgs.slice(n).some(m => m.t === 'snap'));
      expect(room.players.filter(p => p.conn).length).toBe(2);
    } finally {
      srv.close();
    }
  });

  it('wrong and foreign tokens never bind; an ended room only hands its stored result back inside the keep window, then refuses as ended', async () => {
    const srv = await startServer({ ...opts, endedKeepMs: 500 });
    try {
      const r1 = await running(srv);
      const w = await client(srv.port);
      expect(await refused(w, 'W', randomBytes(24).toString('hex'))).toBe('unknown');
      w.send({ t: 'pause', on: true });
      expect((await w.wait(m => m.t === 'error' && m.code === 'bad_state')).code).toBe('bad_state');
      r1.room.finish();
      const res = await r1.a.wait(m => m.t === 'result');
      const late = await client(srv.port);
      expect(await hello(late, 'Ana', r1.ta)).toBe(r1.ta);
      const again = await late.wait(m => m.t === 'result');
      expect(again).toEqual(res);
      expect(srv.store.size()).toBe(1); // the same immutable result, never settled twice
      late.send({ t: 'input', seq: 1, i: { x: 1, y: 0, dash: false, q: false, f: false, beam: false, sphere: false } });
      await sleep(50);
      expect(r1.room.state).toBe('ended');
      await late.until(() => !srv.rooms.has(r1.code), 3000);
      const later = await client(srv.port);
      expect(await refused(later, 'Ana', r1.ta)).toBe('ended');
    } finally {
      srv.close();
    }
  });

  it('a running leave ends the run for both, revokes the token and cannot be replayed', async () => {
    const srv = await startServer(opts);
    try {
      const { a, b, room, tb } = await running(srv);
      b.send({ t: 'leave' });
      expect((await a.wait(m => m.t === 'error')).code).toBe('partner_left');
      expect(room.state).toBe('ended');
      expect(srv.tokens.has(tb)).toBe(false);
      const back = await client(srv.port);
      expect(await refused(back, 'Ben', tb)).toBe('left');
    } finally {
      srv.close();
    }
  });

  it('repeated create/leave cycles leave no rooms or tokens behind', async () => {
    const srv = await startServer(opts);
    try {
      const a = await client(srv.port);
      await hello(a, 'Ana');
      for (let i = 0; i < 25; i++) {
        a.msgs.length = 0;
        a.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
        await a.wait(m => m.t === 'room');
        a.send({ t: 'leave' });
        await a.until(() => srv.rooms.size === 0);
      }
      expect(srv.tokens.size).toBe(0);
      expect(a.isClosed()).toBe(false);
    } finally {
      srv.close();
    }
  });

  it('a full two-player run settles once with one verified result each; forged result messages are refused', async () => {
    const srv = await startServer(opts);
    try {
      const { a, b, room } = await running(srv);
      a.send({ t: 'result', won: true, seconds: 1, kills: 999, score: 9e9 });
      expect((await a.wait(m => m.t === 'error')).code).toBe('bad_message');
      a.send({ t: 'input', seq: 1, i: { x: 1, y: 0, dash: false, q: false, f: false, beam: false, sphere: false } });
      await sleep(100);
      room.sim!.state.phase = 'dead';
      await a.wait(m => m.t === 'result');
      await b.wait(m => m.t === 'result');
      room.finish();
      await sleep(100);
      expect(a.msgs.filter(m => m.t === 'result').length).toBe(1);
      expect(b.msgs.filter(m => m.t === 'result').length).toBe(1);
      expect(a.msgs.find(m => m.t === 'result')!.verified).toBe(true);
      expect(srv.store.size()).toBe(1);
    } finally {
      srv.close();
    }
  });
});
