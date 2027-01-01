// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startServer } from '../server';
import { createGuessLock, originRule } from '../server/lobby';
import { Store } from '../server/store';
import { attachWs, type WsConn } from '../server/ws';
import { expeditionPlan } from '../b22/plan';
import { PROTOCOL_VERSION } from '../net/protocol';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const open: { close(): void }[] = [];
afterEach(() => {
  for (const s of open.splice(0)) s.close();
});
const server = async (o: Parameters<typeof startServer>[0] = {}) => {
  const s = await startServer({ port: 0, ...o });
  open.push(s);
  return s;
};
const talk = async (url: string) => {
  const ws = new WebSocket(url),
    msgs: { t: string; [k: string]: unknown }[] = [];
  let closed = false;
  ws.onmessage = e => msgs.push(JSON.parse(String(e.data)));
  ws.onclose = () => {
    closed = true;
  };
  await new Promise<void>((ok, no) => {
    ws.onopen = () => ok();
    ws.onerror = () => no(new Error('no connection'));
  });
  const until = async (f: () => boolean, ms = 4000) => {
    const t0 = Date.now();
    while (!f()) {
      if (Date.now() - t0 > ms) throw new Error(`timeout: ${msgs.map(m => m.t).join()}`);
      await sleep(10);
    }
  };
  return {
    ws,
    msgs,
    until,
    closed: () => closed,
    send: (m: object) => ws.send(JSON.stringify(m)),
    last: (t: string) => msgs.filter(m => m.t === t).at(-1),
  };
};
const frame = (text: string) => {
  const p = Buffer.from(text);
  return Buffer.concat([Buffer.from([0x81, 0x80 | p.length, 0, 0, 0, 0]), p]);
};

describe('a closed socket is finished', () => {
  it('nothing sent after the close is stored or answered', async () => {
    const http = createServer(),
      got: string[] = [];
    let conn: WsConn | null = null;
    attachWs(http, c => {
      conn = c;
      c.onMessage = t => {
        got.push(t);
        if (t === 'bye') c.close(1000);
      };
    });
    await new Promise<void>(r => http.listen(0, r));
    open.push({
      close: () => {
        http.close();
        http.closeAllConnections();
      },
    });
    const sock = connect((http.address() as AddressInfo).port, '127.0.0.1');
    sock.on('error', () => undefined);
    open.push({ close: () => sock.destroy() });
    sock.write(
      'GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n',
    );
    await sleep(60);
    sock.write(Buffer.concat([frame('hi'), frame('bye'), frame('after')]));
    await vi.waitFor(() => expect(got).toContain('bye'));
    await sleep(60);
    sock.write(frame('later'));
    for (let i = 0; i < 40; i++) sock.write(Buffer.alloc(65536, 1));
    await sleep(150);
    expect(got).toEqual(['hi', 'bye']);
    expect(conn!.closed).toBe(true);
    expect((conn as unknown as { buf: Buffer }).buf.length).toBe(0);
  });
});

describe('wrong-code lockout', () => {
  it('locks after the limit, opens again, and forgets the address once both the lock and the misses have run out', () => {
    let t = 0;
    const g = createGuessLock({ fails: 3, windowMs: 1000, lockMs: 5000, now: () => t });
    g.note('a');
    g.note('a');
    expect(g.blocked('a')).toBe(false);
    g.sweep();
    expect(g.size).toBe(1);
    t = 1500;
    g.sweep();
    expect(g.size).toBe(0);
    for (let i = 0; i < 3; i++) g.note('a');
    expect(g.blocked('a')).toBe(true);
    g.sweep();
    expect(g.size).toBe(1);
    t = 6600;
    expect(g.blocked('a')).toBe(false);
    g.sweep();
    expect(g.size).toBe(0);
  });
});

describe('page access to the web answers', () => {
  it('each allowed origin gets its own permission, others get none', async () => {
    const s = await server({ origins: ['https://one.test', 'https://two.test'] }),
      ask = async (origin: string, path = '/leaderboard') =>
        (await fetch(`http://127.0.0.1:${s.port}${path}`, { headers: { Origin: origin } })).headers.get('access-control-allow-origin');
    for (const path of ['/health', '/leaderboard', '/legends/health', '/arena/health', '/beasts/health', '/convergence/health']) {
      expect(await ask('https://one.test', path)).toBe('https://one.test');
      expect(await ask('https://two.test', path)).toBe('https://two.test');
      expect(await ask('https://evil.test', path)).toBeNull();
    }
  });
  it('the desktop app passes any list; an unlisted page never does', () => {
    const ok = originRule(['https://one.test']);
    expect(ok('app://kyntraze')).toBe(true);
    expect(ok('https://one.test')).toBe(true);
    expect(ok('https://x.test')).toBe(false);
    expect(originRule()('https://x.test')).toBe(true);
    expect(originRule()('null')).toBe(false);
  });
});

describe('starting and stopping', () => {
  it('a busy port is a clear failure, not a silent exit', async () => {
    const s = await server();
    await expect(startServer({ port: s.port })).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });
  it('players in every game are told before a restart closes them', async () => {
    const s = await server(),
      all = await Promise.all(['', 'legends', 'convergence', 'beasts', 'arena'].map(p => talk(`ws://127.0.0.1:${s.port}/${p}`)));
    await sleep(30);
    s.shutdown('Back in a minute.');
    for (const c of all) {
      await c.until(() => c.closed());
      expect(c.last('error')).toMatchObject({ msg: 'Back in a minute.' });
    }
  });
});

describe('results store', () => {
  const dir = () => {
    const d = mkdtempSync(join(tmpdir(), 'kynt-'));
    open.push({ close: () => rmSync(d, { recursive: true, force: true }) });
    return d;
  };
  const row = (i: number, score: number) => ({
    runId: `r${i}`,
    mode: 'classic',
    arena: 'gloam',
    party: 2 as const,
    names: ['A', 'B'],
    heroes: ['kai', 'ren'],
    won: false,
    seconds: 1,
    kills: 1,
    score,
    at: i,
  });
  it('a rank below one hundred is still a rank; a result the full board has no room for has none', () => {
    const s = new Store();
    for (let i = 0; i < 150; i++) s.add(row(i, 1000 - i));
    expect(s.add(row(900, 1))).toBe(151);
    expect(s.list('classic', 2, 500)).toHaveLength(100);
    const small = new Store(null, 2);
    small.add(row(1, 50));
    small.add(row(2, 40));
    expect(small.add(row(3, 5))).toBeNull();
    expect(small.add(row(4, 45))).toBe(2);
  });
  it('an unreadable results file is set aside before the first new result replaces it', () => {
    for (const bad of ['{"v":1,"entries":[{"runId":"old"', '[]']) {
      const d = dir(),
        f = join(d, 'results.json');
      writeFileSync(f, bad);
      const s = new Store(f);
      s.add(row(1, 10));
      const aside = readdirSync(d).find(n => n.includes('.corrupt-'))!;
      expect(readFileSync(join(d, aside), 'utf8')).toBe(bad);
      expect(new Store(f).size()).toBe(1);
    }
  });
});

describe('an online Expedition relic', () => {
  it('player one picks, player two is asked next, and an idle player is settled by the clock', async () => {
    const s = await server(),
      url = `ws://127.0.0.1:${s.port}`,
      a = await talk(url),
      b = await talk(url);
    for (const [c, name] of [
      [a, 'Ana'],
      [b, 'Ben'],
    ] as const) {
      c.send({ t: 'hello', v: PROTOCOL_VERSION, name });
      await c.until(() => !!c.last('welcome'));
    }
    a.send({ t: 'create', mode: 'fracture_expedition', arena: 'aetherfall', hero: 'kai' });
    await a.until(() => !!a.last('room'));
    b.send({ t: 'join', code: a.last('room')!.code, hero: 'ren' });
    await b.until(() => !!b.last('room'));
    a.send({ t: 'ready', ready: true });
    b.send({ t: 'ready', ready: true });
    await a.until(() => !!a.last('snap'));
    const room = [...s.rooms.values()][0],
      st = room.sim!.state,
      at = expeditionPlan('aetherfall').steps[0].at;
    st.enemies = [];
    st.time = at - 0.02;
    type Me = { s: { me: { b22: { relicOffer: string[] | null } }; chooser: number | null; phase: string } };
    const offer = (c: typeof a) => (c.last('snap') as unknown as Me).s.me.b22.relicOffer;
    await a.until(() => !!offer(a));
    expect(offer(b)).toBeNull();
    const mine = offer(a)![0];
    b.send({ t: 'pick', kind: 'relic', id: mine });
    await sleep(80);
    expect(st.party!.chooser).toBe(0);
    a.send({ t: 'pick', kind: 'relic', id: mine });
    await b.until(() => !!offer(b));
    (room as unknown as { pickClock: number }).pickClock = 24.9;
    await a.until(() => st.phase === 'running');
    expect(st.b22.relics).toEqual([mine]);
    expect(st.party!.slots[1].bag.b22.relics).toHaveLength(1);
  }, 20000);
});
