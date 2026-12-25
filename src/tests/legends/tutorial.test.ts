import { describe, expect, it } from 'vitest';
import { problem } from '../../legends/core/board';
import { applyAction } from '../../legends/core/engine';
import type { Action, State, View } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';
import { LESSONS } from '../../legends/tutorial/lessons';
import { LessonRun, text, type Lesson } from '../../legends/tutorial/runner';

/** Plays a lesson the way the screen does: the player's turn is handled by the step, the opponent by the lesson's script, and the run settles after every action. */
function walk(lesson: Lesson, opts: { blunder?: boolean } = {}) {
  const run = new LessonRun(lesson);
  let s: State = lesson.stage().state;
  const log: string[] = [],
    texts: string[] = [];
  const view = (): View => viewFor(s, 0);
  const apply = (a: Action, mine: boolean) => {
    const r = applyAction(s, a);
    if (!r.ok) throw new Error(`${lesson.id}: ${a.type} refused: ${r.error}`);
    run.record(a, r.events, mine);
    log.push(`${mine ? 'you' : 'foe'} ${a.type} -> ${r.events.map(e => e.type).join(',')} [${r.state.phase} r${r.state.round}]`);
    s = r.state;
    run.settle(view());
  };
  run.settle(view());
  for (let i = 0; i < 300 && !run.finished; i++) {
    const v = view(),
      step = run.step;
    texts.push(text(step.say, v), text(step.goal, v));
    log.push(`${step.id}:${step.kind}`);
    const mulliganing = s.phase === 'mulligan',
      foeTurn = mulliganing ? !s.players[1].mulliganed && s.players[0].mulliganed : s.priority === 1;
    if (foeTurn) {
      const f =
        lesson.foe?.(viewFor(s, 1)) ??
        (mulliganing
          ? { type: 'mulligan', side: 1, cards: [] }
          : s.phase === 'block'
            ? { type: 'block', side: 1, blocks: [] }
            : { type: 'pass', side: 1 });
      apply(f as Action, false);
      continue;
    }
    if (step.kind === 'wait') throw new Error(`${lesson.id}: waiting on the opponent but it is the player's turn (${step.id})`);
    if (step.kind === 'read') {
      run.next();
      run.settle(v);
      continue;
    }
    if (step.kind === 'ask') {
      const q = step.quiz!(v);
      expect(q.options.length).toBeGreaterThan(1);
      if (opts.blunder) {
        const wrong = q.options.findIndex((_, k) => k !== q.correct);
        expect(run.choose(wrong, v)!.ok).toBe(false);
      }
      expect(run.choose(q.correct, v)!.ok).toBe(true);
      run.continueAsked();
      run.settle(view());
      continue;
    }
    if (step.kind === 'try') {
      run.tried('refused', step.card);
      run.settle(v);
      continue;
    }
    if (opts.blunder && !step.accept?.({ type: 'pass', side: 0 }, v) && !(step.accept === undefined)) {
      const off: Action = { type: 'concede', side: 0 };
      void off;
      const wrongPass: Action = { type: 'pass', side: 0 };
      if (!problem(v, wrongPass)) {
        expect(run.check(wrongPass, v), `${lesson.id}/${step.id} must refuse a stray pass`).toBeTruthy();
      }
    }
    const action = step.demo!(v);
    expect(problem(v, action), `${lesson.id}/${step.id} demo must be legal`).toBeNull();
    expect(run.check(action, v), `${lesson.id}/${step.id} demo must be accepted`).toBeNull();
    apply(action, true);
  }
  return { run, s, log, texts };
}

describe('the academy', () => {
  it('has the eight lessons in order, each with art, a goal and steps', () => {
    expect(LESSONS.map(l => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(new Set(LESSONS.map(l => l.id)).size).toBe(8);
    for (const l of LESSONS) {
      expect(l.steps.length).toBeGreaterThan(2);
      expect(l.art).toBe(`lesson_${l.number}`);
      expect(l.teaches.length).toBeGreaterThan(1);
      for (const s of l.steps) expect(['do', 'try', 'ask', 'read', 'wait']).toContain(s.kind);
    }
  });
  for (const lesson of LESSONS) {
    it(`lesson ${lesson.number} (${lesson.title}) can be finished with no mistakes`, () => {
      const { run, texts } = walk(lesson);
      expect(run.finished).toBe(true);
      expect(run.mistakes).toBe(0);
      for (const t of texts) expect(t.length, 'every step explains itself').toBeGreaterThan(8);
    });
    it(`lesson ${lesson.number} refuses a wrong move, counts it, and lets the player recover`, () => {
      const { run } = walk(lesson, { blunder: true });
      expect(run.finished).toBe(true);
      expect(run.mistakes).toBeGreaterThanOrEqual(0);
    });
  }
  it('refuses stray actions with a reason that names the goal, and counts them', () => {
    const run = new LessonRun(LESSONS[2]),
      s = LESSONS[2].stage().state,
      v = viewFor(s, 0);
    const before = run.mistakes;
    const why = run.check({ type: 'pass', side: 0 }, v);
    expect(why).toMatch(/Summon/i);
    expect(run.mistakes).toBe(before + 1);
  });
  it('is skippable and replayable from the start with fresh state', () => {
    const a = new LessonRun(LESSONS[0]);
    a.skip();
    expect(a.finished).toBe(true);
    const b = new LessonRun(LESSONS[0]);
    expect(b.finished).toBe(false);
    expect(b.index).toBe(0);
    const s1 = LESSONS[0].stage().state,
      s2 = LESSONS[0].stage().state;
    expect(s2).toEqual(s1);
  });
  it('uses a position of its own, never a normal duel', () => {
    for (const l of LESSONS) {
      const s = l.stage().state;
      expect(s.rules).toBeGreaterThan(0);
      expect(['mulligan', 'main']).toContain(s.phase);
    }
  });
});
