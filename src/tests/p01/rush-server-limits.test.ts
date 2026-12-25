// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import { PROTOCOL_VERSION } from '../../net/protocol';

type Msg = { t: string; [k: string]: unknown };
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
      if (Date.now() - t0 > ms) throw new Error(`timeout; got ${msgs.map(x => x.t).join(',')}`);
      await new Promise(r => setTimeout(r, 20));
    }
  };
  const wait = async (f: (m: Msg) => boolean, ms = 4000) => {
    await until(() => msgs.some(f), ms);
    return msgs.find(f)!;
  };
  return { ws, msgs, send, wait, until, isClosed: () => closed };
}
const hello = async (c: Awaited<ReturnType<typeof client>>, name = 'P') => {
  c.send({ t: 'hello', v: PROTOCOL_VERSION, name });
  await c.wait(m => m.t === 'welcome');
};

describe('P01 Rush co-op endpoint limits', () => {
  it('caps connections per address', async () => {
    const srv = await startServer({ port: 0, maxPerIp: 2, legends: false });
    try {
      const a = await client(srv.port),
        b = await client(srv.port),
        c = await client(srv.port);
      expect((await c.wait(m => m.t === 'error')).code).toBe('server_full');
      await c.until(c.isClosed);
      a.ws.close();
      await a.until(a.isClosed);
      await new Promise(r => setTimeout(r, 100));
      const d = await client(srv.port);
      await hello(d);
      expect(d.msgs.some(m => m.code === 'server_full')).toBe(false);
      void b;
    } finally {
      srv.close();
    }
  });
  it('closes a socket that never says hello', async () => {
    const srv = await startServer({ port: 0, helloMs: 150, legends: false });
    try {
      const a = await client(srv.port);
      await a.until(a.isClosed, 3000);
      expect(a.msgs.some(m => m.t === 'error' && m.msg === 'no hello')).toBe(true);
      const b = await client(srv.port);
      await hello(b);
      await new Promise(r => setTimeout(r, 300));
      expect(b.isClosed()).toBe(false);
    } finally {
      srv.close();
    }
  });
  it('locks an address out of joining after repeated wrong codes, and a real code is refused while locked', async () => {
    const srv = await startServer({ port: 0, guessFails: 3, guessLockMs: 60_000, legends: false });
    try {
      const host = await client(srv.port);
      await hello(host, 'Host');
      host.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
      const code = (await host.wait(m => m.t === 'room')).code as string;
      const g = await client(srv.port);
      await hello(g, 'Guess');
      for (const bad of ['AAAAA', 'BBBBB', 'CCCCC']) {
        g.msgs.length = 0;
        g.send({ t: 'join', code: bad, hero: 'ren' });
        expect((await g.wait(m => m.t === 'error')).code).toBe('no_room');
      }
      g.msgs.length = 0;
      g.send({ t: 'join', code, hero: 'ren' });
      expect((await g.wait(m => m.t === 'error')).code).toBe('locked');
      expect(srv.rooms.get(code)!.players.length).toBe(1);
    } finally {
      srv.close();
    }
  });
  it('a silent lobby is closed with its sockets and tokens; activity keeps a lobby open', async () => {
    const srv = await startServer({ port: 0, lobbyIdleMs: 400, reapMs: 100, legends: false });
    try {
      const quiet = await client(srv.port);
      await hello(quiet, 'Quiet');
      quiet.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
      const qCode = (await quiet.wait(m => m.t === 'room')).code as string;
      const qToken = quiet.msgs.filter(m => m.t === 'welcome').pop()!.token as string;
      const busy = await client(srv.port);
      await hello(busy, 'Busy');
      busy.send({ t: 'create', hero: 'ren', mode: 'classic', arena: 'gloam' });
      const bCode = (await busy.wait(m => m.t === 'room')).code as string;
      const ping = setInterval(() => busy.send({ t: 'ping', n: 1 }), 100);
      try {
        await quiet.until(quiet.isClosed, 3000);
      } finally {
        clearInterval(ping);
      }
      expect(srv.rooms.has(qCode)).toBe(false);
      expect(srv.rooms.has(bCode)).toBe(true);
      expect(busy.isClosed()).toBe(false);
      const back = await client(srv.port);
      back.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Quiet', token: qToken });
      const no = await back.wait(m => m.t === 'error');
      expect(no.code).toBe('resume_refused');
      expect(no.reason).toBe('ended');
      expect(back.msgs.some(m => m.t === 'welcome')).toBe(false); // P02: an explicit refusal, never a silent fresh identity
    } finally {
      srv.close();
    }
  });
});
