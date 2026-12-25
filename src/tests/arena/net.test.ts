import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer } from '../../server/index';
import {
  ARENA_PATH,
  ARENA_PROTOCOL,
  DEFAULT_ROOM_CFG,
  compactView,
  contentHash,
  expandView,
  parseClient,
  type ServerMsg,
  type RosterEntry,
} from '../../arena/net/protocol';
import { Match } from '../../arena/core/sim';
import { buildLineup } from '../../arena/core/lineup';
import { viewOf } from '../../arena/presentation/snapshot';

let srv: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  srv = await startServer({
    port: 0,
    legends: false,
    convergence: false,
    beasts: false,
    arena: { tickMs: 4, botGraceMs: 500, tokenMs: 3000, maxRooms: 60, maxPerIp: 80, guessFails: 4, guessLockMs: 700 },
  });
});
afterAll(() => {
  srv.close();
});

class Cl {
  ws: WebSocket;
  log: ServerMsg[] = [];
  token = '';
  private waiters: { f: (m: ServerMsg) => boolean; r: (m: ServerMsg) => void }[] = [];
  constructor(
    readonly name: string,
    path = ARENA_PATH,
  ) {
    this.ws = new WebSocket(`ws://127.0.0.1:${srv.port}${path}`);
    this.ws.onmessage = e => {
      const m = JSON.parse(String(e.data)) as ServerMsg;
      if (m.t === 'room' && m.token) this.token = m.token;
      this.log.push(m);
      for (const w of [...this.waiters])
        if (w.f(m)) {
          this.waiters.splice(this.waiters.indexOf(w), 1);
          w.r(m);
        }
    };
  }
  open() {
    return new Promise<void>(r => {
      if (this.ws.readyState === 1) r();
      else this.ws.onopen = () => r();
    });
  }
  send(m: object) {
    this.ws.send(JSON.stringify(m));
  }
  raw(s: string) {
    this.ws.send(s);
  }
  wait<T extends ServerMsg['t']>(
    t: T,
    ms = 4000,
    pred: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true,
  ): Promise<Extract<ServerMsg, { t: T }>> {
    return new Promise((res, rej) => {
      const timer = setTimeout(
        () =>
          rej(
            new Error(
              `timeout waiting for ${t}; got ${this.log
                .slice(-4)
                .map(m => m.t + ((m as { code?: string }).code ?? ''))
                .join(',')}`,
            ),
          ),
        ms,
      );
      this.waiters.push({
        f: m => m.t === t && pred(m as Extract<ServerMsg, { t: T }>),
        r: m => {
          clearTimeout(timer);
          res(m as Extract<ServerMsg, { t: T }>);
        },
      });
    });
  }
  async hello(token?: string) {
    await this.open();
    this.send({ t: 'hello', v: ARENA_PROTOCOL, name: this.name, hash: contentHash(), ...(token ? { token } : {}) });
    await this.wait('welcome');
  }
  close() {
    this.ws.close();
  }
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
async function room(n = 2) {
  const cs = [...Array(n)].map((_, i) => new Cl(`P${i}`));
  await Promise.all(cs.map(c => c.hello()));
  const r0 = cs[0].wait('room');
  cs[0].send({ t: 'create' });
  const info = (await r0).room;
  for (const c of cs.slice(1)) {
    const r = c.wait('room');
    c.send({ t: 'join', code: info.code });
    await r;
  }
  return { cs, code: info.code };
}
async function startMatch(cs: Cl[], mode: '1v1' | '2v2' | '3v3' = '1v1') {
  cs[0].send({ t: 'cfg', cfg: { ...DEFAULT_ROOM_CFG, mode, duration: 120 } });
  await sleep(60);
  for (const c of cs.slice(1)) c.send({ t: 'ready', ready: true });
  await sleep(60);
  const ss = cs.map(c => c.wait('start'));
  cs[0].send({ t: 'start' });
  return Promise.all(ss);
}

describe('arena protocol', () => {
  it('rejects malformed, oversize and out-of-range client messages', () => {
    for (const bad of [
      '',
      '{',
      '[]',
      'null',
      '{"t":"nope"}',
      '{"t":"in","frames":[]}',
      '{"t":"in","frames":[{"s":1,"mx":9,"my":0,"ax":0,"ay":0,"h":0,"p":0}]}',
      '{"t":"in","frames":[{"s":1,"mx":"x","my":0,"ax":0,"ay":0,"h":0,"p":0}]}',
      '{"t":"join","code":"bad"}',
      '{"t":"hero","hero":"zed"}',
      '{"t":"cfg","cfg":{"mode":"9v9"}}',
      'x'.repeat(3000),
    ])
      expect(parseClient(bad)).toBeNull();
    expect(parseClient('{"t":"in","frames":[{"s":1,"mx":0.5,"my":-1,"ax":0,"ay":0,"h":1,"p":5}]}')).not.toBeNull();
    expect(parseClient(JSON.stringify({ t: 'hello', v: 1, name: '<b>Ana</b>\u0000', hash: 'x' }))).toMatchObject({
      t: 'hello',
      name: 'bAna/b',
    });
  });
  it('round-trips compact snapshots without losing playable state', () => {
    const m = new Match(
      buildLineup({ mode: '2v2', hero: 'kai', difficulty: 'adept', seed: 5, clubName: 'A', arena: 'gloam', duration: 120, goalLimit: 0 }),
    );
    for (let i = 0; i < 400; i++) m.step(m.players.map(() => ({ mx: 0.4, my: 0, ax: 1, ay: 0, held: 2, press: 0 })));
    const rv = viewOf(m),
      roster: RosterEntry[] = m.players.map(p => ({ idx: p.idx, team: p.team, hero: p.hero, name: p.name, human: p.human })),
      back = expandView(compactView(rv), roster);
    expect(back.tick).toBe(rv.tick);
    expect(back.phase).toBe(rv.phase);
    expect(back.players).toHaveLength(rv.players.length);
    back.players.forEach((p, i) => {
      expect(Math.abs(p.x - rv.players[i].x)).toBeLessThan(0.06);
      expect(p.abCd).toEqual(rv.players[i].abCd);
      expect(p.boosting).toBe(rv.players[i].boosting);
      expect(p.hero).toBe(rv.players[i].hero);
    });
    expect(JSON.stringify(compactView(rv)).length).toBeLessThan(1500);
  });
});

describe('arena server', () => {
  it('answers health and keeps other endpoints alive', async () => {
    const j = (await (await fetch(`http://127.0.0.1:${srv.port}${ARENA_PATH}/health`)).json()) as {
      ok: boolean;
      protocol: number;
      hash: string;
      game: string;
      token?: string;
    };
    expect(j.ok).toBe(true);
    expect(j.game).toBe('fracture-arena');
    expect(j.protocol).toBe(ARENA_PROTOCOL);
    expect(j.hash).toBe(contentHash());
    expect(JSON.stringify(j)).not.toMatch(/token/i);
    expect((await fetch(`http://127.0.0.1:${srv.port}/health`)).status).toBe(200);
  });
  it('rejects a wrong protocol version or content hash', async () => {
    for (const bad of [
      { v: 99, hash: contentHash() },
      { v: ARENA_PROTOCOL, hash: 'deadbeef' },
    ]) {
      const x = new Cl('X');
      await x.open();
      const e = x.wait('error');
      x.send({ t: 'hello', name: 'X', ...bad });
      expect((await e).code).toMatch(/version|content/);
      x.close();
    }
  });
  it('does not let Arena packets reach the Rush endpoint and vice versa', async () => {
    const x = new Cl('X', '/');
    await x.open();
    const e = x.wait('error');
    x.send({ t: 'hello', v: ARENA_PROTOCOL, name: 'X', hash: contentHash() });
    expect((await e).code).toBeTruthy();
    x.close();
  });
  it('creates, joins, enforces host-only settings and a clear start reason', async () => {
    const { cs, code } = await room(2);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    const e1 = cs[1].wait('error');
    cs[1].send({ t: 'cfg', cfg: { ...DEFAULT_ROOM_CFG, mode: '2v2' } });
    expect((await e1).code).toBe('forbidden');
    const e2 = cs[0].wait('error');
    cs[0].send({ t: 'start' });
    expect((await e2).msg).toMatch(/ready/i);
    cs.forEach(c => c.close());
  });
  it('needs two humans to start and rejects a lone start', async () => {
    const a = new Cl('Solo');
    await a.hello();
    const r = a.wait('room');
    a.send({ t: 'create' });
    await r;
    const e = a.wait('error');
    a.send({ t: 'start' });
    expect((await e).msg).toMatch(/two players/i);
    a.close();
  });
  it('rejects wrong join codes and locks the guesser out', async () => {
    const a = new Cl('Guess');
    await a.hello();
    let last = '';
    for (let i = 0; i < 6; i++) {
      const e = a.wait('error');
      a.send({ t: 'join', code: 'ZZZZZ' + (i % 2 ? '2' : '3') });
      last = (await e).code;
    }
    expect(last).toBe('locked');
    a.close();
    await sleep(800);
  });
  it('unique heroes per team, team capacity and team switching', async () => {
    const { cs } = await room(2);
    await sleep(60);
    const same = cs[1].log.filter(m => m.t === 'room').pop() as Extract<ServerMsg, { t: 'room' }>;
    const hero0 = same.room.players[0]!.hero,
      t1 = same.room.players[1]!.team,
      t0 = same.room.players[0]!.team;
    if (t0 === t1) {
      const e = cs[1].wait('error');
      cs[1].send({ t: 'hero', hero: hero0 });
      expect((await e).code).toBe('invalid');
    }
    const r = cs[1].wait('room', 2000, m => (m.room.players[1]!.team === 0 ? t1 !== 0 : t1 === 0));
    cs[1].send({ t: 'team', team: t1 === 0 ? 1 : 0 });
    await r;
    cs.forEach(c => c.close());
  });
  it('runs a real 1v1 match: authoritative snapshots, input ack, a legal result', async () => {
    const { cs } = await room(2);
    const [s0, s1] = await startMatch(cs);
    expect(s0.seats).toHaveLength(2);
    expect(s0.seat).not.toBe(s1.seat);
    expect(s0.seats.filter(s => s.human)).toHaveLength(2);
    const snap = await cs[0].wait('snap', 3000);
    expect(snap.k.p).toHaveLength(2);
    expect(JSON.stringify(snap).length).toBeLessThan(2500);
    let seq = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 4500) {
      cs[0].send({
        t: 'in',
        frames: [
          { s: ++seq, mx: 1, my: 0, ax: 1, ay: 0, h: 2, p: 0 },
          { s: ++seq, mx: 1, my: 0, ax: 1, ay: 0, h: 2, p: 0 },
        ],
      });
      await sleep(30);
    }
    const last = cs[0].log.filter(m => m.t === 'snap').pop() as Extract<ServerMsg, { t: 'snap' }>;
    expect(last.ack).toBeGreaterThan(10);
    expect(last.ack).toBeLessThanOrEqual(seq);
    const me = last.k.p[s0.seat],
      idle = last.k.p[s1.seat];
    expect(Number(me[2])).not.toBe(Number(idle[2]));
    cs.forEach(c => c.close());
  });
  it('ignores stale, duplicate and wildly future input sequences', async () => {
    const { cs } = await room(2);
    const [s0] = await startMatch(cs);
    await sleep(3400);
    for (const s of [5, 5, 4, 999999]) cs[0].send({ t: 'in', frames: [{ s, mx: 0, my: 1, ax: 0, ay: 0, h: 0, p: 0 }] });
    await sleep(250);
    const last = cs[0].log.filter(m => m.t === 'snap').pop() as Extract<ServerMsg, { t: 'snap' }>;
    expect(last.ack).toBeLessThanOrEqual(5);
    void s0;
    cs.forEach(c => c.close());
  });
  it('rate limits message spam and closes the abuser only', async () => {
    const { cs } = await room(2);
    const closed = new Promise<boolean>(r => {
      cs[0].ws.onclose = () => r(true);
      setTimeout(() => r(false), 4000);
    });
    for (let i = 0; i < 400; i++) cs[0].send({ t: 'ping', n: i });
    expect(await closed).toBe(true);
    await sleep(100);
    expect(cs[1].ws.readyState).toBe(1);
    cs.forEach(c => c.close());
  });
  it('malformed JSON never crashes the room', async () => {
    const { cs } = await room(2);
    for (const s of ['{', '{"t":"in"}', '{"t":"cfg","cfg":1}', '\u0000\u0001']) cs[1].raw(s);
    await sleep(120);
    const e = cs[0].wait('error', 800).catch(() => null);
    cs[0].send({ t: 'ping', n: 1 });
    expect((await cs[0].wait('pong')).n).toBe(1);
    void e;
    cs.forEach(c => c.close());
  });
  it('caps the number of rooms', async () => {
    const small = await startServer({ port: 0, legends: false, convergence: false, beasts: false, arena: { maxRooms: 2 } });
    const made: WebSocket[] = [];
    const codes: string[] = [];
    for (let i = 0; i < 3; i++) {
      const ws = new WebSocket(`ws://127.0.0.1:${small.port}${ARENA_PATH}`);
      made.push(ws);
      const got = new Promise<ServerMsg>(res => {
        ws.onmessage = e => {
          const m = JSON.parse(String(e.data)) as ServerMsg;
          if (m.t === 'welcome') ws.send(JSON.stringify({ t: 'create' }));
          else res(m);
        };
      });
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: ARENA_PROTOCOL, name: 'R' + i, hash: contentHash() }));
      const m = await got;
      codes.push(m.t === 'error' ? m.code : m.t);
    }
    expect(codes).toEqual(['room', 'room', 'server_full']);
    made.forEach(w => w.close());
    small.close();
  });
  it('a disconnected player is replaced by a bot and can reconnect to the same seat', { timeout: 20000 }, async () => {
    const { cs } = await room(2);
    const [s0, s1] = await startMatch(cs);
    await sleep(3300);
    const token = cs[1].token;
    expect(token).toMatch(/^[0-9a-f]{48}$/);
    cs[1].close();
    await sleep(900);
    const back = new Cl('P1');
    const stP = back.wait('start', 4000),
      snP = back.wait('snap', 4000);
    await back.hello(token);
    const st = await stP;
    expect(st.resync).toBe(true);
    expect(st.seat).toBe(s1.seat);
    const snap = await snP;
    expect(snap.k.p).toHaveLength(2);
    const seats = st.seats.filter(s => s.human);
    expect(seats).toHaveLength(2);
    expect(new Set(st.seats.map(s => `${s.team}${s.hero}`)).size).toBe(st.seats.length);
    void s0;
    cs[0].close();
    back.close();
  });
  it('a finished match returns one result per player and supports a rematch', async () => {
    const { cs, code } = await room(2);
    cs[0].send({ t: 'cfg', cfg: { ...DEFAULT_ROOM_CFG, mode: '1v1', duration: 120, goalLimit: 3 } });
    await sleep(60);
    cs[1].send({ t: 'ready', ready: true });
    await sleep(60);
    const ss = cs.map(c => c.wait('start'));
    cs[0].send({ t: 'start' });
    await Promise.all(ss);
    const endWaits = cs.map(c => c.wait('end', 60000));
    // skip replays like real clients do, and force three goals through the authoritative room
    let sq = 0;
    const skipper = setInterval(() => {
      for (const c of cs) if (c.ws.readyState === 1) c.send({ t: 'in', frames: [{ s: ++sq, mx: 0, my: 0, ax: 0, ay: 0, h: 0, p: 512 }] });
    }, 120);
    const rm = srv.arena.rooms.get(code)!;
    for (let g = 0; g < 3; g++) {
      const m = rm.match!;
      while (m.phase !== 'live') await sleep(30);
      m.core.x = 1590;
      m.core.y = 450;
      m.core.vx = 1500;
      m.core.vy = 0;
      await sleep(120);
      while (m.phase !== 'live' && (m.phase as string) !== 'ended') await sleep(30);
      if ((m.phase as string) === 'ended') break;
    }
    const ends = await Promise.all(endWaits);
    clearInterval(skipper);
    expect(ends[0].id).toBe(ends[1].id);
    expect(ends[0].result.score[0]).toBeGreaterThanOrEqual(0);
    expect(ends[0].result.players).toHaveLength(2);
    expect(ends[0].result.winner).toBe(0);
    cs[1].send({ t: 'ready', ready: true });
    await sleep(80);
    const again = cs.map(c => c.wait('start'));
    cs[0].send({ t: 'start' });
    const [r0] = await Promise.all(again);
    expect(r0.match).toBe(2);
    cs.forEach(c => c.close());
  }, 60000);
  it('host leaving a lobby migrates the host', async () => {
    const { cs } = await room(2);
    const m = cs[1].wait('room', 2000, r => !!r.room.players[1]?.host);
    cs[0].send({ t: 'leave' });
    expect((await m).room.players[1]!.host).toBe(true);
    cs.forEach(c => c.close());
  });
  it('keeps independent rooms isolated', async () => {
    const A = await room(2),
      B = await room(2);
    expect(A.code).not.toBe(B.code);
    await startMatch(A.cs);
    const e = B.cs[0]
      .wait('snap', 600)
      .then(() => 'snap')
      .catch(() => 'quiet');
    expect(await e).toBe('quiet');
    [...A.cs, ...B.cs].forEach(c => c.close());
  });
});
