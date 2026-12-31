import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer } from '../../server/index';
import {
  BEASTS_PATH,
  BEASTS_PROTOCOL,
  contentHash,
  defaultMoves,
  teamProblem,
  viewEvents,
  viewState,
  type ServerMsg,
  fightersFor,
} from '../../beasts/net/protocol';
import { newBattle, defaultRules, type BattleState } from '../../beasts/core/battle';

let srv: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  srv = await startServer({
    port: 0,
    legends: false,
    convergence: false,
    beasts: { clock: { turn: 600, replace: 600, grace: 400 }, tickMs: 50 },
  });
});
afterAll(() => {
  srv.close();
});

class Bot {
  ws: WebSocket;
  log: ServerMsg[] = [];
  private waiters: { f: (m: ServerMsg) => boolean; r: (m: ServerMsg) => void }[] = [];
  constructor(readonly name: string) {
    this.ws = new WebSocket(`ws://127.0.0.1:${srv.port}${BEASTS_PATH}`);
    this.ws.onmessage = e => {
      const m = JSON.parse(String(e.data)) as ServerMsg;
      if (process.env.DBG) console.log(this.name, JSON.stringify(m).slice(0, 160));
      this.log.push(m);
      this.waiters = this.waiters.filter(w => {
        if (w.f(m)) {
          w.r(m);
          return false;
        }
        return true;
      });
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
  wait<T extends ServerMsg['t']>(t: T, ms = 4000): Promise<Extract<ServerMsg, { t: T }>> {
    const old = this.log.find(m => m.t === t);
    void old;
    return new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error(`timeout waiting for ${t}; got ${this.log.map(x => x.t).join(',')}`)), ms);
      this.waiters.push({
        f: m => m.t === t,
        r: m => {
          clearTimeout(timer);
          res(m as never);
        },
      });
    });
  }
  async hello() {
    await this.open();
    this.send({ t: 'hello', v: BEASTS_PROTOCOL, name: this.name, hash: contentHash() });
    await this.wait('welcome');
  }
}
const TEAM_A = ['cinderling', 'dewfin'].map(species => ({ species, moves: defaultMoves(species) })),
  TEAM_B = ['mossprig', 'zephyrlet'].map(species => ({ species, moves: defaultMoves(species) }));
async function table() {
  const a = new Bot('Ana'),
    b = new Bot('Bo');
  await a.hello();
  await b.hello();
  const ra = a.wait('room');
  a.send({ t: 'create' });
  const room = (await ra).room;
  const rb = b.wait('room');
  b.send({ t: 'join', code: room.code });
  await rb;
  a.send({ t: 'team', team: TEAM_A });
  b.send({ t: 'team', team: TEAM_B });
  await new Promise(r => setTimeout(r, 100));
  const sa = a.wait('start'),
    sb = b.wait('start');
  a.send({ t: 'ready', ready: true });
  b.send({ t: 'ready', ready: true });
  return { a, b, room, start: [await sa, await sb] as const };
}

describe('friend duel server', () => {
  it('answers health with the protocol and hash', async () => {
    const r = await fetch(`http://127.0.0.1:${srv.port}${BEASTS_PATH}/health`);
    const j = (await r.json()) as { ok: boolean; protocol: number; hash: string };
    expect(j.ok).toBe(true);
    expect(j.protocol).toBe(BEASTS_PROTOCOL);
    expect(j.hash).toBe(contentHash());
  });
  it('rejects a wrong protocol version and a wrong content hash', async () => {
    for (const bad of [
      { v: 99, hash: contentHash() },
      { v: BEASTS_PROTOCOL, hash: 'deadbeef' },
    ]) {
      const x = new Bot('X');
      await x.open();
      const e = x.wait('error');
      x.send({ t: 'hello', name: 'X', ...bad });
      expect((await e).code).toMatch(/version|content/);
    }
  });
  it('starts a duel with each seat seeing itself as side 0, and runs a turn', async () => {
    const { a, b, start } = await table();
    const [sa, sb] = start;
    expect(sa.state.sides[0].fighters[0].species).toBe('cinderling');
    expect(sb.state.sides[0].fighters[0].species).toBe('mossprig');
    expect(sa.names).toEqual(['Ana', 'Bo']);
    expect(sb.names).toEqual(['Bo', 'Ana']);
    expect(sa.state.sides[0].fighters.every(f => f.level === 25)).toBe(true);
    const ua = a.wait('update'),
      ub = b.wait('update');
    a.send({ t: 'cmd', turn: 1, cmd: [{ t: 'move', slot: 0, at: 0 }, { t: 'brace' }] });
    await new Promise(r => setTimeout(r, 120));
    expect(a.log.filter(m => m.t === 'update')).toHaveLength(0);
    b.send({ t: 'cmd', turn: 1, cmd: [{ t: 'brace' }, { t: 'cover' }] });
    const [x, y] = [await ua, await ub];
    expect(x.state.turn).toBe(2);
    expect(y.state.turn).toBe(2);
    expect(x.events.length).toBeGreaterThan(0);
    const hitOnB = x.events.find(e => e.k === 'hit' && e.side === 1),
      hitOnBFromB = y.events.find(e => e.k === 'hit' && e.side === 0);
    void hitOnB;
    void hitOnBFromB;
    // the same event is mirrored for the other seat
    const ex = x.events.filter(e => e.k === 'use').map(e => (e as { side: number }).side),
      ey = y.events.filter(e => e.k === 'use').map(e => (e as { side: number }).side);
    expect(ex.map(s => 1 - s)).toEqual(ey);
    a.ws.close();
    b.ws.close();
  });
  it('rejects illegal and stale commands', async () => {
    const { a, b } = await table();
    const e = a.wait('error');
    a.send({ t: 'cmd', turn: 1, cmd: [{ t: 'switch', to: 0 }, { t: 'brace' }] });
    expect((await e).code).toBe('reject');
    const e2 = a.wait('error');
    a.send({ t: 'cmd', turn: 5, cmd: [{ t: 'brace' }, { t: 'cover' }] });
    expect((await e2).code).toBe('reject');
    a.ws.close();
    b.ws.close();
  });
  it('auto-plays a missing command when the clock runs out', async () => {
    const { a, b } = await table();
    const ub = b.wait('update', 3000);
    a.send({ t: 'cmd', turn: 1, cmd: [{ t: 'brace' }, { t: 'cover' }] });
    const u = await ub;
    expect(u.state.turn).toBe(2);
    a.ws.close();
    b.ws.close();
  });
  it('forfeits to the other seat when a player leaves mid-duel', async () => {
    const { a, b } = await table();
    const ub = b.wait('update');
    a.send({ t: 'leave' });
    const u = await ub;
    expect(u.state.phase).toBe('over');
    expect(u.state.result?.winner).toBe(0);
    a.ws.close();
    b.ws.close();
  });
  it('lets a dropped player reconnect with the token and gives a sync', async () => {
    const a = new Bot('Ana'),
      b = new Bot('Bo');
    await a.hello();
    await b.hello();
    const ra = a.wait('room');
    a.send({ t: 'create' });
    const ma = await ra;
    const token = ma.token!;
    const rb = b.wait('room');
    b.send({ t: 'join', code: ma.room.code });
    await rb;
    a.send({ t: 'team', team: TEAM_A });
    b.send({ t: 'team', team: TEAM_B });
    await new Promise(r => setTimeout(r, 100));
    const sa = a.wait('start');
    a.send({ t: 'ready', ready: true });
    b.send({ t: 'ready', ready: true });
    await sa;
    a.ws.close();
    await new Promise(r => setTimeout(r, 80));
    const a2 = new Bot('Ana');
    await a2.open();
    const sy = a2.wait('sync');
    a2.send({ t: 'hello', v: BEASTS_PROTOCOL, name: 'Ana', hash: contentHash(), token });
    expect((await sy).state.sides[0].fighters[0].species).toBe('cinderling');
    a2.ws.close();
    b.ws.close();
  });
  it('rejects illegal teams', () => {
    expect(teamProblem([])).toMatch(/Bring/);
    expect(teamProblem([{ species: 'nope', moves: ['x'] }])).toMatch(/Unknown/);
    expect(teamProblem([{ species: 'cinderling', moves: ['crown_of_briars'] }])).toMatch(/illegal/);
    expect(teamProblem([{ species: 'moss_golem', moves: ['rush_strike'] }])).toMatch(/Unknown/);
    expect(teamProblem(TEAM_A)).toBeNull();
  });
  it('mirrors state and events symmetrically', () => {
    const s: BattleState = newBattle(
      { name: 'A', fighters: fightersFor(TEAM_A, 'a'), items: {}, kind: 'duel', skill: 0 },
      { name: 'B', fighters: fightersFor(TEAM_B, 'b'), items: {}, kind: 'duel', skill: 0 },
      defaultRules(),
      5,
    );
    expect(viewState(viewState(s, 1), 1)).toEqual(s);
    expect(viewState(s, 1).sides[0].name).toBe('B');
    expect(viewEvents(viewEvents([{ id: 1, k: 'brace', side: 0, i: 0 }], 1), 1)).toEqual([{ id: 1, k: 'brace', side: 0, i: 0 }]);
  });
});
