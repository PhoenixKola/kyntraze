/** Fracture Convergence entry: its own menu, Trial, Practice and Options behind one tile on the main title. Lazy-loaded; its own profile; unmounting tears down the canvas, audio and key listeners and leaves every other mode untouched. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isUnlockAll } from '../../sim/SaveSystem';
import { loadArtTables, type ArtTables } from '../presentation/art';
import { cvStop, cvVolume } from '../presentation/audio';
import { activeKey, browserKV, loadProfile, writeProfile, type ConvergenceProfile, type Settings } from '../save/save';
import { Btn, cvArt } from './kit';
import { OptionsPanel } from './Options';
import { Practice } from './Practice';
import { Compendium } from './Compendium';
import { Modal, Trial, type TrialEnd } from './Trial';
import '../convergence.css';
import '../convergence-b57.css';
import '../convergence-b58.css';

type Screen = 'menu' | 'trial' | 'practice' | 'compendium';

export default function ConvergenceRoot({ onExit }: { onExit: () => void }) {
  const kv = useMemo(() => browserKV(), []), key = useMemo(() => activeKey(), []);
  const [profile, setProfile] = useState<ConvergenceProfile>(() => loadProfile(kv, key)), pRef = useRef(profile); pRef.current = profile;
  const [screen, setScreen] = useState<Screen>('menu'), [run, setRun] = useState(0), [art, setArt] = useState<ArtTables | null>(null), [failed, setFailed] = useState(false), [options, setOptions] = useState(false), [note, setNote] = useState('');
  const persist = useCallback((p: ConvergenceProfile) => { pRef.current = p; setProfile(p); if (!writeProfile(kv, p, key)) setNote('Could not save the Convergence profile (storage blocked or full). You can keep playing.'); }, [kv, key]);
  const setSettings = useCallback((s: Settings) => { persist({ ...pRef.current, settings: s }); cvVolume(s); }, [persist]);
  useEffect(() => { cvVolume(pRef.current.settings); return () => cvStop(); }, []);
  useEffect(() => { let live = true; loadArtTables().then(a => { if (live) setArt(a); }).catch(() => { if (live) setFailed(true); }); return () => { live = false; }; }, []);
  const end = useCallback((e: TrialEnd) => { const t = pRef.current.trial; persist({ ...pRef.current, trial: { played: t.played + 1, won: t.won + (e.won ? 1 : 0), lost: t.lost + (e.won ? 0 : 1), bestIntegrity: e.won ? Math.max(t.bestIntegrity ?? 0, e.integrity) : t.bestIntegrity, lastSeed: e.seed } }); }, [persist]);
  const t = profile.trial, s = profile.settings;
  if (screen === 'trial' && art) return <Trial key={run} art={art} settings={s} onSettings={setSettings} onExit={() => setScreen('menu')} onEnd={end} onAgain={() => setRun(r => r + 1)}/>;
  if (screen === 'practice' && art) return <Practice art={art} settings={s} onSettings={setSettings} onExit={() => setScreen('menu')}/>;
  if (screen === 'compendium') return <Compendium onExit={() => setScreen('menu')}/>;
  return <main className="cv-menu" data-testid="cv-menu" aria-label="Fracture Convergence" data-unlock={isUnlockAll() ? '1' : '0'}>
    <div className="cv-menu-art" style={{ backgroundImage: `url(${cvArt('key.webp')})` }} aria-hidden="true"/><div className="cv-menu-shade" aria-hidden="true"/>
    <section className="cv-menu-col">
      <p className="cv-eyebrow"><i/>KYNTRAZE</p>
      <h1>FRACTURE<br/><strong>CONVERGENCE</strong></h1>
      <p className="cv-tag">Draft your team. Place it on the board. Then watch the fight you built.</p>
      <div className="cv-menu-actions">
        <Btn v="primary" className="cv-play-btn" onClick={() => setScreen('trial')} why={failed ? 'The battle art could not be loaded. Go back and try again.' : !art ? 'Loading the battlefield…' : undefined} data-testid="cv-play" data-pad-default>PLAY TRIAL<small>Six rounds against a rival Conductor</small></Btn>
        <div className="cv-menu-row">
          <Btn onClick={() => setScreen('practice')} why={!art ? 'Loading the battlefield…' : undefined} data-testid="cv-practice-btn">PRACTICE</Btn>
          <Btn onClick={() => setScreen('compendium')} data-testid="cv-compendium-btn">COMPENDIUM</Btn>
          <Btn onClick={() => setOptions(true)} data-testid="cv-options-btn">OPTIONS</Btn>
          <Btn v="quiet" onClick={onExit} data-pad-cancel data-testid="cv-back">‹ BACK</Btn>
        </div>
      </div>
      <dl className="cv-record" aria-label="Your trial record"><div><dt>TRIALS</dt><dd data-testid="cv-rec-played">{t.played}</dd></div><div><dt>WON</dt><dd>{t.won}</dd></div><div><dt>LOST</dt><dd>{t.lost}</dd></div><div><dt>BEST INTEGRITY</dt><dd>{t.bestIntegrity ?? '–'}</dd></div></dl>
      {failed && <p className="cv-warn" role="alert">The battle art could not be loaded. Check your connection and re-enter this mode.</p>}
      {note && <p className="cv-warn" role="status">{note}</p>}
    </section>
    {options && <Modal title="OPTIONS" wide onClose={() => setOptions(false)}><OptionsPanel settings={s} onChange={setSettings}/><div className="cv-modal-actions"><Btn v="primary" onClick={() => setOptions(false)} data-pad-default data-testid="cv-options-done">DONE</Btn></div></Modal>}
  </main>;
}
