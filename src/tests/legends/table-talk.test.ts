import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TableTalk } from '../../legends/presentation/table-talk';
import type { GameEvent, Snap } from '../../legends/core/types';

const snap = (you: number, them: number) => ({ players: [{ core: you }, { core: them }] }) as unknown as Snap,
  hit = (you: number, them: number) => ({ type: 'damage', snap: snap(you, them) }) as unknown as GameEvent;

describe('Legends table talk', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as { window?: unknown }).window = globalThis;
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as { window?: unknown }).window;
  });
  const offline = () => new TableTalk(() => undefined, null, true);

  it('an offline opponent answers a greeting, and lines fade by themselves', () => {
    const t = offline();
    expect(t.say('hello')).toBe(true);
    expect(t.say('praise')).toBe(false);
    vi.advanceTimersByTime(1200);
    expect(t.said[1]?.kind).toBe('hello');
    vi.advanceTimersByTime(4000);
    expect(t.said).toEqual([null, null]);
  });
  it('it remarks on heavy blows only, and not again at once', () => {
    const t = offline();
    t.react(hit(20, 18), snap(20, 20));
    expect(t.said[1]).toBeNull();
    t.react(hit(20, 12), snap(20, 18));
    expect(t.said[1]?.kind).toBe('praise');
    t.react(hit(10, 12), snap(20, 12));
    expect(t.said[1]?.kind).toBe('praise');
    vi.advanceTimersByTime(9500);
    t.react(hit(3, 12), snap(10, 12));
    expect(t.said[1]?.kind).toBe('boast');
  });
  it('a silenced opponent says nothing, and online lines travel by number', () => {
    const t = offline();
    t.mute(true);
    t.hear('thanks', true);
    expect(t.said[1]).toBeNull();
    const sent: number[] = [],
      online = new TableTalk(
        () => undefined,
        k => sent.push(k),
        false,
      );
    online.say('praise');
    online.react(hit(20, 5), snap(20, 20));
    expect(sent).toEqual([1]);
    expect(online.said[1]).toBeNull();
  });
});
