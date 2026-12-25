// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { startServer } from '../server';
import { PROTOCOL_VERSION, parseClient } from '../net/protocol';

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
const inp = (o: object = {}) => ({
  x: 0,
  y: 0,
  dash: false,
  q: false,
  f: false,
  beam: false,
  sphere: false,
  beamHeld: false,
  fHeld: false,
  ...o,
});

describe('B65 online: Astra over real sockets with a shipped hero', () => {
  it('the protocol parser accepts her hero id and refuses an unknown one', () => {
    expect(parseClient(JSON.stringify({ t: 'create', hero: 'astra', mode: 'classic', arena: 'gloam' }))).not.toBeNull();
    expect(parseClient(JSON.stringify({ t: 'create', hero: 'astra2', mode: 'classic', arena: 'gloam' }))).toBeNull();
    expect(parseClient(JSON.stringify({ t: 'join', code: 'ABCDE', hero: 'fixture-hero' }))).toBeNull();
  });
  it('an old client (previous protocol) is refused with a clear update error', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const c = await client(srv.port);
      c.send({ t: 'hello', v: PROTOCOL_VERSION - 1, name: 'Old' });
      expect((await c.wait(m => m.t === 'error')).code).toBe('version');
    } finally {
      srv.close();
    }
  }, 15000);
  it('Astra + Ren share one simulation; her abilities run server-side and her state reaches both clients', async () => {
    const srv = await startServer({ port: 0 });
    try {
      const a = await client(srv.port),
        b = await client(srv.port);
      a.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Alpha' });
      await a.wait(m => m.t === 'welcome');
      b.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'Beta' });
      await b.wait(m => m.t === 'welcome');
      a.send({ t: 'create', hero: 'astra', mode: 'classic', arena: 'gloam' });
      const code = (await a.wait(m => m.t === 'room')).code as string;
      b.send({ t: 'join', code, hero: 'ren' });
      await b.wait(m => m.t === 'room' && (m.players as unknown[]).length === 2);
      a.send({ t: 'ready', ready: true });
      b.send({ t: 'ready', ready: true });
      await a.wait(m => m.t === 'room' && m.state === 'running');
      let seq = 0;
      const feed = (o: object) => {
        a.send({ t: 'input', seq: ++seq, i: inp(o) });
        b.send({ t: 'input', seq, i: inp({ x: -1 }) });
      };
      feed({ beam: true });
      for (let i = 0; i < 20; i++) {
        feed({});
        await new Promise(r => setTimeout(r, 16));
      }
      feed({ sphere: true });
      for (let i = 0; i < 30; i++) {
        feed({});
        await new Promise(r => setTimeout(r, 16));
      }
      type S = {
        me: { hero: string; earnedStage?: number; hx?: { ax?: { orbit?: unknown; wells?: unknown[] } } };
        partner: { hero: string; hx?: { ax?: unknown } };
      };
      const sa = [...a.msgs].reverse().find(m => m.t === 'snap')!.s as S,
        sb = [...b.msgs].reverse().find(m => m.t === 'snap')!.s as S;
      expect(sa.me.hero).toBe('astra');
      expect(sb.partner.hero).toBe('astra');
      expect(sb.me.hero).toBe('ren');
      const anyAx = (ms: Msg[]) =>
        ms.some(m => m.t === 'snap' && JSON.stringify((m.s as S).me.hx?.ax ?? (m.s as S).partner.hx?.ax ?? null) !== 'null');
      expect(anyAx(a.msgs)).toBe(true);
      expect(anyAx(b.msgs)).toBe(true); // the guest sees the host's blades and wells
      a.ws.close();
      b.ws.close();
    } finally {
      srv.close();
    }
  }, 30000);
});
