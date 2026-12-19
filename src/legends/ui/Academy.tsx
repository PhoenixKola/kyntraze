/** The academy: the eight lessons and the graduation duel, with the tutor, your progress and a completion card after each lesson. */
import { useEffect } from 'react';
import { ART } from '../content/artList';
import { LESSONS } from '../tutorial/lessons';
import type { Lesson, LessonRun } from '../tutorial/runner';
import type { LegendsSave } from '../save/save';
import { artUrl } from './Card';
import { Tutor } from './Coach';

/** what the duel screen needs to close a lesson */
export interface LessonEnd { rewards: string[]; next: Lesson | null; onNext: () => void; onReplay: () => void; onAcademy: () => void }

const ring = (done: number, total: number) => {
  const r = 44,
    c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" className="lg-ring" role="img" aria-label={`${done} of ${total} lessons complete`}>
      <circle cx="50" cy="50" r={r} className="track" />
      <circle cx="50" cy="50" r={r} className="fill" strokeDasharray={`${(c * done) / total} ${c}`} transform="rotate(-90 50 50)" />
      <text x="50" y="47" textAnchor="middle" className="n">
        {done}/{total}
      </text>
      <text x="50" y="64" textAnchor="middle" className="l">
        LESSONS
      </text>
    </svg>
  );
};

export function LessonComplete({ run, end }: { run: LessonRun; end: LessonEnd }) {
  const lesson = run.lesson, mistakes = run.mistakes;
  return <div className="lg-overlay lg-complete" data-pad-root="" data-testid="lg-lesson-done" data-skipped={run.skipped ? '1' : '0'}><section className="lg-modal complete" role="dialog" aria-label="Lesson complete">
    <div className="card-art" style={ART.has(lesson.art) ? { backgroundImage: `url(${artUrl(lesson.art)})` } : undefined} aria-hidden="true"><span>{run.skipped ? 'LESSON SKIPPED' : 'LESSON COMPLETE'}</span></div>
    <h2>{lesson.title}</h2>
    <p data-testid="lg-lesson-summary">{run.skipped ? 'You skipped this lesson, so it is not marked complete. You can replay it from the academy at any time.' : lesson.done}</p>
    {!run.skipped && <p className="medal" data-testid="lg-lesson-mistakes">{mistakes === 0 ? '★ No mistakes' : `${mistakes} wrong ${mistakes === 1 ? 'move' : 'moves'}, replay to improve`}</p>}
    {end.rewards.length > 0 && <ul className="lg-rewards" data-testid="lg-lesson-rewards">{end.rewards.map(r => <li key={r}>{r}</li>)}</ul>}
    <div className="lg-column">
      {end.next && !run.skipped && <button type="button" className="lg-btn primary" onClick={end.onNext} data-testid="lg-lesson-next" data-pad-default autoFocus>NEXT: {end.next.title}</button>}
      <button type="button" className={`lg-btn ${end.next && !run.skipped ? '' : 'primary'}`} onClick={end.onReplay} data-testid="lg-lesson-replay" {...(end.next && !run.skipped ? {} : { 'data-pad-default': true })}>{run.skipped ? 'START IT AGAIN' : 'REPLAY THE LESSON'}</button>
      <button type="button" className="lg-btn quiet" onClick={end.onAcademy} data-testid="lg-lesson-academy" data-pad-cancel>BACK TO THE ACADEMY</button>
    </div></section></div>;
}

export function Academy({ save, onLesson, onGraduation, onCoach, onBack }: { save: LegendsSave; onLesson: (id: string) => void; onGraduation: () => void; onCoach: (on: boolean) => void; onBack: () => void }) {
  const done = LESSONS.filter(l => save.academy.done.includes(l.id)).length, all = done === LESSONS.length;
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onBack(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onBack]);
  const first = LESSONS.find(l => !save.academy.done.includes(l.id));
  return <main className="lg-academy" data-testid="lg-academy">
    <div className="lg-academy-bg" aria-hidden="true" style={ART.has('academy_bg') ? { backgroundImage: `url(${artUrl('academy_bg')})` } : undefined}/>
    <aside className="lg-academy-side">
      <Tutor/>
      <h1>THE ACADEMY</h1>
      <p>Short, real mini-duels from set positions. Every lesson can be skipped and replayed, and none of them touches your duel record.</p>
      {ring(done, LESSONS.length)}
      <label className="chk"><input type="checkbox" checked={save.settings.coach} onChange={e => onCoach(e.target.checked)} data-testid="lg-academy-coach"/>Coach hints in normal duels</label>
      <button type="button" className="lg-btn quiet" onClick={onBack} data-testid="lg-academy-back" data-pad-cancel>← LEGENDS TITLE</button>
    </aside>
    <section className="lg-lessons" aria-label="Lessons">
      {LESSONS.map(l => { const d = save.academy.done.includes(l.id), m = save.academy.mistakes[l.id]; return <article key={l.id} className={`lg-lesson ${d ? 'done' : ''} ${first?.id === l.id ? 'next' : ''}`} data-testid={`lg-lesson-card-${l.id}`}>
        <div className="art" style={ART.has(l.art) ? { backgroundImage: `url(${artUrl(l.art)})` } : undefined} aria-hidden="true"><b>{l.number}</b>{d && <em>{m === 0 ? '★ PERFECT' : '✓ DONE'}</em>}</div>
        <div className="body"><h3>{l.title}</h3><p>{l.blurb}</p><ul>{l.teaches.slice(0, 3).map(t => <li key={t}>{t}</li>)}</ul></div>
        <footer><small>{l.minutes} min{d && m !== undefined ? ` · best: ${m === 0 ? 'no mistakes' : `${m} wrong`}` : ''}</small>
          <button type="button" className={`lg-btn ${first?.id === l.id ? 'primary' : ''}`} onClick={() => onLesson(l.id)} data-testid={`lg-lesson-start-${l.id}`} {...(first?.id === l.id ? { 'data-pad-default': true } : {})}>{d ? 'REPLAY' : first?.id === l.id ? 'START' : 'OPEN'}</button></footer>
      </article>; })}
      <article className={`lg-lesson grad ${save.academy.graduated ? 'done' : ''}`} data-testid="lg-graduation-card">
        <div className="art" style={ART.has('graduation') ? { backgroundImage: `url(${artUrl('graduation')})` } : undefined} aria-hidden="true"><b>★</b>{save.academy.graduated && <em>✓ GRADUATED</em>}</div>
        <div className="body"><h3>Graduation duel</h3><p>A normal duel with your Kai deck against an Initiate. No script and no forced result. Finish it, win or lose, to graduate.</p>{!all && <small className="lock">Best after all eight lessons, but you may start any time.</small>}</div>
        <footer><small>Counts as a real duel</small><button type="button" className={`lg-btn ${all && !save.academy.graduated ? 'primary' : ''}`} onClick={onGraduation} data-testid="lg-graduation-start">{save.academy.graduated ? 'PLAY AGAIN' : 'BEGIN'}</button></footer>
      </article>
    </section>
  </main>;
}
