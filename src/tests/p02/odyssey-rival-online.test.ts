// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import { PROTOCOL_VERSION } from '../../net/protocol';
import type { Room } from '../../server/room';
import { damageEnemy } from '../../sim/CombatSystem';
import { isRival } from '../../content/enemies';
import { RIVALS } from '../../nemesis/rivals';
import type { RivalId } from '../../nemesis/types';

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
const idle = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false };
type Snap = {
  ody?: { ix: number; stage: string; node: { kind: string; guardian?: string } };
  nem?: { rival: string; defeatedAt: number };
  plan: { mode: string };
};
const lastSnap = (c: { msgs: Msg[] }) => c.msgs.filter(m => m.t === 'snap').pop()!.s as Snap;

/** labelled: the fighters are made unkillable and the stage objective is walked on the server's own simulation, the way a pair of players would */
function protect(room: Room) {
  const s = room.sim!.state;
  for (const f of [0, 1]) {
    const p = s.party!.slots[f].bag.player;
    p.hp = p.maxHp = 1e6;
    p.invulnerable = 5;
  }
  s.spawnTimer = Math.max(s.spawnTimer, 5);
}
function stepTo(room: Room, done: () => boolean, guide: () => { x: number; y: number } | null, act?: () => void) {
  const sim = room.sim!,
    s = sim.state;
  for (let i = 0; i < 60 * 300 && !done(); i++) {
    protect(room);
    if (s.phase === 'upgrade') {
      if (s.upgradeOffers[0]) sim.chooseUpgrade(s.upgradeOffers[0]);
      else if (s.b22.relicOffer) sim.chooseRelic(s.b22.relicOffer[0]);
      else if (s.b22.branchOffer) sim.chooseBranch(s.b22.branchOffer.a);
      else s.phase = 'running';
      continue;
    }
    const t = guide();
    if (t)
      for (const f of [0, 1]) {
        const q = s.party!.slots[f].bag.player;
        q.x = t.x + f * 30;
        q.y = t.y;
      }
    act?.();
    sim.step(1 / 60, idle, idle);
  }
  expect(done()).toBe(true);
}
function clearStage(room: Room) {
  const s = room.sim!.state,
    od = s.odyssey!;
  stepTo(
    room,
    () => od.stage === 'exit_prompt',
    () => {
      const o = od.obj;
      if (od.stage === 'exit_open' && od.exit) return od.exit;
      if (o.phase === 'explore') {
        if (o.family === 'relay') return o.anchors[o.active];
        if (o.family === 'seal') return o.anchors[o.order[o.next]];
        if (o.family === 'escort') return o.beacon;
        for (const e of s.enemies) if (o.ids.includes(e.id)) damageEnemy(s, e, 1e9);
        return null;
      }
      if (o.phase === 'gate') return o.gate;
      if (o.phase === 'guardian') {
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
      return null;
    },
  );
}

describe('P02 B: the Odyssey rival detour online (real server, two real clients)', () => {
  it('both players vote the detour, the rival arrives for both, the guest drops during the duel and resumes into it, the rival falls once and rewards once, and the road resumes without it', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const a = await client(srv.port),
        b = await client(srv.port);
      a.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Alpha' });
      await a.wait(m => m.t === 'welcome');
      b.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Beta' });
      await b.wait(m => m.t === 'welcome');
      a.send({ t: 'create', hero: 'kai', mode: 'odyssey', arena: 'gloam' });
      const r = await a.wait(m => m.t === 'room');
      b.send({ t: 'join', code: r.code, hero: 'astra' });
      await b.wait(m => m.t === 'room' && (m.players as unknown[]).length === 2);
      a.send({ t: 'ready', ready: true });
      b.send({ t: 'ready', ready: true });
      await a.wait(m => m.t === 'room' && m.state === 'running');
      const bTok = (await b.wait(m => m.t === 'welcome' && !!m.token)).token as string;
      const room = srv.rooms.get(r.code as string)!,
        s = room.sim!.state,
        od = s.odyssey!;
      await sleep(150);

      clearStage(room);
      od.rival.offered = true; /* labelled: this run's seed decides whether a detour is offered; the test forces the offer, not its outcome */
      const rid = od.rival.id as RivalId;
      a.send({ t: 'ody', c: { a: 'depart' } });
      await sleep(120);
      a.send({ t: 'ody', c: { a: 'pick', epoch: od.ix, id: od.decision!.offers[0][0] } });
      b.send({ t: 'ody', c: { a: 'pick', epoch: od.ix, id: od.decision!.offers[1][0] } });
      await sleep(150);
      expect(od.stage).toBe('route_select');
      const opts = [...od.decision!.offers[0]];
      expect(opts).toContain(`rival:${rid}`);
      const rest = opts.filter(x => !x.startsWith('rival:'));
      a.send({ t: 'ody', c: { a: 'vote', epoch: od.ix, id: `rival:${rid}` } });
      b.send({ t: 'ody', c: { a: 'vote', epoch: od.ix, id: `rival:${rid}` } });
      for (let i = 0; i < 60 && od.stage !== 'combat'; i++) {
        a.send({ t: 'ody', c: { a: 'ready', epoch: od.ix } });
        b.send({ t: 'ody', c: { a: 'ready', epoch: od.ix } });
        await sleep(60);
      }
      expect(od.stage).toBe('combat');
      expect(od.node.kind).toBe('secret');
      expect(od.node.guardian).toBe(rid);
      expect(RIVALS[rid].arenaHome).toContain(s.arenaId);

      stepTo(
        room,
        () => s.enemies.some(e => isRival(e.kind) && e.hp > 0),
        () => (od.obj.phase === 'gate' ? od.obj.gate : null),
      );
      await b.wait(m => m.t === 'snap' && (m.s as Snap).nem?.rival === rid, 4000);
      expect(lastSnap(a).nem?.rival).toBe(rid);
      expect(lastSnap(b).ody?.node.guardian).toBe(rid);

      b.ws.close();
      await sleep(200); // the guest's transport drops during the duel
      const guestSlot = s.party!.slots[1];
      expect(guestSlot.down.out).toBeFalsy();
      const b2 = await client(srv.port);
      b2.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Beta', token: bTok });
      await b2.wait(m => m.t === 'resumed' || (m.t === 'welcome' && !!m.token));
      const back = await b2.wait(m => m.t === 'snap' && !!(m.s as Snap).nem, 4000);
      const bs = back.s as Snap;
      expect(bs.ody?.ix).toBe(od.ix);
      expect(bs.ody?.node.guardian).toBe(rid);
      expect(bs.nem?.rival).toBe(rid);
      expect(bs.nem?.defeatedAt).toBe(-1);

      clearStage(room);
      expect(od.rival.done).toBe(true);
      expect(s.nem!.defeatedAt).toBeGreaterThanOrEqual(0);
      expect(od.guardians.filter(g => g === rid)).toHaveLength(1);
      expect(od.discoveries.filter(d => d === `rival:${rid}`)).toHaveLength(1);
      await b2.wait(m => m.t === 'snap' && ((m.s as Snap).nem?.defeatedAt ?? -1) >= 0, 4000);

      a.send({ t: 'ody', c: { a: 'depart' } });
      await sleep(120);
      a.send({ t: 'ody', c: { a: 'pick', epoch: od.ix, id: od.decision!.offers[0][0] } });
      b2.send({ t: 'ody', c: { a: 'pick', epoch: od.ix, id: od.decision!.offers[1][0] } });
      await sleep(150);
      expect(od.stage).toBe('route_select');
      expect([...od.decision!.offers[0]].sort()).toEqual([...rest].sort());
      b2.send({ t: 'ody', c: { a: 'vote', epoch: od.ix, id: `rival:${rid}` } });
      await sleep(100);
      expect(od.rival.entered).toBe(true);
      expect(od.node.kind).toBe('secret');
      expect(od.guardians.filter(g => g === rid)).toHaveLength(1);
      a.ws.close();
      b2.ws.close();
    } finally {
      srv.close();
    }
  }, 90000);
});
