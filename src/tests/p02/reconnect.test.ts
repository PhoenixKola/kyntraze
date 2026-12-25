// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import { PROTOCOL_VERSION, parseClient } from '../../net/protocol';
import { roomPlan, seatBond } from '../../net/roomRules';

type Msg = { t: string; [k: string]: unknown };
type Srv = Awaited<ReturnType<typeof startServer>>;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const IN = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false, beamHeld: false, fHeld: false };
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
      if (Date.now() - t0 > ms)
        throw new Error(
          `timeout; got ${msgs
            .slice(-6)
            .map(x => x.t + (x.code ? ':' + x.code : ''))
            .join(',')}`,
        );
      await sleep(15);
    }
  };
  const after = (n: number, f: (m: Msg) => boolean) => msgs.slice(n).find(f);
  const next = async (f: (m: Msg) => boolean, ms = 4000) => {
    const n = msgs.length;
    await until(() => !!after(n, f), ms);
    return after(n, f)!;
  };
  const wait = async (f: (m: Msg) => boolean, ms = 4000) => {
    await until(() => msgs.some(f), ms);
    return msgs.find(f)!;
  };
  const lastRoom = () =>
    [...msgs].reverse().find(m => m.t === 'room') as Msg & {
      players: {
        name: string;
        hero: string;
        ready: boolean;
        connected: boolean;
        grace?: number;
        bond: { look: number; art: string | null };
        rematch: boolean;
      }[];
    };
  return { ws, msgs, send, until, wait, next, after, lastRoom, isClosed: () => closed };
}
type C = Awaited<ReturnType<typeof client>>;
const hello = async (c: C, name: string) => {
  c.send({ t: 'hello', v: PROTOCOL_VERSION, name });
  await c.wait(m => m.t === 'welcome');
};
const tokenOf = (c: C) => c.msgs.filter(m => m.t === 'welcome' && m.token).pop()!.token as string;
/** resume on a fresh socket: the welcome must say resumed and carry the server's last accepted input sequence */
async function resume(port: number, name: string, token: string) {
  const c = await client(port);
  c.send({ t: 'hello', v: PROTOCOL_VERSION, name, token });
  const w = await c.wait(m => m.t === 'welcome' || (m.t === 'error' && m.code === 'resume_refused'));
  return { c, w };
}
async function lobby(srv: Srv, create: object = { mode: 'classic', arena: 'gloam' }, bondA?: object, bondB?: object) {
  const a = await client(srv.port);
  await hello(a, 'Ana');
  a.send({ t: 'create', hero: 'kai', ...create, ...(bondA ? { bond: bondA } : {}) });
  const r = await a.wait(m => m.t === 'room' || m.t === 'error');
  if (r.t === 'error') throw new Error('create refused: ' + String(r.code));
  const code = r.code as string;
  await a.wait(m => m.t === 'welcome' && !!m.token);
  const b = await client(srv.port);
  await hello(b, 'Ben');
  b.send({ t: 'join', code, hero: 'ren', ...(bondB ? { bond: bondB } : {}) });
  await b.wait(m => m.t === 'welcome' && !!m.token);
  await a.until(() => a.lastRoom()?.players.length === 2);
  return { a, b, code, room: srv.rooms.get(code)!, ta: tokenOf(a), tb: tokenOf(b) };
}
async function running(srv: Srv, create?: object, bondA?: object, bondB?: object) {
  const l = await lobby(srv, create, bondA, bondB);
  l.a.send({ t: 'ready', ready: true });
  l.b.send({ t: 'ready', ready: true });
  await l.a.wait(m => m.t === 'snap');
  await l.b.wait(m => m.t === 'snap');
  expect(l.room.state).toBe('running');
  return l;
}
const opts = { port: 0, legends: false as const };

describe('P02 A: lobby seat reservation', () => {
  it('a guest who drops in the lobby keeps the seat, loses ready, is shown away with a grace, and resumes into the same seat', async () => {
    const srv = await startServer({ ...opts, lobbyGraceMs: 5000 });
    try {
      const { a, b, code, room, tb } = await lobby(srv);
      b.send({ t: 'ready', ready: true });
      await a.until(() => a.lastRoom().players[1].ready);
      b.ws.close();
      await a.until(() => a.lastRoom().players[1].connected === false);
      const away = a.lastRoom().players[1];
      expect(away.ready).toBe(false);
      expect(away.grace).toBeGreaterThan(0);
      expect(away.grace).toBeLessThanOrEqual(5);
      const c = await client(srv.port);
      await hello(c, 'Cid');
      c.send({ t: 'join', code, hero: 'sora' });
      expect((await c.wait(m => m.t === 'error')).code).toBe('room_full'); // a held seat is not free
      const { c: b2, w } = await resume(srv.port, 'Ben', tb);
      expect(w.t).toBe('welcome');
      expect(w.resumed).toBe(true);
      expect(w.token).toBe(tb);
      const rv = await b2.wait(m => m.t === 'room');
      expect(rv.you).toBe(1);
      expect(room.players.map(p => p.name)).toEqual(['Ana', 'Ben']);
      await a.until(() => a.lastRoom().players[1].connected);
      expect(a.lastRoom().players[1].grace).toBeUndefined();
      a.send({ t: 'ready', ready: true });
      b2.send({ t: 'ready', ready: true });
      await b2.wait(m => m.t === 'snap');
      expect(room.state).toBe('running');
    } finally {
      srv.close();
    }
  });

  it('the host can drop and resume in the lobby too; the room code and seat order survive', async () => {
    const srv = await startServer({ ...opts, lobbyGraceMs: 5000 });
    try {
      const { a, b, code, room, ta } = await lobby(srv);
      a.ws.close();
      await b.until(() => b.lastRoom().players[0].connected === false);
      const { c: a2, w } = await resume(srv.port, 'Ana', ta);
      expect(w.resumed).toBe(true);
      expect((await a2.wait(m => m.t === 'room')).you).toBe(0);
      expect(srv.rooms.get(code)).toBe(room);
    } finally {
      srv.close();
    }
  });

  it("ready race: a seat that drops can never start the run, and a hero or bond change clears the partner's ready", async () => {
    const srv = await startServer({ ...opts, lobbyGraceMs: 5000 });
    try {
      const { a, b, room, tb } = await lobby(srv);
      a.send({ t: 'ready', ready: true });
      await b.until(() => b.lastRoom().players[0].ready);
      b.send({ t: 'ready', ready: false, hero: 'vex' });
      await a.until(() => a.lastRoom().players[1].hero === 'vex');
      expect(a.lastRoom().players[0].ready).toBe(false); // Ana must see Ben's new hero before the run can start
      a.send({ t: 'ready', ready: true });
      b.send({ t: 'ready', ready: true });
      b.ws.close();
      await sleep(250);
      expect(room.state).not.toBe('ended');
      if (room.state === 'lobby') {
        // the drop landed first: nothing started, and the held seat comes back un-ready
        expect(room.players[1].ready).toBe(false);
        const { c: b2 } = await resume(srv.port, 'Ben', tb);
        await b2.wait(m => m.t === 'room');
        expect(room.state).toBe('lobby');
      } else expect(room.state).toBe('running'); // both ready frames arrived before the close: a normal start, and the drop is a running drop
    } finally {
      srv.close();
    }
  });

  it('both seats dropped in the lobby: the room and both tokens go at the end of the grace, and the tokens are refused as expired', async () => {
    const srv = await startServer({ ...opts, lobbyGraceMs: 300 });
    try {
      const { a, b, code, ta, tb } = await lobby(srv);
      a.ws.close();
      b.ws.close();
      await sleep(80);
      expect(srv.rooms.has(code)).toBe(true);
      const t0 = Date.now();
      while (srv.rooms.has(code) && Date.now() - t0 < 3000) await sleep(20);
      expect(srv.rooms.has(code)).toBe(false);
      expect(srv.tokens.size).toBe(0);
      for (const t of [ta, tb]) {
        const { w } = await resume(srv.port, 'X', t);
        expect(w.t).toBe('error');
        expect(w.reason).toBe('expired');
      }
    } finally {
      srv.close();
    }
  });
});

describe('P02 A: running resume', () => {
  it('a host who drops mid-run resumes with resumed + ack, receives a snapshot at once, and nothing held before the drop is replayed', async () => {
    const srv = await startServer(opts);
    try {
      const { a, b, room, ta } = await running(srv);
      for (let i = 1; i <= 12; i++) {
        a.send({ t: 'input', seq: i, i: { ...IN, x: 1, dash: i === 12 } });
        await sleep(16);
      }
      await a.until(() => room.players[0].lastSeq === 12);
      a.ws.close();
      await b.until(() => b.lastRoom().players[0].connected === false);
      expect(b.lastRoom().players[0].grace).toBeGreaterThan(0);
      expect(room.players[0].input).toBeNull();
      expect(room.players[0].pulse.dash).toBe(false);
      const { c: a2, w } = await resume(srv.port, 'Ana', ta);
      expect(w.resumed).toBe(true);
      expect(w.ack).toBe(12);
      const snap = await a2.wait(m => m.t === 'snap');
      expect(snap.ack).toBe(12);
      expect((snap.s as { me: { hero: string } }).me.hero).toBe('kai');
      a2.send({ t: 'input', seq: 5, i: { ...IN, x: -1 } });
      await sleep(60);
      expect(room.players[0].lastSeq).toBe(12); // an old sequence number is a duplicate
      a2.send({ t: 'input', seq: 13, i: { ...IN, y: 1 } });
      await a2.until(() => room.players[0].lastSeq === 13);
      expect(room.players[0].input?.y).toBe(1);
    } finally {
      srv.close();
    }
  });

  it('a guest who drops is protected only inside the grace; past it the fighter is out and the token is refused as expired, and the run goes on for the host', async () => {
    const srv = await startServer({ ...opts, runGraceS: 0.6 });
    try {
      const { a, b, room, tb } = await running(srv);
      b.ws.close();
      await a.until(() => !!room.sim?.state.party?.slots[1].down.out, 5000);
      expect(room.state).toBe('running');
      const { w } = await resume(srv.port, 'Ben', tb);
      expect(w.t).toBe('error');
      expect(w.reason).toBe('expired');
      const n = a.msgs.length;
      await a.until(() => a.msgs.slice(n).some(m => m.t === 'snap'));
    } finally {
      srv.close();
    }
  });

  it('both fighters gone past the grace: the run is abandoned once, never ranked', async () => {
    const srv = await startServer({ ...opts, runGraceS: 0.4 });
    try {
      const { a, b, room } = await running(srv);
      a.ws.close();
      b.ws.close();
      const t0 = Date.now();
      while (room.state !== 'ended' && Date.now() - t0 < 5000) await sleep(20);
      expect(room.state).toBe('ended');
      expect(srv.store.size()).toBe(0);
    } finally {
      srv.close();
    }
  });

  it('a server restart forgets every session: the old token is refused as unknown and a fresh room still works', async () => {
    const s1 = await startServer(opts);
    let tok = '';
    try {
      tok = (await running(s1)).ta;
    } finally {
      s1.close();
    }
    const s2 = await startServer(opts);
    try {
      const { c, w } = await resume(s2.port, 'Ana', tok);
      expect(w.t).toBe('error');
      expect(w.reason).toBe('unknown');
      c.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
      expect((await c.wait(m => m.t === 'room')).code).toBeTruthy();
    } finally {
      s2.close();
    }
  });

  it('the chooser drops during an upgrade pick: the offer waits, and after the resume the same chooser sees it and picks', async () => {
    const srv = await startServer(opts);
    try {
      const { a, b, room, ta } = await running(srv);
      const sim = room.sim!;
      sim.debugLevelUp();
      await a.until(() => sim.state.phase === 'upgrade');
      const chooser = sim.state.party!.chooser!;
      const [who, other, tok] = chooser === 0 ? [a, b, ta] : [b, a, tokenOf(b)];
      who.ws.close();
      await other.until(() => other.lastRoom().players[chooser].connected === false);
      await sleep(200);
      expect(sim.state.phase).toBe('upgrade');
      expect(sim.state.party!.chooser).toBe(chooser);
      const { c, w } = await resume(srv.port, chooser === 0 ? 'Ana' : 'Ben', tok);
      expect(w.resumed).toBe(true);
      const s = await c.wait(m => m.t === 'snap' && (m.s as { offers: string[] }).offers.length > 0);
      const offers = (s.s as { offers: string[] }).offers;
      expect(offers).toEqual(sim.state.upgradeOffers);
      const before = inSlotStacks(sim, chooser, offers[0]);
      c.send({ t: 'pick', kind: 'upgrade', id: offers[0] });
      await c.until(() => inSlotStacks(sim, chooser, offers[0]) > before);
    } finally {
      srv.close();
    }
  });

  it('a drop during an Odyssey route vote never holds the journey, and the resumed player rejoins the same stage', async () => {
    const srv = await startServer(opts);
    try {
      const { a, b, room, tb } = await running(srv, { mode: 'odyssey', arena: 'gloam' });
      const sim = room.sim!;
      expect(sim.state.odyssey).toBeTruthy();
      const ix = sim.state.odyssey!.ix;
      b.ws.close();
      await a.until(() => a.lastRoom().players[1].connected === false);
      const { c: b2, w } = await resume(srv.port, 'Ben', tb);
      expect(w.resumed).toBe(true);
      const s = await b2.wait(m => m.t === 'snap' && !!(m.s as { ody?: unknown }).ody);
      expect((s.s as { ody: { ix: number } }).ody.ix).toBe(ix);
    } finally {
      srv.close();
    }
  });
});

import type { Simulation } from '../../sim/Simulation';
import { inSlot } from '../../sim/CoopSystem';
const inSlotStacks = (sim: Simulation, slot: number, id: string) =>
  inSlot(sim.state, slot, () => (sim.state.upgradeStacks as Record<string, number>)[id] ?? 0);

describe('P02 A: results, rematch and refusals', () => {
  it('a rematch needs both connected seats; it returns the same room to the lobby with a new run id and seed, and the next run is a fresh simulation', async () => {
    const srv = await startServer(opts);
    try {
      const { a, b, room, tb } = await running(srv);
      const run1 = room.runId,
        sim1 = room.sim;
      room.finish();
      await a.wait(m => m.t === 'result');
      await b.wait(m => m.t === 'result');
      a.send({ t: 'rematch' });
      await b.until(() => b.lastRoom().players[0].rematch);
      b.ws.close();
      await a.until(() => a.lastRoom().players[1].connected === false);
      expect(room.state).toBe('ended');
      const { c: b2, w } = await resume(srv.port, 'Ben', tb);
      expect(w.resumed).toBe(true);
      await b2.wait(m => m.t === 'result'); // the kept result comes back
      b2.send({ t: 'rematch' });
      await a.until(() => a.lastRoom().state === 'lobby');
      expect(room.runId).not.toBe(run1);
      expect(room.players.every(p => !p.ready && !p.rematch)).toBe(true);
      a.send({ t: 'ready', ready: true });
      b2.send({ t: 'ready', ready: true });
      await a.until(() => room.state === 'running');
      expect(room.sim).not.toBe(sim1);
      expect(room.sim!.state.time).toBeLessThan(2);
      expect(srv.store.size()).toBe(1);
    } finally {
      srv.close();
    }
  });

  it('a partner who leaves after the result frees the seat: the other cannot rematch alone', async () => {
    const srv = await startServer(opts);
    try {
      const { a, b, room } = await running(srv);
      room.finish();
      await a.wait(m => m.t === 'result');
      b.send({ t: 'leave' });
      await a.until(() => a.lastRoom().players.length === 1);
      a.send({ t: 'rematch' });
      await sleep(100);
      expect(room.state).toBe('ended');
    } finally {
      srv.close();
    }
  });

  it('illegal room options are refused with bad_options and create no room', async () => {
    const srv = await startServer(opts);
    try {
      const c = await client(srv.port);
      await hello(c, 'Opt');
      const bad: object[] = [
        { mode: 'classic', arena: 'gloam', rival: 'vaelor' },
        { mode: 'classic', arena: 'aetherfall' },
        { mode: 'boss_rush', arena: 'gloam', lf: true },
        { mode: 'boss_rush', arena: 'gloam', ba: true },
        { mode: 'rival_hunt', arena: 'gloam', rival: 'vaelor' },
        { mode: 'rival_hunt', arena: 'gloam', rival: 'vaelor', tier: 'standard', lf: true },
        { mode: 'rival_hunt', arena: 'gloam', rival: 'vaelor', tier: 'standard', ba: true },
      ];
      for (const o of bad) {
        const n = c.msgs.length;
        c.send({ t: 'create', hero: 'kai', ...o });
        const m = await c.until(() => c.msgs.length > n).then(() => c.msgs[n]);
        expect([m.t, m.code, JSON.stringify(o)]).toEqual(['error', 'bad_options', JSON.stringify(o)]);
      }
      expect(srv.rooms.size).toBe(0);
      expect(
        parseClient(JSON.stringify({ t: 'create', hero: 'kai', mode: 'rival_hunt', arena: 'gloam', rival: 'nobody', tier: 'standard' })),
      ).toBeNull();
      expect(parseClient(JSON.stringify({ t: 'ready', ready: true, bond: { look: 9, art: 7 } }))).toBeNull();
    } finally {
      srv.close();
    }
  });
});

describe('P02 B/C: Rival Hunt and Bond rooms are unranked exhibitions the server builds', () => {
  it("every rival and both tiers build a server plan only on the rival's home arenas; Mastery is allowed, Living Fractures and Bond Arts are not", () => {
    for (const rival of ['vaelor', 'ilyra', 'draeven'] as const)
      for (const tier of ['standard', 'veteran'] as const) {
        const homes = (['gloam', 'ashen', 'aetherfall', 'paradox'] as const).filter(a =>
          roomPlan({ mode: 'rival_hunt', arena: a, rival, tier }),
        );
        expect(homes.length).toBeGreaterThan(0);
        const r = roomPlan({ mode: 'rival_hunt', arena: homes[0], rival, tier })!;
        expect(r.plan.ranked).toBe(false);
        expect(r.plan.rival).toEqual({ id: rival, tier });
        expect(roomPlan({ mode: 'rival_hunt', arena: homes[0], rival, tier, ma: true })!.plan.mastery).toBe(true);
        expect(roomPlan({ mode: 'rival_hunt', arena: homes[0], rival, tier, lf: true })).toBeNull();
        expect(roomPlan({ mode: 'rival_hunt', arena: homes[0], rival, tier, ba: true })).toBeNull();
      }
  });

  it('an online Rival Hunt room: both players see the rival and tier before ready, the rival arrives for both, its duel state reaches both clients, and the result is unranked', async () => {
    const srv = await startServer(opts);
    try {
      const { a, b, room } = await running(srv, { mode: 'rival_hunt', arena: 'gloam', rival: 'vaelor', tier: 'veteran' });
      const rv = a.lastRoom();
      expect(rv.rival).toBe('vaelor');
      expect(rv.tier).toBe('veteran');
      expect(rv.ranked).toBe(false);
      expect(String(rv.label)).toContain('Veteran');
      expect(b.lastRoom().rival).toBe('vaelor');
      const sim = room.sim!;
      sim.state.time = 44.5;
      const s = (await a.wait(m => m.t === 'snap' && !!(m.s as { nem?: unknown }).nem, 6000)) as Msg & {
        s: {
          nem: { rival: string; tier: string; win?: unknown; prev?: unknown };
          plan: { rival: { id: string } };
          enemies: { kind: string }[];
        };
      };
      expect(s.s.nem.rival).toBe('vaelor');
      expect(s.s.nem.tier).toBe('veteran');
      expect(s.s.nem.win).toBeUndefined();
      expect(s.s.nem.prev).toBeUndefined();
      expect(s.s.plan.rival.id).toBe('vaelor');
      await a.until(
        () =>
          [...a.msgs]
            .reverse()
            .find(m => m.t === 'snap' && (m.s as { enemies: { kind: string }[] }).enemies.some(e => e.kind === 'vaelor')) !== undefined,
        6000,
      );
      await b.until(
        () => b.msgs.some(m => m.t === 'snap' && (m.s as { enemies: { kind: string }[] }).enemies.some(e => e.kind === 'vaelor')),
        6000,
      );
      room.finish();
      const res = await a.wait(m => m.t === 'result');
      expect(res.ranked).toBe(false);
      expect(res.rank).toBeUndefined();
      expect(srv.store.size()).toBe(0);
    } finally {
      srv.close();
    }
  });

  it('a Bond Arts room validates each seat: the look reaches every client, a technique of another companion is dropped, and the run is unranked', async () => {
    const srv = await startServer(opts);
    try {
      const { arts } = await import('../../bonds/arts').then(m => ({ arts: m }));
      const kaiArt = arts.artsOfCompanion('dragon')[0].id,
        foxArt = arts.artsOfCompanion('fox')[0].id;
      const { a, b, room } = await running(
        srv,
        { mode: 'classic', arena: 'gloam', ba: true },
        { look: 3, art: kaiArt },
        { look: 2, art: kaiArt },
      );
      expect(room.players[0].bond).toEqual({ look: 3, art: kaiArt });
      expect(room.players[1].bond).toEqual({ look: 2, art: null }); // Ren cannot borrow the dragon's technique
      expect(seatBond('ren', { look: 2, art: foxArt }, true)).toEqual({ look: 2, art: foxArt });
      expect(seatBond('ren', { look: 2, art: foxArt }, false)).toEqual({ look: 2, art: null });
      const sa = (await a.wait(m => m.t === 'snap')) as Msg & {
        s: { me: { look: number }; partner: { look: number }; plan: { bondArts?: boolean } };
      };
      expect(sa.s.me.look).toBe(3);
      expect(sa.s.partner.look).toBe(2);
      expect(sa.s.plan.bondArts).toBe(true);
      const sb = (await b.wait(m => m.t === 'snap')) as typeof sa;
      expect(sb.s.me.look).toBe(2);
      expect(sb.s.partner.look).toBe(3);
      expect(room.sim!.state.run.config.bondArt).toBe(kaiArt);
      room.finish();
      expect((await a.wait(m => m.t === 'result')).ranked).toBe(false);
      expect(srv.store.size()).toBe(0);
    } finally {
      srv.close();
    }
  });

  it('a plain Classic room stays ranked; looks without Bond Arts are cosmetic and never carry a technique', async () => {
    const srv = await startServer(opts);
    try {
      const { a, room } = await running(
        srv,
        { mode: 'classic', arena: 'gloam' },
        { look: 3, art: (await import('../../bonds/arts')).artsOfCompanion('dragon')[0].id },
      );
      expect(room.players[0].bond).toEqual({ look: 3, art: null });
      expect(room.sim!.state.run.config.bondArt).toBeUndefined();
      room.sim!.state.phase = 'dead';
      const res = await a.wait(m => m.t === 'result');
      expect(res.ranked).toBe(true);
      expect(srv.store.size()).toBe(1);
    } finally {
      srv.close();
    }
  });
});

import { createServer as tcpServer, connect as tcpConnect, type Socket as TcpSocket } from 'node:net';
describe('P02 A: dead transports are detected without a close frame', () => {
  it('a TCP FIN with no WebSocket close (a crashed tab, a network switch) frees the lobby seat into its reservation at once', async () => {
    const srv = await startServer({ ...opts, lobbyGraceMs: 5000 });
    const socks = new Set<TcpSocket>();
    const relay = tcpServer(c => {
      const u = tcpConnect(srv.port, '127.0.0.1');
      socks.add(c);
      socks.add(u);
      c.pipe(u);
      u.pipe(c);
      const end = () => {
        c.destroy();
        u.destroy();
      };
      c.on('error', end);
      u.on('error', end);
      c.on('close', end);
      u.on('close', end);
    });
    await new Promise<void>(r => relay.listen(0, '127.0.0.1', () => r()));
    const rp = (relay.address() as { port: number }).port;
    try {
      const a = await client(srv.port);
      await hello(a, 'Ana');
      a.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
      const code = (await a.wait(m => m.t === 'room')).code as string;
      const b = await client(rp);
      await hello(b, 'Ben');
      b.send({ t: 'join', code, hero: 'ren' });
      await b.wait(m => m.t === 'welcome' && !!m.token);
      b.send({ t: 'ready', ready: true });
      await a.until(() => a.lastRoom().players[1]?.ready === true);
      for (const s of socks) s.destroy();
      await a.until(() => a.lastRoom().players[1].connected === false, 2000);
      expect(a.lastRoom().players[1].ready).toBe(false);
      expect(srv.rooms.get(code)!.players.length).toBe(2);
    } finally {
      relay.close();
      srv.close();
    }
  });

  it('a peer that goes silent (no frames, no FIN: power loss, a pulled cable) is closed after the silence limit', async () => {
    const srv = await startServer({ ...opts, silenceMs: 400, lobbyGraceMs: 5000 });
    try {
      const a = await client(srv.port);
      await hello(a, 'Ana');
      a.send({ t: 'create', hero: 'kai', mode: 'classic', arena: 'gloam' });
      const code = (await a.wait(m => m.t === 'room')).code as string;
      const keep = setInterval(() => a.send({ t: 'ping', n: 1 }), 100);
      try {
        const b = await client(srv.port);
        await hello(b, 'Ben');
        b.send({ t: 'join', code, hero: 'ren' });
        await b.wait(m => m.t === 'welcome' && !!m.token);
        await b.until(b.isClosed, 3000);
        await a.until(() => a.lastRoom().players[1]?.connected === false, 2000);
        expect(a.isClosed()).toBe(false); // a socket that keeps its ping going is never cut
      } finally {
        clearInterval(keep);
      }
    } finally {
      srv.close();
    }
  });
});
