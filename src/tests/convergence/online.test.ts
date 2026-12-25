// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import { PROTOCOL_VERSION } from '../../net/protocol';
import { LEGENDS_PROTOCOL, contentHash as lgHash } from '../../legends/net/protocol';
import { CV_PROTOCOL, contentHash, parseClient } from '../../convergence/net/protocol';
import { conservation, relicConservation } from '../../convergence/core/match';
import { simulate } from '../../convergence/core/battle';
import { FAST, autoplay, client, keyPaths, lobby, makeClock, sleep, startRoom, until } from './net-helpers';

const boot = async (extra: Record<string, unknown> = {}) => {
  const clock = makeClock();
  const srv = await startServer({ port: 0, convergence: { now: clock.now, tickMs: 4, clock: FAST, ...extra } as never });
  return { srv, clock, port: srv.port };
};
const gameOf = (srv: Awaited<ReturnType<typeof startServer>>, code: string) => srv.convergence.rooms.get(code)!.game!;

describe('Convergence online: transport and coexistence', () => {
  it('claims only /convergence; Rush, Legends and both health routes keep working; health is aggregate-only', async () => {
    const { srv, port } = await boot();
    try {
      const { code } = await lobby(port, 2, ['SecretName', 'Other']);
      const h = (await (await fetch(`http://127.0.0.1:${port}/convergence/health`)).json()) as any;
      expect(h).toMatchObject({
        ok: true,
        game: 'fracture-convergence',
        protocol: CV_PROTOCOL,
        hash: contentHash(),
        rooms: 1,
        lobbies: 1,
        playing: 0,
        enabled: true,
      });
      const text = JSON.stringify(h);
      expect(text).not.toContain(code);
      expect(text).not.toContain('SecretName');
      expect(Object.keys(h)).not.toContain('players');
      expect(((await (await fetch(`http://127.0.0.1:${port}/health`)).json()) as any).ok).toBe(true);
      expect(((await (await fetch(`http://127.0.0.1:${port}/legends/health`)).json()) as any).protocol).toBe(LEGENDS_PROTOCOL);
      const r = new WebSocket(`ws://127.0.0.1:${port}`),
        got: any[] = [];
      r.onmessage = e => got.push(JSON.parse(String(e.data)));
      await new Promise<void>(res => {
        r.onopen = () => res();
      });
      r.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'RushPlayer' }));
      await until(() => got.length > 0, 3000, 'rush welcome');
      expect(got[0].t).toBe('welcome');
      r.close();
      const lg = await client(port, 'L', { v: LEGENDS_PROTOCOL, hash: lgHash() }, '/legends');
      expect(lg.msgs[0].t).toBe('welcome');
      lg.close();
    } finally {
      srv.close();
    }
  });
  it('convergence:false keeps the path and answers with a plain "switched off" error', async () => {
    const srv = await startServer({ port: 0, convergence: false });
    try {
      const c = await client(srv.port, 'x', null);
      await c.wait(m => m.t === 'error');
      expect(c.msgs[0]).toMatchObject({ t: 'error', code: 'disabled' });
      const h = (await (await fetch(`http://127.0.0.1:${srv.port}/convergence/health`)).json()) as any;
      expect(h.enabled).toBe(false);
    } finally {
      srv.close();
    }
  });
  it('rejects a bad version, a different content hash, a silent client and a message before hello', async () => {
    const { srv, port } = await boot({ helloMs: 150 });
    try {
      const a = await client(port, 'a', { v: 99 });
      expect(a.msgs.find(m => m.t === 'error')).toMatchObject({ code: 'version' });
      const b = await client(port, 'b', { hash: 'deadbeef' });
      expect(b.msgs.find(m => m.t === 'error')).toMatchObject({ code: 'content' });
      const c = await client(port, 'c', null);
      c.send({ t: 'create', arena: 'aether', difficulty: 'adept' });
      await c.wait(m => m.t === 'error');
      expect(c.msgs[0]).toMatchObject({ code: 'bad_state' });
      const d = await client(port, 'd', null);
      await until(() => d.closed, 2000, 'hello timeout close');
    } finally {
      srv.close();
    }
  });
});

describe('Convergence online: a full tournament over real sockets', () => {
  it('2 humans + 6 bots complete; pool and relics are conserved; fights verify; no private field leaks', async () => {
    const { srv, clock, port } = await boot();
    clock.start();
    const cpu0 = process.cpuUsage();
    const t0 = Date.now();
    try {
      const { code, cs } = await lobby(port, 2, ['Alice', 'Bruno'], { difficulty: 'initiate' });
      await startRoom(cs);
      const stop = cs.map(c => autoplay(c));
      const game = gameOf(srv, code),
        m = game.t.match;
      const seats = cs.map(c => c.view!.seat);
      expect(new Set(seats).size).toBe(2);
      const ticks: number[] = [];
      const watch = setInterval(() => {
        const t = Date.now();
        const p = conservation(m);
        if (p) ticks.push(1);
        if (relicConservation(m)) ticks.push(1);
        void t;
      }, 5);
      await Promise.all(cs.map(c => c.wait(x => x.t === 'over', 180_000)));
      clearInterval(watch);
      stop.forEach(s => s());
      expect(ticks).toEqual([]);
      expect(conservation(m)).toBeNull();
      for (const c of cs) {
        expect(c.over!.placements).toHaveLength(8);
        expect(new Set(c.over!.placements).size).toBe(8);
        expect(c.over!.receipt).toMatch(/^[0-9a-f]{24}$/);
        expect(c.over!.matchId).toBe(game.matchId);
        expect(c.over!.abandoned).toBe(false);
      }
      expect(cs[0].over!.receipt).not.toBe(cs[1].over!.receipt);
      expect(game.verify(seats[0], cs[0].over!.placements.indexOf(seats[0]) + 1, cs[0].over!.receipt)).toBe(true);
      // every fight a client received re-simulates to the server's hash
      let checked = 0;
      for (const c of cs)
        for (const f of c.fights) {
          expect(simulate(f.specs, f.seed).hash).toBe(f.hash);
          checked++;
        }
      expect(checked).toBeGreaterThan(10);
      // monotonic revision per client
      for (const c of cs) {
        const revs = c.msgs
          .filter(x => x.t === 'state' || x.t === 'result' || x.t === 'fight' || x.t === 'over')
          .map(x => (x as any).rev as number);
        for (let i = 1; i < revs.length; i++) expect(revs[i]).toBeGreaterThanOrEqual(revs[i - 1]);
      }
      // privacy scan of the raw frames
      const seed = String(m.seed),
        key = String(m.fightKey),
        allTokens = cs.map(c => c.token);
      for (const [i, c] of cs.entries())
        for (const raw of c.raw) {
          expect(new RegExp(`(^|[^0-9])${seed}([^0-9]|$)`).test(raw)).toBe(false);
          expect(new RegExp(`(^|[^0-9])${key}([^0-9]|$)`).test(raw)).toBe(false);
          const other = allTokens[1 - i];
          if (other) expect(raw.includes(other)).toBe(false);
          const parsed = JSON.parse(raw);
          const paths = keyPaths(parsed);
          for (const p of paths) {
            expect(/(^|\.)(fightKey|profile|personality|ops|score|scores|reports|botSeq)(\.|$)/.test(p)).toBe(false);
            if (/(^|\.)(shop|bench|inventory|aether|pieces|pending|freeUsed)(\.|$)/.test(p))
              expect(/(^|\.)me\./.test(p) || /^view\.me/.test(p) || /(^|\.)view\.me\./.test(p)).toBe(true);
          }
        }
      void sleep;
      void clock;
      console.log(
        `online 2h+6b: ${((Date.now() - t0) / 1000).toFixed(1)} s wall, ${((process.cpuUsage(cpu0).user + process.cpuUsage(cpu0).system) / 1000) | 0} ms cpu, rounds ${m.history.length}, frames ${cs.map(c => c.raw.length)}, bytes ${cs.map(c => c.bytes)}`,
      );
    } finally {
      clock.stop();
      srv.close();
    }
  }, 240_000);
});

describe('Convergence online: protocol parser', () => {
  it('accepts exactly the known messages and refuses everything else', () => {
    expect(parseClient(JSON.stringify({ t: 'ping', n: 1 }))).toEqual({ t: 'ping', n: 1 });
    for (const bad of [
      '',
      '{',
      '[]',
      'null',
      '"x"',
      '{"t":"constructor"}',
      '{"t":"__proto__"}',
      '{"t":"ping","n":1,"x":1}',
      '{"t":"ping","n":-1}',
      '{"t":"ping","n":1.5}',
      '{"t":"join","code":"abc"}',
      '{"t":"join","code":"ABCDE0"}',
      '{"t":"intent","rid":"x","rev":1,"body":{"type":"buy","slot":9}}',
      '{"t":"intent","rid":"x","rev":1,"body":{"type":"buy","slot":1,"price":0}}',
      '{"t":"intent","rid":"x","rev":1,"body":{"type":"buy","slot":1,"seat":3}}',
      '{"t":"intent","rid":"x","rev":1,"seat":2,"body":{"type":"reroll"}}',
      '{"t":"intent","rid":"bad rid","rev":1,"body":{"type":"reroll"}}',
      '{"t":"intent","rid":"x","rev":1,"body":{"type":"__proto__"}}',
      '{"t":"intent","rid":"x","rev":1,"body":{"type":"place","uid":1}}',
      '{"t":"intent","rid":"x","rev":1,"body":{"type":"place","uid":1,"bench":1,"cell":2}}',
      '{"t":"hello","v":1,"name":"a","hash":"zzzzzzzz"}',
      '{"t":"create","arena":"nope","difficulty":"adept"}',
      '{"t":"hello","v":1,"name":"a","hash":"deadbeef","token":"short"}',
    ])
      expect(parseClient(bad), bad).toBeNull();
    expect(parseClient('{"t":"x","pad":"' + 'a'.repeat(2000) + '"}')).toBeNull();
    expect(parseClient('{"__proto__":{"t":"ping"},"t":"ping","n":1}')).toBeNull();
    const name = parseClient(JSON.stringify({ t: 'hello', v: 1, name: '<img src=x onerror=alert(1)>‮\u0007 Bob', hash: 'deadbeef' })) as {
      name: string;
    };
    expect(name.name).not.toMatch(/[<>&"'‮\u0007]/);
    expect(name.name.length).toBeLessThanOrEqual(20);
  });
});
