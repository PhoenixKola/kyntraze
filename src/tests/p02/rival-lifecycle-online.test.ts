// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import { PROTOCOL_VERSION } from '../../net/protocol';
import type { Room } from '../../server/room';
import { damageEnemy } from '../../sim/CombatSystem';
import { isRival } from '../../content/enemies';
import { RIVALS } from '../../nemesis/rivals';
import { RIVAL_IDS, type RivalId } from '../../nemesis/types';
import { RIVAL_WARMUP } from '../../b22/plan';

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
type Snap = { enemyEv: { id: number; kind: string; tag?: string }[]; nem?: { rival: string; defeatedAt: number; stages: number } };
/** every rival event tag a client was actually sent */
const seen = (c: { msgs: Msg[] }) =>
  new Set(c.msgs.filter(m => m.t === 'snap').flatMap(m => (m.s as Snap).enemyEv.filter(v => v.kind === 'nemesis').map(v => v.tag ?? '')));

/** labelled: unkillable fighters and no warm-up crowd, so the duel itself is what runs; the rival is brought under 35% through the real damage path */
function protect(room: Room) {
  const s = room.sim!.state;
  for (const f of [0, 1]) {
    const p = s.party!.slots[f].bag.player;
    p.hp = p.maxHp = 1e6;
    p.invulnerable = 5;
    p.attackClock = 1e9;
  }
  s.spawnTimer = 1e9;
}

describe("P02 B: the rival's full lifecycle reaches both online clients", () => {
  for (const rid of RIVAL_IDS)
    it(`${rid}: phase, fusion (companion merge) and reform reach both clients in order, the defeat is drawn once, and the room ends unranked`, async () => {
      const srv = await startServer({ port: 0 });
      try {
        const a = await client(srv.port),
          b = await client(srv.port);
        a.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Alpha' });
        await a.wait(m => m.t === 'welcome');
        b.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Beta' });
        await b.wait(m => m.t === 'welcome');
        const arena = RIVALS[rid as RivalId].arenaHome[0];
        a.send({ t: 'create', hero: 'vex', mode: 'rival_hunt', arena, rival: rid, tier: 'standard' });
        const r = await a.wait(m => m.t === 'room');
        b.send({ t: 'join', code: r.code, hero: 'sora' });
        await b.wait(m => m.t === 'room' && (m.players as unknown[]).length === 2);
        a.send({ t: 'ready', ready: true });
        b.send({ t: 'ready', ready: true });
        await a.wait(m => m.t === 'room' && m.state === 'running');
        const room = srv.rooms.get(r.code as string)!,
          sim = room.sim!,
          s = sim.state;
        protect(room);
        s.time = RIVAL_WARMUP - 0.01;
        const order: string[] = [];
        let seenId = -1;
        /* the server's own tick loop steps the same sim, so every new event is read by id, whichever loop produced it */
        const note = () => {
          for (const v of s.enemyEvents)
            if (v.id > seenId) {
              seenId = Math.max(seenId, v.id);
              if (v.kind === 'nemesis' && v.tag) {
                const k = v.tag.split(':')[0];
                if (!order.includes(k)) order.push(k);
              }
            }
        };
        for (let chunk = 0; chunk < 1500 && !(s.nem && s.nem.defeatedAt >= 0); chunk++) {
          for (let i = 0; i < 10; i++) {
            note();
            protect(room);
            const e = s.enemies.find(x => isRival(x.kind) && x.hp > 0);
            if (e && e.hp > e.maxHp * 0.3 && !e.ai?.invuln) damageEnemy(s, e, e.hp - e.maxHp * 0.3);
            if (e && order.includes('reform') && !e.ai?.invuln) damageEnemy(s, e, e.hp + 1);
            sim.step(1 / 60, idle, idle);
            note();
          }
          /* every chunk is seen by both clients before the next: a snapshot carries the last 40 events, so a slow (loaded) send rate can never skip one */
          if (room.state !== 'running' || s.phase !== 'running' || (s.nem && s.nem.defeatedAt >= 0)) break; // the room ends with the duel and stops snapshotting
          const na = a.msgs.length,
            nb = b.msgs.length,
            fresh = (c: { msgs: Msg[] }, n: number) => c.msgs.slice(n).some(m => m.t === 'snap'),
            t0 = Date.now();
          while (!(fresh(a, na) && fresh(b, nb)) && room.state === 'running' && s.phase === 'running') {
            if (Date.now() - t0 > 8000) throw new Error(`no snapshot for 8s (a ${fresh(a, na)}, b ${fresh(b, nb)})`);
            await sleep(15);
          }
        }
        expect(s.nem!.defeatedAt).toBeGreaterThanOrEqual(0);
        expect(order.indexOf('phase')).toBeGreaterThanOrEqual(0);
        expect(order.indexOf('fusion')).toBeGreaterThan(order.indexOf('phase'));
        expect(order.indexOf('reform')).toBeGreaterThan(order.indexOf('fusion'));
        await sleep(300);
        for (const c of [a, b]) {
          const tags = seen(c),
            comp = RIVALS[rid as RivalId].companion.id;
          expect(tags.has(`fusion:${comp}`), `${rid} fusion`).toBe(true);
          expect(tags.has(`reform:${comp}`), `${rid} reform`).toBe(true);
          expect(
            [...tags].some(t => t.startsWith('phase:')),
            `${rid} phase`,
          ).toBe(true);
          const snaps = c.msgs
            .filter(m => m.t === 'snap')
            .map(m => (m.s as Snap).nem)
            .filter(Boolean);
          expect(snaps.some(n => n!.rival === rid)).toBe(true);
          expect(snaps.at(-1)!.defeatedAt).toBeGreaterThanOrEqual(0);
          const defeats = new Set(
            c.msgs
              .filter(m => m.t === 'snap')
              .flatMap(m => (m.s as Snap).enemyEv.filter(v => v.kind === 'nemesis' && v.tag?.startsWith('defeat')).map(v => v.id)),
          );
          expect(defeats.size, `${rid} defeat drawn once`).toBeLessThanOrEqual(1);
        }
        expect(s.hazards.filter(h => s.enemies.every(e => e.id !== h.owner || !isRival(e.kind))).length).toBe(s.hazards.length);
        const res = await a.wait(m => m.t === 'result', 8000);
        expect(res.ranked ?? false).toBe(false);
        a.ws.close();
        b.ws.close();
      } finally {
        srv.close();
      }
    }, 90000);
});
