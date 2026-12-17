import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent } from 'react';
import type { GameSettings, VolumeKey } from '../../sim/SaveSystem';
import { ControllerMap } from './ControllerBadge';
import { Emblem } from '../../ui/emblems';
import '../../ui/settingsGlobal.css';
type Tab = 'audio' | 'play' | 'controls';
const TABS: [Tab, string, string, string][] = [['audio', 'Audio', 'sound', 'Volume and mute'], ['play', 'Gameplay', 'play', 'Effects, pausing, co-op'], ['controls', 'Controls', 'pad', 'Keyboard and controller']];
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
  const scope = (s: string) => <b className="ks-scope">{s}</b>;
  const slider = (id: VolumeKey, name: string, note: string) => { const v = Math.round(settings[id] * 100); return <label className="ks-row ks-vol"><span className="ks-text"><b>{name}</b><small>{note}</small></span>
    <input type="range" min={0} max={100} step={5} value={v} aria-label={`${name} volume`} style={{ '--p': `${v}%` } as CSSProperties} onChange={e => onChange({ ...settings, [id]: Number(e.target.value) / 100 })}/><em className="ks-num" aria-hidden="true">{v}</em></label>; };
  const row = (id: 'mute' | 'reducedEffects' | 'pauseOnBlur' | 'coopSplit', name: string, note: string, where?: string) => <label className="ks-row"><span className="ks-text"><b>{name}</b><small>{note}</small>{where && scope(where)}</span><em className={`ks-state ${settings[id] ? 'on' : ''}`} aria-hidden="true">{settings[id] ? 'On' : 'Off'}</em><input type="checkbox" role="switch" checked={settings[id]} onChange={() => toggle(id)}/></label>;
  const railKey = (e: RKeyboardEvent) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const i = TABS.findIndex(t => t[0] === tab), n = TABS[(i + (e.key === 'ArrowDown' ? 1 : -1) + TABS.length) % TABS.length][0]; setTab(n); box.current?.querySelector<HTMLElement>(`#st-tab-${n}`)?.focus(); };
  return <div className={`overlay ks-scrim ks--${context}`} data-testid="settings-menu" data-context={context}><section ref={box} className="kx-sheet ks" role="dialog" aria-modal="true" aria-labelledby="settings-title">
    <button type="button" className="kx-close" onClick={onClose} aria-label="Close settings" title="Close (Esc)" data-testid="modal-x"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <header className="ks-head"><span className="ks-mark" aria-hidden="true"><Emblem n="settings" size={26}/></span><div><p className="kx-eyebrow">{context === 'global' ? 'KYNTRAZE · SHARED SETTINGS' : 'FRACTURE RUSH · LOCAL PLAYER'}</p><h2 id="settings-title">Settings</h2></div></header>
    <div className="ks-body">
      <nav className="ks-rail" role="tablist" aria-label="Settings sections" aria-orientation="vertical" onKeyDown={railKey}>
        {TABS.map(([id, name, em, blurb]) => <button key={id} type="button" role="tab" id={`st-tab-${id}`} aria-selected={tab === id} aria-controls="st-pane" tabIndex={tab === id ? 0 : -1} className={`ks-tab ${tab === id ? 'on' : ''}`} data-testid={`settings-tab-${id}`} onClick={() => setTab(id)}><Emblem n={em} size={22}/><span><b>{name}</b><small>{blurb}</small></span></button>)}
      </nav>
      <div className={`ks-pane ks-${tab}`} id="st-pane" role="tabpanel" aria-labelledby={`st-tab-${tab}`} key={tab}>
        {tab === 'audio' && <>
          <p className="ks-note" data-testid="settings-scope-note">{scope(SCOPE.sound)} Convergence, Beasts and Arena have their own sound options; Tactics and Legends add theirs on top.</p>
          <div className="setting-options ks-list">
            {row('mute', 'Mute sound', 'Silences music, effects and UI')}
            {slider('master', 'Master volume', 'Overall level')}
            {slider('music', 'Music', 'The score')}
            {slider('sfx', 'Sound effects', 'Combat, abilities, enemies, ambience')}
            {slider('ui', 'Interface', 'Clicks, level-up, pickups')}
          </div></>}
        {tab === 'play' && <div className="setting-options ks-list">
          {row('reducedEffects', 'Reduced visual effects', 'Removes flashes, halo and camera shake', SCOPE.nexusRush)}
          {row('pauseOnBlur', 'Pause on focus loss', 'Prevents damage while alt-tabbed', SCOPE.rush)}
          {row('coopSplit', 'Co-op split screen', 'Local co-op: splits the view when the partners are far apart', SCOPE.rush)}
        </div>}
        {tab === 'controls' && <><p className="ks-note">{scope(SCOPE.rush)} Rush's keyboard and controller layout. Every other game shows its own in its help or options.</p><ControllerMap className="ks-map"/></>}
      </div>
    </div>
    <footer className="ks-foot"><span>Changes apply as you make them.</span><button type="button" className="kx-btn kx-btn--primary ks-save" onClick={onClose} data-pad-cancel data-pad-default>Save &amp; close</button></footer>
  </section></div>;
}
