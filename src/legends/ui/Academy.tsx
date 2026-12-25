/** The academy: a path of eight lessons that ends at the graduation duel. Choose a stop to see what it teaches; the finished ones stay lit. */
import { useState, type CSSProperties } from 'react';
import { useStaged } from '../../ui/Stages';
import { ART } from '../content/artList';
import { LESSONS } from '../tutorial/lessons';
import type { Lesson, LessonRun } from '../tutorial/runner';
import type { LegendsSave } from '../save/save';
import { Page, Switch, bgOf } from './Kit';

/** what the duel screen needs to close a lesson */
export interface LessonEnd {
  rewards: string[];
  next: Lesson | null;
  onNext: () => void;
  onReplay: () => void;
  onAcademy: () => void;
}

export function LessonComplete({ run, end }: { run: LessonRun; end: LessonEnd }) {
  const lesson = run.lesson,
    mistakes = run.mistakes,
    staged = useStaged(1700),
    onward = !!end.next && !run.skipped;
  return (
    <div
      className={`lm-verdict lesson ${run.skipped ? 'lost' : 'won'}`}
      data-pad-root=""
      data-testid="lg-lesson-done"
      data-skipped={run.skipped ? '1' : '0'}
      role="dialog"
      aria-label="Lesson complete"
      {...staged}
    >
      <div className="sky" aria-hidden="true" style={ART.has(lesson.art) ? bgOf(lesson.art) : undefined} />
      <section>
        <h2>{run.skipped ? 'Lesson skipped' : 'Lesson complete'}</h2>
        <p className="why">
          <b>{lesson.title}.</b>{' '}
          <span data-testid="lg-lesson-summary">
            {run.skipped
              ? 'You skipped this lesson, so it is not marked complete. You can replay it from the academy at any time.'
              : lesson.done}
          </span>
        </p>
        {!run.skipped && (
          <p className={`mark ${mistakes ? '' : 'clean'}`} data-testid="lg-lesson-mistakes">
            {mistakes === 0 ? 'No mistakes' : `${mistakes} wrong ${mistakes === 1 ? 'move' : 'moves'}. Replay it for a clean run`}
          </p>
        )}
        {end.rewards.length > 0 && (
          <ul data-testid="lg-lesson-rewards">
            {end.rewards.map((r, i) => (
              <li key={r} style={{ '--i': i } as CSSProperties}>
                {r}
              </li>
            ))}
          </ul>
        )}
        <div className="acts">
          {onward && (
            <button type="button" className="kz-b primary" onClick={end.onNext} data-testid="lg-lesson-next" data-pad-default autoFocus>
              Next: {end.next!.title}
            </button>
          )}
          <button
            type="button"
            className={`kz-b ${onward ? '' : 'primary'}`}
            onClick={end.onReplay}
            data-testid="lg-lesson-replay"
            {...(onward ? {} : { 'data-pad-default': true })}
          >
            {run.skipped ? 'Start it again' : 'Replay the lesson'}
          </button>
          <button type="button" className="kz-b" onClick={end.onAcademy} data-testid="lg-lesson-academy" data-pad-cancel>
            Back to the academy
          </button>
        </div>
      </section>
    </div>
  );
}

/** where each stop stands on the path, in percent of the walk */
const STOPS = [
  [8, 84],
  [30, 78],
  [53, 86],
  [77, 79],
  [88, 49],
  [63, 45],
  [38, 50],
  [14, 38],
  [44, 12],
] as const;
const WALK = STOPS.map(([x, y], i) => {
  if (!i) return `M ${x} ${y}`;
  const [a, b] = STOPS[i - 1];
  return `C ${(a + x) / 2} ${b}, ${(a + x) / 2} ${y}, ${x} ${y}`;
});

export function Academy({
  save,
  onLesson,
  onGraduation,
  onCoach,
  onBack,
}: {
  save: LegendsSave;
  onLesson: (id: string) => void;
  onGraduation: () => void;
  onCoach: (on: boolean) => void;
  onBack: () => void;
}) {
  const { done: read, mistakes, graduated } = save.academy,
    done = LESSONS.filter(l => read.includes(l.id)).length,
    all = done === LESSONS.length,
    first = LESSONS.find(l => !read.includes(l.id));
  const [at, setAt] = useState<string>(first?.id ?? 'graduation'),
    l = LESSONS.find(x => x.id === at),
    over = l ? read.includes(l.id) : graduated,
    art = l?.art ?? 'graduation';
  const stop = (id: string, i: number, pic: string, title: string, ok: boolean, clean: boolean) => (
    <button
      key={id}
      type="button"
      className={`stop ${ok ? 'done' : ''} ${(first?.id ?? 'graduation') === id && !ok ? 'next' : ''} ${at === id ? 'on' : ''} ${id === 'graduation' ? 'gate' : ''}`}
      style={{ left: `${STOPS[i][0]}%`, top: `${STOPS[i][1]}%` }}
      aria-pressed={at === id}
      onClick={() => setAt(id)}
      data-testid={id === 'graduation' ? 'lg-graduation-card' : `lg-lesson-card-${id}`}
    >
      <span className="pic" style={ART.has(pic) ? bgOf(pic) : undefined} aria-hidden="true" />
      <i aria-hidden="true">{ok ? '✓' : id === 'graduation' ? '★' : i + 1}</i>
      <b>{title}</b>
      {ok && <small>{id === 'graduation' ? 'Graduated' : clean ? 'Perfect' : 'Done'}</small>}
    </button>
  );
  return (
    <Page
      testId="lg-academy"
      title="The Academy"
      sub={`${done} of ${LESSONS.length} lessons${graduated ? ' · graduated' : ''}`}
      onBack={onBack}
      backTestId="lg-academy-back"
      art="academy_bg"
      className="lm-acad"
      right={<Switch label="Coach hints in duels" checked={save.settings.coach} onChange={onCoach} testId="lg-academy-coach" />}
    >
      <div className="walk" role="group" aria-label="Lessons">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {WALK.slice(1).map((d, i) => (
            <path key={i} d={`M ${STOPS[i].join(' ')} ${d}`} className={i < done ? 'lit' : ''} />
          ))}
        </svg>
        {LESSONS.map((x, i) => stop(x.id, i, x.art, x.title, read.includes(x.id), mistakes[x.id] === 0))}
        {stop('graduation', LESSONS.length, 'graduation', 'Graduation', graduated, true)}
      </div>
      <aside className="lesson" key={at}>
        <div className="pic" style={ART.has(art) ? bgOf(art) : undefined} aria-hidden="true" />
        <h2>{l ? l.title : 'Graduation duel'}</h2>
        <p>
          {l
            ? l.blurb
            : 'A normal duel with your Kai deck against an Initiate. No script and no forced result. Finish it, win or lose, to graduate.'}
        </p>
        {l ? (
          <ul>
            {l.teaches.slice(0, 3).map(t => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : (
          !all && <p className="hint">Best after all eight lessons, but you may start any time.</p>
        )}
        <footer>
          <small>
            {l
              ? `About ${l.minutes} minutes${over && mistakes[l.id] !== undefined ? ` · best run: ${mistakes[l.id] ? `${mistakes[l.id]} wrong` : 'no mistakes'}` : ''}`
              : 'Counts as a real duel'}
          </small>
          <button
            type="button"
            className="kz-b primary"
            onClick={() => (l ? onLesson(l.id) : onGraduation())}
            data-testid={l ? `lg-lesson-start-${l.id}` : 'lg-graduation-start'}
            data-pad-default
          >
            {over ? 'Play it again' : l ? 'Start the lesson' : 'Begin the duel'}
          </button>
        </footer>
      </aside>
    </Page>
  );
}
