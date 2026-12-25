// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import { NetClient, RemoteSimulation } from '../../net/RemoteSimulation';
import { PROTOCOL_VERSION } from '../../net/protocol';
import { applySnapshot, blankClientState, type Snap } from '../../net/snapshot';
import { rivalHuntPlan } from '../../b22/plan';
import type { InputState } from '../../sim/GameState';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, ms = 6000) => {
  const t0 = Date.now();
  while (!f()) {
    if (Date.now() - t0 > ms) throw new Error('timeout');
    await sleep(15);
  }
};
async function guest(port: number, code: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  await new Promise(r => (ws.onopen = r));
  ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'Ben' }));
  await sleep(50);
  ws.send(JSON.stringify({ t: 'join', code, hero: 'ren' }));
  await sleep(80);
  return ws;
}
import { createServer as tcpServer, connect as tcpConnect, type Socket } from 'node:net';
/** a TCP relay to the server that a test can cut (destroying both sockets) and block, then heal */
async function relay(target: number) {
  const socks = new Set<Socket>();
  let open = true;
  const r = tcpServer(c => {
    c.on('error', () => undefined);
    if (!open) {
      c.destroy();
      return;
    }
    const u = tcpConnect(target, '127.0.0.1');
    socks.add(c);
    socks.add(u);
    c.pipe(u);
    u.pipe(c);
    const end = () => {
      c.destroy();
      u.destroy();
      socks.delete(c);
      socks.delete(u);
    };
    c.on('error', end);
    u.on('error', end);
    c.on('close', end);
    u.on('close', end);
  });
  await new Promise<void>(res => r.listen(0, '127.0.0.1', () => res()));
  return {
    port: (r.address() as { port: number }).port,
    cut: () => {
      open = false;
      for (const x of [...socks]) x.destroy();
    },
    heal: () => {
      open = true;
    },
    close: () => {
      for (const x of [...socks]) x.destroy();
      r.close();
    },
  };
}
const IDLE: InputState = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false } as InputState;

describe('P02 A: the browser NetClient state machine against a real server', () => {
  it('an unexpected transport loss resumes the SAME client into the same seat: reconnecting, then connected with a new epoch, same token and room', async () => {
    const srv = await startServer({ port: 0, legends: false });
    try {
      const net = new NetClient(`ws://127.0.0.1:${srv.port}`, 'Ana');
      const seen: string[] = [];
      net.on(() => {
        if (seen[seen.length - 1] !== net.status) seen.push(net.status);
      });
      await net.connect();
      net.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
      await until(() => !!net.room && !!net.token);
      const code = net.room!.code,
        token = net.token,
        b = await guest(srv.port, code);
      await until(() => net.room!.players.length === 2);
      srv.rooms.get(code)!.players[0].conn!.close(1006); // the server side of the transport goes away
      await until(() => net.status === 'connected' && net.epoch === 1);
      expect(seen).toEqual(['connecting', 'connected', 'reconnecting', 'connected']);
      expect(net.token).toBe(token);
      expect(net.room!.code).toBe(code);
      expect(srv.rooms.get(code)!.players[0].conn).not.toBeNull();
      net.close();
      b.close();
    } finally {
      srv.close();
    }
  });

  it('while reconnecting nothing is sent and the run view is frozen; after the resume input sequences continue above the server ack', async () => {
    const srv = await startServer({ port: 0, legends: false }),
      rl = await relay(srv.port);
    try {
      const net = new NetClient(`ws://127.0.0.1:${rl.port}`, 'Ana');
      await net.connect();
      net.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
      await until(() => !!net.room);
      const code = net.room!.code,
        b = await guest(srv.port, code);
      await until(() => net.room!.players.length === 2);
      net.send({ t: 'ready', ready: true });
      b.send(JSON.stringify({ t: 'ready', ready: true }));
      await until(() => !!net.latest);
      const view = new RemoteSimulation(net, 1, 'gloam'),
        room = srv.rooms.get(code)!;
      for (let i = 0; i < 10; i++) {
        view.step(1 / 60, { ...IDLE, x: 1 });
        await sleep(16);
      }
      await until(() => room.players[0].lastSeq >= 10);
      const pingB = setInterval(() => b.send(JSON.stringify({ t: 'ping', n: 1 })), 200);
      try {
        rl.cut();
        await until(() => net.status === 'reconnecting', 2000);
        await until(() => room.players[0].conn === null, 2000);
        const before = room.players[0].lastSeq,
          t0 = view.state.time,
          px = view.state.player.x;
        for (let i = 0; i < 20; i++) {
          view.step(1 / 60, { ...IDLE, x: 1, q: true });
          await sleep(16);
        }
        expect(view.state.player.x).toBe(px);
        expect(view.state.time).toBe(t0);
        expect(room.players[0].lastSeq).toBe(before);
        expect(room.players[0].pulse.q).toBe(false); // frozen, nothing queued or replayed
        rl.heal();
        await until(() => net.status === 'connected');
        const ack = net.ack;
        expect(ack).toBe(room.players[0].lastSeq);
        expect(net.epoch).toBe(1);
        await until(() => !!net.latest);
        view.step(1 / 60, { ...IDLE, y: 1 });
        await until(() => room.players[0].lastSeq > ack);
        expect(room.players[0].input?.y).toBe(1);
        expect(room.players[0].pulse.q).toBe(false);
      } finally {
        clearInterval(pingB);
      }
      net.close();
      b.close();
    } finally {
      rl.close();
      srv.close();
    }
  });

  it('a server that forgot the session refuses explicitly: the client fails with a plain reason, never a raw token or stack', async () => {
    let port = 0;
    const s1 = await startServer({ port: 0, legends: false });
    port = s1.port;
    const net = new NetClient(`ws://127.0.0.1:${port}`, 'Ana');
    await net.connect();
    net.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
    await until(() => !!net.room && !!net.token);
    const b = await guest(port, net.room!.code);
    await until(() => net.room!.players.length === 2);
    s1.close();
    for (const r of s1.rooms.values()) for (const p of r.players) p.conn?.close(1001);
    const s2 = await startServer({ port, legends: false });
    try {
      await until(() => net.status === 'failed', 15000);
      expect(net.failure).toMatch(/no longer knows this session/);
      expect(net.failure).not.toContain(net.token);
      expect(net.failure).not.toMatch(/Error|at /);
    } finally {
      b.close();
      s2.close();
    }
  });

  it('an intentional leave never reconnects, releases the seat at once and leaves no timer or socket behind', async () => {
    const srv = await startServer({ port: 0, legends: false });
    try {
      const net = new NetClient(`ws://127.0.0.1:${srv.port}`, 'Ana');
      await net.connect();
      net.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
      await until(() => !!net.room);
      const code = net.room!.code,
        b = await guest(srv.port, code);
      await until(() => net.room!.players.length === 2);
      net.close();
      expect(net.status).toBe('left');
      const priv = net as unknown as { beat: unknown; retry: unknown; ws: unknown };
      expect([priv.beat, priv.retry, priv.ws]).toEqual([null, null, null]);
      await until(() => srv.rooms.get(code)!.players.length === 1);
      await sleep(300);
      expect(net.status).toBe('left');
      b.close();
    } finally {
      srv.close();
    }
  });
});

describe("P02 B: the client draws the room's real plan", () => {
  it('a snapshot whose plan id matches the room plan uses that plan (rival step, warnings); a mismatch keeps the wire header over Classic', () => {
    const plan = rivalHuntPlan('ilyra', 'veteran'),
      s = blankClientState(1, 'gloam');
    const snap = {
      tick: 1,
      time: 1,
      phase: 'running',
      arena: 'gloam',
      kills: 0,
      plan: { id: plan.id, mode: plan.mode, name: plan.name, rival: { id: 'ilyra', tier: 'veteran' } },
      announce: null,
      me: { player: {}, hero: 'kai', hx: {}, mods: {}, aim: {}, b22: {} },
      partner: null,
      enemies: [],
      shots: [],
      hazards: [],
      pickups: [],
      impacts: [],
      abil: [],
      enemyEv: [],
      b22: {},
      offers: [],
      stacks: {},
      chooser: null,
      party: null,
    } as unknown as Snap;
    applySnapshot(s, snap, plan);
    expect(s.plan).toBe(plan);
    expect(s.plan.steps.map(x => x.id)).toEqual(['rival']);
    expect(s.nem).toBeUndefined();
    applySnapshot(s, { ...snap, plan: { ...snap.plan, id: 'other' } } as Snap, plan);
    expect(s.plan.id).toBe('other');
    expect(s.plan.steps.some(x => x.boss === 'warden')).toBe(true);
    applySnapshot(s, { ...snap, nem: { rival: 'ilyra', tier: 'veteran', training: false, caption: null } } as unknown as Snap, plan);
    expect(s.nem!.rival).toBe('ilyra');
    expect(s.nem!.win.list).toEqual([]);
  });
});
