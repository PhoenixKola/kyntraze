// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { startServer } from '../server';
import { PROTOCOL_VERSION, parseClient } from '../net/protocol';
import type { Room } from '../server/room';
import { damageEnemy } from '../sim/CombatSystem';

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
  const wait = async (f: (m: Msg) => boolean, ms = 5000) => {
    const t0 = Date.now();
    for (;;) {
      const m = [...msgs].reverse().find(f);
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
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
async function odyRoom(port: number) {
  const a = await client(port),
    b = await client(port);
  a.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Alpha' });
  await a.wait(m => m.t === 'welcome');
  b.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Beta' });
  await b.wait(m => m.t === 'welcome');
  a.send({ t: 'create', hero: 'kai', mode: 'odyssey', arena: 'gloam' });
  const r = await a.wait(m => m.t === 'room');
  expect(r.mode).toBe('odyssey');
  b.send({ t: 'join', code: r.code, hero: 'ren' });
  await b.wait(m => m.t === 'room' && (m.players as unknown[]).length === 2);
  a.send({ t: 'ready', ready: true });
  b.send({ t: 'ready', ready: true });
  await a.wait(m => m.t === 'room' && m.state === 'running');
  const wt = await a.wait(m => m.t === 'welcome' && !!m.token);
  return { a, b, code: r.code as string, token: wt.token as string };
}
/** completes the current stage on the SERVER's own simulation (the way a pair of players would), up to the exit prompt */
function clearOnServer(room: Room) {
  const sim = room.sim!,
    s = sim.state,
    od = s.odyssey!;
  for (let i = 0; i < 60 * 240 && (od.stage as string) !== 'exit_prompt'; i++) {
    for (const f of [0, 1]) {
      s.party!.slots[f].bag.player.hp = 1e6;
      s.party!.slots[f].bag.player.maxHp = 1e6;
      s.party!.slots[f].bag.player.invulnerable = 5;
    }
    s.spawnTimer = Math.max(s.spawnTimer, 5);
    const o = od.obj;
    if (s.phase === 'upgrade') {
      if (s.upgradeOffers[0]) sim.chooseUpgrade(s.upgradeOffers[0]);
      else if (s.b22.relicOffer) sim.chooseRelic(s.b22.relicOffer[0]);
      else if (s.b22.branchOffer) sim.chooseBranch(s.b22.branchOffer.a);
      else s.phase = 'running';
      continue;
    }
    let t: { x: number; y: number } | null = null;
    if (od.stage === 'exit_open' && od.exit) t = od.exit;
    else if (o.phase === 'explore') {
      if (o.family === 'relay') t = o.anchors[o.active];
      else if (o.family === 'seal') t = o.anchors[o.order[o.next]];
      else if (o.family === 'escort') t = o.beacon;
      else for (const e of s.enemies) if (o.ids.includes(e.id)) damageEnemy(s, e, 1e9);
    } else if (o.phase === 'gate') t = o.gate;
    else if (o.phase === 'guardian') {
      const b = s.enemies.find(e => e.id === o.guardianId);
      if (b) {
        b.hp = Math.min(b.hp, 1);
        if (b.ai) {
          b.ai.invuln = false;
          b.ai.exposed = true;
        }
        b.mode = 'move';
        for (const p of s.enemies) if (p.part) p.hp = 0;
        b.ex = { ...(b.ex ?? {}), shield: 0, open: 99 };
        damageEnemy(s, b, 1e6, { area: true });
      }
    }
    if (t)
      for (const f of [0, 1]) {
        const q = s.party!.slots[f].bag.player;
        q.x = t.x + f * 30;
        q.y = t.y;
      }
    sim.step(
      1 / 60,
      { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false },
      { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false },
    );
  }
}
describe('B55 online: Odyssey rooms (real sockets, two real clients)', () => {
  it('protocol v5 (Odyssey commands from v3) parses only well-formed Odyssey commands', () => {
    expect(PROTOCOL_VERSION).toBe(7);
    expect(parseClient(JSON.stringify({ t: 'ody', c: { a: 'depart' } }))).toEqual({ t: 'ody', c: { a: 'depart' } });
    expect(parseClient(JSON.stringify({ t: 'ody', c: { a: 'pick', epoch: 2, id: 'heal' } }))).toBeTruthy();
    expect(parseClient(JSON.stringify({ t: 'ody', c: { a: 'vote', epoch: 2, id: 'seam:relay_pulses' } }))).toBeTruthy();
    for (const bad of [
      { a: 'pick', epoch: -1, id: 'heal' },
      { a: 'pick', epoch: 2 },
      { a: 'vote', epoch: 2, id: 'X; DROP' },
      { a: 'cheat' },
      { a: 'ready' },
      { a: 'pick', epoch: 99999, id: 'heal' },
      null,
      'x',
    ])
      expect(parseClient(JSON.stringify({ t: 'ody', c: bad }))).toBeNull();
    expect(parseClient(JSON.stringify({ t: 'create', hero: 'kai', mode: 'odyssey', arena: 'gloam' }))).toBeTruthy();
    expect(parseClient(JSON.stringify({ t: 'create', hero: 'kai', mode: 'legends', arena: 'gloam' }))).toBeNull();
  });
  it('both players share one journey: the snapshot carries it, the sanctuary and vote follow the rules, the swap needs both ready', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const { a, b, code } = await odyRoom(srv.port);
      const room = srv.rooms.get(code)!;
      await sleep(200);
      const sa = a.msgs.filter(m => m.t === 'snap').pop()!.s as {
        ody: { ix: number; stage: string; node: { arena: string } };
        plan: { mode: string; ranked?: boolean };
      };
      expect(sa.plan.mode).toBe('odyssey');
      expect(sa.ody.ix).toBe(0);
      expect(sa.ody.stage).toBe('combat');
      clearOnServer(room);
      const od = room.sim!.state.odyssey!;
      expect(od.stage).toBe('exit_prompt');
      expect(room.sim!.state.phase).toBe('odyssey');
      a.send({ t: 'ody', c: { a: 'depart' } });
      await sleep(120);
      expect(od.stage).toBe('sanctuary');
      b.send({ t: 'ody', c: { a: 'pick', epoch: od.ix + 5, id: od.decision!.offers[1][0] } });
      await sleep(60);
      expect(od.decision!.picks[1]).toBeNull(); // stale epoch
      a.send({ t: 'ody', c: { a: 'pick', epoch: od.ix, id: od.decision!.offers[1][0] } });
      await sleep(60);
      expect(od.decision!.picks[1]).toBeNull(); // slot comes from the connection: A cannot take B's gift
      a.send({ t: 'ody', c: { a: 'pick', epoch: od.ix, id: od.decision!.offers[0][0] } });
      b.send({ t: 'ody', c: { a: 'pick', epoch: od.ix, id: od.decision!.offers[1][0] } });
      await sleep(120);
      expect(od.stage).toBe('route_select');
      const opts = od.decision!.offers[0];
      od.decision!.limit = 1.2; // shorten the visible timer for the test only
      a.send({ t: 'ody', c: { a: 'vote', epoch: od.ix, id: opts[0] } });
      b.send({ t: 'ody', c: { a: 'vote', epoch: od.ix, id: opts[1] } });
      await b.wait(m => m.t === 'snap' && (m.s as { ody?: { stage: string } }).ody?.stage === 'transferring', 6000);
      expect(od.node.realm).toBe(opts[0]); // the host's vote won after the timer
      const ix = od.ix;
      a.send({ t: 'ody', c: { a: 'ready', epoch: ix } });
      await sleep(150);
      expect(od.stage).toBe('transferring'); // one client ready is not enough
      b.send({ t: 'ody', c: { a: 'ready', epoch: ix } });
      await sleep(150);
      expect(od.stage).toBe('combat');
      expect(room.sim!.state.phase).toBe('running');
      expect(room.sim!.state.arenaId).toBe(od.node.arena);
      a.ws.close();
      b.ws.close();
    } finally {
      srv.close();
    }
  }, 60000);
  it('a disconnected player cannot hold the vote or the swap hostage, and reconnecting resumes the same stage', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const { a, b, code, token } = await odyRoom(srv.port);
      const room = srv.rooms.get(code)!;
      await sleep(150);
      clearOnServer(room);
      const od = room.sim!.state.odyssey!;
      a.send({ t: 'ody', c: { a: 'depart' } });
      await sleep(100);
      a.send({ t: 'ody', c: { a: 'pick', epoch: od.ix, id: od.decision!.offers[0][0] } });
      b.send({ t: 'ody', c: { a: 'pick', epoch: od.ix, id: od.decision!.offers[1][0] } });
      await sleep(100);
      expect(od.stage).toBe('route_select');
      b.ws.close();
      await sleep(100); // B drops mid-vote
      a.send({ t: 'ody', c: { a: 'vote', epoch: od.ix, id: od.decision!.offers[0][0] } });
      await sleep(250);
      expect(['transferring', 'combat']).toContain(od.stage); // B counts as abstaining and ready
      for (let i = 0; i < 30 && od.stage !== 'combat'; i++) {
        a.send({ t: 'ody', c: { a: 'ready', epoch: od.ix } });
        await sleep(60);
      }
      expect(od.stage).toBe('combat');
      a.ws.close();
      await sleep(100);
      const a2 = await client(srv.port);
      a2.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Alpha', token });
      await a2.wait(m => m.t === 'welcome');
      await sleep(300);
      const snap = a2.msgs.filter(m => m.t === 'snap').pop()!.s as { ody: { ix: number; stage: string } };
      expect(snap.ody.ix).toBe(od.ix);
      expect(snap.ody.stage).toBe('combat');
      a2.ws.close();
    } finally {
      srv.close();
    }
  }, 60000);
  it('an Odyssey result is never ranked or placed on a leaderboard', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const { a, b, code } = await odyRoom(srv.port);
      const room = srv.rooms.get(code)!;
      room.sim!.state.phase = 'dead';
      await sleep(300);
      const res = await a.wait(m => m.t === 'result');
      expect(res.rank).toBeUndefined();
      expect(srv.store.size()).toBe(0);
      a.ws.close();
      b.ws.close();
    } finally {
      srv.close();
    }
  }, 30000);
});
