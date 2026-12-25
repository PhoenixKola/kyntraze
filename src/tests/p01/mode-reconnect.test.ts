// @vitest-environment node
// The four newer endpoints already bind sessions to the current socket; these regressions pin that behaviour next to the Rush fix.
import { describe, expect, it } from 'vitest';
import { startServer } from '../../server';
import * as L from '../../legends/net/protocol';
import * as CV from '../../convergence/net/protocol';
import * as B from '../../beasts/net/protocol';
import * as A from '../../arena/net/protocol';

type Msg = { t: string; [k: string]: any };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
async function client(url: string) {
  const ws = new WebSocket(url),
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
  const until = async (f: () => boolean, ms = 4000) => {
    const t0 = Date.now();
    while (!f()) {
      if (Date.now() - t0 > ms) throw new Error(`timeout; got ${msgs.map(x => x.t).join(',')}`);
      await sleep(15);
    }
  };
  return {
    ws,
    msgs,
    send: (m: object) => ws.send(JSON.stringify(m)),
    until,
    wait: async (f: (m: Msg) => boolean) => {
      await until(() => msgs.some(f));
      return msgs.find(f)!;
    },
    isClosed: () => closed,
  };
}
const MODES = [
  {
    name: 'Legends',
    path: L.LEGENDS_PATH,
    v: L.LEGENDS_PROTOCOL,
    hash: L.contentHash,
    create: { t: 'create' },
    rooms: (s: any) => s.legends.rooms,
    seat: (r: any, i: number) => r.seats[i],
  },
  {
    name: 'Convergence',
    path: CV.CV_PATH,
    v: CV.CV_PROTOCOL,
    hash: CV.contentHash,
    create: { t: 'create', arena: 'aether', difficulty: 'adept' },
    rooms: (s: any) => s.convergence.rooms,
    seat: (r: any, i: number) => r.humans[i],
  },
  {
    name: 'Beasts',
    path: B.BEASTS_PATH,
    v: B.BEASTS_PROTOCOL,
    hash: B.contentHash,
    create: { t: 'create' },
    rooms: (s: any) => s.beasts.rooms,
    seat: (r: any, i: number) => r.seats[i],
  },
  {
    name: 'Arena',
    path: A.ARENA_PATH,
    v: A.ARENA_PROTOCOL,
    hash: A.contentHash,
    create: { t: 'create' },
    rooms: (s: any) => s.arena.rooms,
    seat: (r: any, i: number) => r.players[i],
  },
];

describe.each(MODES)('P01 closeout: $name reconnect authority', mode => {
  const open = async (port: number, name: string, token?: string) => {
    const c = await client(`ws://127.0.0.1:${port}${mode.path}`);
    c.send({ t: 'hello', v: mode.v, name, hash: mode.hash(), ...(token ? { token } : {}) });
    await c.wait(m => m.t === 'welcome');
    return c;
  };
  const tokenOf = (c: Awaited<ReturnType<typeof client>>) => c.msgs.filter(m => m.t === 'room' && m.token).pop()?.token as string;
  async function pair(srv: any) {
    const a = await open(srv.port, 'Ana');
    a.send(mode.create);
    const code = (await a.wait(m => m.t === 'room')).room.code as string;
    const b = await open(srv.port, 'Ben');
    b.send({ t: 'join', code });
    await b.wait(m => m.t === 'room' && m.token);
    return { a, b, code, room: mode.rooms(srv).get(code) };
  }

  it('a lobby leave revokes the token; replaying it binds nothing', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const { b, room } = await pair(srv);
      const tb = tokenOf(b);
      b.send({ t: 'leave' });
      await b.until(() => !mode.seat(room, 1));
      const ghost = await open(srv.port, 'Ghost', tb);
      await sleep(100);
      expect(mode.seat(room, 1)).toBeFalsy();
      expect(ghost.msgs.some(m => m.t === 'room')).toBe(false);
    } finally {
      srv.close();
    }
  });

  it('a replacing socket wins; the replaced socket is closed and its close does not detach the seat', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const { a, room } = await pair(srv);
      const ta = tokenOf(a);
      const a2 = await open(srv.port, 'Ana', ta);
      await a.until(a.isClosed);
      await sleep(100);
      const seat = mode.seat(room, 0);
      expect(seat.conn).toBeTruthy();
      expect(seat.gone).toBeNull();
      expect(a2.isClosed()).toBe(false);
    } finally {
      srv.close();
    }
  });
});
