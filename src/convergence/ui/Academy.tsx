/** The Academy: a six-chapter illustrated learning path. Lessons run on the real match engine; every goal is a predicate over the live state, so nothing completes by pressing Next. Never forced: it is one tile on the home screen. */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { simulate, type BattleSpec } from '../core/battle';
import { FAM_OF, FAM_UNIT, HERO_FORMS, type HeroId } from '../content/forms';
import { cellId, mirror } from '../core/hex';
import { defOf } from '../content/units';
import {
  LESSONS,
  LESSON,
  formationSig,
  freshCtx,
  lessonMatch,
  lessonTournament,
  type LessonCtx,
  type LessonDef,
  type Snap,
} from '../core/lessons';
import { LESSON_IDS, type LessonId, type Progress } from '../core/progress';
import { newMatch } from '../core/match';
import type { ViewUnit } from '../presentation/Actor';
import type { ArtTables } from '../presentation/art';
import { cvMusic, cvSfx, cvVolume } from '../presentation/audio';
import type { Settings } from '../save/save';
import { MatchScreen } from './MatchScreen';
import { Stage, type StageApi } from './Stage';
import { cvArt, unitPainting } from './kit';
import { Modal } from './Trial';
import { FormsPanel } from './Forms';
import { Act, BackBtn, Page, bg, moveTile } from './Page';

export const lessonStatus = (p: Progress) => {
  const done = LESSON_IDS.filter(l => p.academy[l]).length,
    next = LESSONS.find(l => !p.academy[l.id]) ?? null;
  return { done, next, minutes: LESSONS.filter(l => !p.academy[l.id]).reduce((a, l) => a + l.minutes, 0) };
};

export function Academy({
  art,
  settings,
  onSettings,
  progress,
  onComplete,
  onExit,
  startAt = null,
}: {
  art: ArtTables;
  settings: Settings;
  onSettings: (s: Settings) => void;
  progress: Progress;
  onComplete: (id: LessonId, goals: number) => void;
  onExit: () => void;
  startAt?: LessonId | null;
}) {
  const [active, setActive] = useState<LessonId | null>(null),
    [at, setAt] = useState<LessonId>(() => startAt ?? lessonStatus(progress).next?.id ?? 'recruit'),
    [run, setRun] = useState(0);
  const st = lessonStatus(progress),
    exitLesson = useCallback(() => {
      setActive(null);
    }, []);
  if (active) {
    const lesson = LESSON[active];
    return (
      <LessonRun
        key={`${active}-${run}`}
        art={art}
        settings={settings}
        onSettings={onSettings}
        lesson={lesson}
        done={!!progress.academy[active]}
        onComplete={onComplete}
        onExit={exitLesson}
        onRetry={() => setRun(r => r + 1)}
        onNext={() => {
          const n = LESSONS[lesson.no];
          if (n) {
            setRun(r => r + 1);
            setActive(n.id);
            setAt(n.id);
          } else setActive(null);
        }}
      />
    );
  }
  const l = LESSON[at],
    did = !!progress.academy[at];
  return (
    <Page
      testId="cv-academy"
      label="Convergence Academy"
      className="cm-academy"
      title="Academy"
      scene={cvArt(`academy/lesson${l.no}.webp`)}
      onBack={onExit}
      backId="cv-academy-back"
      right={
        <p className="cm-sum" data-testid="cv-academy-sum">
          <b>{st.done}</b> of 6 lessons done{st.next ? `, about ${st.minutes} minutes left` : ''}
        </p>
      }
    >
      <article className="cm-lesson" key={at}>
        <p className="no">
          Lesson {l.no}
          {did ? ', completed' : st.next?.id === at ? ', next for you' : ''}
        </p>
        <h2>{l.title}</h2>
        <p className="lead">{l.intro}</p>
        <ol>
          {l.goals.map(g => (
            <li key={g.id} className={did ? 'ok' : ''}>
              {g.text}
            </li>
          ))}
        </ol>
        <div className="act">
          <Act
            main
            big
            onClick={() => {
              setActive(at);
              setRun(r => r + 1);
            }}
            data-pad-default
            data-testid="cv-lesson-start"
          >
            {did ? 'Play it again' : 'Start lesson'}
          </Act>
          <small>About {l.minutes} minutes on the real board. You can skip or retry at any time.</small>
        </div>
      </article>
      <ol className="cm-path" aria-label="Lessons" style={{ '--done': st.done } as CSSProperties}>
        {LESSONS.map(x => {
          const done = !!progress.academy[x.id],
            rec = st.next?.id === x.id;
          return (
            <li key={x.id} className={`${done ? 'done' : ''} ${rec ? 'rec' : ''} ${x.id === at ? 'on' : ''}`}>
              <button
                type="button"
                onClick={() => setAt(x.id)}
                aria-pressed={x.id === at}
                data-testid={`cv-lesson-${x.id}`}
                aria-label={`Lesson ${x.no}: ${x.title}. ${done ? 'Completed.' : rec ? 'Recommended next.' : 'Not started.'} About ${x.minutes} minutes.`}
              >
                <img src={cvArt(`academy/chapter${x.no}.webp`)} alt="" />
                <b>{x.title}</b>
                <small>{done ? 'Done' : rec ? 'Next' : `${x.minutes} min`}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </Page>
  );
}

function LessonRun({
  art,
  settings,
  onSettings,
  lesson,
  done,
  onComplete,
  onExit,
  onRetry,
  onNext,
}: {
  art: ArtTables;
  settings: Settings;
  onSettings: (s: Settings) => void;
  lesson: LessonDef;
  done: boolean;
  onComplete: (id: LessonId, goals: number) => void;
  onExit: () => void;
  onRetry: () => void;
  onNext: () => void;
}) {
  const ctx = useRef<LessonCtx>(freshCtx()),
    sticky = useRef(new Set<string>()),
    sent = useRef(false),
    [hidden, setHidden] = useState(false),
    [, tick] = useState(0);
  const session = useMemo(
    () =>
      lesson.kind === 'tournament'
        ? { kind: 'tournament' as const, t: lessonTournament() }
        : { kind: 'lesson' as const, m: lessonMatch(lesson.id), title: lesson.title, foe: 'Training Rival' },
    [lesson],
  );
  const prev = useRef<{ phase: string; round: number }>({ phase: 'prep', round: 1 });
  const update = useCallback(
    (s: Snap) => {
      const c = ctx.current,
        p = prev.current;
      if (s.phase === 'locked' && p.phase !== 'locked') {
        c.readyAether = s.m.seats[0].aether;
        if (!c.sig) c.sig = formationSig(s.m);
      }
      if (s.phase === 'prep' && s.round >= 2 && c.sig && formationSig(s.m) !== c.sig) c.sigChanged = true;
      if (s.did.has('equip')) {
        c.equipped = true;
        if (s.sel !== null) c.selectedAfterEquip = true;
      }
      if (s.did.has('choose')) c.rewardTaken = true;
      prev.current = { phase: s.phase, round: s.round };
      let changed = false;
      for (const g of lesson.goals)
        if (!sticky.current.has(g.id) && g.done(s, c)) {
          sticky.current.add(g.id);
          changed = true;
          cvSfx('buy');
        }
      if (changed) tick(n => n + 1);
    },
    [lesson],
  );
  const finished = sticky.current.size >= lesson.goals.length;
  useEffect(() => {
    if (finished && !sent.current) {
      sent.current = true;
      onComplete(lesson.id, lesson.goals.length);
    }
  }, [finished, lesson, onComplete]);
  const cur = lesson.goals.find(g => !sticky.current.has(g.id)) ?? null;
  const coach = useCallback(
    () => (
      <Coach
        lesson={lesson}
        done={sticky.current}
        cur={cur}
        finished={finished}
        hidden={hidden}
        onHide={() => setHidden(h => !h)}
        onExit={onExit}
        onRetry={onRetry}
        onNext={onNext}
      />
    ),
    [lesson, cur, finished, hidden, onExit, onRetry, onNext, done],
  );
  if (lesson.kind === 'fixture')
    return <AwakeningLesson art={art} settings={settings} lesson={lesson} onSnap={update} coach={coach} onExit={onExit} />;
  return (
    <MatchScreen
      art={art}
      settings={settings}
      onSettings={onSettings}
      session={session}
      onExit={onExit}
      onAgain={onRetry}
      onSnap={update}
      coach={coach}
      focus={() => cur?.focus ?? ''}
      banner={`LESSON ${lesson.no} · ${lesson.title.toUpperCase()}`}
    />
  );
}

function Coach({
  lesson,
  done,
  cur,
  finished,
  hidden,
  onHide,
  onExit,
  onRetry,
  onNext,
}: {
  lesson: LessonDef;
  done: ReadonlySet<string>;
  cur: LessonDef['goals'][number] | null;
  finished: boolean;
  hidden: boolean;
  onHide: () => void;
  onExit: () => void;
  onRetry: () => void;
  onNext: () => void;
}) {
  const [more, setMore] = useState(false),
    [open, setOpen] = useState(false);
  const idx = lesson.goals.findIndex(g => g.id === cur?.id) + 1;
  if (finished && !hidden)
    return (
      <aside className="cm-coach done" role="status" data-testid="cv-lesson-done">
        <img src={cvArt(`academy/chapter${lesson.no}.webp`)} alt="" />
        <div>
          <small>Lesson {lesson.no} complete</small>
          <h2>{lesson.title}</h2>
          <p>All {lesson.goals.length} goals done on the real board.</p>
        </div>
        <div className="acts">
          {lesson.no < 6 && (
            <Act main onClick={onNext} data-testid="cv-lesson-next">
              Next lesson
            </Act>
          )}
          <Act onClick={onExit} data-testid="cv-lesson-hub">
            Academy
          </Act>
          <Act onClick={onHide}>Keep playing</Act>
        </div>
      </aside>
    );
  if (finished)
    return (
      <button type="button" className="cm-coachmini" onClick={onHide} data-testid="cv-lesson-show">
        Lesson complete: what next?
      </button>
    );
  return (
    <aside
      className="cm-coach"
      role="status"
      aria-label={`Lesson ${lesson.no}: ${lesson.title}`}
      data-testid="cv-coach"
      data-goal={cur?.id}
    >
      <header>
        <small>{lesson.title}</small>
        <span className="dots" aria-label={`Goal ${idx} of ${lesson.goals.length}`}>
          {lesson.goals.map(g => (
            <i key={g.id} className={done.has(g.id) ? 'ok' : g.id === cur?.id ? 'cur' : ''} />
          ))}
        </span>
      </header>
      <p className="goal" key={cur?.id}>
        {cur?.text}
      </p>
      {more && <p className="detail">{cur?.detail}</p>}
      {open && (
        <ol>
          {lesson.goals.map(g => (
            <li key={g.id} className={done.has(g.id) ? 'ok' : g.id === cur?.id ? 'cur' : ''}>
              {g.text}
            </li>
          ))}
        </ol>
      )}
      <div className="acts">
        <button type="button" onClick={() => setMore(m => !m)} aria-expanded={more}>
          {more ? 'Less' : 'Why?'}
        </button>
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}>
          Goals
        </button>
        <button type="button" onClick={onRetry} data-testid="cv-lesson-retry">
          Retry
        </button>
        <button type="button" onClick={onNext} data-testid="cv-lesson-skip">
          Skip
        </button>
        <button type="button" onClick={onExit}>
          Academy
        </button>
      </div>
    </aside>
  );
}

/** Lesson 5: a deterministic guided fixture with the real hero, matched familiar and rules. Resonance and Bond start high so the rare moments appear; real matches earn them. */
const heroesNow = (): readonly HeroId[] => Object.keys(HERO_FORMS);
function AwakeningLesson({
  art,
  settings,
  lesson,
  onSnap,
  coach,
  onExit,
}: {
  art: ArtTables;
  settings: Settings;
  lesson: LessonDef;
  onSnap: (s: Snap) => void;
  coach: (s: Snap) => React.ReactNode;
  onExit: () => void;
}) {
  return (
    <Stage
      art={art}
      defs={['kai', 'ren', 'sora', 'vex', 'kit', 'fledgling', 'wyrmling', 'guardian', 'aegis', 'bruiser', 'pursuer', 'cantor']}
      settings={settings}
      slim
      className="practice academy"
    >
      {api => <AwakenBody api={api} settings={settings} lesson={lesson} onSnap={onSnap} coach={coach} onExit={onExit} />}
    </Stage>
  );
}
function AwakenBody({
  api,
  settings,
  lesson,
  onSnap,
  coach,
  onExit,
}: {
  api: StageApi;
  settings: Settings;
  lesson: LessonDef;
  onSnap: (s: Snap) => void;
  coach: (s: Snap) => React.ReactNode;
  onExit: () => void;
}) {
  const { scene, layout } = api,
    [hero, setHero] = useState<HeroId | null>(null),
    [mode, setMode] = useState<'pick' | 'run' | 'done'>('pick'),
    [note, setNote] = useState(''),
    did = useRef(new Set<string>()),
    dummy = useMemo(() => newMatch(1, 2), []),
    [, bump] = useState(0),
    [forms, setForms] = useState(false);
  useEffect(() => {
    cvVolume(settings);
  }, [settings]);
  useEffect(() => {
    cvMusic(!settings.mute && settings.music > 0);
    return () => cvMusic(false);
  }, [settings.mute, settings.music]);
  const snap = (): Snap => ({
    m: dummy,
    phase: mode === 'pick' ? 'prep' : mode === 'run' ? 'combat' : 'result',
    sel: null,
    did: did.current,
    scouting: null,
    won: null,
    round: 1,
  });
  useEffect(() => {
    onSnap(snap()); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  });
  const specs = (h: HeroId): BattleSpec[] => [
    { uid: 1, def: h, rank: 1, side: 0, cell: cellId(3, 5) },
    { uid: 2, def: FAM_UNIT[FAM_OF[h]], rank: 1, side: 0, cell: cellId(2, 6) },
    { uid: 3, def: 'aegis', rank: 1, side: 0, cell: cellId(4, 4) },
    { uid: 4, def: 'cantor', rank: 1, side: 0, cell: cellId(4, 7) },
    { uid: 101, def: 'bruiser', rank: 2, side: 1, cell: mirror(cellId(3, 4)) },
    { uid: 102, def: 'aegis', rank: 2, side: 1, cell: mirror(cellId(2, 5)) },
    { uid: 103, def: 'pursuer', rank: 2, side: 1, cell: mirror(cellId(4, 5)) },
    { uid: 104, def: 'cantor', rank: 2, side: 1, cell: mirror(cellId(3, 7)) },
  ];
  const show = (h: HeroId) => {
    setHero(h);
    did.current.add('hero');
    setNote('');
    const v: ViewUnit[] = specs(h)
      .filter(s => s.side === 0)
      .map(s => ({ uid: s.uid, def: s.def, rank: s.rank, side: s.side, cell: s.cell }));
    scene?.setUnits(v, {});
    cvSfx('place');
    bump(n => n + 1);
  };
  const start = () => {
    if (!hero || !scene) return;
    const sp = specs(hero),
      r = simulate(sp, 2025, { form0: { 1: 0 }, res0: { 1: 100 }, bond0: { 1: 100 } }),
      view: ViewUnit[] = sp.map(s => ({ uid: s.uid, def: s.def, rank: s.rank, side: s.side, cell: s.cell, stage: 0 }));
    const awake = r.events.some(e => e.kind === 'form' && e.dur > 0 && e.actor === 1),
      fused = r.events.some(e => e.kind === 'merge' && e.target === 1);
    setMode('run');
    setNote('');
    scene.play(r, view, () => {
      if (awake) did.current.add('awakened');
      if (fused) did.current.add('fused');
      setMode('done');
      setNote(
        awake
          ? fused
            ? `${defOf(hero).name} awakened through its forms, then fused with its familiar.`
            : `${defOf(hero).name} awakened, but did not fuse in this fight.`
          : 'No awakening happened in this fight.',
      );
      cvSfx('win');
      bump(n => n + 1);
    });
    scene.setSpeed(settings.speed);
  };
  const again = () => {
    setMode('pick');
    if (hero) show(hero);
  };
  const partner = hero ? defOf(FAM_UNIT[FAM_OF[hero]]).name : '',
    compact = layout.compact,
    choose = (h: HeroId) => {
      if (mode !== 'run') show(h);
    };
  const heroes = (
    <div className="cm-heroes" role="radiogroup" aria-label="Hero" onKeyDown={moveTile}>
      {heroesNow().map((h, i) => (
        <button
          key={h}
          type="button"
          role="radio"
          aria-checked={hero === h}
          className={hero === h ? 'on' : ''}
          style={{ ...bg(unitPainting(h)), '--i': i } as CSSProperties}
          onClick={() => choose(h)}
          data-testid={`cv-hero-${h}`}
        >
          <b>{defOf(h).name}</b>
          {!compact && <small>with {defOf(FAM_UNIT[FAM_OF[h]]).name}</small>}
        </button>
      ))}
    </div>
  );
  const rule = (
    <p className="rule">
      <b>Rank is not form.</b> Stars come from combining three copies. A form comes from Resonance earned in the fight, and resets every
      round.
    </p>
  );
  return (
    <main
      className={`cm cv-play cm-lab awaken ${compact ? 'tight' : ''}`}
      data-testid="cv-awaken"
      data-coach={mode === 'pick' ? (hero ? 'stage' : 'heroes') : 'stage'}
      style={
        { '--top': `${layout.insets.top}px`, '--bottom': `${layout.insets.bottom}px`, '--w': `${layout.sideW + 30}px` } as CSSProperties
      }
      aria-label="Academy lesson: Awakening and bond"
    >
      <header className="cm-lab-top">
        <BackBtn onClick={onExit} label="Academy" testId="cv-leave" />
        <h1>{lesson.title}</h1>
        <p className="say" role="status" data-testid="cv-awaken-note">
          {note ||
            (mode === 'run'
              ? 'Watch the hero awaken, then fuse.'
              : hero
                ? `${defOf(hero).name} and ${partner} start with full Resonance and Bond, only in this lesson.`
                : '')}
        </p>
      </header>
      {!compact && mode !== 'run' && (
        <aside className="cm-lab-side left" aria-label="Choose a hero">
          {heroes}
        </aside>
      )}
      {!compact && mode !== 'run' && (
        <aside className="cm-lab-side right" aria-label="Forms">
          {hero ? (
            <FormsPanel def={hero} partnerOnBoard />
          ) : (
            <section className="team">
              <h2>Every form</h2>
              <p>Choose a hero to see each form it can reach.</p>
            </section>
          )}
          {rule}
        </aside>
      )}
      <footer className={`cm-lab-dock ${mode === 'pick' && compact ? 'arrange' : ''}`}>
        {mode !== 'run' && compact && heroes}
        <div className="row">
          {hero && compact && mode !== 'run' && (
            <Act onClick={() => setForms(true)} data-testid="cv-awaken-forms">
              Its forms
            </Act>
          )}
          {mode === 'pick' && (
            <Act main big={!compact} onClick={start} why={hero ? undefined : 'Choose a hero first.'} data-testid="cv-awaken-start">
              Start the fight
            </Act>
          )}
          {mode === 'done' && (
            <Act main big={!compact} onClick={again} data-testid="cv-awaken-again">
              Try another hero
            </Act>
          )}
        </div>
      </footer>
      {forms && hero && (
        <Modal title={`${defOf(hero).name}'s forms`} size="l" onClose={() => setForms(false)}>
          <div className="cm cm-formsheet">
            <FormsPanel def={hero} partnerOnBoard />
            {rule}
          </div>
        </Modal>
      )}
      {coach(snap())}
    </main>
  );
}
