import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent } from 'react';
import type { Backup } from '../backup';
import type { GameSettings, SaveV1, VolumeKey } from '../../sim/SaveSystem';
import { setAccess } from '../../core/access';
import { FULL_KEY_NOTE, FULL_NOTE, SIGHT_CHOICES, SIGHT_NOTE, TEXT_NOTE, useAccess, useFullscreen } from '../../ui/AccessRows';
import { ControllerMap } from './ControllerBadge';
import { Emblem } from '../../ui/emblems';
import '../../ui/settingsGlobal.css';
type Tab = 'audio' | 'play' | 'access' | 'controls' | 'data';
const TABS: [Tab, string, string, string][] = [
  ['audio', 'Audio', 'sound', 'Volume and mute'],
  ['play', 'Gameplay', 'play', 'Effects, pausing, co-op'],
  ['access', 'Display', 'eye', 'Screen, text, colours'],
  ['controls', 'Controls', 'pad', 'Keyboard and controller'],
  ['data', 'Save data', 'archive', 'Back up or restore Rush'],
];
/** Which games each option really reaches (verified against the code): the shared sound engine is used by the title, the Living Nexus, Rush, Tactics and Legends; Convergence, Beasts and Arena keep their own options. */
const SCOPE = { sound: 'Title · Nexus · Rush · Tactics · Legends', nexusRush: 'Living Nexus · Rush', rush: 'Fracture Rush' } as const;
interface Props {
  save: SaveV1 /** a run is being played: replacing the save would throw it away */;
  inRun?: boolean;
  settings: GameSettings;
  onChange: (settings: GameSettings) => void;
  onClose: () => void /** global = opened from the title or the Living Nexus (franchise skin); rush = from Rush's own screens */;
  context?: 'global' | 'rush';
}
const backup = () => import('../backup');
/** Download every game's progress as one file, or replace it with a file after showing what the file holds. */
function SaveData({ save, inRun }: { save: SaveV1; inRun: boolean }) {
  const file = useRef<HTMLInputElement>(null),
    [found, setFound] = useState<Backup | null>(null),
    [kept, setKept] = useState<string[]>([]),
    [note, setNote] = useState('');
  const ask = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void backup().then(b => setKept(b.kept()));
  }, []);
  useEffect(() => {
    if (found) ask.current?.scrollIntoView({ block: 'center' });
  }, [found]);
  const sum = (s: SaveV1) =>
    `${s.best ? `Best ${s.best.score.toLocaleString()}` : 'No recorded runs'} · ${(s.meta?.marks ?? 0).toLocaleString()} marks · ${s.meta?.owned.length ?? 0} unlocks`;
  const download = async () => {
    const { exportAll } = await backup(),
      url = URL.createObjectURL(new Blob([exportAll(save)], { type: 'application/json' })),
      a = document.createElement('a');
    a.href = url;
    a.download = `kyntraze-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNote('Saved to your downloads.');
  };
  const read = async (f: File | undefined) => {
    setFound(null);
    setNote('');
    if (!f) return;
    const { readAll } = await backup(),
      r = readAll(await f.text().catch(() => ''));
    if ('error' in r) setNote(r.error);
    else {
      setFound(r);
      if (r.damaged.length) setNote(`Damaged in that file, so it stays as it is here: ${r.damaged.join(', ')}.`);
    }
  };
  const replace = () => {
    if (!found) return;
    const bad = found.apply();
    if (!bad.length) window.location.reload();
    else {
      setFound(null);
      setNote(`The browser refused to write: ${bad.join(', ')}.`);
    }
  };
  return (
    <>
      <p className="ks-note">
        <b className="ks-scope">All six games</b> One file with all your progress, records, unlocks and settings.
      </p>
      <div className="ks-list">
        <button type="button" className="ks-row ks-act" onClick={() => void download()} data-testid="save-export">
          <span className="ks-text">
            <b>Export save</b>
            <small>
              Rush: {sum(save)}
              {kept.length > 0 && (
                <>
                  <br />
                  Also: {kept.join(' · ')}
                </>
              )}
            </small>
          </span>
          <em className="ks-state on">Download</em>
        </button>
        <button type="button" className="ks-row ks-act" onClick={() => file.current?.click()} disabled={inRun} data-testid="save-import">
          <span className="ks-text">
            <b>Import save</b>
            <small>{inRun ? 'Finish or leave the current run first' : 'Replace your progress with an exported file'}</small>
          </span>
          <em className="ks-state on">Choose file</em>
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          data-testid="save-file"
          onChange={e => {
            void read(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {found && (
          <div ref={ask} className="ks-confirm" role="alertdialog" aria-label="Replace your progress?">
            <span className="ks-text">
              <b>Replace your save with this one?</b>
              <small>Rush: {sum(found.save)}</small>
              {found.names.length > 0 && <small>Also replaces: {found.names.join(' · ')}</small>}
              <small>Rush now: {sum(save)}</small>
            </span>
            <div>
              <button type="button" className="kx-btn" onClick={() => setFound(null)}>
                Keep mine
              </button>
              <button type="button" className="kx-btn kx-btn--primary" onClick={replace} data-testid="save-replace">
                Replace
              </button>
            </div>
          </div>
        )}
        <p className="ks-note" role="status" data-testid="save-note">
          {note}
        </p>
      </div>
    </>
  );
}
const Switch = ({
  name,
  note,
  on,
  onChange,
  testId,
}: {
  name: string;
  note: string;
  on: boolean;
  onChange: (on: boolean) => void;
  testId: string;
}) => (
  <label className="ks-row">
    <span className="ks-text">
      <b>{name}</b>
      <small>{note}</small>
    </span>
    <em className={`ks-state ${on ? 'on' : ''}`} aria-hidden="true">
      {on ? 'On' : 'Off'}
    </em>
    <input type="checkbox" role="switch" checked={on} aria-checked={on} onChange={() => onChange(!on)} data-testid={testId} />
  </label>
);
export function SettingsPanel({ save, inRun = false, settings, onChange, onClose, context = 'rush' }: Props) {
  const box = useRef<HTMLElement>(null),
    full = useFullscreen(),
    sight = useAccess();
  // focus moves into Settings and returns to whatever opened it (a title button, the hub pause, a game's pause menu) when it closes
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    if (!box.current?.contains(document.activeElement))
      box.current?.querySelector<HTMLElement>('[aria-selected="true"], button')?.focus({ preventScroll: true });
    return () => {
      if (prev?.isConnected) prev.focus({ preventScroll: true });
    };
  }, []);
  const [tab, setTab] = useState<Tab>(() => (document.documentElement.classList.contains('using-pad') ? 'controls' : 'audio'));
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'q' && e.key !== 'e' && e.key !== 'PageUp' && e.key !== 'PageDown') return;
      const i = TABS.findIndex(t => t[0] === tab),
        d = e.key === 'q' || e.key === 'PageUp' ? -1 : 1;
      setTab(TABS[(i + d + TABS.length) % TABS.length][0]);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [tab]);
  // capture phase + stopPropagation: Esc closes Settings only; it must not also reach the game's pause toggle underneath
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [onClose]);
  const toggle = (id: 'mute' | 'reducedEffects' | 'pauseOnBlur' | 'coopSplit') => onChange({ ...settings, [id]: !settings[id] });
  const scope = (s: string) => <b className="ks-scope">{s}</b>;
  const slider = (id: VolumeKey | 'effects', name: string, note: string, where?: string) => {
    const v = Math.round(settings[id] * 100);
    return (
      <label className="ks-row ks-vol">
        <span className="ks-text">
          <b>{name}</b>
          <small>{note}</small>
          {where && scope(where)}
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={v}
          aria-label={id === 'effects' ? name : `${name} volume`}
          style={{ '--p': `${v}%` } as CSSProperties}
          onChange={e => onChange({ ...settings, [id]: Number(e.target.value) / 100 })}
        />
        <em className="ks-num" aria-hidden="true">
          {v}
        </em>
      </label>
    );
  };
  const row = (id: 'mute' | 'reducedEffects' | 'pauseOnBlur' | 'coopSplit', name: string, note: string, where?: string) => (
    <label className="ks-row">
      <span className="ks-text">
        <b>{name}</b>
        <small>{note}</small>
        {where && scope(where)}
      </span>
      <em className={`ks-state ${settings[id] ? 'on' : ''}`} aria-hidden="true">
        {settings[id] ? 'On' : 'Off'}
      </em>
      <input type="checkbox" role="switch" checked={settings[id]} aria-checked={settings[id]} onChange={() => toggle(id)} />
    </label>
  );
  const railKey = (e: RKeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const i = TABS.findIndex(t => t[0] === tab),
      n = TABS[(i + (e.key === 'ArrowDown' ? 1 : -1) + TABS.length) % TABS.length][0];
    setTab(n);
    box.current?.querySelector<HTMLElement>(`#st-tab-${n}`)?.focus();
  };
  return (
    <div className={`overlay ks-scrim ks--${context}`} data-testid="settings-menu" data-context={context}>
      <section ref={box} className="kx-sheet ks" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <button type="button" className="kx-close" onClick={onClose} aria-label="Close settings" title="Close (Esc)" data-testid="modal-x">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <header className="ks-head">
          <span className="ks-mark" aria-hidden="true">
            <Emblem n="settings" size={26} />
          </span>
          <div>
            <p className="kx-eyebrow">{context === 'global' ? 'KYNTRAZE · SHARED SETTINGS' : 'FRACTURE RUSH · LOCAL PLAYER'}</p>
            <h2 id="settings-title">Settings</h2>
          </div>
        </header>
        <div className="ks-body">
          <nav className="ks-rail" role="tablist" aria-label="Settings sections" aria-orientation="vertical" onKeyDown={railKey}>
            {TABS.map(([id, name, em, blurb]) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`st-tab-${id}`}
                aria-selected={tab === id}
                aria-controls="st-pane"
                tabIndex={tab === id ? 0 : -1}
                className={`ks-tab ${tab === id ? 'on' : ''}`}
                data-testid={`settings-tab-${id}`}
                onClick={() => setTab(id)}
              >
                <Emblem n={em} size={22} />
                <span>
                  <b>{name}</b>
                  <small>{blurb}</small>
                </span>
              </button>
            ))}
          </nav>
          <div className={`ks-pane ks-${tab}`} id="st-pane" role="tabpanel" aria-labelledby={`st-tab-${tab}`} key={tab}>
            {tab === 'audio' && (
              <>
                <p className="ks-note" data-testid="settings-scope-note">
                  {scope(SCOPE.sound)} Convergence, Beasts and Arena have their own sound options; Tactics and Legends add theirs on top.
                </p>
                <div className="setting-options ks-list">
                  {row('mute', 'Mute sound', 'Silences music, effects and UI')}
                  {slider('master', 'Master volume', 'Overall level')}
                  {slider('music', 'Music', 'The score')}
                  {slider('sfx', 'Sound effects', 'Combat, abilities, enemies, ambience')}
                  {slider('ui', 'Interface', 'Clicks, level-up, pickups')}
                </div>
              </>
            )}
            {tab === 'play' && (
              <div className="setting-options ks-list">
                {row('reducedEffects', 'Reduced visual effects', 'Removes flashes, halo and camera shake', SCOPE.nexusRush)}
                {!settings.reducedEffects &&
                  slider('effects', 'Effect strength', 'Camera shake, flashes and screen ripples; 0 is the same as reduced', SCOPE.rush)}
                {row('pauseOnBlur', 'Pause on focus loss', 'Prevents damage while alt-tabbed', SCOPE.rush)}
                {row('coopSplit', 'Co-op split screen', 'Local co-op: splits the view when the partners are far apart', SCOPE.rush)}
              </div>
            )}
            {tab === 'access' && (
              <>
                <p className="ks-note">
                  {scope('All six games')} These hold everywhere at once. Each game has them in its own options too.
                </p>
                <div className="setting-options ks-list">
                  {full.can && (
                    <Switch
                      name="Fullscreen"
                      note={full.byKey ? FULL_KEY_NOTE : FULL_NOTE}
                      on={full.on}
                      onChange={on => void full.set(on)}
                      testId="opt-fullscreen"
                    />
                  )}
                  <Switch
                    name="Larger text"
                    note={TEXT_NOTE}
                    on={sight.largeText}
                    onChange={largeText => setAccess({ largeText })}
                    testId="opt-large-text"
                  />
                  <div className="ks-row ks-pick">
                    <span className="ks-text">
                      <b id="ks-sight">Colour-blind colours</b>
                      <small>
                        {SIGHT_NOTE} {SIGHT_CHOICES.find(c => c.value === sight.sight)?.hint}
                      </small>
                    </span>
                    <span role="radiogroup" aria-labelledby="ks-sight" data-testid="opt-sight" data-value={sight.sight}>
                      {SIGHT_CHOICES.map(c => (
                        <button
                          key={c.value}
                          type="button"
                          role="radio"
                          aria-checked={c.value === sight.sight}
                          className={c.value === sight.sight ? 'on' : ''}
                          onClick={() => setAccess({ sight: c.value })}
                          data-testid={`opt-sight-${c.value}`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </span>
                  </div>
                </div>
              </>
            )}
            {tab === 'controls' && (
              <>
                <p className="ks-note">
                  {scope(SCOPE.rush)} Rush's keyboard and controller layout. Every other game shows its own in its help or options.
                </p>
                <ControllerMap className="ks-map" />
              </>
            )}
            {tab === 'data' && <SaveData save={save} inRun={inRun} />}
          </div>
        </div>
        <footer className="ks-foot">
          <span>Changes apply as you make them.</span>
          <button type="button" className="kx-btn kx-btn--primary ks-save" onClick={onClose} data-pad-cancel data-pad-default>
            Save &amp; close
          </button>
        </footer>
      </section>
    </div>
  );
}
