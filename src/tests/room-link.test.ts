import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArenaNet } from '../arena/net/client';
import { BeastsNet } from '../beasts/net/client';
import { ConvergenceNet } from '../convergence/net/client';
import { LegendsNet } from '../legends/net/client';
import { checkAddress } from '../net/address';
import { DEFAULT_SERVER_URL, LINK, serverSleeps } from '../net/config';
import { TEXT } from '../net/link';
import { FakeSocket } from './fakeSocket';

const Socket = FakeSocket as unknown as typeof WebSocket;
const GAMES = { arena: ArenaNet, beasts: BeastsNet, legends: LegendsNet, convergence: ConvergenceNet };
const room = { code: 'ABCDEF', seat: 0, you: 0, state: 'playing', players: [] };
const last = () => FakeSocket.all[FakeSocket.all.length - 1];
const kinds = (s: FakeSocket) => s.sent.map(m => m.t);
const answerPings = (s: FakeSocket) => {
  for (const m of s.sent.splice(0)) if (m.t === 'ping') s.msg({ t: 'pong', n: m.n });
};

describe.each(Object.entries(GAMES))('%s room link', (_game, Net) => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    FakeSocket.all = [];
  });
  const seated = async (url = 'ws://127.0.0.1:2567/x') => {
    const net = new Net(url, 'Aster', Socket),
      up = net.connect();
    last().open();
    last().msg({ t: 'welcome', serverTime: Date.now() });
    await up;
    last().msg({ t: 'room', room, token: 'tok' });
    return net;
  };

  it('keeps trying until the seat is back, however many attempts fail', async () => {
    const net = await seated();
    last().close();
    for (let i = 0; i < 4; i++) {
      const before = FakeSocket.all.length;
      await vi.advanceTimersByTimeAsync(LINK.resumeMaxMs);
      expect(FakeSocket.all.length).toBeGreaterThan(before);
      expect(net.link).toBe('reconnecting');
      expect(net.error).toBeNull();
      last().close();
    }
    await vi.advanceTimersByTimeAsync(LINK.resumeMaxMs);
    last().open();
    expect(last().sent[0]).toMatchObject({ t: 'hello', token: 'tok' });
    last().msg({ t: 'welcome', serverTime: Date.now() });
    expect(net.link).toBe('reconnecting');
    last().msg({ t: 'room', room });
    expect(net.link).toBe('open');
    net.close();
  });
  it('says so when the seat is gone instead of freezing on the old match', async () => {
    const net = await seated();
    last().close();
    await vi.advanceTimersByTimeAsync(LINK.resumeMaxMs);
    last().open();
    last().msg({ t: 'welcome', serverTime: Date.now() });
    answerPings(last());
    expect(net.link).toBe('closed');
    expect(net.error).toBe(TEXT.seatGone);
    const sockets = FakeSocket.all.length;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(FakeSocket.all).toHaveLength(sockets);
  });
  it('gives up after a bounded number of attempts', async () => {
    const net = await seated();
    last().close();
    for (let i = 0; i < LINK.resumeTries + 3; i++) {
      await vi.advanceTimersByTimeAsync(LINK.resumeMaxMs);
      last().close();
    }
    expect(net.link).toBe('closed');
    expect(net.error).toBe(TEXT.lost);
    expect(FakeSocket.all).toHaveLength(1 + LINK.resumeTries);
  });
  it('notices a silently dead network, and leaves a slow but living one alone', async () => {
    const net = await seated();
    for (let i = 0; i < 40; i++) {
      await vi.advanceTimersByTimeAsync(1000);
      answerPings(last());
    }
    expect(net.link).toBe('open');
    expect(FakeSocket.all).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(FakeSocket.all.length).toBeGreaterThan(1);
    expect(net.link).toBe('reconnecting');
    net.close();
  });
  it('wakes a sleeping server, and stops at once when the player cancels', async () => {
    const net = new Net('wss://x.onrender.com/x', 'Aster', Socket),
      up = net.connect().catch((e: Error) => e);
    last().close();
    await vi.advanceTimersByTimeAsync(LINK.wakeRetryMs);
    expect(FakeSocket.all).toHaveLength(2);
    expect(net.waking).toBe(true);
    last().close();
    net.close();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.all).toHaveLength(2);
    expect(await up).toBeInstanceOf(Error);
    expect(net.link).toBe('closed');
    expect(net.error).toBeNull();
  });
  it('a refusal that cannot change is final and explained', async () => {
    const net = new Net('wss://x.onrender.com/x', 'Aster', Socket),
      up = net.connect().catch((e: Error) => e);
    last().open();
    last().msg({ t: 'error', code: 'version', msg: 'raw text' });
    last().close();
    expect(await up).toBeInstanceOf(Error);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(net.error).toMatch(/protocol/);
  });
  it('hands the seat back at once when the player closes the connection', async () => {
    const net = await seated();
    net.close();
    expect(kinds(FakeSocket.all[0]).at(-1)).toBe('leave');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.all).toHaveLength(1);
  });
});

describe('server addresses', () => {
  it('only hosts that sleep are waited for', () => {
    expect(serverSleeps('wss://kyntraze.onrender.com/arena')).toBe(true);
    for (const u of ['wss://onrender.com.evil.test', 'wss://game.example/onrender.com', 'ws://127.0.0.1:2567', 'not a url'])
      expect(serverSleeps(u), u).toBe(false);
  });
  it('fills in the path and refuses unsafe addresses', () => {
    expect(checkAddress(' wss://a.example ', '/arena')).toEqual({ ok: true, url: 'wss://a.example/arena' });
    for (const u of ['', 'http://a.example', 'ws://a.example', 'wss://me:pw@a.example'])
      expect(checkAddress(u, '/arena').ok, u).toBe(false);
  });
  it('the desktop build starts from the same official server', () => {
    expect(readFileSync('electron/main.cjs', 'utf8')).toContain(`const DEFAULT_SERVER = '${DEFAULT_SERVER_URL}'`);
  });
});
