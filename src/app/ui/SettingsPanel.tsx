import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { GameSettings, VolumeKey } from '../../sim/SaveSystem';
import { ControllerMap } from './ControllerBadge';
import { ModalX } from './Chrome';
import '../../ui/settingsGlobal.css';
type Tab = 'audio' | 'play' | 'controls';
const TABS: [Tab, string, string][] = [['audio', 'Audio', '♪'], ['play', 'Gameplay', '◈'], ['controls', 'Controls', '⌘']];
/** Which games each option really reaches (verified against the code): the shared sound engine is used by the title, the Living Nexus, Rush, Tactics and Legends; Convergence, Beasts and Arena keep their own options. */
const SCOPE = { sound: 'Title · Nexus · Rush · Tactics · Legends', nexusRush: 'Living Nexus · Rush', rush: 'Fracture Rush' } as const;
interface Props { settings: GameSettings; onChange: (settings: GameSettings) => void; onClose: () => void; /** global = opened from the title or the Living Nexus (franchise skin); rush = from Rush's own screens */ context?: 'global' | 'rush' }
export function SettingsPanel({ settings, onChange, onClose, context = 'rush' }: Props) {
  const box = useRef<HTMLElement>(null);
  // focus moves into Settings and returns to whatever opened it (a title button, the hub pause, a game's pause menu) when it closes
  useEffect(() => { const prev = document.activeElement as HTMLElement | null; if (!box.current?.contains(document.activeElement)) box.current?.querySelector<HTMLElement>('[aria-selected="true"], button')?.focus({ preventScroll: true }); return () => { if (prev?.isConnected) prev.focus({ preventScroll: true }); }; }, []);
  const [tab, setTab] = useState<Tab>(() => document.documentElement.classList.contains('using-pad') ? 'controls' : 'audio');
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key !== 'q' && e.key !== 'e' && e.key !== 'PageUp' && e.key !== 'PageDown') return; const i = TABS.findIndex(t => t[0] === tab), d = e.key === 'q' || e.key === 'PageUp' ? -1 : 1; setTab(TABS[(i + d + TABS.length) % TABS.length][0]); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [tab]);
  // capture phase + stopPropagation: Esc closes Settings only; it must not also reach the game's pause toggle underneath
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } }; window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true); }, [onClose]);
  const toggle = (id: 'mute' | 'reducedEffects' | 'pauseOnBlur' | 'coopSplit') => onChange({ ...settings, [id]: !settings[id] });
  const scope = (s: string) => <b className="st-scope">{s}</b>;
  const slider = (id: VolumeKey, name: string, note: string) => <label className="vol-row"><span>{name}<small>{note}</small></span><em className="sw-state vol-num" aria-hidden="true">{Math.round(settings[id] * 100)}</em>
    <input type="range" className="vol-slider" min={0} max={100} step={5} value={Math.round(settings[id] * 100)} aria-label={`${name} volume`} style={{ '--p': `${Math.round(settings[id] * 100)}%` } as CSSProperties} onChange={e => onChange({ ...settings, [id]: Number(e.target.value) / 100 })}/></label>;
  const row = (id: 'mute' | 'reducedEffects' | 'pauseOnBlur' | 'coopSplit', name: string, note: string, where?: string) => <label><span>{name}<small>{note}</small>{where && scope(where)}</span><em className={`sw-state ${settings[id] ? 'sw-on' : ''}`} aria-hidden="true">{settings[id] ? 'ON' : 'OFF'}</em><input type="checkbox" role="switch" checked={settings[id]} onChange={() => toggle(id)}/></label>;
  return <div className={`overlay settings-overlay ${context === 'global' ? 'kg-settings' : ''}`} data-testid="settings-menu" data-context={context}><section ref={box} className="modal compact-modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="settings-title">
    <ModalX onClose={onClose}/>
    <p className="eyebrow">{context === 'global' ? 'KYNTRAZE · SHARED SETTINGS' : 'LOCAL PLAYER CONFIGURATION'}</p><h2 id="settings-title">SETTINGS</h2>
    <div className="st-tabs" role="tablist" aria-label="Settings sections">
      {TABS.map(([id, name, icon]) => <button key={id} type="button" role="tab" id={`st-tab-${id}`} aria-selected={tab === id} aria-controls="st-pane" className={tab === id ? 'on' : ''} data-testid={`settings-tab-${id}`} onClick={() => setTab(id)}><i aria-hidden="true">{icon}</i>{name}</button>)}
    </div>
    <div className={`settings-cols st-pane st-${tab}`} id="st-pane" role="tabpanel" aria-labelledby={`st-tab-${tab}`} key={tab}>
      {tab === 'audio' && <div className="setting-options st-grid">
        <p className="st-note" data-testid="settings-scope-note">{scope(SCOPE.sound)} Convergence, Beasts and Arena have their own sound options; Tactics and Legends add theirs on top.</p>
        {row('mute', 'Mute sound', 'Silences music, effects and UI')}
        {slider('master', 'Master volume', 'Overall level')}
        {slider('music', 'Music', 'The score')}
        {slider('sfx', 'Sound effects', 'Combat, abilities, enemies, ambience')}
        {slider('ui', 'Interface', 'Clicks, level-up, pickups')}
      </div>}
      {tab === 'play' && <div className="setting-options st-grid">
        {row('reducedEffects', 'Reduced visual effects', 'Removes flashes, halo and camera shake', SCOPE.nexusRush)}
        {row('pauseOnBlur', 'Pause on focus loss', 'Prevents damage while alt-tabbed', SCOPE.rush)}
        {row('coopSplit', 'Co-op split screen', 'Local co-op: splits the view when the partners are far apart', SCOPE.rush)}
      </div>}
      {tab === 'controls' && <><p className="st-note">{scope(SCOPE.rush)} Rush's keyboard and controller layout. Every other game shows its own in its help or options.</p><ControllerMap/></>}
    </div>
    <button className="primary-button" onClick={onClose} data-pad-cancel data-pad-default>SAVE &amp; CLOSE</button>
  </section></div>;
}
