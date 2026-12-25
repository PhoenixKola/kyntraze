// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import { PROTOCOL_VERSION, parseClient } from '../../net/protocol';
import { applySnapshot, blankClientState, toSnapshot, maView } from '../../net/snapshot';
import { Simulation } from '../../sim/Simulation';
import { CLASSIC_PLAN, withMastery } from '../../b22/plan';
import { makeMastery } from '../../sim/mastery/state';
import { NO_CONFIG } from '../../sim/RunConfig';

type Msg = { t: string; [k: string]: unknown };
async function client(port: number) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`),
    msgs: Msg[] = [];
  ws.onmessage = e => msgs.push(JSON.parse(String(e.data)));
  await new Promise<void>((res, rej) => {
    ws.onopen = () => res();
    ws.onerror = () => rej(new Error('ws error'));
  });
  const send = (m: object) => ws.send(JSON.stringify(m));
  const wait = async (f: (m: Msg) => boolean, ms = 4000) => {
    const t0 = Date.now();
    for (;;) {
      const m = msgs.find(f);
      if (m) return m;
      if (Date.now() - t0 > ms)
        throw new Error(
          'timeout; got ' +
            msgs
              .slice(-3)
              .map(x => x.t)
              .join(','),
        );
      await new Promise(r => setTimeout(r, 15));
    }
  };
  return { ws, msgs, send, wait };
}
async function room(port: number, extra: object, mode = 'classic') {
  const a = await client(port),
    b = await client(port);
  a.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Alpha' });
  await a.wait(m => m.t === 'welcome');
  b.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Beta' });
  await b.wait(m => m.t === 'welcome');
  a.send({ t: 'create', hero: 'kai', mode, arena: 'gloam', ...extra });
  const r = await a.wait(m => m.t === 'room');
  b.send({ t: 'join', code: r.code, hero: 'astra' });
  const rb = await b.wait(m => m.t === 'room' && (m.players as unknown[]).length === 2);
  a.send({ t: 'ready', ready: true });
  b.send({ t: 'ready', ready: true });
  await a.wait(m => m.t === 'room' && m.state === 'running');
  const inp = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false, beamHeld: false, fHeld: false };
  let seq = 0;
  for (let i = 0; i < 20; i++) {
    a.send({ t: 'input', seq: ++seq, i: inp });
    b.send({ t: 'input', seq, i: inp });
    await new Promise(r2 => setTimeout(r2, 16));
  }
  return { a, b, room: r, joined: rb };
}
const lastSnap = (c: { msgs: Msg[] }) =>
  [...c.msgs].reverse().find(m => m.t === 'snap')!.s as {
    plan: { id: string; mastery?: boolean };
    me: { ma?: { chain: unknown; stats: unknown; castOf: object; ids: unknown[] } };
    partner: { ma?: unknown };
  };

describe('B69 Mastery online: protocol, server authority, snapshots', () => {
  it('protocol v6 (Mastery from v5): the flag parses strictly, a v5 client is refused', async () => {
    expect(PROTOCOL_VERSION).toBe(7);
    expect(parseClient(JSON.stringify({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam', ma: true }))).toMatchObject({
      ma: true,
    });
    expect(parseClient(JSON.stringify({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam', ma: 'yes' }))).toBeNull();
    expect(parseClient(JSON.stringify({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam', ma: false }))).not.toHaveProperty('ma');
    const srv = await startServer({ port: 0 });
    try {
      const c = await client(srv.port);
      c.send({ t: 'hello', v: 5, name: 'Old' });
      expect((await c.wait(m => m.t === 'error')).code).toBe('version');
      c.ws.close();
    } finally {
      srv.close();
    }
  });
  it('a Mastery room is shown to both players before ready, runs the Mastery plan for both fighters, and stays unranked', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const { a, b, room: r, joined } = await room(srv.port, { ma: true });
      expect(r.ma).toBe(true);
      expect(joined.ma).toBe(true);
      const sa = lastSnap(a),
        sb = lastSnap(b);
      expect(sa.plan.id).toBe('classic+ma');
      expect(sa.plan.mastery).toBe(true);
      expect(sb.plan.mastery).toBe(true);
      expect(sa.me.ma).toBeTruthy();
      expect(sa.partner.ma).toBeTruthy();
      expect(sb.me.ma).toBeTruthy();
      expect(sa.me.ma!.castOf).toEqual({});
      expect(sa.me.ma!.ids).toEqual([]); // per-cast bookkeeping never leaves the server
      a.ws.close();
      b.ws.close();
    } finally {
      srv.close();
    }
  }, 30000);
  it('a Standard room carries no Mastery state and Boss Rush refuses the flag explicitly (P02: bad_options, no room is created)', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const s1 = await room(srv.port, {});
      expect(s1.room.ma).toBe(false);
      const v = lastSnap(s1.a);
      expect(v.plan.mastery).toBeUndefined();
      expect(v.me.ma).toBeUndefined();
      s1.a.ws.close();
      s1.b.ws.close();
      const c = await client(srv.port);
      c.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Gamma' });
      await c.wait(m => m.t === 'welcome');
      c.send({ t: 'create', hero: 'kai', mode: 'boss_rush', arena: 'gloam', ma: true });
      expect((await c.wait(m => m.t === 'error')).code).toBe('bad_options');
      expect(c.msgs.some(m => m.t === 'room')).toBe(false);
      c.ws.close();
    } finally {
      srv.close();
    }
  }, 40000);
  it('the client view mirrors the server fighter and a Standard snapshot clears any leftover Mastery state', () => {
    const sim = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'kai', plan: withMastery(CLASSIC_PLAN) });
    sim.state.mastery ??= makeMastery();
    sim.state.mastery.chain.step = 2;
    sim.state.mastery.stats.evades = 3;
    sim.state.mastery.castOf = { q: 9 };
    const v = maView(sim.state.mastery)!;
    expect(v.chain.step).toBe(2);
    expect(v.castOf).toEqual({});
    expect(v.dojo).toBeUndefined();
    const cl = blankClientState(7, 'gloam');
    cl.mastery = makeMastery();
    const fake = {
      tick: 1,
      time: 1,
      phase: 'running',
      arena: 'gloam',
      kills: 0,
      plan: { id: 'classic', mode: 'classic', name: 'Classic' },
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
    };
    applySnapshot(cl, fake as never);
    expect(cl.mastery).toBeUndefined();
    void toSnapshot;
  });
});
