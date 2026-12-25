/** Fracture Convergence entry: the home screen (Play Tournament, Practice Lab, Academy, Compendium, Records, Options) behind one tile on the main title. Lazy-loaded; its own versioned profile; unmounting tears down the canvas, audio and key listeners and leaves every other mode untouched. */
import { useCalm } from '../../ui/feel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isUnlockAll } from '../../core/profileStore';
import { loadArtTables, type ArtTables } from '../presentation/art';
import { cvStop, cvVolume } from '../presentation/audio';
import {
  ONLINE_MAX,
  activeKey,
  browserKV,
  blankProfile,
  clearProfile,
  exportProfile,
  importProfile,
  loadProfile,
  writeProfile,
  type ArenaId,
  type ConvergenceProfile,
  type OnlineNote,
  type Settings,
} from '../save/save';
import { awardLesson, awardMatch, discover, unlockedArenas, MILESTONE, type LessonId, type MatchRecord } from '../core/progress';
import { newTournament, type Tournament } from '../core/tournament';
import type { Difficulty } from '../core/ai';
import { cvArt } from './kit';
import { Home } from './Home';
import { OptionsPanel } from './Options';
import { Practice } from './Practice';
import { Compendium } from './Compendium';
import { Academy } from './Academy';
import { Setup } from './Setup';
import { OnlineRoot } from './Online';
import { Records } from './Records';
import { MatchScreen } from './MatchScreen';
import type { After, EndData } from './EndScreen';
import '../convergence.css';
import '../menus.css';
import { useExitLabel } from '../../ui/exitLabel';

type Screen = 'menu' | 'setup' | 'tournament' | 'practice' | 'academy' | 'compendium' | 'records' | 'online';
const freshSeed = () => {
  const q = Number(new URLSearchParams(window.location.search).get('seed'));
  return Number.isInteger(q) && q > 0 ? q : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0 || 1;
};

export default function ConvergenceRoot({ onExit, entry }: { onExit: () => void; entry?: string }) {
  const exitLabel = useExitLabel();
  const kv = useMemo(() => browserKV(), []),
    key = useMemo(() => activeKey(), []),
    unlockAll = useMemo(() => isUnlockAll(), []);
  const [profile, setProfile] = useState<ConvergenceProfile>(() => loadProfile(kv, key)),
    pRef = useRef(profile);
  pRef.current = profile;
  useCalm(profile.settings.reducedMotion);
  const [screen, setScreen] = useState<Screen>(entry === 'academy' || entry === 'practice' || entry === 'compendium' ? entry : 'menu'),
    [run, setRun] = useState(0),
    [art, setArt] = useState<ArtTables | null>(null),
    [failed, setFailed] = useState(false),
    [options, setOptions] = useState(false),
    [note, setNote] = useState('');
  const [tour, setTour] = useState<Tournament | null>(null),
    [after, setAfter] = useState<After | null>(null),
    [toasts, setToasts] = useState<string[]>([]),
    cfg = useRef<{ d: Difficulty; a: ArenaId; seed: number | null }>({ d: 'adept', a: 'aether', seed: null });
  const persist = useCallback(
    (p: ConvergenceProfile) => {
      pRef.current = p;
      setProfile(p);
      if (!writeProfile(kv, p, key)) setNote('Could not save the Convergence profile (storage blocked or full). You can keep playing.');
    },
    [kv, key],
  );
  const setSettings = useCallback(
    (s: Settings) => {
      persist({ ...pRef.current, settings: s });
      cvVolume(s);
    },
    [persist],
  );
  useEffect(() => {
    cvVolume(pRef.current.settings);
    return () => cvStop();
  }, []);
  useEffect(() => {
    let live = true;
    loadArtTables()
      .then(a => {
        if (live) setArt(a);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);
  const pr = profile.progress,
    s = profile.settings,
    arenaOk = unlockedArenas(pr.badges, unlockAll).includes(s.arena) ? s.arena : unlockedArenas(pr.badges, unlockAll)[0];
  const queue = useCallback((ids: string[]) => {
    if (ids.length) setToasts(t => [...t, ...ids]);
  }, []);
  useEffect(() => {
    if (screen === 'tournament' || !toasts.length) return;
    const t = setTimeout(() => setToasts(x => x.slice(1)), 4200);
    return () => clearTimeout(t);
  }, [toasts, screen]);

  const begin = (d: Difficulty, a: ArenaId, seed: number | null) => {
    cfg.current = { d, a, seed };
    setAfter(null);
    const ns = { ...pRef.current.settings, arena: a };
    persist({ ...pRef.current, settings: ns, progress: { ...pRef.current.progress, difficulty: d } });
    setTour(newTournament(seed ?? freshSeed(), d, a));
    setRun(r => r + 1);
    setScreen('tournament');
  };
  const again = () => begin(cfg.current.d, arenaOk, null);
  const onEnd = useCallback(
    (rec: MatchRecord, data: EndData) => {
      const before = pRef.current,
        r = awardMatch(before.progress, rec);
      let p = r.progress;
      p = discover(p, 'units', data.field);
      p = discover(
        p,
        'traits',
        data.traits.map(x => x.id),
      );
      persist({ ...before, progress: p });
      setAfter({
        earned: r.earned,
        duplicate: r.duplicate,
        best: p.best,
        played: p.played,
        wins: p.firstPlaces,
        top4: p.top4,
        newBest: !r.duplicate && (before.progress.best === null || rec.place < before.progress.best),
        crest: p.crest,
      });
      queue(r.earned);
    },
    [persist, queue],
  );
  /** a friend table leaves one private, unranked note per match id: no milestone, unlock or leaderboard entry */
  const onOnline = useCallback(
    (n: OnlineNote): boolean => {
      const cur = pRef.current;
      if (cur.online.some(x => x.id === n.id)) return true;
      persist({ ...cur, online: [n, ...cur.online].slice(0, ONLINE_MAX) });
      return true;
    },
    [persist],
  );
  const onLesson = useCallback(
    (id: LessonId, goals: number) => {
      const r = awardLesson(pRef.current.progress, id, goals);
      persist({ ...pRef.current, progress: r.progress });
      queue(r.earned);
    },
    [persist, queue],
  );
  const exportNow = () => {
    const url = URL.createObjectURL(new Blob([exportProfile(pRef.current)], { type: 'application/json' })),
      a = document.createElement('a');
    a.href = url;
    a.download = 'fracture-convergence-profile.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importNow = (text: string) => {
    const p = importProfile(text);
    if (!p) return false;
    persist(p);
    return true;
  };
  const resetNow = () => {
    clearProfile(kv, key);
    const b = blankProfile();
    pRef.current = b;
    setProfile(b);
  };

  const toast = toasts[0] ? (
    <aside className="cv-milestone" role="status" data-testid="cv-milestone">
      <img src={cvArt(`badges/b${MILESTONE[toasts[0]]?.icon ?? 0}.webp`)} alt="" width={44} height={44} />
      <span>
        <small>MILESTONE</small>
        <b>{MILESTONE[toasts[0]]?.name ?? toasts[0]}</b>
      </span>
      <button type="button" aria-label="Dismiss" onClick={() => setToasts(x => x.slice(1))}>
        ✕
      </button>
    </aside>
  ) : null;
  if (screen === 'tournament' && art && tour)
    return (
      <>
        {
          <MatchScreen
            key={run}
            art={art}
            settings={{ ...s, arena: arenaOk }}
            onSettings={setSettings}
            session={{ kind: 'tournament', t: tour }}
            onExit={() => {
              setScreen('menu');
              setTour(null);
            }}
            onEnd={onEnd}
            after={after ? { ...after, crest: pr.crest } : null}
            onAgain={again}
            onSetup={() => {
              setTour(null);
              setScreen('setup');
            }}
          />
        }
      </>
    );
  if (screen === 'online' && art)
    return (
      <OnlineRoot
        art={art}
        settings={{ ...s, arena: arenaOk }}
        onSettings={setSettings}
        onExit={() => setScreen('menu')}
        onNote={onOnline}
        arenaOpen={unlockedArenas(pr.badges, unlockAll)}
        defaults={{ arena: arenaOk, difficulty: pr.difficulty }}
      />
    );
  if (screen === 'practice' && art) return <Practice art={art} settings={s} onSettings={setSettings} onExit={() => setScreen('menu')} />;
  if (screen === 'academy' && art)
    return (
      <>
        {<Academy art={art} settings={s} onSettings={setSettings} progress={pr} onComplete={onLesson} onExit={() => setScreen('menu')} />}
        {toast}
      </>
    );
  if (screen === 'compendium') return <Compendium onExit={() => setScreen('menu')} />;
  if (screen === 'setup')
    return <Setup progress={pr} unlockAll={unlockAll} arena={arenaOk} onStart={begin} onBack={() => setScreen('menu')} />;
  if (screen === 'records')
    return (
      <>
        {
          <Records
            progress={pr}
            unlockAll={unlockAll}
            arena={arenaOk}
            onArena={a => setSettings({ ...s, arena: a })}
            onCosmetic={(k, id) => persist({ ...pRef.current, progress: { ...pRef.current.progress, [k]: id } })}
            onReset={resetNow}
            onExport={exportNow}
            onImport={importNow}
            onBack={() => setScreen('menu')}
          />
        }
        {toast}
      </>
    );
  const why = failed ? 'The battle art could not be loaded. Go back and try again.' : art ? undefined : 'Loading the battlefield…';
  return (
    <Home
      pr={pr}
      tables={profile.online.length}
      why={why}
      failed={failed}
      note={note}
      unlockAll={unlockAll}
      exitLabel={exitLabel}
      onExit={onExit}
      onGo={setScreen}
      onOptions={() => setOptions(true)}
    >
      {toast}
      {options && <OptionsPanel settings={s} onChange={setSettings} onClose={() => setOptions(false)} doneTestId="cv-options-done" />}
    </Home>
  );
}
