import type { CSSProperties } from 'react';
import type { UiSnapshot } from '../../bridge/UiSnapshot';
import { roundedTime } from '../../core/Math';
import { CONTRACTS } from '../../content/meta';
import { HERO_BY_ID } from '../../content/heroes';
import { Emblem } from '../../ui/emblems';
import { HintBar } from './Chrome';
import { BuildStrip } from './BuildStrip';
import { runnerArt } from './Hud';
import { ASSET_BASE } from '../assetBase';
import '../pause.css';
interface Props { s: UiSnapshot; online?: boolean; modeLabel?: string; onResume: () => void; onHome: () => void; onSettings: () => void }
/** Pass A pause: a run dossier. The runner's portrait, name and form; where and how this run is played (arena, mode, contract, co-op);
 *  one stat strip; the build; then one dominant Resume, a quiet Settings and a separate destructive Abandon. Online runs say the room is paused for both. */
export function PauseMenu({ s, online = false, modeLabel, onResume, onHome, onSettings }: Props) {
  const sub = online ? 'Run paused for both runners' : s.partner ? 'Both runners are paused' : 'Nothing moves until you resume';
  const hero = HERO_BY_ID[s.hero], art = runnerArt(s.hero, s.form), contract = s.contract ? CONTRACTS.find(c => c.id === s.contract) : null, form = s.form > 0 ? hero?.forms[s.form] : null;
  return <div className="overlay pz" data-testid="pause-menu"><section className="pz-card" role="dialog" aria-modal="true" aria-label="Paused" style={{ '--hc': hero?.accent ?? '#5fd6d0' } as CSSProperties}>
    <img className="pz-ghost" src={`${ASSET_BASE}${art.portrait}`} alt="" aria-hidden="true" draggable={false}/>
    <button type="button" className="kx-close pz-x" onClick={onResume} aria-label="Resume" title="Resume (Esc)" data-testid="modal-x"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <header className="pz-who">
      <span className="pz-portrait" aria-hidden="true"><img src={`${ASSET_BASE}${art.portrait}`} alt="" draggable={false}/><img className="pz-crest" src={`${ASSET_BASE}${art.crest}`} alt="" draggable={false}/></span>
      <div className="pz-name"><p className="pz-eyebrow">{online ? 'Online · paused' : 'Run paused'}</p><h2>{hero?.name ?? s.hero.toUpperCase()}</h2><p className="pz-title">{form ? <><b>{form}</b> · </> : null}{hero?.title}</p></div>
    </header>
    <dl className="pz-dossier" aria-label="Current run">
      <div><dt>Arena</dt><dd>{s.arenaName}</dd></div>
      {modeLabel && <div><dt>Mode</dt><dd>{modeLabel}</dd></div>}
      <div><dt>Contract</dt><dd className={contract ? 'pz-contract' : 'pz-none'}>{contract ? <>{contract.name}<small>{contract.rule}</small></> : 'None'}</dd></div>
      {(s.partner || online) && <div><dt>Party</dt><dd className="pz-coop"><Emblem n={online ? 'constellation' : 'linked'} size={16}/>{online ? 'Online co-op' : 'Couch co-op'}</dd></div>}
    </dl>
    <div className="pz-stats" role="list" aria-label="Run stats"><div role="listitem"><span>Time</span><strong>{roundedTime(s.seconds)}</strong></div><div role="listitem"><span>Level</span><strong>{s.level}</strong></div><div role="listitem"><span>Kills</span><strong>{s.kills}</strong></div><div role="listitem"><span>Seed</span><strong>{s.seed}</strong></div></div>
    <BuildStrip owned={s.owned} title="BUILD"/>
    <p className="pz-sub">{sub}</p>
    <div className="pz-actions">
      <button type="button" className="kx-btn kx-btn--primary pz-resume" onClick={onResume} data-pad-default data-pad-cancel><Emblem n="resume" size={20}/>RESUME RUN</button>
      <div className="pz-row"><button type="button" className="kx-btn kx-btn--secondary pz-set" onClick={onSettings}><Emblem n="settings" size={18}/>SETTINGS</button>
        <button type="button" className="kx-btn kx-btn--danger pz-abandon" onClick={onHome}><Emblem n="leave" size={18}/>ABANDON RUN / RETURN TO HUB</button></div>
    </div>
    <HintBar hints={[{ key: 'ESC', pad: 'START', label: 'RESUME' }, { key: 'ENTER', pad: 'A', label: 'SELECT' }]}/>
  </section></div>;
}
