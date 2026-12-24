/** The Academy: a six-chapter illustrated learning path. Lessons run on the real match engine; every goal is a predicate over the live state, so nothing completes by pressing Next. Never forced: it is one tile on the home screen. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { simulate, type BattleSpec } from '../core/battle';
import { FAM_OF, FAM_UNIT, HERO_FORMS, type HeroId } from '../content/forms';
import { cellId, mirror } from '../core/hex';
import { defOf } from '../content/units';
import { LESSONS, LESSON, formationSig, freshCtx, lessonMatch, lessonTournament, type LessonCtx, type LessonDef, type Snap } from '../core/lessons';
import { LESSON_IDS, type LessonId, type Progress } from '../core/progress';
import { newMatch } from '../core/match';
import type { ViewUnit } from '../presentation/Actor';
import type { ArtTables } from '../presentation/art';
import { cvMusic, cvSfx, cvVolume } from '../presentation/audio';
import type { Settings } from '../save/save';
import { MatchScreen } from './MatchScreen';
import { Stage, type StageApi } from './Stage';
import { Btn, Portrait, cvArt } from './kit';
import { FormsPanel } from './Forms';
import { Modal } from './Trial';

export const lessonStatus = (p: Progress) => { const done = LESSON_IDS.filter(l => p.academy[l]).length, next = LESSONS.find(l => !p.academy[l.id]) ?? null; return { done, next, minutes: LESSONS.filter(l => !p.academy[l.id]).reduce((a, l) => a + l.minutes, 0) }; };

export function Academy({ art, settings, onSettings, progress, onComplete, onExit, startAt = null }: { art: ArtTables; settings: Settings; onSettings: (s: Settings) => void; progress: Progress; onComplete: (id: LessonId, goals: number) => void; onExit: () => void; startAt?: LessonId | null }) {
  const [active, setActive] = useState<LessonId | null>(null), [intro, setIntro] = useState<LessonId | null>(startAt), [run, setRun] = useState(0);
  const st = lessonStatus(progress), exitLesson = useCallback(() => { setActive(null); }, []);
  if (active) { const lesson = LESSON[active]; return <LessonRun key={`${active}-${run}`} art={art} settings={settings} onSettings={onSettings} lesson={lesson} done={!!progress.academy[active]} onComplete={onComplete} onExit={exitLesson} onRetry={() => setRun(r => r + 1)} onNext={() => { const n = LESSONS[lesson.no]; if (n) { setRun(r => r + 1); setActive(n.id); } else setActive(null); }}/>; }
  return (
    <main className="cv-academy" data-testid="cv-academy" aria-label="Convergence Academy">
      <div className="cv-acad-bg" style={{ backgroundImage: `url(${cvArt('academy/hall.webp')})` }} aria-hidden="true" />
      <div className="cv-menu-shade" aria-hidden="true" />
      <header className="cv-acad-top">
        <Btn v="quiet" onClick={onExit} data-pad-cancel data-testid="cv-academy-back">
          ‹ BACK
        </Btn>
        <div>
          <p className="cv-eyebrow">
            <i />
            ACADEMY
          </p>
          <h1>THE LEARNING PATH</h1>
        </div>
        <div className="cv-acad-sum" data-testid="cv-academy-sum">
          <b>
            {st.done}
            <small>/6</small>
          </b>
          <span>lessons complete{st.next ? ` · about ${st.minutes} min left` : ' · well done'}</span>
          <i className="bar" aria-hidden="true">
            <u style={{ width: `${(st.done / 6) * 100}%` }} />
          </i>
        </div>
      </header>
      <p className="cv-acad-lede">
        {st.done === 0
          ? 'New here? Start with lesson 1. Each lesson is a short guided match on the real board, and none of this is required to play.'
          : st.next
            ? `Next up: ${st.next.title}. Replay any lesson whenever you like.`
            : 'You have completed the Academy. Replay any lesson to refresh a skill.'}
      </p>
      <ol className="cv-path" aria-label="Lessons">
        {LESSONS.map(l => {
          const done = !!progress.academy[l.id],
            rec = st.next?.id === l.id;
          return (
            <li key={l.id} className={`${done ? 'done' : ''} ${rec ? 'rec' : ''}`} style={{ ['--n' as string]: l.no }}>
              <button
                type="button"
                onClick={() => setIntro(l.id)}
                data-testid={`cv-lesson-${l.id}`}
                aria-label={`Lesson ${l.no}: ${l.title}. ${done ? 'Completed.' : rec ? 'Recommended next.' : 'Not started.'} About ${l.minutes} minutes.`}
              >
                <span className="art" style={{ backgroundImage: `url(${cvArt(`academy/lesson${l.no}.webp`)})` }} aria-hidden="true" />
                <span className="shade" aria-hidden="true" />
                <span className="crest" style={{ backgroundImage: `url(${cvArt(`academy/chapter${l.no}.webp`)})` }} aria-hidden="true">
                  {done && <em>✓</em>}
                </span>
                <span className="txt">
                  <small>
                    LESSON {l.no}
                    {rec ? ' · RECOMMENDED' : ''}
                  </small>
                  <b>{l.title}</b>
                  <span>{l.blurb}</span>
                  <em>
                    {l.goals.length} goals · {l.minutes} min
                  </em>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {intro && (
        <Modal
          title={LESSON[intro].title}
          kicker={`Lesson ${LESSON[intro].no}`}
          onClose={() => setIntro(null)}
          actions={
            <>
              <button type="button" className="kz-b" onClick={() => setIntro(null)} data-pad-cancel>
                Not now
              </button>
              <button
                type="button"
                className="kz-b primary"
                onClick={() => {
                  setActive(intro);
                  setIntro(null);
                  setRun(r => r + 1);
                }}
                data-pad-default
                data-testid="cv-lesson-start"
              >
                {progress.academy[intro] ? 'Replay lesson' : 'Start lesson'}
              </button>
            </>
          }
        >
          <div className="cv-lessonintro">
            <div className="art" style={{ backgroundImage: `url(${cvArt(`academy/lesson${LESSON[intro].no}.webp`)})` }} aria-hidden="true" />
            <div>
              <p className="cv-lede">{LESSON[intro].intro}</p>
              <ol className="cv-goals">
                {LESSON[intro].goals.map(g => (
                  <li key={g.id}>{g.text}</li>
                ))}
              </ol>
              <p className="cv-sub">
                About {LESSON[intro].minutes} minutes. You can skip, go back or retry at any time.{progress.academy[intro] ? ' Already completed.' : ''}
              </p>
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}

function LessonRun({ art, settings, onSettings, lesson, done, onComplete, onExit, onRetry, onNext }: { art: ArtTables; settings: Settings; onSettings: (s: Settings) => void; lesson: LessonDef; done: boolean; onComplete: (id: LessonId, goals: number) => void; onExit: () => void; onRetry: () => void; onNext: () => void }) {
  const ctx = useRef<LessonCtx>(freshCtx()), sticky = useRef(new Set<string>()), sent = useRef(false), [hidden, setHidden] = useState(false), [, tick] = useState(0);
  const session = useMemo(() => (lesson.kind === 'tournament' ? { kind: 'tournament' as const, t: lessonTournament() } : { kind: 'lesson' as const, m: lessonMatch(lesson.id), title: lesson.title, foe: 'Training Rival' }), [lesson]);
  const prev = useRef<{ phase: string; round: number }>({ phase: 'prep', round: 1 });
  const update = useCallback((s: Snap) => {
    const c = ctx.current, p = prev.current;
    if (s.phase === 'locked' && p.phase !== 'locked') { c.readyAether = s.m.seats[0].aether; if (!c.sig) c.sig = formationSig(s.m); }
    if (s.phase === 'prep' && s.round >= 2 && c.sig && formationSig(s.m) !== c.sig) c.sigChanged = true;
    if (s.did.has('equip')) { c.equipped = true; if (s.sel !== null) c.selectedAfterEquip = true; }
    if (s.did.has('choose')) c.rewardTaken = true;
    prev.current = { phase: s.phase, round: s.round };
    let changed = false; for (const g of lesson.goals) if (!sticky.current.has(g.id) && g.done(s, c)) { sticky.current.add(g.id); changed = true; cvSfx('buy'); }
    if (changed) tick(n => n + 1);
  }, [lesson]);
  const finished = sticky.current.size >= lesson.goals.length;
  useEffect(() => { if (finished && !sent.current) { sent.current = true; onComplete(lesson.id, lesson.goals.length); } }, [finished, lesson, onComplete]);
  const cur = lesson.goals.find(g => !sticky.current.has(g.id)) ?? null;
  const coach = useCallback(() => <Coach lesson={lesson} done={sticky.current} cur={cur} finished={finished} hidden={hidden} onHide={() => setHidden(h => !h)} onExit={onExit} onRetry={onRetry} onNext={onNext}/>, [lesson, cur, finished, hidden, onExit, onRetry, onNext, done]);
  if (lesson.kind === 'fixture') return <AwakeningLesson art={art} settings={settings} lesson={lesson} onSnap={update} coach={coach} onExit={onExit}/>;
  return <MatchScreen art={art} settings={settings} onSettings={onSettings} session={session} onExit={onExit} onAgain={onRetry} onSnap={update} coach={coach} focus={() => cur?.focus ?? ''} banner={`LESSON ${lesson.no} · ${lesson.title.toUpperCase()}`}/>;
}

function Coach({ lesson, done, cur, finished, hidden, onHide, onExit, onRetry, onNext }: { lesson: LessonDef; done: ReadonlySet<string>; cur: LessonDef['goals'][number] | null; finished: boolean; hidden: boolean; onHide: () => void; onExit: () => void; onRetry: () => void; onNext: () => void }) {
  const [more, setMore] = useState(false), [open, setOpen] = useState(false);
  const idx = lesson.goals.findIndex(g => g.id === cur?.id) + 1;
  if (finished && !hidden) return <aside className="cv-coachcard done" role="status" data-testid="cv-lesson-done"><div className="crest" style={{ backgroundImage: `url(${cvArt(`academy/chapter${lesson.no}.webp`)})` }} aria-hidden="true"/><div><small>LESSON {lesson.no} COMPLETE</small><b>{lesson.title}</b><p>All {lesson.goals.length} goals done on the real board.</p></div>
    <div className="acts">{lesson.no < 6 && <Btn v="primary" onClick={onNext} data-testid="cv-lesson-next">NEXT LESSON</Btn>}<Btn onClick={onExit} data-testid="cv-lesson-hub">ACADEMY</Btn><Btn v="quiet" onClick={onHide}>KEEP PLAYING</Btn></div></aside>;
  if (finished) return <button type="button" className="cv-coachmini" onClick={onHide} data-testid="cv-lesson-show">LESSON COMPLETE · OPTIONS</button>;
  return (
    <aside className="cv-coachcard" role="status" aria-label={`Lesson ${lesson.no}: ${lesson.title}`} data-testid="cv-coach" data-goal={cur?.id}>
      <div className="head">
        <small>
          LESSON {lesson.no} · {lesson.title.toUpperCase()}
        </small>
        <span className="dots" aria-label={`Goal ${idx} of ${lesson.goals.length}`}>
          {lesson.goals.map(g => (
            <i key={g.id} className={done.has(g.id) ? 'ok' : g.id === cur?.id ? 'cur' : ''} />
          ))}
        </span>
      </div>
      <p className="goal">
        <b>{idx}.</b> {cur?.text}
      </p>
      {more && <p className="detail">{cur?.detail}</p>}
      <div className="acts">
        <Btn v="quiet" onClick={() => setMore(m => !m)} aria-expanded={more}>
          {more ? 'LESS' : 'WHY?'}
        </Btn>
        <Btn v="quiet" onClick={() => setOpen(o => !o)} aria-expanded={open}>
          GOALS
        </Btn>
        <Btn v="quiet" onClick={onRetry} data-testid="cv-lesson-retry">
          RETRY
        </Btn>
        <Btn v="quiet" onClick={onNext} data-testid="cv-lesson-skip">
          SKIP
        </Btn>
        <Btn v="quiet" onClick={onExit}>
          ACADEMY
        </Btn>
      </div>
      {open && (
        <ol className="list">
          {lesson.goals.map(g => (
            <li key={g.id} className={done.has(g.id) ? 'ok' : ''}>
              <span aria-hidden="true">{done.has(g.id) ? '✓' : '○'}</span>
              {g.text}
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}

/** Lesson 5: a deterministic guided fixture with the real hero, matched familiar and rules. Resonance and Bond start high so the rare moments appear; real matches earn them. */
const heroesNow = (): readonly HeroId[] => Object.keys(HERO_FORMS);
function AwakeningLesson({ art, settings, lesson, onSnap, coach, onExit }: { art: ArtTables; settings: Settings; lesson: LessonDef; onSnap: (s: Snap) => void; coach: (s: Snap) => React.ReactNode; onExit: () => void }) {
  return <Stage art={art} defs={['kai', 'ren', 'sora', 'vex', 'kit', 'fledgling', 'wyrmling', 'guardian', 'aegis', 'bruiser', 'pursuer', 'cantor']} settings={settings} slim className="practice academy">{api => <AwakenBody api={api} settings={settings} lesson={lesson} onSnap={onSnap} coach={coach} onExit={onExit}/>}</Stage>;
}
function AwakenBody({ api, settings, lesson, onSnap, coach, onExit }: { api: StageApi; settings: Settings; lesson: LessonDef; onSnap: (s: Snap) => void; coach: (s: Snap) => React.ReactNode; onExit: () => void }) {
  const { setFight } = api; useEffect(() => setFight(true), [setFight]);
  const { scene, layout } = api, [hero, setHero] = useState<HeroId | null>(null), [mode, setMode] = useState<'pick' | 'run' | 'done'>('pick'), [note, setNote] = useState(''), did = useRef(new Set<string>()), dummy = useMemo(() => newMatch(1, 2), []), [, bump] = useState(0);
  useEffect(() => { cvVolume(settings); }, [settings]);
  useEffect(() => { cvMusic(!settings.mute && settings.music > 0); return () => cvMusic(false); }, [settings.mute, settings.music]);
  const snap = (): Snap => ({ m: dummy, phase: mode === 'pick' ? 'prep' : mode === 'run' ? 'combat' : 'result', sel: null, did: did.current, scouting: null, won: null, round: 1 });
  useEffect(() => { onSnap(snap()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ });
  const specs = (h: HeroId): BattleSpec[] => [
    { uid: 1, def: h, rank: 1, side: 0, cell: cellId(3, 5) }, { uid: 2, def: FAM_UNIT[FAM_OF[h]], rank: 1, side: 0, cell: cellId(2, 6) }, { uid: 3, def: 'aegis', rank: 1, side: 0, cell: cellId(4, 4) }, { uid: 4, def: 'cantor', rank: 1, side: 0, cell: cellId(4, 7) },
    { uid: 101, def: 'bruiser', rank: 2, side: 1, cell: mirror(cellId(3, 4)) }, { uid: 102, def: 'aegis', rank: 2, side: 1, cell: mirror(cellId(2, 5)) }, { uid: 103, def: 'pursuer', rank: 2, side: 1, cell: mirror(cellId(4, 5)) }, { uid: 104, def: 'cantor', rank: 2, side: 1, cell: mirror(cellId(3, 7)) },
  ];
  const show = (h: HeroId) => { setHero(h); did.current.add('hero'); setNote(''); const v: ViewUnit[] = specs(h).filter(s => s.side === 0).map(s => ({ uid: s.uid, def: s.def, rank: s.rank, side: s.side, cell: s.cell })); scene?.setUnits(v, {}); cvSfx('place'); bump(n => n + 1); };
  const start = () => {
    if (!hero || !scene) return; const sp = specs(hero), r = simulate(sp, 2025, { form0: { 1: 0 }, res0: { 1: 100 }, bond0: { 1: 100 } }), view: ViewUnit[] = sp.map(s => ({ uid: s.uid, def: s.def, rank: s.rank, side: s.side, cell: s.cell, stage: 0 }));
    const awake = r.events.some(e => e.kind === 'form' && e.dur > 0 && e.actor === 1), fused = r.events.some(e => e.kind === 'merge' && e.target === 1);
    setMode('run'); setNote(''); scene.play(r, view, () => {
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
    }); scene.setSpeed(settings.speed);
  };
  const again = () => { setMode('pick'); if (hero) show(hero); };
  return <main className="cv-play practice lesson5" data-testid="cv-awaken" data-coach={mode === 'pick' ? (hero ? 'stage' : 'heroes') : 'stage'} style={{ ['--top' as string]: `${layout.insets.top}px`, ['--bottom' as string]: `${layout.insets.bottom}px` }} aria-label="Academy lesson: Awakening and bond">
    <header className="cv-top" style={{ height: layout.insets.top }}><Btn v="quiet" className="cv-back" onClick={onExit} data-pad-cancel data-testid="cv-leave">‹ ACADEMY</Btn><div className="cv-phase"><small>LESSON {lesson.no}</small><strong>{lesson.title.toUpperCase()}</strong></div></header>
    <aside className="cv-side left" style={{ top: layout.insets.top + 8, width: Math.max(layout.sideW, 230), bottom: layout.insets.bottom + 8 }}>
      <section className="cv-card"><h3>CHOOSE A HERO</h3><div className="cv-herochips" role="radiogroup" aria-label="Hero">{heroesNow().map(h => <button key={h} type="button" role="radio" aria-checked={hero === h} className={hero === h ? 'on' : ''} onClick={() => mode !== 'run' && show(h)} data-testid={`cv-hero-${h}`}><Portrait def={h}/><span>{defOf(h).name}</span></button>)}</div>
        <p className="cv-sub">Fixture: {hero ? `${defOf(hero).name} and ${defOf(FAM_UNIT[FAM_OF[hero]]).name} start with full Resonance and Bond.` : 'pick a hero to see its familiar.'} In a real match both are earned in combat.</p></section>
      <section className="cv-card"><h3>RANK IS NOT FORM</h3><p className="cv-sub">Stars come from combining three copies. A hero's form comes from Resonance earned during the fight and resets every round.</p></section>
    </aside>
    <aside className="cv-side right" style={{ top: layout.insets.top + 8, width: Math.max(layout.sideW, 260), bottom: layout.insets.bottom + 8 }}>{hero ? <FormsPanel def={hero} partnerOnBoard/> : <section className="cv-card"><h3>FORM LADDER</h3><p className="cv-sub">Choose a hero to see every real form it can reach.</p></section>}</aside>
    <footer className="cv-dock folded lessonfoot" style={{ height: layout.insets.bottom }}><div className="cv-go">
      {mode === 'pick' && <Btn v="primary" onClick={start} why={hero ? undefined : 'Choose a hero first.'} data-testid="cv-awaken-start">START GUIDED FIGHT</Btn>}
      {mode === 'run' && <div className="cv-wait">FIGHTING…</div>}
      {mode === 'done' && <div className="cv-ctl"><Btn v="primary" onClick={again} data-testid="cv-awaken-again">TRY ANOTHER HERO</Btn></div>}
    </div></footer>
    {note && <p className="cv-coach" role="status" data-testid="cv-awaken-note">{note}</p>}
    {coach(snap())}
  </main>;
}
