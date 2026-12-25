/** A lesson in motion: which step the player is on, what that step accepts, and what has been seen so far. Pure: it reads views and events and never touches the screen. */
import type { Action, GameEvent, View } from '../core/types';
import type { Fixture } from './fixtures';

export interface Quiz {
  question: string;
  options: string[];
  correct: number;
  explain: string;
}
type Text = string | ((v: View) => string);
export interface Step {
  id: string;
  title: string;
  say: Text;
  /** what to do, in one line */ goal: Text;
  hint?: Text;
  /** do: the player acts. try: the player attempts something the rules refuse. ask: a question. read: explanation with a Continue button. wait: the opponent is acting. */
  kind: 'do' | 'try' | 'ask' | 'read' | 'wait';
  accept?: (a: Action, v: View) => boolean;
  refuse?: string;
  /** do/wait: when the step is finished (default: an accepted action happened) */ until?: (v: View, seen: Seen) => boolean;
  /** try: the card to attempt */ card?: string;
  quiz?: (v: View) => Quiz;
  /** the action "Show me" plays for the player */ demo?: (v: View) => Action;
  /** element test ids to point at */ focus?: (v: View) => string[];
}
export interface Lesson {
  id: string;
  number: number;
  title: string;
  blurb: string;
  minutes: number;
  art: string;
  teaches: string[];
  stage: () => Fixture;
  steps: Step[] /** what the opponent does when it is its move; undefined means it passes or keeps */;
  foe?: (v: View) => Action | null;
  done: string;
}
export interface Seen {
  actions: Action[];
  events: GameEvent[];
  tries: { card?: string; reason: string }[];
}
const blank = (): Seen => ({ actions: [], events: [], tries: [] });
export const text = (t: Text, v: View) => (typeof t === 'function' ? t(v) : t);

export class LessonRun {
  index = 0;
  mistakes = 0;
  asked = 0;
  finished = false;
  skipped = false;
  assisted = 0;
  answer: { ok: boolean; text: string } | null = null;
  seen = blank();
  constructor(readonly lesson: Lesson) {}
  get step(): Step {
    return this.lesson.steps[Math.min(this.index, this.lesson.steps.length - 1)];
  }
  get progress() {
    return `${Math.min(this.index + 1, this.lesson.steps.length)}/${this.lesson.steps.length}`;
  }
  /** Why this action is not what the step wants, or null if it is fine. Conceding is always allowed. */
  check(a: Action, v: View): string | null {
    if (a.type === 'concede' || this.finished) return null;
    const s = this.step;
    if (s.kind === 'do' && s.accept?.(a, v)) return null;
    if (s.kind === 'do' && !s.accept && a.type === 'pass') return null;
    this.mistakes++;
    return s.kind === 'do'
      ? (s.refuse ?? 'That is not part of this step. Follow the goal on the left.')
      : s.kind === 'try'
        ? 'Try the card named on the left first.'
        : s.kind === 'ask'
          ? 'Answer the question first.'
          : s.kind === 'read'
            ? 'Read this step, then press Continue.'
            : 'Wait for the opponent.';
  }
  /** an action was applied: events from both sides are seen, only the player's own actions count towards a step */
  record(a: Action, events: GameEvent[], mine = true) {
    if (mine) this.seen.actions.push(a);
    this.seen.events.push(...events);
  }
  /** a hand card was refused by the rules while the player was exploring */
  tried(reason: string, card?: string) {
    this.seen.tries.push({ card, reason });
  }
  /** move forward while the current step is complete */
  settle(v: View) {
    for (let guard = 0; guard < 12 && !this.finished; guard++) {
      const s = this.step;
      let ok = false;
      if (s.kind === 'do') ok = s.until ? s.until(v, this.seen) : this.seen.actions.length > 0;
      else if (s.kind === 'wait') ok = !!s.until?.(v, this.seen);
      else if (s.kind === 'try') ok = this.seen.tries.some(t => t.card === s.card);
      if (!ok) return;
      this.advance();
    }
  }
  advance() {
    this.answer = null;
    this.seen = blank();
    if (this.index + 1 >= this.lesson.steps.length) {
      this.finished = true;
      return;
    }
    this.index++;
  }
  /** read steps: Continue */ next() {
    if (this.step.kind === 'read') this.advance();
  }
  /** ask steps: the player's choice */
  choose(i: number, v: View): { ok: boolean; text: string } | null {
    const s = this.step;
    if (s.kind !== 'ask' || !s.quiz) return null;
    const q = s.quiz(v);
    this.asked++;
    if (i === q.correct) {
      this.answer = { ok: true, text: q.explain };
      return this.answer;
    }
    this.mistakes++;
    this.answer = {
      ok: false,
      text: `Not quite: ${q.options[i]} is not right. Look again at the numbers on the table, then choose again.`,
    };
    return this.answer;
  }
  /** after a correct answer the player presses Continue */
  continueAsked() {
    if (this.step.kind === 'ask' && this.answer?.ok) this.advance();
  }
  skip() {
    this.skipped = true;
    this.finished = true;
  }
}
