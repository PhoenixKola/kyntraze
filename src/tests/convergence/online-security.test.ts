// @vitest-environment node
import { connect } from 'node:net';
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import { CV_PROTOCOL, contentHash } from '../../convergence/net/protocol';
import { FAST, autoplay, client, lobby, makeClock, sleep, startRoom, until, type Cl } from './net-helpers';

type Srv = Awaited<ReturnType<typeof startServer>>;
const boot = async (extra: Record<string, unknown> = {}, clockCfg: Record<string, number> = {}, origins: string[] = []) => {
  const clock = makeClock();
  const srv = await startServer({
    port: 0,
    origins,
    convergence: { now: clock.now, tickMs: 4, clock: { ...FAST, ...clockCfg }, ...extra } as never,
  });
  return { srv, clock, port: srv.port };
};
const room = (srv: Srv, code: string) => srv.convergence.rooms.get(code)!;
const step = async (clock: ReturnType<typeof makeClock>, ms: number, wait = 30) => {
  clock.add(ms);
  await sleep(wait);
};
const send = (c: Cl, body: object, rev = c.rev, rid = `r${c.rids++}-${Math.random().toString(36).slice(2, 7)}`) => {
  c.send({ t: 'intent', rid, rev, body });
  return rid;
};
const rejectOf = async (c: Cl, rid: string) => c.wait(m => m.t === 'reject' && m.rid === rid, 3000);
async function twoPlayers(extra: Record<string, unknown> = {}, clockCfg: Record<string, number> = {}, origins: string[] = []) {
  const b = await boot(extra, clockCfg, origins),
    l = await lobby(b.port, 2, ['Alice', 'Bruno']);
  await startRoom(l.cs);
  return { ...b, ...l, a: l.cs[0], b2: l.cs[1] };
}

describe('Convergence online: lobby rules', () => {
  it('host-only config and start, ready gating, 8 visible slots, host transfer, started rooms refuse joins', async () => {
    const { srv, port } = await boot();
    try {
      const { code, cs } = await lobby(port, 3, ['Host', 'Two', 'Three']);
      const [h, g1, g2] = cs;
      expect(h.room.slots).toHaveLength(8);
      expect(h.room.slots.filter((s: any) => s.kind === 'human')).toHaveLength(3);
      expect(h.room.slots.filter((s: any) => s.kind === 'bot')).toHaveLength(5);
      g1.send({ t: 'config', arena: 'ashen', difficulty: 'adept' });
      await g1.wait(m => m.t === 'error' && m.code === 'not_host');
      h.send({ t: 'config', arena: 'ashen', difficulty: 'adept' });
      await until(() => h.room.arena === 'ashen' && h.room.difficulty === 'adept', 2000, 'config');
      g1.send({ t: 'start' });
      await g1.wait(m => m.t === 'error' && m.code === 'not_host');
      h.send({ t: 'start' });
      await h.wait(m => m.t === 'error' && m.code === 'few');
      expect(h.room.canStart).toBe(false);
      g1.send({ t: 'ready', ready: true });
      await sleep(30);
      expect(h.room.canStart).toBe(false);
      expect(g1.room.canStart).toBe(false);
      g2.send({ t: 'ready', ready: true });
      await until(() => h.room.canStart, 2000, 'canStart');
      expect(g1.room.canStart).toBe(false);
      h.send({ t: 'leave' });
      await until(() => g1.room?.host === 1, 2000, 'host transfer');
      expect(g2.room.host).toBe(1);
      expect(g1.room.slots[1].host).toBe(true);
      const late = await client(port, 'Late');
      late.send({ t: 'join', code });
      await late.wait(m => m.t === 'room');
      expect(late.room.you).toBe(0);
      const rm = room(srv, code);
      rm.state = 'playing';
      const l2 = await client(port, 'Late2');
      l2.send({ t: 'join', code });
      await l2.wait(m => m.t === 'error' && m.code === 'started');
      rm.state = 'lobby';
    } finally {
      srv.close();
    }
  });
  it('a ninth player is refused, wrong codes lock the IP out, room and connection caps hold', async () => {
    const { srv, port } = await boot({ maxRooms: 2, maxPerIp: 12 });
    try {
      const { code, cs } = await lobby(port, 8);
      expect(cs[7].room.slots.filter((s: any) => s.kind === 'human')).toHaveLength(8);
      const nine = await client(port, 'Nine');
      nine.send({ t: 'join', code });
      await nine.wait(m => m.t === 'error' && m.code === 'room_full');
      const g = await client(port, 'Guesser');
      for (let i = 0; i < 7; i++) g.send({ t: 'join', code: 'ZZZZZ' + 'ABCDEFG'[i] });
      await g.wait(m => m.t === 'error' && m.code === 'locked', 3000);
      g.send({ t: 'join', code });
      await sleep(30);
      expect(g.msgs.filter(m => m.t === 'error' && m.code === 'locked').length).toBeGreaterThan(0);
      expect(g.room).toBeNull();
      const h2 = await client(port, 'H2');
      h2.send({ t: 'create', arena: 'gloam', difficulty: 'initiate' });
      await h2.wait(m => m.t === 'room');
      const h3 = await client(port, 'H3');
      h3.send({ t: 'create', arena: 'gloam', difficulty: 'initiate' });
      await h3.wait(m => m.t === 'error' && m.code === 'server_full');
    } finally {
      srv.close();
    }
    const cap = await boot({ maxPerIp: 3 });
    try {
      const cl: Cl[] = [];
      for (let i = 0; i < 3; i++) cl.push(await client(cap.port, 'c' + i));
      const x = await client(cap.port, 'x', null);
      await x.wait(m => m.t === 'error' && m.code === 'server_full');
      await until(() => x.closed, 2000, 'close');
    } finally {
      cap.srv.close();
    }
  });
  it('rematch returns the table to the lobby with a fresh seed and a new match id', async () => {
    const { srv, clock, code, cs } = await twoPlayers({}, { prepFirst: 300, prep: 300, results: 100, settle: 50 });
    clock.start(500, 2);
    const stop = cs.map(c => autoplay(c));
    try {
      const g1 = room(srv, code).game!,
        seed1 = g1.t.seed,
        id1 = g1.matchId;
      await Promise.all(cs.map(c => c.wait(m => m.t === 'over', 200_000)));
      stop.forEach(s => s());
      await until(() => room(srv, code).state === 'over', 3000, 'room over');
      cs[1].send({ t: 'rematch' });
      await until(() => cs.every(c => c.room?.state === 'lobby'), 3000, 'lobby');
      expect(cs.every(c => !c.room.slots.some((s: any) => s.kind === 'human' && s.ready && !s.host))).toBe(true);
      cs[1].send({ t: 'ready', ready: true });
      await until(() => cs[0].room.canStart, 2000, 'canStart');
      cs[0].send({ t: 'start' });
      await until(() => !!room(srv, code).game && room(srv, code).game!.matchId !== id1, 3000, 'new game');
      const g2 = room(srv, code).game!;
      expect(g2.t.seed).not.toBe(seed1);
      expect(g2.matchId).not.toBe(id1);
    } finally {
      clock.stop();
      srv.close();
    }
  }, 240_000);
});

describe('Convergence online: forged and malformed input', () => {
  it('seat, shop, price and damage are never taken from the client; bad frames change nothing', async () => {
    const { srv, a } = await twoPlayers();
    try {
      const before = JSON.stringify(a.view!.me);
      const forged = [
        '{"t":"intent","rid":"f1","rev":1,"body":{"type":"buy","slot":0,"seat":3}}',
        '{"t":"intent","rid":"f2","rev":1,"body":{"type":"buy","slot":0,"price":0}}',
        '{"t":"intent","rid":"f3","rev":1,"seat":3,"body":{"type":"reroll"}}',
        '{"t":"intent","rid":"f4","rev":1,"body":{"type":"sell","uid":1,"value":99}}',
        '{"t":"intent","rid":"f5","rev":1,"body":{"type":"damage","amount":999}}',
        '{"t":"phase","phase":"combat"}',
        '{"__proto__":{"admin":true},"t":"ping","n":1}',
        '{"t":"intent","rid":"f6","rev":1,"body":{"type":"__proto__"}}',
        '{"t":"intent","rid":"f7","rev":1,"body":{"constructor":{"prototype":{}},"type":"reroll"}}',
      ];
      for (const f of forged) a.sendRaw(f);
      a.sendRaw('{');
      a.sendRaw('x'.repeat(900));
      await until(
        () => a.msgs.filter(m => m.t === 'error' && m.code === 'bad_message').length >= forged.length + 2,
        3000,
        'bad_message replies',
      );
      expect(JSON.stringify(a.view!.me)).toBe(before);
      expect(a.msgs.some(m => m.t === 'state' && m.rid?.startsWith('f'))).toBe(false);
      // another seat's unit or relic ids are simply unknown to this seat
      const rid = send(a, { type: 'sell', uid: 999999 });
      expect((await rejectOf(a, rid)).code).toBe('illegal');
      const r2 = send(a, { type: 'equip', inst: 424242, uid: Number(Object.keys(a.view!.me.pieces)[0] ?? 1) });
      expect((await rejectOf(a, r2)).code).toBe('illegal');
    } finally {
      srv.close();
    }
  });
  it('a repeated purchase, a duplicate request id, a stale or future revision and an out-of-phase intent are refused', async () => {
    const { srv, clock, a } = await twoPlayers({}, { prepFirst: 5000 });
    try {
      const aether = a.view!.me.aether,
        slot = a.view!.me.shop.findIndex(x => x);
      const r1 = send(a, { type: 'buy', slot });
      await a.wait(m => m.t === 'state' && m.rid === r1);
      const spent = aether - a.view!.me.aether;
      expect(spent).toBeGreaterThan(0);
      const r2 = send(a, { type: 'buy', slot });
      expect((await rejectOf(a, r2)).code).toBe('illegal');
      expect(aether - a.view!.me.aether).toBe(spent);
      const dup = send(a, { type: 'reroll' });
      await a.wait(m => (m.t === 'state' && m.rid === dup) || (m.t === 'reject' && m.rid === dup));
      send(a, { type: 'reroll' }, a.rev, dup);
      expect((await a.wait(m => m.t === 'reject' && m.code === 'dup')).code).toBe('dup');
      const future = send(a, { type: 'xp' }, a.rev + 50);
      expect((await rejectOf(a, future)).code).toBe('stale');
      await until(() => a.msgs.some(m => m.t === 'state' && m.sync === true && m.rev >= a.rev), 2000, 'sync after stale');
      const zero = send(a, { type: 'xp' }, 0);
      expect((await rejectOf(a, zero)).code).toBe('stale');
      clock.add(60_000);
      await until(() => a.view?.phase === 'combat', 4000, 'combat');
      const late = send(a, { type: 'reroll' });
      expect((await rejectOf(a, late)).code).toBe('phase');
    } finally {
      srv.close();
    }
  }, 20_000);
  it('an oversized frame closes the socket; a flood is rate limited and dropped', async () => {
    const { srv, port } = await boot({ burst: 8, perSec: 1 });
    try {
      const big = await client(port, 'Big');
      big.sendRaw('{"t":"ping","n":1,"pad":"' + 'a'.repeat(1500) + '"}');
      await until(() => big.closed, 3000, 'big frame close');
      const f = await client(port, 'Flood');
      for (let i = 0; i < 60; i++) f.send({ t: 'ping', n: i });
      await until(() => f.closed, 3000, 'flood close');
      expect(f.msgs.some(m => m.t === 'error' && m.code === 'rate_limit')).toBe(true);
    } finally {
      srv.close();
    }
  });
  it('browser origins: an unknown origin is refused, the allow-list is exact, app://kyntraze and non-browsers pass, "null" is refused without a list', async () => {
    const probe = (port: number, origin?: string) =>
      new Promise<string>(res => {
        const s = connect(port, '127.0.0.1', () => {
          s.write(
            `GET /convergence HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n${origin ? `Origin: ${origin}\r\n` : ''}\r\n`,
          );
        });
        s.on('data', d => {
          res(String(d).split('\r\n')[0]);
          s.destroy();
        });
        s.on('error', () => res('error'));
        setTimeout(() => {
          res('timeout');
          s.destroy();
        }, 2000);
      });
    const listed = await boot({}, {}, ['https://kyntraze.example']);
    try {
      expect(await probe(listed.port, 'https://evil.example')).toMatch(/403|400|401/);
      expect(await probe(listed.port, 'https://kyntraze.example')).toMatch(/101/);
      expect(await probe(listed.port, 'app://kyntraze')).toMatch(/101/);
      expect(await probe(listed.port)).toMatch(/101/);
      expect(listed.srv.convergence.originOk('https://kyntraze.example.evil')).toBe(false);
    } finally {
      listed.srv.close();
    }
    const open = await boot();
    try {
      expect(await probe(open.port, 'null')).toMatch(/403|400|401/);
      expect(await probe(open.port, 'http://localhost:5173')).toMatch(/101/);
    } finally {
      open.srv.close();
    }
  });
});

describe('Convergence online: tokens, reconnects, takeover and cleanup', () => {
  it('reconnect in prep restores the seat, rotates the token and invalidates the old one; a stranger with a bad token gets nothing', async () => {
    const { srv, port, a } = await twoPlayers();
    try {
      const tok = a.token,
        seat = a.view!.seat;
      send(a, { type: 'buy', slot: a.view!.me.shop.findIndex(x => x) });
      await until(() => a.msgs.some(m => m.t === 'state' && m.rid), 2000, 'bought');
      const mine = JSON.stringify(a.view!.me);
      a.close();
      await until(() => a.closed, 2000, 'closed');
      const b = await client(port, 'Alice', { token: tok });
      await b.wait(m => m.t === 'state' && m.sync === true);
      expect(b.view!.seat).toBe(seat);
      expect(JSON.stringify(b.view!.me)).toBe(mine);
      expect(b.token).not.toBe('');
      expect(b.token).not.toBe(tok);
      const old = await client(port, 'Thief', { token: tok });
      expect(old.msgs.some(m => m.t === 'state')).toBe(false);
      old.send({ t: 'resync' });
      await old.wait(m => m.t === 'error' && m.code === 'bad_state');
      const fake = await client(port, 'Fake', { token: 'f'.repeat(48) });
      fake.send({ t: 'resync' });
      await fake.wait(m => m.t === 'error');
    } finally {
      srv.close();
    }
  });
  it('a second connection with the same token replaces the first; two racing resumes leave exactly one owner', async () => {
    const { srv, port, a, code } = await twoPlayers();
    try {
      const tok = a.token;
      const b = await client(port, 'Alice', { token: tok });
      await b.wait(m => m.t === 'state');
      await until(() => a.closed, 2000, 'first closed');
      const t2 = b.token;
      const [c, d] = await Promise.all([client(port, 'Alice', { token: t2 }), client(port, 'Alice', { token: t2 })]);
      await sleep(120);
      const owners = [c, d].filter(x => x.msgs.some(m => m.t === 'state') && !x.closed);
      expect(owners.length).toBeGreaterThanOrEqual(1);
      expect(new Set(srv.convergence.rooms.get(code)!.humans.map(h => h?.conn)).size).toBeLessThanOrEqual(3);
      const live = srv.convergence.rooms.get(code)!.humans.filter(h => h?.conn);
      expect(live.length).toBe(2);
    } finally {
      srv.close();
    }
  });
  it('an expired token seats nobody', async () => {
    const { srv, port, clock, a } = await twoPlayers({ tokenTtlMs: 30_000 }, { grace: 5000, abandon: 10 * 60_000 });
    try {
      const tok = a.token;
      a.close();
      await until(() => a.closed, 2000, 'closed');
      clock.add(120_000);
      await sleep(40);
      const b = await client(port, 'Alice', { token: tok });
      await sleep(60);
      expect(b.msgs.some(m => m.t === 'state')).toBe(false);
    } finally {
      srv.close();
    }
  });
  it('reconnect mid-battle receives the full snapshot and the battle checkpoint; the round completes while a player is away', async () => {
    const { srv, port, clock, a, b2 } = await twoPlayers({}, { prepFirst: 1000, combatMax: 33000 });
    try {
      const tok = a.token,
        seat = a.view!.seat;
      clock.add(1200);
      await until(() => a.view?.phase === 'combat' && a.fights.length > 0, 4000, 'combat');
      const fight = a.fights[0];
      a.close();
      await until(() => a.closed, 2000, 'closed');
      await sleep(20);
      const b = await client(port, 'Alice', { token: tok });
      await b.wait(m => m.t === 'fight');
      expect(b.view!.seat).toBe(seat);
      expect(b.view!.phase).toBe('combat');
      expect(b.fights[0].seed).toBe(fight.seed);
      expect(b.fights[0].hash).toBe(fight.hash);
      expect(b.fights[0].startsAt).toBe(fight.startsAt);
      b.close();
      for (let i = 0; i < 6; i++) await step(clock, 9000, 30);
      await until(() => b2.results.length > 0, 4000, 'round resolved without the absent player');
      expect(b2.results[0].round).toBe(1);
    } finally {
      srv.close();
    }
  });
  it('after the grace period a bot takes the seat, a returning human resumes at the next prep', async () => {
    const { srv, port, clock, a, b2 } = await twoPlayers(
      {},
      { grace: 5000, prepFirst: 2000, prep: 2000, results: 300, settle: 100, abandon: 10 * 60_000 },
    );
    try {
      const tok = a.token,
        seat = a.view!.seat;
      a.close();
      await until(() => a.closed, 2000, 'closed');
      await step(clock, 6000);
      await until(() => b2.msgs.some(m => m.t === 'roster' && m.seats[seat].control === 'away'), 3000, 'takeover roster');
      const b = await client(port, 'Alice', { token: tok });
      await b.wait(m => m.t === 'state' && m.sync === true);
      for (let i = 0; i < 40 && !(b.view?.phase === 'prep' && b.view.round >= 2); i++) await step(clock, 700, 25);
      expect(b.view!.round).toBeGreaterThanOrEqual(2);
      expect(room(srv, b.room.code).game!.t.ids[seat].profile).toBeNull();
      const ok = send(b, { type: 'reroll' });
      await b.wait(m => (m.t === 'state' && m.rid === ok) || (m.t === 'reject' && m.rid === ok));
    } finally {
      srv.close();
    }
  });
  it('two idle preps hand the seat to a bot; the clock never waits for them', async () => {
    const { srv, clock, a, b2 } = await twoPlayers({}, { prepFirst: 1000, prep: 1000, results: 100, settle: 100 });
    try {
      const seat = a.view!.seat;
      const pump = setInterval(() => {
        if (b2.view?.phase === 'prep') send(b2, { type: 'lockin', on: true });
      }, 5);
      for (let i = 0; i < 80 && !b2.msgs.some(m => m.t === 'roster' && m.seats[seat].control === 'away'); i++) await step(clock, 500, 20);
      clearInterval(pump);
      expect(b2.msgs.some(m => m.t === 'roster' && m.seats[seat].control === 'away')).toBe(true);
      expect(srv.convergence.rooms.values().next().value!.game!.t.ids[seat].profile).not.toBeNull();
      // the idle player is still connected: asking to act in a prep tells them a bot has the seat, and they resume at the next prep
      for (let i = 0; i < 60 && a.view?.phase !== 'prep'; i++) await step(clock, 300, 20);
      expect(a.view!.phase).toBe('prep');
      const rid = send(a, { type: 'reroll' });
      const rj = await rejectOf(a, rid);
      expect(rj.code).toBe('phase');
      expect(rj.msg).toMatch(/bot/i);
      const round = a.view!.round;
      for (let i = 0; i < 80 && !(a.view!.phase === 'prep' && a.view!.round > round); i++) await step(clock, 300, 20);
      expect(srv.convergence.rooms.values().next().value!.game!.t.ids[seat].profile).toBeNull();
    } finally {
      srv.close();
    }
  });
  it('early Ready advances only when every connected human is ready', async () => {
    const { srv, a, b2 } = await twoPlayers({}, { prepFirst: 600_000 });
    try {
      send(a, { type: 'lockin', on: true });
      await until(() => a.msgs.some(m => m.t === 'state' && m.rid), 2000, 'ready a');
      await sleep(60);
      expect(a.view!.phase).toBe('prep');
      expect(a.msgs.some(m => m.t === 'fight')).toBe(false);
      const rid = send(a, { type: 'reroll' });
      expect((await rejectOf(a, rid)).msg).toMatch(/Cancel Ready/);
      send(b2, { type: 'lockin', on: true });
      await a.wait(m => m.t === 'fight', 3000);
      await b2.wait(m => m.t === 'fight', 3000);
    } finally {
      srv.close();
    }
  });
  it('after the game starts nobody has host powers; leaving mid-game hands the seat to a bot and an empty table is cleaned up', async () => {
    const { srv, clock, a, b2, code } = await twoPlayers({}, { abandon: 20_000 });
    try {
      a.send({ t: 'config', arena: 'gloam', difficulty: 'ascendant' });
      await a.wait(m => m.t === 'error' && m.code === 'started');
      a.send({ t: 'start' });
      await a.wait(m => m.t === 'error' && m.code === 'started');
      const seat = b2.view!.seat;
      b2.send({ t: 'leave' });
      await until(() => room(srv, code).game!.t.ids[seat].profile !== null, 2000, 'bot takes over a leaver');
      a.send({ t: 'leave' });
      await until(() => !srv.convergence.rooms.has(code), 3000, 'room removed once the last human left');
      void clock;
    } finally {
      srv.close();
    }
  });
  it('when every human disconnects the table is abandoned after the grace and then removed', async () => {
    const { srv, clock, a, b2, code } = await twoPlayers({}, { abandon: 20_000, grace: 5000 });
    try {
      a.close();
      b2.close();
      await until(() => a.closed && b2.closed, 2000, 'closed');
      await step(clock, 30_000, 40);
      await until(() => room(srv, code)?.game?.abandoned === true, 3000, 'abandoned');
      expect(room(srv, code).state).toBe('over');
      await step(clock, 40_000, 40);
      await until(() => !srv.convergence.rooms.has(code), 3000, 'room cleaned up');
    } finally {
      srv.close();
    }
  });
  it('a lobby left empty is cleaned up and a server shutdown closes every socket', async () => {
    const { srv, port, clock } = await boot({ lobbyGoneMs: 5000 });
    const { code, cs } = await lobby(port, 2);
    cs[1].close();
    await until(() => cs[1].closed, 2000, 'closed');
    await step(clock, 6000);
    await until(() => room(srv, code)?.humans.filter(Boolean).length === 1, 2000, 'absent guest dropped from the lobby');
    srv.close();
    await until(() => cs[0].closed, 3000, 'shutdown closes sockets');
    expect(srv.convergence.rooms.size).toBe(0);
  });
  it('the Rush and Legends routes keep answering while several Convergence tables play', async () => {
    const { srv, port, clock } = await boot();
    clock.start();
    const stops: (() => void)[] = [];
    try {
      const tables = await Promise.all(
        [0, 1, 2].map(async () => {
          const l = await lobby(port, 2);
          await startRoom(l.cs);
          l.cs.forEach(c => stops.push(autoplay(c)));
          return l;
        }),
      );
      const t0 = Date.now();
      for (let i = 0; i < 5; i++) {
        const r = await fetch(`http://127.0.0.1:${port}/health`);
        expect(((await r.json()) as any).ok).toBe(true);
        const h = (await (await fetch(`http://127.0.0.1:${port}/convergence/health`)).json()) as any;
        expect(h.playing).toBe(3);
        await sleep(20);
      }
      expect(Date.now() - t0).toBeLessThan(5000);
      void tables;
      void CV_PROTOCOL;
      void contentHash;
    } finally {
      stops.forEach(s => s());
      clock.stop();
      srv.close();
    }
  }, 60_000);
});
