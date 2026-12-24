/** Fracture Convergence entry: the home screen (Play Tournament, Practice Lab, Academy, Compendium, Records, Options) behind one tile on the main title. Lazy-loaded; its own versioned profile; unmounting tears down the canvas, audio and key listeners and leaves every other mode untouched. */
import { useCalm } from '../../ui/feel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isUnlockAll } from '../../core/profileStore';
import { loadArtTables, type ArtTables } from '../presentation/art';
import { cvStop, cvVolume } from '../presentation/audio';
import { ONLINE_MAX, activeKey, browserKV, blankProfile, clearProfile, exportProfile, importProfile, loadProfile, writeProfile, type ArenaId, type ConvergenceProfile, type OnlineNote, type Settings } from '../save/save';
import { awardLesson, awardMatch, discover, unlockedArenas, MILESTONE, type LessonId, type MatchRecord } from '../core/progress';
import { newTournament, type Tournament } from '../core/tournament';
import type { Difficulty } from '../core/ai';
import { Btn, cvArt } from './kit';
import { OptionsPanel } from './Options';
import { Practice } from './Practice';
import { Compendium } from './Compendium';
import { Academy, lessonStatus } from './Academy';
import { Setup } from './Setup';
import { OnlineRoot } from './Online';
import { Records } from './Records';
import { Modal } from './Trial';
import { MatchScreen } from './MatchScreen';
import type { After, EndData } from './EndScreen';
import { ordinal } from './Standings';
import '../convergence.css';
import '../convergence-b57.css';
import '../convergence-b58.css';
import '../convergence-b59.css';
import '../convergence-b60.css';
import '../convergence-b61.css';
import '../convergence-b66.css';
import { useExitLabel } from '../../ui/exitLabel';
import { useEscapeBack } from '../../ui/useEscapeBack';

type Screen = 'menu' | 'setup' | 'tournament' | 'practice' | 'academy' | 'compendium' | 'records' | 'online';
const freshSeed = () => { const q = Number(new URLSearchParams(window.location.search).get('seed')); return Number.isInteger(q) && q > 0 ? q : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0 || 1; };

export default function ConvergenceRoot({ onExit, entry }: { onExit: () => void; entry?: string }) {
  const exitLabel = useExitLabel();
  const kv = useMemo(() => browserKV(), []), key = useMemo(() => activeKey(), []), unlockAll = useMemo(() => isUnlockAll(), []);
  const [profile, setProfile] = useState<ConvergenceProfile>(() => loadProfile(kv, key)), pRef = useRef(profile); pRef.current = profile;
  useCalm(profile.settings.reducedMotion);
  const [screen, setScreen] = useState<Screen>(entry === 'academy' || entry === 'practice' || entry === 'compendium' ? entry : 'menu'), [run, setRun] = useState(0), [art, setArt] = useState<ArtTables | null>(null), [failed, setFailed] = useState(false), [options, setOptions] = useState(false), [note, setNote] = useState('');
  const [tour, setTour] = useState<Tournament | null>(null), [after, setAfter] = useState<After | null>(null), [toasts, setToasts] = useState<string[]>([]), cfg = useRef<{ d: Difficulty; a: ArenaId; seed: number | null }>({ d: 'adept', a: 'aether', seed: null });
  const persist = useCallback((p: ConvergenceProfile) => { pRef.current = p; setProfile(p); if (!writeProfile(kv, p, key)) setNote('Could not save the Convergence profile (storage blocked or full). You can keep playing.'); }, [kv, key]);
  const setSettings = useCallback((s: Settings) => { persist({ ...pRef.current, settings: s }); cvVolume(s); }, [persist]);
  useEffect(() => { cvVolume(pRef.current.settings); return () => cvStop(); }, []);
  useEffect(() => { let live = true; loadArtTables().then(a => { if (live) setArt(a); }).catch(() => { if (live) setFailed(true); }); return () => { live = false; }; }, []);
  const pr = profile.progress, s = profile.settings, st = lessonStatus(pr), arenaOk = unlockedArenas(pr.badges, unlockAll).includes(s.arena) ? s.arena : unlockedArenas(pr.badges, unlockAll)[0];
  const queue = useCallback((ids: string[]) => { if (ids.length) setToasts(t => [...t, ...ids]); }, []);
  useEscapeBack(screen === 'menu', onExit);
  useEffect(() => { if (screen === 'tournament' || !toasts.length) return; const t = setTimeout(() => setToasts(x => x.slice(1)), 4200); return () => clearTimeout(t); }, [toasts, screen]);

  const begin = (d: Difficulty, a: ArenaId, seed: number | null) => { cfg.current = { d, a, seed }; setAfter(null); const ns = { ...pRef.current.settings, arena: a }; persist({ ...pRef.current, settings: ns, progress: { ...pRef.current.progress, difficulty: d } }); setTour(newTournament(seed ?? freshSeed(), d, a)); setRun(r => r + 1); setScreen('tournament'); };
  const again = () => begin(cfg.current.d, arenaOk, null);
  const onEnd = useCallback((rec: MatchRecord, data: EndData) => {
    const before = pRef.current, r = awardMatch(before.progress, rec); let p = r.progress;
    p = discover(p, 'units', data.field); p = discover(p, 'traits', data.traits.map(x => x.id));
    persist({ ...before, progress: p }); setAfter({ earned: r.earned, duplicate: r.duplicate, best: p.best, played: p.played, wins: p.firstPlaces, top4: p.top4, newBest: !r.duplicate && (before.progress.best === null || rec.place < before.progress.best), crest: p.crest }); queue(r.earned);
  }, [persist, queue]);
  /** a friend table leaves one private, unranked note per match id: no milestone, unlock or leaderboard entry */
  const onOnline = useCallback((n: OnlineNote): boolean => { const cur = pRef.current; if (cur.online.some(x => x.id === n.id)) return true; persist({ ...cur, online: [n, ...cur.online].slice(0, ONLINE_MAX) }); return true; }, [persist]);
  const onLesson = useCallback((id: LessonId, goals: number) => { const r = awardLesson(pRef.current.progress, id, goals); persist({ ...pRef.current, progress: r.progress }); queue(r.earned); }, [persist, queue]);
  const exportNow = () => { const url = URL.createObjectURL(new Blob([exportProfile(pRef.current)], { type: 'application/json' })), a = document.createElement('a'); a.href = url; a.download = 'fracture-convergence-profile.json'; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const importNow = (text: string) => { const p = importProfile(text); if (!p) return false; persist(p); return true; };
  const resetNow = () => { clearProfile(kv, key); const b = blankProfile(); pRef.current = b; setProfile(b); };

  const toast = toasts[0] ? <aside className="cv-milestone" role="status" data-testid="cv-milestone"><img src={cvArt(`badges/b${(MILESTONE[toasts[0]]?.icon ?? 0)}.webp`)} alt="" width={44} height={44}/><span><small>MILESTONE</small><b>{MILESTONE[toasts[0]]?.name ?? toasts[0]}</b></span><button type="button" aria-label="Dismiss" onClick={() => setToasts(x => x.slice(1))}>✕</button></aside> : null;
  if (screen === 'tournament' && art && tour) return <>{<MatchScreen key={run} art={art} settings={{ ...s, arena: arenaOk }} onSettings={setSettings} session={{ kind: 'tournament', t: tour }} onExit={() => { setScreen('menu'); setTour(null); }} onEnd={onEnd} after={after ? { ...after, crest: pr.crest } : null} onAgain={again} onSetup={() => { setTour(null); setScreen('setup'); }}/>}</>;
  if (screen === 'online' && art) return <OnlineRoot art={art} settings={{ ...s, arena: arenaOk }} onSettings={setSettings} onExit={() => setScreen('menu')} onNote={onOnline} arenaOpen={unlockedArenas(pr.badges, unlockAll)} defaults={{ arena: arenaOk, difficulty: pr.difficulty }}/>;
  if (screen === 'practice' && art) return <Practice art={art} settings={s} onSettings={setSettings} onExit={() => setScreen('menu')}/>;
  if (screen === 'academy' && art) return <>{<Academy art={art} settings={s} onSettings={setSettings} progress={pr} onComplete={onLesson} onExit={() => setScreen('menu')}/>}{toast}</>;
  if (screen === 'compendium') return <Compendium onExit={() => setScreen('menu')}/>;
  if (screen === 'setup') return <Setup progress={pr} unlockAll={unlockAll} arena={arenaOk} onStart={begin} onBack={() => setScreen('menu')}/>;
  if (screen === 'records') return <>{<Records progress={pr} unlockAll={unlockAll} arena={arenaOk} onArena={a => setSettings({ ...s, arena: a })} onCosmetic={(k, id) => persist({ ...pRef.current, progress: { ...pRef.current.progress, [k]: id } })} onReset={resetNow} onExport={exportNow} onImport={importNow} onBack={() => setScreen('menu')}/>}{toast}</>;
  const loading = !art && !failed, why = failed ? 'The battle art could not be loaded. Go back and try again.' : loading ? 'Loading the battlefield…' : undefined;
  return (
    <main className="cv-home" data-testid="cv-menu" aria-label="Fracture Convergence" data-unlock={unlockAll ? '1' : '0'}>
      <div className="cv-menu-art" style={{ backgroundImage: `url(${cvArt('key.webp')})` }} aria-hidden="true" />
      <div className="cv-menu-shade" aria-hidden="true" />
      <Btn v="quiet" className="cv-home-back" onClick={onExit} data-pad-cancel data-testid="cv-back">
        ‹ {exitLabel.toUpperCase()}
      </Btn>
      <header className="cv-home-title">
        <p className="cv-eyebrow">
          <i />
          KYNTRAZE
        </p>
        <h1>
          FRACTURE <strong>CONVERGENCE</strong>
        </h1>
        <p className="cv-tag">Draft your team. Place it on the board. Then watch the fight you built.</p>
      </header>
      <div className="cv-home-tiles">
        <button
          type="button"
          className="cv-tile play"
          onClick={() => setScreen('setup')}
          aria-disabled={why ? true : undefined}
          data-why={why}
          data-testid="cv-play"
          data-pad-default
          style={{ backgroundImage: `url(${cvArt('home/play.webp')})` }}
        >
          <span className="shade" />
          <span className="t">
            <small>8 CONDUCTORS · ONE POOL</small>
            <b>PLAY TOURNAMENT</b>
            <span>Outlast seven rival conductors. Draft, scout, adapt and converge.</span>
            <em>{pr.played ? `${pr.played} played · best ${pr.best ? ordinal(pr.best) : '–'}` : 'Your first tournament'}</em>
          </span>
        </button>
        <button
          type="button"
          className="cv-tile practice"
          onClick={() => setScreen('practice')}
          aria-disabled={!art ? true : undefined}
          data-why={!art ? why : undefined}
          data-testid="cv-practice-btn"
          style={{ backgroundImage: `url(${cvArt('home/practice.webp')})` }}
        >
          <span className="shade" />
          <span className="t">
            <small>SANDBOX</small>
            <b>PRACTICE LAB</b>
            <span>Build both teams and test a fight. Not a record.</span>
          </span>
        </button>
        <button
          type="button"
          className={`cv-tile academy ${st.done === 0 ? 'new' : ''}`}
          onClick={() => setScreen('academy')}
          aria-disabled={!art ? true : undefined}
          data-why={!art ? why : undefined}
          data-testid="cv-academy-btn"
          style={{ backgroundImage: `url(${cvArt('academy/hall.webp')})` }}
        >
          <span className="shade" />
          <span className="t">
            <small>{st.done === 0 ? 'NEW? START HERE' : `${st.done}/6 COMPLETE`}</small>
            <b>ACADEMY</b>
            <span>Six short lessons on the real board.</span>
          </span>
        </button>
        <button
          type="button"
          className="cv-tile online"
          onClick={() => setScreen('online')}
          aria-disabled={!art ? true : undefined}
          data-why={!art ? why : undefined}
          data-testid="cv-online-btn"
          style={{ backgroundImage: `url(${cvArt('home/online.webp')})` }}
        >
          <span className="shade" />
          <span className="t">
            <small>PRIVATE TABLES · UP TO 8 PLAYERS</small>
            <b>PLAY WITH FRIENDS</b>
            <span>Host or join a six-letter table. AI conductors fill the empty chairs.</span>
            {pr.played > 0 || profile.online.length > 0 ? (
              <em>
                {profile.online.length
                  ? `${profile.online.length} online table${profile.online.length > 1 ? 's' : ''} played`
                  : 'Online tables are separate from your records'}
              </em>
            ) : null}
          </span>
        </button>
      </div>
      <nav className="cv-home-row" aria-label="More">
        <Btn onClick={() => setScreen('compendium')} data-testid="cv-compendium-btn">
          COMPENDIUM
        </Btn>
        <Btn onClick={() => setScreen('records')} data-testid="cv-records-btn">
          RECORDS
        </Btn>
        <Btn onClick={() => setOptions(true)} data-testid="cv-options-btn">
          OPTIONS
        </Btn>
      </nav>
      <dl className="cv-record" aria-label="Your record">
        <div>
          <dt>TOURNAMENTS</dt>
          <dd data-testid="cv-rec-played">{pr.played}</dd>
        </div>
        <div>
          <dt>WINS</dt>
          <dd>{pr.firstPlaces}</dd>
        </div>
        <div>
          <dt>BEST FINISH</dt>
          <dd>{pr.best ? ordinal(pr.best) : '–'}</dd>
        </div>
        <div>
          <dt>BADGES</dt>
          <dd>{pr.badges.length}/12</dd>
        </div>
      </dl>
      {failed && (
        <p className="cv-warn" role="alert">
          The battle art could not be loaded. Check your connection and re-enter this mode.
        </p>
      )}
      {note && (
        <p className="cv-warn" role="status">
          {note}
        </p>
      )}
      {unlockAll && <p className="cv-chip warn cv-home-unlock">UNLOCK-ALL TEST SAVE · cosmetics only · isolated</p>}
      {toast}
      {options && (
        <Modal title="OPTIONS" wide onClose={() => setOptions(false)}>
          <OptionsPanel settings={s} onChange={setSettings} />
          <div className="cv-modal-actions">
            <Btn v="primary" onClick={() => setOptions(false)} data-pad-default data-testid="cv-options-done">
              DONE
            </Btn>
          </div>
        </Modal>
      )}
    </main>
  );
}
