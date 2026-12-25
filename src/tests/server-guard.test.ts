// @vitest-environment node
import { connect } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startServer } from '../server';
import { faults, guard, installProcessGuard } from '../server/guard';
import { PROTOCOL_VERSION } from '../net/protocol';

type Msg = { t: string; [k: string]: unknown };
async function client(port: number, path = '') {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`),
    msgs: Msg[] = [];
  let closed = 0;
  ws.onmessage = e => msgs.push(JSON.parse(String(e.data)));
  ws.onclose = e => {
    closed = e.code;
  };
  await new Promise<void>((res, rej) => {
    ws.onopen = () => res();
    ws.onerror = () => rej(new Error('ws error'));
  });
  return {
    ws,
    msgs,
    closed: () => closed,
    send: (m: object) => ws.send(JSON.stringify(m)),
    wait: (f: (m: Msg) => boolean) =>
      vi.waitFor(() => {
        const m = msgs.find(f);
        if (!m) throw new Error('not yet');
        return m;
      }, 4000),
  };
}
const raw = (port: number, text: string) =>
  new Promise<string>(res => {
    let out = '';
    const s = connect(port, '127.0.0.1', () => s.write(text));
    s.on('data', d => {
      out += d;
    });
    s.on('close', () => res(out));
    s.on('error', () => res(out));
    setTimeout(() => s.destroy(), 400);
  });
const duo = async (port: number) => {
  const a = await client(port),
    b = await client(port);
  for (const c of [a, b]) {
    c.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'P' });
    await c.wait(m => m.t === 'welcome');
  }
  a.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
  const code = (await a.wait(m => m.t === 'room')).code as string;
  b.send({ t: 'join', code, hero: 'ren' });
  await b.wait(m => m.t === 'room');
  a.send({ t: 'ready', ready: true });
  b.send({ t: 'ready', ready: true });
  await a.wait(m => m.t === 'snap');
  return { a, b, code };
};
afterEach(() => vi.restoreAllMocks());

describe('server fault containment', () => {
  it('a request or upgrade for an address that is not a URL is refused, and the server lives on', async () => {
    const srv = await startServer({ port: 0 });
    try {
      expect(await raw(srv.port, 'GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n')).toContain('400');
      await raw(
        srv.port,
        'GET // HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n',
      );
      expect((await fetch(`http://127.0.0.1:${srv.port}/health`)).status).toBe(200);
    } finally {
      srv.close();
    }
  });
  it('a run that breaks is closed with a message; the run beside it keeps going', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined),
      srv = await startServer({ port: 0 });
    try {
      const bad = await duo(srv.port),
        good = await duo(srv.port),
        before = faults.count;
      (srv.rooms.get(bad.code)!.sim as unknown as { step: () => void }).step = () => {
        throw new Error('broken run');
      };
      expect((await bad.a.wait(m => m.t === 'error')).msg).toMatch(/Something broke/);
      await vi.waitFor(() => expect(bad.b.closed()).toBeGreaterThan(0));
      expect(srv.rooms.has(bad.code)).toBe(false);
      expect(faults.count).toBe(before + 1);
      expect(log).toHaveBeenCalledTimes(1);
      const n = good.a.msgs.length;
      await vi.waitFor(() => expect(good.a.msgs.length).toBeGreaterThan(n + 5));
      expect(srv.rooms.has(good.code)).toBe(true);
    } finally {
      srv.close();
    }
  }, 20_000);
  it('a message that breaks a handler closes that connection only', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const srv = await startServer({ port: 0 });
    try {
      const x = await duo(srv.port),
        y = await duo(srv.port);
      (srv.rooms.get(x.code) as unknown as { handle: () => void }).handle = () => {
        throw new Error('broken handler');
      };
      x.a.send({ t: 'ready', ready: true });
      await vi.waitFor(() => expect(x.a.closed()).toBe(1011));
      expect(y.a.closed()).toBe(0);
    } finally {
      srv.close();
    }
  }, 20_000);
  it('a fault inside a room of the other four games drops that room only', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const srv = await startServer({
      port: 0,
      arena: { tickMs: 20 },
      beasts: { tickMs: 20 },
      convergence: { tickMs: 20 } as never,
      legends: { tickMs: 20 } as never,
    });
    try {
      for (const m of [srv.arena, srv.beasts, srv.convergence, srv.legends!]) {
        const rooms = m.rooms as unknown as Map<string, object>,
          seats = { seats: [null, null], players: [null, null, null, null, null, null], humans: [null, null] };
        rooms.set('BROKE', {
          ...seats,
          code: 'BROKE',
          get state() {
            throw new Error('broken room');
          },
        });
        await vi.waitFor(() => expect(rooms.has('BROKE')).toBe(false), 4000);
      }
      expect((await fetch(`http://127.0.0.1:${srv.port}/health`)).status).toBe(200);
    } finally {
      srv.close();
    }
  }, 20_000);
  it('a cleanup that also throws is contained, and endless uncaught errors end the process', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(
      guard(
        'x',
        () => {
          throw new Error('1');
        },
        () => {
          throw new Error('2');
        },
      ),
    ).toBe(false);
    const prev = process.listeners('uncaughtException'),
      exit = vi.fn(),
      off = installProcessGuard(3, 60_000, exit),
      mine = process.listeners('uncaughtException').find(l => !prev.includes(l))!;
    for (let i = 0; i < 3; i++) mine(new Error('e'), 'uncaughtException');
    expect(exit).not.toHaveBeenCalled();
    mine(new Error('e'), 'uncaughtException');
    expect(exit).toHaveBeenCalledWith(1);
    off();
  });
});
