/** The tutor beside the table: lesson steps with a goal, a hint and "show me", quiz questions, the completion card, and the optional one-line coach for ordinary duels. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ART } from '../content/artList';
import { text, type LessonRun } from '../tutorial/runner';
import type { Hint } from '../tutorial/coach';
import type { DuelController } from '../presentation/controller';
import { artUrl } from './Kit';

export function Tutor({ small = false }: { small?: boolean }) {
  return (
    <span className={`lg-tutor ${small ? 'small' : ''}`} aria-hidden="true">
      {ART.has('tutor') ? <img src={artUrl('tutor')} alt="" draggable={false} /> : <i>✦</i>}
    </span>
  );
}

/** The lesson panel. It only reads the run and calls the controller; the rules stay in the engine. */
export function LessonCoach({ ctl, onSkip, onExit }: { ctl: DuelController; onSkip: () => void; onExit: () => void }) {
  useSyncExternalStore(ctl.subscribe, () => ctl.version);
  const run = ctl.run as LessonRun,
    view = ctl.view,
    step = run.step,
    [hint, setHint] = useState(false),
    go = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setHint(false);
  }, [run.index]);
  useEffect(() => {
    go.current?.focus();
  }, [run.index, run.answer?.ok]);
  const quiz = step.kind === 'ask' && step.quiz ? step.quiz(view) : null,
    ready = step.kind === 'read' || (step.kind === 'ask' && run.answer?.ok);
  return (
    <aside className="lg-coach lesson" data-testid="lg-coach" data-step={step.id} data-kind={step.kind} aria-label="Lesson">
      <header>
        <Tutor small />
        <span>
          <b>{run.lesson.title}</b>
        </span>
      </header>
      <div className="lg-steps" aria-hidden="true">
        {run.lesson.steps.map((s, i) => (
          <u key={s.id} className={i < run.index ? 'done' : i === run.index ? 'now' : ''} />
        ))}
      </div>
      <h3 data-testid="lg-coach-title">{step.title}</h3>
      <p className="say" data-testid="lg-coach-say">
        {text(step.say, view)}
      </p>
      {step.kind !== 'ask' && (
        <p className="goal" data-testid="lg-coach-goal">
          {text(step.goal, view)}
        </p>
      )}
      {quiz && (
        <div className="quiz" role="group" aria-label={quiz.question}>
          <p className="goal">{quiz.question}</p>
          <div>
            {quiz.options.map((o, i) => (
              <button
                key={o}
                type="button"
                className="kz-b"
                onClick={() => ctl.choose(i)}
                disabled={!!run.answer?.ok}
                data-testid={`lg-quiz-${i}`}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      )}
      {run.answer && (
        <p className={`answer ${run.answer.ok ? 'ok' : 'no'}`} role="status" data-testid="lg-coach-answer">
          {run.answer.text}
        </p>
      )}
      {hint && step.hint && (
        <p className="tip" data-testid="lg-coach-hint">
          {text(step.hint, view)}
        </p>
      )}
      {ctl.notice && !run.answer && (
        <p className="refused" role="alert" data-testid="lg-coach-refused">
          {ctl.notice}
        </p>
      )}
      <div className="row">
        {ready && (
          <button
            ref={go}
            type="button"
            className="kz-b primary"
            onClick={() => ctl.proceed()}
            data-testid="lg-coach-next"
            data-pad-default
          >
            Continue
          </button>
        )}
        {step.hint && !ready && (
          <button type="button" className="kz-b" onClick={() => setHint(h => !h)} data-testid="lg-coach-hintbtn" aria-pressed={hint}>
            Hint
          </button>
        )}
        {!ready && step.kind !== 'wait' && (
          <button type="button" className="kz-b" onClick={() => ctl.demo()} data-testid="lg-coach-show">
            Show me
          </button>
        )}
      </div>
      <footer>
        <button type="button" onClick={onSkip} data-testid="lg-coach-skip">
          Skip lesson
        </button>
        <button type="button" onClick={onExit} data-testid="lg-coach-exit">
          Leave
        </button>
      </footer>
    </aside>
  );
}

/** The ordinary-duel coach: one short line, dismissible, and switched off in Options. */
export function CoachHint({ hint, onClose, onOff }: { hint: Hint; onClose: () => void; onOff: () => void }) {
  return (
    <p className="lg-coach tip" role="status" data-testid="lg-coach-line" data-hint={hint.id}>
      <Tutor small />
      <span>{hint.text}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss this hint" data-testid="lg-coach-close">
        ×
      </button>
      <button type="button" className="off" onClick={onOff} data-testid="lg-coach-off">
        Turn hints off
      </button>
    </p>
  );
}
