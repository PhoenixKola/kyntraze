// @vitest-environment node
import { connect } from 'node:net';
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import { conservation, relicConservation } from '../../convergence/core/match';
import { simulate } from '../../convergence/core/battle';
import { FAST, autoplay, lobby, makeClock, sleep, startRoom } from './net-helpers';

const pct = (a: number[], p: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0;
};

describe('Convergence online: eight humans, concurrency and measurements', () => {
  it('8 humans share one exact pool through a full tournament; four tables run side by side; payload, CPU, memory and tick time are recorded', async () => {
    const clock = makeClock();
    const srv = await startServer({
      port: 0,
      convergence: {
        now: clock.now,
        tickMs: 4,
        clock: { ...FAST, prepFirst: 2500, prep: 2000, results: 300, settle: 100 },
        maxRooms: 8,
        maxPerIp: 40,
      } as never,
    });
    clock.start(500, 2);
    const cpu0 = process.cpuUsage(),
      t0 = Date.now(),
      heap0 = process.memoryUsage().heapUsed;
    const stops: (() => void)[] = [],
      ticks: number[] = [];
    try {
      const big = await lobby(srv.port, 8, undefined, { difficulty: 'initiate' }),
        small = await Promise.all([0, 1, 2].map(() => lobby(srv.port, 2)));
      await startRoom(big.cs);
      for (const t of small) await startRoom(t.cs);
      for (const l of [big, ...small]) {
        l.cs.forEach(c => stops.push(autoplay(c)));
        const g = srv.convergence.rooms.get(l.code)!.game!,
          orig = g.tick.bind(g);
        g.tick = () => {
          const s = performance.now();
          orig();
          ticks.push(performance.now() - s);
        };
      }
      const seats = big.cs.map(c => c.view!.seat);
      expect(new Set(seats).size).toBe(8);
      expect([...seats].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
      const m = srv.convergence.rooms.get(big.code)!.game!.t.match,
        bad: string[] = [];
      let peakHeap = 0,
        peakRss = 0;
      const watch = setInterval(() => {
        const p = conservation(m) ?? relicConservation(m);
        if (p) bad.push(p);
        const mm = process.memoryUsage();
        peakHeap = Math.max(peakHeap, mm.heapUsed);
        peakRss = Math.max(peakRss, mm.rss);
      }, 5);
      await Promise.all(big.cs.map(c => c.wait(x => x.t === 'over', 200_000)));
      clearInterval(watch);
      expect(bad).toEqual([]);
      expect(new Set(big.cs.map(c => c.over!.matchId)).size).toBe(1);
      expect(new Set(big.cs.map(c => c.over!.receipt)).size).toBe(8);
      expect(big.cs[0].over!.placements).toHaveLength(8);
      for (const c of big.cs) for (const f of c.fights.slice(0, 6)) expect(simulate(f.specs, f.seed).hash).toBe(f.hash);
      // the two sides of one pairing see mirrored specs of the same fight: same seed, same hash
      const r1 = big.cs.map(c => c.fights.find(f => f.round === 1 && f.kind === 'pvp')).filter(Boolean);
      const bySeed = new Map<number, number[]>();
      for (const f of r1) bySeed.set(f!.seed, [...(bySeed.get(f!.seed) ?? []), f!.hash]);
      for (const hs of bySeed.values()) expect(new Set(hs).size).toBe(1);
      const frames = big.cs.flatMap(c => c.msgs.map((x, i) => ({ t: x.t, n: c.raw[i].length }))),
        byType: Record<string, { n: number; bytes: number; max: number }> = {};
      for (const f of frames) {
        const b = (byType[f.t] ??= { n: 0, bytes: 0, max: 0 });
        b.n++;
        b.bytes += f.n;
        b.max = Math.max(b.max, f.n);
      }
      const rounds = srv.convergence.rooms.get(big.code)?.game?.t.match.history.length ?? 0,
        cpu = process.cpuUsage(cpu0),
        wall = Date.now() - t0;
      const out = {
        when: new Date().toISOString(),
        tables: 4,
        humans: 14,
        rounds,
        wallSeconds: +(wall / 1000).toFixed(1),
        cpuMs: Math.round((cpu.user + cpu.system) / 1000),
        cpuShareOfWall: +((cpu.user + cpu.system) / 1000 / wall).toFixed(2),
        heapGrowthMB: +((peakHeap - heap0) / 1048576).toFixed(1),
        peakRssMB: Math.round(peakRss / 1048576),
        tickMs: {
          p50: +pct(ticks, 0.5).toFixed(2),
          p95: +pct(ticks, 0.95).toFixed(2),
          p99: +pct(ticks, 0.99).toFixed(2),
          max: +Math.max(...ticks).toFixed(1),
          n: ticks.length,
        },
        eightHumanClientBytes: {
          perClientTotalKB: Math.round(big.cs.reduce((a, c) => a + c.bytes, 0) / 8 / 1024),
          perRoundKB: +(big.cs.reduce((a, c) => a + c.bytes, 0) / 8 / 1024 / Math.max(1, rounds)).toFixed(1),
          largestFrameKB: +(Math.max(...frames.map(f => f.n)) / 1024).toFixed(1),
          byType,
        },
      };
      console.log('online scale metrics ' + JSON.stringify(out));
      if (process.env.CV_METRICS === '1') writeFileSync('docs/project/B60-metrics.json', JSON.stringify(out, null, 2));
      expect(pct(ticks, 0.95)).toBeLessThan(250);
      expect(Math.max(...frames.map(f => f.n))).toBeLessThan(64 * 1024);
    } finally {
      stops.forEach(s => s());
      clock.stop();
      srv.close();
    }
  }, 280_000);

  it('X-Forwarded-For is honoured only behind KYNT_TRUST_PROXY: with it each forwarded address has its own cap, without it they share the socket address', async () => {
    const open = (port: number, xff: string) =>
      new Promise<{ status: string; sock: ReturnType<typeof connect> }>(res => {
        const s = connect(port, '127.0.0.1', () =>
          s.write(
            `GET /convergence HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\nX-Forwarded-For: ${xff}\r\n\r\n`,
          ),
        );
        s.once('data', d => res({ status: String(d).split('\r\n')[0], sock: s }));
      });
    for (const trust of [true, false]) {
      const srv = await startServer({ port: 0, convergence: { maxPerIp: 2, trustProxy: trust } as never });
      const socks: ReturnType<typeof connect>[] = [];
      try {
        for (const ip of ['203.0.113.1', '203.0.113.2', '203.0.113.3']) {
          const r = await open(srv.port, `10.0.0.9, ${ip}`);
          socks.push(r.sock);
        }
        await sleep(80);
        expect(srv.convergence.conns.size).toBe(trust ? 3 : 2);
      } finally {
        socks.forEach(s => s.destroy());
        srv.close();
      }
    }
  });
});
