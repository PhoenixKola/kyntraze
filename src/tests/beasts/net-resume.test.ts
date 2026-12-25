import { afterEach, describe, expect, it, vi } from 'vitest';
import { BeastsNet } from '../../beasts/net/client';

class FakeSocket {
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: { t: string; [k: string]: unknown }[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(s: string) {
    this.sent.push(JSON.parse(s));
  }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onclose?.();
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  msg(m: unknown) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
}

describe('Beasts duel link resume', () => {
  afterEach(() => {
    vi.useRealTimers();
    FakeSocket.all = [];
  });

  it('holds a command made while reconnecting and delivers it once the seat is resumed', async () => {
    vi.useFakeTimers();
    const net = new BeastsNet('ws://127.0.0.1:2567/beasts', 'Aster', FakeSocket as unknown as typeof WebSocket);
    const first = net.connect();
    const s1 = FakeSocket.all[0];
    s1.open();
    s1.msg({ t: 'welcome' });
    await first;
    s1.msg({ t: 'room', room: { code: 'ABCDEF', seat: 0, players: [] }, token: 'tok-1' });
    s1.close();
    expect(net.link).toBe('reconnecting');
    net.send({ t: 'cmd', turn: 3, cmd: { t: 'brace' } } as never);
    net.send({ t: 'cmd', turn: 3, cmd: { t: 'move', slot: 1 } } as never);
    expect(s1.sent.filter(m => m.t === 'cmd')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1600);
    const s2 = FakeSocket.all[1];
    expect(s2).toBeDefined();
    s2.open();
    expect(s2.sent[0]).toMatchObject({ t: 'hello', token: 'tok-1' });
    expect(s2.sent.some(m => m.t === 'cmd')).toBe(false);
    s2.msg({ t: 'welcome' });
    const cmds = s2.sent.filter(m => m.t === 'cmd');
    expect(cmds).toEqual([{ t: 'cmd', turn: 3, cmd: { t: 'move', slot: 1 } }]);
    expect(net.link).toBe('open');
    net.close();
  });

  it('drops held commands when the player leaves or closes the table', async () => {
    vi.useFakeTimers();
    const net = new BeastsNet('ws://127.0.0.1:2567/beasts', 'Brin', FakeSocket as unknown as typeof WebSocket);
    const first = net.connect();
    const s1 = FakeSocket.all[0];
    s1.open();
    s1.msg({ t: 'welcome' });
    await first;
    s1.msg({ t: 'room', room: { code: 'ABCDEF', seat: 1, players: [] }, token: 'tok-2' });
    s1.close();
    net.send({ t: 'replace', turn: 2, idx: 1 } as never);
    net.close();
    await vi.advanceTimersByTimeAsync(5000);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it('never queues lobby messages without a seat', () => {
    const net = new BeastsNet('ws://127.0.0.1:2567/beasts', 'Cass', FakeSocket as unknown as typeof WebSocket);
    net.send({ t: 'cmd', turn: 1, cmd: { t: 'brace' } } as never);
    expect((net as unknown as { pending: unknown[] }).pending).toEqual([]);
  });
});
