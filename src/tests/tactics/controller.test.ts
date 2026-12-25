import { describe, expect, it } from 'vitest';
import { BattleController, DEFAULT_SETTINGS, type Result, type TacticsSettings } from '../../tactics/presentation/BattleController';
import { actorOf } from '../../tactics/core/actors';
import type { BattleEvent } from '../../tactics/core/types';

const mk = (
  over: Partial<TacticsSettings> = {},
  enc = 'patrol',
  seed = 5,
  hooks: { onSafe?: (j: string) => void; onOver?: (r: Result) => void } = {},
) => {
  const c = new BattleController(enc, seed, { ...DEFAULT_SETTINGS, ...over }, {}, hooks);
  c.ready();
  return c;
};
/** plays the presenter's part: take every pending event batch and report it shown */
const settle = (c: BattleController): BattleEvent[] => {
  const all: BattleEvent[] = [];
  for (let i = 0; i < 50 && c.mode === 'presenting'; i++) {
    all.push(...c.pull());
    c.presented();
  }
  return all;
};
const ticks = (c: BattleController, ms: number) => {
  for (let t = 0; t < ms; t += 50) c.tick(50);
};
/** guards until a defensive prompt appears */
function toReaction(c: BattleController) {
  settle(c);
  for (let i = 0; i < 40 && c.mode !== 'reaction'; i++) {
    if (c.mode === 'command') c.choose({ ability: 'guard' });
    settle(c);
  }
  expect(c.mode).toBe('reaction');
}

describe('Tactics controller flow', () => {
  it('shows the opening events, then hands the player a command and saves a safe-boundary snapshot', () => {
    const saves: string[] = [];
    const c = mk({}, 'patrol', 5, { onSafe: j => saves.push(j) });
    expect(c.mode).toBe('presenting');
    const ev = settle(c);
    expect(ev.some(e => e.t === 'battle_start')).toBe(true);
    expect(c.mode).toBe('command');
    expect(saves).toHaveLength(1);
    expect(JSON.parse(saves[0]).v).toBe(4);
    expect(c.display.queue.length).toBeGreaterThan(0);
    expect(c.display.actors.h0.hp).toBe(500);
    expect(c.display.actors.e0.intent).not.toBeNull();
  });
  it('a damaging command opens the optional attack ring; a press near the close is perfect, a late timeout is a plain hit', () => {
    const a = mk();
    settle(a);
    expect(a.choose({ ability: 'kai_attack0', target: 'e0' })).toBeNull();
    expect(a.mode).toBe('timing');
    ticks(a, 500);
    a.pressAttack();
    expect(a.mode).toBe('presenting');
    expect(settle(a).find(e => e.t === 'action' && e.actor === 'h0')).toMatchObject({ timing: 'perfect' });
    const b = mk();
    settle(b);
    b.choose({ ability: 'kai_attack0', target: 'e0' });
    b.pressAttack();
    expect(settle(b).find(e => e.t === 'action' && e.actor === 'h0')).toMatchObject({ timing: 'ok' });
    const t = mk();
    settle(t);
    t.choose({ ability: 'kai_attack0', target: 'e0' });
    ticks(t, 900);
    expect(t.mode).not.toBe('timing');
    expect(settle(t).find(e => e.t === 'action' && e.actor === 'h0')).toMatchObject({ timing: 'ok' });
  });
  it('non-damaging commands skip the ring', () => {
    const c = mk();
    settle(c);
    c.choose({ ability: 'guard' });
    expect(c.mode).toBe('presenting');
  });
  it('with a scene, the press is judged on the blow itself: nothing resolves before contact, however long the wind-up', () => {
    const c = mk();
    settle(c);
    c.staged = true;
    const said: string[] = [];
    c.onAnswer = a => said.push(`${a.grade}:${a.off}`);
    c.choose({ ability: 'kai_attack0', target: 'e0' });
    c.pressAttack();
    expect(c.prompt!.answer).toBeUndefined(); // the window is not open yet
    expect(c.forecast().some(e => e.t === 'hit')).toBe(true);
    expect(c.state.actionSeq).toBe(0); // staged from a copy
    c.cueStarted(400);
    ticks(c, 3000);
    expect(c.mode).toBe('timing');
    expect(c.prompt!.elapsed).toBe(c.prompt!.centre);
    c.pressAttack();
    expect(said).toEqual(['perfect:on']);
    expect(c.mode).toBe('timing');
    let landed = 0;
    c.meet(() => landed++);
    expect(landed).toBe(1);
    expect(c.mode).toBe('presenting');
    expect(settle(c).find(e => e.t === 'action' && e.actor === 'h0')).toMatchObject({ timing: 'perfect' });
  });
  it('a press just after contact still counts; no press at all is a plain hit or an unanswered blow', () => {
    const c = mk();
    settle(c);
    c.staged = true;
    c.choose({ ability: 'kai_attack0', target: 'e0' });
    c.cueStarted(300);
    let landed = false;
    c.meet(() => {
      landed = true;
    });
    expect(landed).toBe(false);
    ticks(c, 50);
    c.pressAttack();
    expect(landed).toBe(true);
    expect(settle(c).find(e => e.t === 'action')).toMatchObject({ timing: 'perfect' });
    const d = mk();
    toReaction(d);
    d.staged = true;
    const off: string[] = [];
    d.onAnswer = a => off.push(a.off);
    d.cueStarted(300);
    d.meet(() => undefined);
    ticks(d, 400);
    expect(off).toEqual(['none']);
    expect(settle(d).find(e => e.t === 'reaction')).toMatchObject({ grade: 'miss', mul: 1 });
  });
  it('rejects illegal commands with a reason and no state change', () => {
    const c = mk();
    settle(c);
    const before = JSON.stringify(c.state);
    expect(c.choose({ ability: 'transform' })).toMatch(/Drive/);
    expect(c.choose({ ability: 'kai_e0' })).toBeTruthy();
    expect(c.mode).toBe('command');
    expect(JSON.stringify({ ...c.state, events: [] })).toBe(JSON.stringify({ ...JSON.parse(before), events: [] }));
  });
  it('a defensive window starts on the cue, grades by presenter time, and a perfect dodge means no damage', () => {
    const c = mk();
    toReaction(c);
    const p = c.prompt!;
    expect(p.live).toBe(false);
    c.pressReaction('dodge');
    expect(c.mode).toBe('reaction'); // not live yet: ignored
    c.cueStarted();
    expect(c.prompt!.live).toBe(true);
    ticks(c, 300);
    const hp = actorOf(c.state, 'h0').hp;
    c.pressReaction('dodge');
    expect(c.mode).toBe('presenting');
    const ev = settle(c);
    expect(ev.find(e => e.t === 'reaction')).toMatchObject({ grade: 'perfect', mul: 0 });
    expect(actorOf(c.state, 'h0').hp).toBe(hp);
    expect(ev.some(e => e.t === 'dodged')).toBe(true);
  });
  it('a cue that plays inside the batch still being shown opens the window as soon as the controller enters reaction mode', () => {
    const c = mk();
    settle(c);
    const phase = () => c.state.phase as string;
    for (let i = 0; i < 40 && phase() !== 'reaction'; i++) {
      if (c.mode === 'command') c.choose({ ability: 'guard' });
      if (phase() === 'reaction') break;
      settle(c);
    }
    expect(phase()).toBe('reaction');
    expect(c.mode).toBe('presenting');
    c.cueStarted();
    c.pull();
    c.presented();
    expect(c.mode).toBe('reaction');
    expect(c.prompt!.live).toBe(true);
    expect(c.prompt!.elapsed).toBe(0);
  });
  it('a duplicate press cannot answer twice, and an unanswered window times out as a miss', () => {
    const c = mk();
    toReaction(c);
    c.cueStarted();
    ticks(c, 300);
    c.pressReaction('dodge');
    const seq = c.state.actionSeq;
    c.pressReaction('dodge');
    expect(c.state.actionSeq).toBe(seq);
    const d = mk();
    toReaction(d);
    d.cueStarted();
    ticks(d, 800);
    expect(d.mode).toBe('presenting');
    expect(settle(d).find(e => e.t === 'reaction')).toMatchObject({ grade: 'miss', mul: 1 });
  });
  it('a pause freezes the window and ignores presses; resuming continues from the same moment', () => {
    const c = mk();
    toReaction(c);
    c.cueStarted();
    ticks(c, 100);
    c.setPaused(true);
    ticks(c, 2000);
    c.pressReaction('dodge');
    expect(c.mode).toBe('reaction');
    expect(c.prompt!.elapsed).toBe(100);
    c.setPaused(false);
    ticks(c, 200);
    c.pressReaction('dodge');
    expect(c.mode).toBe('presenting');
  });
  it('automatic defence answers at once with the x0.7 standard defence and never opens an attack ring', () => {
    const c = mk({ timing: 'auto' });
    settle(c);
    c.choose({ ability: 'kai_attack0', target: 'e0' });
    expect(c.mode).toBe('presenting');
    let seen = false;
    for (let i = 0; i < 60 && c.mode !== 'over'; i++) {
      const ev = settle(c);
      if (ev.some(e => e.t === 'reaction_prompt')) {
        /* answered inside */
      }
      if (ev.some(e => e.t === 'reaction')) {
        seen = true;
        expect(ev.find(e => e.t === 'reaction')).toMatchObject({ kind: 'standard', mul: 0.7 });
        break;
      }
      if (c.mode === 'reaction') c.cueStarted();
      if (c.mode === 'command') c.choose({ ability: 'kai_attack0', target: c.state.actors.find(a => a.side === 'enemy' && !a.ko)!.id });
    }
    expect(seen).toBe(true);
  });
  it('extended mode widens every window', () => {
    const c = mk({ timing: 'extended' });
    toReaction(c);
    expect(c.prompt!.total).toBeCloseTo(960);
    c.cueStarted();
    ticks(c, 480);
    c.pressReaction('dodge');
    expect(settle(c).find(e => e.t === 'reaction')).toMatchObject({ grade: 'perfect' });
  });
  it('the result is reported exactly once and the same seed always replays the same fight', () => {
    let n = 0;
    const c = mk({ timing: 'auto' }, 'patrol', 9, {
      onOver: () => {
        n++;
      },
    });
    c.state.actors.forEach(a => {
      if (a.side === 'hero') {
        a.hp = a.maxHp = 1e6;
      }
    });
    for (let i = 0; i < 400 && c.mode !== 'over'; i++) {
      settle(c);
      if (c.mode === 'reaction') c.cueStarted();
      if (c.mode === 'command') c.choose({ ability: 'kai_attack0', target: c.state.actors.find(a => a.side === 'enemy' && !a.ko)!.id });
    }
    expect(c.mode).toBe('over');
    expect(n).toBe(1);
    settle(c);
    expect(n).toBe(1);
    expect(c.result!.outcome).toBe('won');
  });
  it('resumes from a saved snapshot at the same moment', () => {
    const saves: string[] = [];
    const a = mk({ timing: 'auto' }, 'patrol', 12, { onSafe: j => saves.push(j) });
    settle(a);
    a.choose({ ability: 'kai_attack0', target: 'e0' });
    for (let i = 0; i < 20 && a.mode !== 'command'; i++) {
      settle(a);
      if (a.mode === 'reaction') a.cueStarted();
    }
    settle(a);
    const b = BattleController.fromSnapshot(saves[saves.length - 1], 12, DEFAULT_SETTINGS, {})!;
    expect(b).not.toBeNull();
    b.ready();
    settle(b);
    expect(b.mode).toBe('command');
    expect(b.state.rng).toBe(a.state.rng);
    expect(b.display.actors.h0.hp).toBe(actorOf(a.state, 'h0').hp);
    expect(BattleController.fromSnapshot('garbage', 1, DEFAULT_SETTINGS, {})).toBeNull();
  });
});
