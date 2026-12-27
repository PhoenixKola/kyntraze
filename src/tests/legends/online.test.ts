// @vitest-environment node
import { connect } from 'node:net';
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import { think } from '../../legends/ai/brain';
import { DECKS, MIXED, deckCards } from '../../legends/content/decks';
import { CARD } from '../../legends/content/cards';
import { PROTOCOL_VERSION } from '../../net/protocol';
import { LEGENDS_PROTOCOL, contentHash, parseClient, type IntentBody, type ServerMsg } from '../../legends/net/protocol';
import type { Action, View } from '../../legends/core/types';

type Msg = ServerMsg & Record<string, any>;
interface Cl {
  ws: WebSocket;
  msgs: Msg[];
  raw: string[];
  send: (m: object) => void;
  wait: (f: (m: Msg) => boolean, ms?: number) => Promise<Msg>;
  last: <T extends string>(t: T) => Msg | undefined;
  view: View | null;
  rev: number;
  closed: boolean;
}
async function client(port: number, name = 'Duelist', hello: object | null = {}): Promise<Cl> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/legends`),
    c: Cl = {
      ws,
      msgs: [],
      raw: [],
      send: m => ws.send(JSON.stringify(m)),
      wait: null as never,
      last: t => [...c.msgs].reverse().find(m => m.t === t),
      view: null,
      rev: 0,
      closed: false,
    };
  ws.onmessage = e => {
    const text = String(e.data);
    c.raw.push(text);
    const m = JSON.parse(text) as Msg;
    c.msgs.push(m);
    if (m.t === 'start' || m.t === 'update' || m.t === 'sync' || m.t === 'over') {
      if (m.view) c.view = m.view;
      c.rev = m.rev;
    }
  };
  ws.onclose = () => {
    c.closed = true;
  };
  c.wait = async (f, ms = 5000) => {
    const t0 = Date.now();
    for (;;) {
      const m = c.msgs.find(f);
      if (m) return m;
      if (Date.now() - t0 > ms)
        throw new Error(
          'timeout; got ' +
            c.msgs
              .slice(-4)
              .map(x => x.t + ((x as any).code ? `:${(x as any).code}` : ''))
              .join(','),
        );
      await new Promise(r => setTimeout(r, 8));
    }
  };
  await new Promise<void>((res, rej) => {
    ws.onopen = () => res();
    ws.onerror = () => rej(new Error('ws error'));
  });
  if (hello) {
    c.send({ t: 'hello', v: LEGENDS_PROTOCOL, name, hash: contentHash(), ...hello });
    await c.wait(m => m.t === 'welcome' || m.t === 'error');
  }
  return c;
}
const pair = async (port: number, decks: [number, number] = [0, 1]) => {
  const a = await client(port, 'Alpha'),
    b = await client(port, 'Beta');
  a.send({ t: 'create' });
  const room = await a.wait(m => m.t === 'room');
  const code = (room as any).room.code as string;
  b.send({ t: 'join', code });
  await b.wait(m => m.t === 'room');
  a.send({ t: 'deck', cards: deckCards(DECKS[decks[0]]) });
  b.send({ t: 'deck', cards: deckCards(DECKS[decks[1]]) });
  await a.wait(m => m.t === 'room' && (m as any).room.players[0]?.deck && (m as any).room.players[1]?.deck);
  a.send({ t: 'ready', ready: true });
  b.send({ t: 'ready', ready: true });
  await a.wait(m => m.t === 'start');
  await b.wait(m => m.t === 'start');
  return { a, b, code, token: { a: (room as any).token as string } };
};
const body = (a: Action): IntentBody => {
  const { side: _s, ...rest } = a as any;
  return rest as IntentBody;
};
/** plays one client automatically from its own view alone */
function autoplay(c: Cl, deck: string[], tier: 'initiate' | 'adept' = 'adept') {
  let n = 0,
    seed = 1,
    sent = -1,
    asked = '';
  const tag = Math.random().toString(36).slice(2, 8);
  const seat = () => (c.msgs.find(m => m.t === 'start') as any).seat as 0 | 1;
  const pump = () => {
    const v = c.view;
    if (!v || c.closed || v.phase === 'over' || sent === c.rev) return;
    const me = seat();
    const mine = v.phase === 'mulligan' ? !v.players[me].mulliganed : v.priority === me;
    if (!mine) return;
    const act = think({ ...v, you: me } as View, { tier, seed: ++seed, deck }).action;
    sent = c.rev;
    c.send({ t: 'intent', rid: `${tag}-${me}-${++n}`, rev: c.rev, body: body(act) });
    asked = String(n);
  };
  const t = setInterval(() => {
    pump();
  }, 4);
  return () => {
    clearInterval(t);
    return asked;
  };
}
const overOf = (c: Cl) => c.wait(m => m.t === 'over', 120_000);
const publicOf = (v: View) =>
  JSON.stringify({
    round: v.round,
    phase: v.phase,
    outcome: v.outcome,
    core: v.players.map(p => p.core),
    units: v.players.map(p => p.units.map(u => u && [u.card, u.slot, u.damage, u.form])),
    counts: v.players.map(p => [p.handCount, p.deckCount, p.discard.length]),
  });

describe('Legends online: transport and Rush coexistence', () => {
  it('Rush keeps its own route, Legends owns /legends, health is separate', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const h = (await (await fetch(`http://127.0.0.1:${srv.port}/legends/health`)).json()) as any;
      expect(h).toMatchObject({ ok: true, game: 'fracture-legends', protocol: LEGENDS_PROTOCOL, hash: contentHash() });
      expect(JSON.stringify(h)).not.toMatch(/token|seed/);
      const rush = (await (await fetch(`http://127.0.0.1:${srv.port}/health`)).json()) as any;
      expect(rush.ok).toBe(true);
      expect(rush.v).not.toBe(LEGENDS_PROTOCOL + 100);
      const r = new WebSocket(`ws://127.0.0.1:${srv.port}`),
        got: any[] = [];
      r.onmessage = e => got.push(JSON.parse(String(e.data)));
      await new Promise<void>(res => {
        r.onopen = () => res();
      });
      r.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'RushPlayer' }));
      for (let i = 0; i < 100 && !got.length; i++) await new Promise(x => setTimeout(x, 10));
      expect(got[0].t).toBe('welcome');
      r.close();
      const lg = await client(srv.port);
      expect(lg.msgs[0].t).toBe('welcome');
      expect((lg.msgs[0] as any).hash).toBe(contentHash());
      lg.ws.close();
    } finally {
      srv.close();
    }
  });
  it('a table line reaches only the other seat, one at a time, and only the fixed six exist', async () => {
    const s = await startServer({ port: 0 });
    try {
      const { a, b } = await pair(s.port);
      a.send({ t: 'say', k: 1 });
      a.send({ t: 'say', k: 2 });
      await b.wait(m => m.t === 'say');
      b.send({ t: 'say', k: 5 });
      expect((await a.wait(m => m.t === 'say')) as object).toMatchObject({ k: 5 });
      expect(b.msgs.filter(m => m.t === 'say').map(m => (m as any).k)).toEqual([1]);
      expect(parseClient(JSON.stringify({ t: 'say', k: 6 }))).toBeNull();
      expect(parseClient(JSON.stringify({ t: 'say', k: 1, text: 'free words' }))).toBeNull();
      a.ws.close();
      b.ws.close();
    } finally {
      await s.close();
    }
  });
  it('a server started with legends:false refuses the path and reports no Legends health', async () => {
    const srv = await startServer({ port: 0, legends: false });
    try {
      expect((await fetch(`http://127.0.0.1:${srv.port}/legends/health`)).status).toBe(404);
    } finally {
      srv.close();
    }
  });
  it('rejects a bad version and a different card pool before anything else', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const v = await client(srv.port, 'x', { v: 99 });
      expect((v.msgs.find(m => m.t === 'error') as any).code).toBe('version');
      const h = await client(srv.port, 'x', { hash: 'deadbeef' });
      expect((h.msgs.find(m => m.t === 'error') as any).code).toBe('content');
      const early = await client(srv.port, 'x', null);
      early.send({ t: 'create' });
      await early.wait(m => m.t === 'error');
      expect((early.msgs[0] as any).code).toBe('bad_state');
    } finally {
      srv.close();
    }
  });
  it('enforces origins on the upgrade: with no list any real browser origin is allowed like Rush (the literal null origin is refused), an explicit list is exact and replaces the default', async () => {
    const handshake = (port: number, origin?: string) =>
      new Promise<string>(res => {
        const s = connect(port, '127.0.0.1', () =>
          s.write(
            `GET /legends HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n${origin ? `Origin: ${origin}\r\n` : ''}\r\n`,
          ),
        );
        let buf = '';
        s.on('data', d => {
          buf += d;
          s.destroy();
          res(buf.split('\r\n')[0]);
        });
        s.on('close', () => res(buf.split('\r\n')[0] || 'closed'));
      });
    const def = await startServer({ port: 0 }),
      cfg = await startServer({ port: 0, origins: ['https://play.example.org'] });
    try {
      expect(await handshake(def.port, 'https://evil.example')).toContain('101');
      expect(await handshake(cfg.port, 'https://evil.example')).toContain('400');
      expect(await handshake(def.port, 'http://localhost:5173')).toContain('101');
      expect(await handshake(def.port, 'app://kyntraze')).toContain('101');
      expect(await handshake(def.port)).toContain('101');
      expect(await handshake(def.port, 'null')).toContain('400');
      expect(await handshake(cfg.port, 'http://localhost:5173')).toContain('400');
      expect(await handshake(cfg.port, 'https://play.example.org')).toContain('101');
      expect(await handshake(cfg.port, 'app://kyntraze')).toContain('101');
    } finally {
      def.close();
      cfg.close();
    }
  });
  it('closes oversized, malformed and flooding connections', async () => {
    const srv = await startServer({ port: 0, legends: { burst: 10, perSec: 1 } });
    try {
      const big = await client(srv.port);
      big.ws.send('x'.repeat(20_000));
      await big.wait(() => big.closed, 3000).catch(() => undefined);
      for (let i = 0; i < 40 && !big.closed; i++) await new Promise(r => setTimeout(r, 25));
      expect(big.closed).toBe(true);
      const junk = await client(srv.port);
      for (let i = 0; i < 20; i++) junk.ws.send('{"t":"nope"}');
      await junk.wait(m => m.t === 'error');
      expect((junk.msgs.find(m => m.t === 'error') as any).code).toBe('bad_message');
      const flood = await client(srv.port);
      for (let i = 0; i < 60; i++) flood.send({ t: 'ping', n: i });
      for (let i = 0; i < 60 && !flood.closed; i++) await new Promise(r => setTimeout(r, 25));
      expect(flood.closed).toBe(true);
    } finally {
      srv.close();
    }
  });
  it('locks out join-code guessing per address, and caps connections per address', async () => {
    const srv = await startServer({ port: 0, legends: { guessFails: 3, maxPerIp: 4 } });
    try {
      const c = await client(srv.port);
      for (let i = 0; i < 3; i++) c.send({ t: 'join', code: `ZZZZZ${'IO0'[i]}` }); // invalid shape: bad_message, not counted
      await c.wait(m => m.t === 'error');
      expect(c.msgs.filter(m => m.t === 'error').every(m => (m as any).code === 'bad_message')).toBe(true);
      for (let i = 0; i < 3; i++) c.send({ t: 'join', code: 'ABCDEF' });
      await c.wait(m => m.t === 'error' && (m as any).code === 'no_room');
      c.send({ t: 'join', code: 'ABCDEF' });
      await c.wait(m => m.t === 'error' && (m as any).code === 'locked');
      const extra = await Promise.all([client(srv.port), client(srv.port), client(srv.port), client(srv.port)]);
      expect(extra.filter(x => x.closed || x.msgs.some(m => m.t === 'error' && (m as any).code === 'server_full')).length).toBeGreaterThan(
        0,
      );
    } finally {
      srv.close();
    }
  });
});

describe('Legends online: schema', () => {
  it('accepts exactly the known shapes and nothing else', () => {
    const ok = (m: object) => parseClient(JSON.stringify(m)),
      h = contentHash();
    expect(ok({ t: 'hello', v: 1, name: 'A', hash: h })).not.toBeNull();
    expect(ok({ t: 'intent', rid: 'r1', rev: 3, body: { type: 'pass' } })).not.toBeNull();
    expect(ok({ t: 'intent', rid: 'r1', rev: 3, body: { type: 'play', card: 4, slot: 2, targets: ['u:3', 's:1'] } })).not.toBeNull();
    for (const bad of [
      { t: 'intent', rid: 'r1', rev: 3, body: { type: 'pass', side: 1 } },
      { t: 'intent', rid: 'r1', rev: 3, body: { type: 'play', card: 4, damage: 99 } },
      { t: 'intent', rid: 'r1', rev: -1, body: { type: 'pass' } },
      { t: 'intent', rid: 'bad id!', rev: 1, body: { type: 'pass' } },
      { t: 'intent', rid: 'r', rev: 1, body: { type: 'play', card: 1.5 } },
      { t: 'intent', rid: 'r', rev: 1, body: { type: 'play', card: 1, targets: ['x:1'] } },
      { t: 'intent', rid: 'r', rev: 1, body: { type: 'attack', attackers: [1, 2, 3, 4, 5, 6] } },
      { t: 'intent', rid: 'r', rev: 1, body: { type: 'block', blocks: [[1]] } },
      { t: 'intent', rid: 'r', rev: 1, body: { type: 'mulligan', cards: new Array(20).fill(1) } },
      { t: 'intent', rid: 'r', rev: 1, body: { type: 'concede', winner: 0 } },
      { t: 'intent', rid: 'r', rev: 1, body: { type: 'result', winner: 0 } },
      { t: 'hello', v: 1, name: 'A', hash: h, admin: true },
      { t: 'hello', v: 1, name: 'A', hash: 'zz' },
      { t: 'hello', v: 1, name: 'A', hash: h, token: 'short' },
      { t: 'join', code: 'abc' },
      { t: 'join', code: 'ABCDEI' },
      { t: 'deck', cards: ['Bad Id'] },
      { t: 'deck', cards: new Array(41).fill('n_walker') },
      { t: 'ready', ready: 'yes' },
      { t: 'reward', shards: 5 },
      { t: 'setClock', ms: 1 },
      { t: '__proto__' },
      [],
      'x',
      null,
    ])
      expect(ok(bad as object), JSON.stringify(bad)).toBeNull();
    expect(parseClient('{"t":"intent","rid":"r","rev":1,"body":{"type":"pass"},"__proto__":{"x":1}}')).toBeNull();
    expect(parseClient('x'.repeat(9000))).toBeNull();
    expect(parseClient(`{"t":"hello","v":1,"name":"${'é'.repeat(5000)}","hash":"00000000"}`)).toBeNull();
    expect((ok({ t: 'hello', v: 1, name: '  ‮Evil\u0000Name  ', hash: h }) as any).name).toBe('EvilName');
  });
});

describe('Legends online: lobby and decks', () => {
  it('validates decks on the server: size, copies, allegiance, champions, unknown and adventure cards', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const a = await client(srv.port);
      a.send({ t: 'create' });
      await a.wait(m => m.t === 'room');
      const std = deckCards(DECKS[0]),
        cases: [string, string[]][] = [
          ['short', std.slice(0, 29)],
          ['copies', [...std.slice(0, 27), 'kai_lancer', 'kai_lancer', 'kai_lancer']],
          ['unknown', [...std.slice(0, 29), 'not_a_card']],
          ['adventure', [...std.slice(0, 29), 'rule_ember']],
          ['three heroes', [...deckCards(DECKS[0]).slice(0, 10), ...deckCards(DECKS[1]).slice(0, 10), ...deckCards(DECKS[2]).slice(0, 10)]],
          [
            'no champion',
            std
              .filter(id => CARD[id].kind !== 'champion')
              .concat(['n_walker', 'n_aegis'])
              .slice(0, 30),
          ],
        ];
      for (const [name, cards] of cases) {
        const before = a.msgs.length;
        a.send({ t: 'deck', cards });
        await a
          .wait(() => a.msgs.length > before && a.msgs.slice(before).some(m => m.t === 'error' && (m as any).code === 'deck'), 3000)
          .catch(e => {
            throw new Error(`${name}: ${e.message}`);
          });
      }
      a.send({ t: 'ready', ready: true });
      await a.wait(m => m.t === 'error' && (m as any).code === 'deck' && /Pick a deck/.test((m as any).msg));
      a.send({ t: 'deck', cards: deckCards(MIXED[0]) });
      await a.wait(m => m.t === 'room' && (m as any).room.players[0].deck);
      expect((a.last('room') as any).room.players[0].heroes.sort()).toEqual(['kai', 'ren']);
    } finally {
      srv.close();
    }
  });
  it('seats two players, refuses a third, hides nothing it should not and cleans the table up when everyone leaves', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const a = await client(srv.port),
        b = await client(srv.port),
        c = await client(srv.port);
      a.send({ t: 'create' });
      const code = ((await a.wait(m => m.t === 'room')) as any).room.code;
      b.send({ t: 'join', code });
      await b.wait(m => m.t === 'room');
      c.send({ t: 'join', code });
      await c.wait(m => m.t === 'error');
      expect((c.msgs.find(m => m.t === 'error') as any).code).toBe('room_full');
      expect(srv.legends!.rooms.size).toBe(1);
      a.send({ t: 'leave' });
      await b.wait(m => m.t === 'room' && (m as any).room.players[0] === null);
      b.send({ t: 'leave' });
      for (let i = 0; i < 50 && srv.legends!.rooms.size; i++) await new Promise(r => setTimeout(r, 10));
      expect(srv.legends!.rooms.size).toBe(0);
      const idle = await startServer({ port: 0, legends: { lobbyIdleMs: 60, tickMs: 20 } });
      try {
        const d = await client(idle.port);
        d.send({ t: 'create' });
        await d.wait(m => m.t === 'room');
        expect(idle.legends!.rooms.size).toBe(1);
        for (let i = 0; i < 60 && idle.legends!.rooms.size; i++) await new Promise(r => setTimeout(r, 20));
        expect(idle.legends!.rooms.size).toBe(0);
      } finally {
        idle.close();
      }
      const full = await startServer({ port: 0, legends: { maxRooms: 1 } });
      try {
        const e = await client(full.port),
          f = await client(full.port);
        e.send({ t: 'create' });
        await e.wait(m => m.t === 'room');
        f.send({ t: 'create' });
        await f.wait(m => m.t === 'error');
        expect((f.msgs.find(m => m.t === 'error') as any).code).toBe('server_full');
      } finally {
        full.close();
      }
    } finally {
      srv.close();
    }
  });
});

describe('Legends online: a real duel between two sockets', () => {
  it('plays lobby to result with matching public state, no duplicate events and nothing private on the wire', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const { a, b } = await pair(srv.port),
        stopA = autoplay(a, deckCards(DECKS[0])),
        stopB = autoplay(b, deckCards(DECKS[1]));
      const [oa, ob] = await Promise.all([overOf(a), overOf(b)]);
      stopA();
      stopB();
      expect((oa as any).end).toEqual((ob as any).end);
      expect(publicOf((oa as any).view)).toBe(publicOf((ob as any).view));
      expect((oa as any).view.revision).toBe((ob as any).view.revision);
      for (const [c, other, otherDeck] of [
        [a, b, DECKS[1]],
        [b, a, DECKS[0]],
      ] as const) {
        const seq = c.msgs
          .filter(m => m.t === 'start' || m.t === 'update')
          .flatMap(m => (m as any).events as { seq: number }[])
          .map(e => e.seq);
        expect(new Set(seq).size, 'duplicate event sequence numbers').toBe(seq.length);
        expect([...seq].sort((x, y) => x - y)).toEqual(seq);
        const game = [...srv.legends!.rooms.values()][0].game!,
          seat = (c.msgs.find(m => m.t === 'start') as any).seat as 0 | 1,
          foe = (1 - seat) as 0 | 1,
          seed = String(game.record.seed);
        for (const raw of c.raw) {
          const m = JSON.parse(raw);
          expect(raw).not.toContain('"rng"');
          expect(raw).not.toContain('"seed"');
          expect(raw).not.toContain('"pick"');
          expect(raw).not.toContain('"deck":[');
          expect(raw).not.toMatch(/"debug"|"stack_trace"|"record"/);
          if (m.view) {
            expect(m.view.players[foe].hand, 'foe hand must be hidden').toEqual([]);
            expect(m.view.you).toBe(seat);
          }
          for (const e of m.events ?? []) {
            if ((e.type === 'draw' || e.type === 'burn') && e.side === foe) expect(e.inst, 'foe draw identity').toBeUndefined();
            expect(JSON.stringify(e)).not.toContain('"hand":[{');
          }
        }
        expect(c.raw.join('')).not.toContain(`"seed":${seed}`);
        void other;
        void otherDeck;
        const names = new Set(c.raw.map(r => (JSON.parse(r) as Msg).t));
        expect(names.has('over')).toBe(true);
      }
      expect(srv.legends!.rooms.size).toBe(1);
      a.send({ t: 'leave' });
      b.send({ t: 'leave' });
    } finally {
      srv.close();
    }
  }, 120_000);
  it('refuses wrong-seat, stale, duplicate, forged and out-of-phase intents without changing the table', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const { a, b } = await pair(srv.port),
        room = [...srv.legends!.rooms.values()][0],
        game = room.game!;
      const snapshot = () => JSON.stringify({ s: game.state, rng: game.state.rng });
      const seatA = (a.msgs.find(m => m.t === 'start') as any).seat as 0 | 1,
        mine = seatA === 0 ? a : b,
        theirs = seatA === 0 ? b : a;
      // both seats choose keep: the opening phase ends
      const before = snapshot();
      theirs.send({ t: 'intent', rid: 'x1', rev: 99, body: { type: 'mulligan', cards: [] } });
      await theirs.wait(m => m.t === 'reject' && (m as any).rid === 'x1');
      expect((theirs.msgs.find(m => (m as any).rid === 'x1') as any).code).toBe('stale');
      expect(snapshot()).toBe(before);
      mine.send({ t: 'intent', rid: 'bad', rev: mine.rev, body: { type: 'mulligan', cards: [123456] } });
      await mine.wait(m => m.t === 'reject' && (m as any).rid === 'bad');
      expect((mine.msgs.find(m => (m as any).rid === 'bad') as any).code).toBe('illegal');
      expect(snapshot()).toBe(before);
      mine.send({ t: 'intent', rid: 'k1', rev: mine.rev, body: { type: 'mulligan', cards: [] } });
      await mine.wait(m => m.t === 'update' && (m as any).rid === 'k1');
      const afterOne = snapshot();
      mine.send({ t: 'intent', rid: 'k1', rev: mine.rev, body: { type: 'mulligan', cards: [] } });
      await new Promise(r => setTimeout(r, 120));
      expect(snapshot(), 'a replayed request id must not apply twice').toBe(afterOne);
      mine.send({ t: 'intent', rid: 'k2', rev: game.revision, body: { type: 'mulligan', cards: [] } });
      await mine.wait(m => m.t === 'reject' && (m as any).rid === 'k2');
      expect((mine.msgs.find(m => (m as any).rid === 'k2') as any).msg).toMatch(/Already chosen/);
      expect(snapshot()).toBe(afterOne);
      theirs.send({ t: 'intent', rid: 'k3', rev: theirs.rev, body: { type: 'mulligan', cards: [] } });
      await theirs.wait(m => m.t === 'update' && (m as any).rid === 'k3');
      expect(game.state.phase).toBe('main');
      const first = game.state.priority,
        other = first === 0 ? 1 : 0,
        seatOf = (s: 0 | 1) => (s === seatA ? mine : theirs);
      const wrong = seatOf(other as 0 | 1);
      const frozen = snapshot();
      wrong.send({ t: 'intent', rid: 'w1', rev: game.revision, body: { type: 'pass' } });
      await wrong.wait(m => m.t === 'reject' && (m as any).rid === 'w1');
      expect((wrong.msgs.find(m => (m as any).rid === 'w1') as any).msg).toMatch(/not your turn/i);
      expect(snapshot()).toBe(frozen);
      wrong.send({ t: 'intent', rid: 'w2', rev: game.revision, body: { type: 'block', blocks: [] } });
      await wrong.wait(m => m.t === 'reject' && (m as any).rid === 'w2');
      expect(snapshot()).toBe(frozen);
      const handOfOther = game.state.players[other].hand[0].iid,
        actor = seatOf(first as 0 | 1);
      actor.send({ t: 'intent', rid: 'p1', rev: game.revision, body: { type: 'play', card: handOfOther, slot: 0 } });
      await actor.wait(m => m.t === 'reject' && (m as any).rid === 'p1');
      expect((actor.msgs.find(m => (m as any).rid === 'p1') as any).msg).toMatch(/not in your hand/i);
      expect(snapshot()).toBe(frozen);
      // frames that parse as nothing never reach the engine
      actor.ws.send(JSON.stringify({ t: 'intent', rid: 'f1', rev: game.revision, body: { type: 'pass', side: other } }));
      actor.ws.send(JSON.stringify({ t: 'intent', rid: 'f2', rev: game.revision, body: { type: 'play', card: 1, damage: 99, core: 0 } }));
      actor.ws.send(JSON.stringify({ t: 'result', winner: first }));
      await new Promise(r => setTimeout(r, 120));
      expect(snapshot()).toBe(frozen);
      expect(actor.msgs.filter(m => m.t === 'error' && (m as any).code === 'bad_message').length).toBe(3);
      // a tampered or foreign token binds nothing
      const spoof = await client(srv.port, 'Spoof', { token: 'a'.repeat(48) });
      expect(spoof.msgs[0].t).toBe('welcome');
      spoof.send({ t: 'intent', rid: 's1', rev: game.revision, body: { type: 'pass' } });
      await spoof.wait(m => m.t === 'error');
      expect((spoof.msgs.find(m => m.t === 'error') as any).code).toBe('bad_state');
      expect(snapshot()).toBe(frozen);
    } finally {
      srv.close();
    }
  }, 30_000);
  it('reconnects mid-duel with the opaque token: the player gets the true private view and the duel finishes', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const { a, b, token } = await pair(srv.port),
        decks = [deckCards(DECKS[0]), deckCards(DECKS[1])],
        stops = [autoplay(a, decks[0]), autoplay(b, decks[1])];
      const room = [...srv.legends!.rooms.values()][0],
        game = room.game!;
      for (let i = 0; i < 3000 && !(game.state.phase === 'block' || game.state.stack.length > 0) && game.state.phase !== 'over'; i++)
        await new Promise(r => setTimeout(r, 4));
      const phaseAtDrop = game.state.phase;
      stops[0]();
      const seat = (a.msgs.find(m => m.t === 'start') as any).seat as 0 | 1;
      a.ws.close();
      for (let i = 0; i < 100 && room.seats[seat]?.conn; i++) await new Promise(r => setTimeout(r, 10));
      expect(room.seats[seat]?.conn ?? null).toBeNull();
      const a2 = await client(srv.port, 'Alpha', { token: token.a });
      const sync = await a2.wait(m => m.t === 'sync');
      expect((sync as any).seat).toBe(seat);
      expect(JSON.stringify((sync as any).view.players[seat].hand)).toBe(JSON.stringify(game.state.players[seat].hand));
      expect((sync as any).view.players[1 - seat].hand).toEqual([]);
      expect(['block', 'main', 'window', 'over']).toContain(phaseAtDrop);
      a2.msgs.find(m => m.t === 'welcome') as any;
      a2.msgs.unshift({ t: 'start', seat } as any);
      const stop2 = autoplay(a2, decks[0]);
      const [oa, ob] = await Promise.all([overOf(a2), overOf(b)]);
      stop2();
      stops[1]();
      expect((oa as any).end).toEqual((ob as any).end);
      expect(publicOf((oa as any).view)).toBe(publicOf((ob as any).view));
    } finally {
      srv.close();
    }
  }, 120_000);
  it('rematch: both ready again (optionally with a new deck) starts a fresh duel with a new seed', async () => {
    const srv = await startServer({ port: 0, legends: { burst: 2000, perSec: 2000 } });
    try {
      const { a, b } = await pair(srv.port),
        stops = [autoplay(a, deckCards(DECKS[0]), 'initiate'), autoplay(b, deckCards(DECKS[1]), 'initiate')];
      await Promise.all([overOf(a), overOf(b)]);
      stops.forEach(s => s());
      const room = [...srv.legends!.rooms.values()][0];
      for (let i = 0; i < 50 && room.state !== 'over'; i++) await new Promise(r => setTimeout(r, 10));
      expect(room.state).toBe('over');
      const firstSeed = room.game!.record.seed,
        starts = a.msgs.filter(m => m.t === 'start').length;
      b.send({ t: 'deck', cards: deckCards(MIXED[3]) });
      await b.wait(
        m => m.t === 'room' && (m as any).room.state === 'over' && (m as any).room.players.some((p: any) => p?.heroes.length === 2),
      );
      a.send({ t: 'ready', ready: true });
      b.send({ t: 'ready', ready: true });
      for (let i = 0; i < 200 && a.msgs.filter(m => m.t === 'start').length === starts; i++) await new Promise(r => setTimeout(r, 10));
      expect(a.msgs.filter(m => m.t === 'start').length).toBe(starts + 1);
      expect(room.state).toBe('playing');
      expect(room.game!.record.seed).not.toBe(firstSeed);
    } finally {
      srv.close();
    }
  }, 120_000);
  it('leaving a running duel forfeits it for the leaver and tells the opponent', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const { a, b } = await pair(srv.port);
      a.send({ t: 'leave' });
      const over = await b.wait(m => m.t === 'over');
      const seatB = (b.msgs.find(m => m.t === 'start') as any).seat;
      expect((over as any).end).toMatchObject({ winner: seatB, reason: 'left' });
    } finally {
      srv.close();
    }
  });
});
