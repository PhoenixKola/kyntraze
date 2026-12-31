/** Options (sound, graphics, controls, accessibility, gameplay, data). */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ask } from '../../ui/Frame';
import { AccessRows } from '../../ui/AccessRows';
import { ActRow, DemoFlash, DemoSound, KeyRows, OptionsScreen, SliderRow, SwitchRow, type OptionTab } from '../../ui/Options';
import { ACTION_LABEL, DEFAULT_BINDINGS, keyLabel, type Action, type Bindings } from '../presentation/input';
import { exportProfile, importProfile, type Profile, type Settings } from '../save/save';
import { Ic } from './icons';

type OptTab = 'sound' | 'graphics' | 'controls' | 'access' | 'data';
const OPT_TABS: readonly OptionTab<OptTab>[] = (
  [
    ['sound', 'Sound', 'sound'],
    ['graphics', 'Graphics', 'graphics'],
    ['controls', 'Controls', 'controls'],
    ['access', 'Accessibility', 'access'],
    ['data', 'Save data', 'data'],
  ] as const
).map(([id, label, icon]) => ({ id, label, icon: <Ic n={icon} size={19} /> }));
const BIND_GROUPS: { label: string; keys: Action[] }[] = [
  { label: 'Movement', keys: ['up', 'down', 'left', 'right'] },
  { label: 'Combat', keys: ['strike', 'pass', 'flick', 'magnet', 'boost', 'dash', 'slide'] },
  { label: 'Abilities', keys: ['abilityA', 'abilityB', 'signature', 'form'] },
  { label: 'Team and system', keys: ['ping', 'pause', 'skip'] },
];
const PAD_KEYS: readonly (readonly [string, string])[] = [
  ['L-stick', 'Move'],
  ['R-stick', 'Aim'],
  ['X', 'Strike'],
  ['B', 'Pass'],
  ['RT', 'Boost'],
  ['A', 'Dash (hold to fly)'],
  ['LT', 'Slide (dive in the sky)'],
  ['R3', 'Lift the core'],
  ['L3', 'Magnet and block (hold)'],
  ['LB RB', 'Abilities'],
  ['Y', 'Signature'],
  ['D-pad ↑', 'Awaken'],
  ['D-pad →', 'Call to teammates'],
  ['Start', 'Pause'],
];
export function OptionsPanel({
  settings: s,
  onChange,
  onClose,
  profile,
  onImport,
  onReset,
  inMatch = false,
}: {
  settings: Settings;
  onChange: (p: Partial<Settings>) => void;
  onClose: () => void;
  profile: Profile;
  onImport: (p: Profile) => void;
  onReset: () => void;
  inMatch?: boolean;
}) {
  const [tab, setTab] = useState<OptTab>('sound'),
    [capture, setCapture] = useState<Action | null>(null),
    [msg, setMsg] = useState(''),
    [confirm, setConfirm] = useState(false),
    fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!capture) return;
    const on = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const now = s.bindings[capture],
        next = [
          e.code,
          ...now.filter(c => c !== e.code && !c.startsWith('Mouse')).slice(0, 1),
          ...now.filter(c => c.startsWith('Mouse')),
        ].slice(0, 3);
      if (e.code !== 'Escape') onChange({ bindings: { ...s.bindings, [capture]: next } as Bindings });
      setCapture(null);
    };
    window.addEventListener('keydown', on, true);
    return () => window.removeEventListener('keydown', on, true);
  }, [capture, s.bindings, onChange]);
  const clash = (a: Action) => (Object.keys(s.bindings) as Action[]).find(o => o !== a && s.bindings[o].some(c => s.bindings[a][0] === c));
  const vol = (k: 'master' | 'music' | 'sfx' | 'ui', label: string, note: string) => (
    <SliderRow
      label={label}
      note={note}
      value={s[k]}
      onChange={v => onChange({ [k]: v })}
      show={<DemoSound level={k === 'master' ? s.master : s.master * s[k]} off={s.muted} />}
    />
  );
  const flip = (
    k: 'shake' | 'reducedFx' | 'replays' | 'hideCosmetics' | 'colorblind' | 'reducedMotion' | 'hints' | 'aimHelp' | 'follow' | 'regalia',
    label: string,
    note: string,
    show?: ReactNode,
  ) => <SwitchRow label={label} note={note} show={show} on={s[k]} onChange={v => onChange({ [k]: v })} />;
  const save = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportProfile(profile)], { type: 'application/json' }));
    a.download = 'fracture-arena-save.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setMsg('Backup downloaded.');
  };
  const load = async (f?: File) => {
    if (!f) return;
    if (f.size > 300_000) {
      setMsg('That file is too large to be a Fracture Arena save.');
      return;
    }
    const p = importProfile(await f.text());
    if (p) onImport(p);
    setMsg(p ? 'Save imported.' : 'That file is not a valid Fracture Arena save. Nothing was changed.');
  };
  return (
    <>
      <OptionsScreen<OptTab>
        kicker={inMatch ? 'Match paused' : 'Fracture Arena'}
        tabs={OPT_TABS}
        tab={tab}
        onTab={setTab}
        onClose={onClose}
        testId="ar-options"
        doneTestId="ar-options-done"
        className="ar-optpage"
      >
        {tab === 'sound' && (
          <>
            {vol('master', 'Master volume', 'Everything you hear.')}
            {vol('music', 'Music and crowd', 'The score and the stadium around the pitch.')}
            {vol('sfx', 'Effects', 'Strikes, saves, abilities and the core.')}
            {vol('ui', 'Interface', 'Menus and the match HUD.')}
            <SwitchRow
              label="Mute everything"
              note="Silences all of it without changing the sliders."
              on={s.muted}
              onChange={v => onChange({ muted: v })}
              show={<DemoSound level={s.master} off={s.muted} />}
            />
          </>
        )}
        {tab === 'graphics' && (
          <>
            {flip('shake', 'Screen shake', 'The camera kicks on hard strikes and goals.')}
            {flip('reducedFx', 'Reduced effects', 'Fewer particles and no glow around abilities.', <DemoFlash calm={s.reducedFx} />)}
            {flip('replays', 'Goal replays', 'An instant replay after each goal. Skip it with Enter.')}
            {flip(
              'regalia',
              'Wings and tails in Arena',
              'Shows the wings, tails and cloaks of awakened athletes. Off keeps the pitch and the core easy to see.',
            )}
            {flip('hideCosmetics', 'Hide cosmetics', 'Uses the plain core, banners and emblems.')}
          </>
        )}
        {tab === 'controls' && (
          <>
            {BIND_GROUPS.map(g => (
              <section key={g.label} className="ar-binds">
                <h4>{g.label}</h4>
                <div>
                  {g.keys.map(a => (
                    <div key={a} className={clash(a) ? 'clash' : ''}>
                      <span>
                        {ACTION_LABEL[a]}
                        {clash(a) && <small>Also used by {ACTION_LABEL[clash(a)!]}</small>}
                      </span>
                      <button
                        type="button"
                        className={capture === a ? 'on' : ''}
                        onClick={() => setCapture(capture === a ? null : a)}
                        aria-label={`Rebind ${ACTION_LABEL[a]}`}
                        {...(capture === a ? { 'data-capture': true } : {})}
                      >
                        {capture === a ? <em>Press a key</em> : s.bindings[a].map(c => <kbd key={c}>{keyLabel(c)}</kbd>)}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ))}
            <ActRow
              label="Default controls"
              note="Choose an action, then press its new key. Escape cancels. This puts every key back."
              action="Restore"
              onClick={() => onChange({ bindings: JSON.parse(JSON.stringify(DEFAULT_BINDINGS)) as Bindings })}
            />
            <KeyRows title="Controller" rows={PAD_KEYS} />
          </>
        )}
        {tab === 'access' && (
          <>
            {flip('colorblind', 'Colour-blind team colours', 'Blue against orange. The rings also differ: solid and dashed.')}
            {flip(
              'reducedMotion',
              'Reduced motion',
              'A calmer camera and no sweeping banners. It follows your system setting.',
              <DemoFlash calm={s.reducedMotion} />,
            )}
            {flip('hints', 'Aim and pass hints', 'Shows the aim arrow and the best pass target.')}
            {flip(
              'aimHelp',
              'Light aim help',
              'A strike waits a moment for the core, reaches it on any side of you and bends a near miss into the goal. Boosting into a loose core knocks it on.',
            )}
            {flip('follow', 'Follow camera', 'Stays with you and leans toward the core. Off shows the whole pitch.')}
            <AccessRows own={s.textLarge} onOwn={() => onChange({ textLarge: false })} />
          </>
        )}
        {tab === 'data' && (
          <>
            <ActRow label="Back up" note="Downloads a file with your records, milestones and cosmetics." action="Export" onClick={save} />
            <ActRow
              label="Restore"
              note="Replaces your progress with a backup file, after checking it."
              action="Import"
              onClick={() => fileRef.current?.click()}
            />
            <ActRow
              label="Start over"
              note="Erases records, milestones, cosmetics and drill medals."
              action="Reset"
              danger
              onClick={() => setConfirm(true)}
            />
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              aria-label="Import save file"
              onChange={e => {
                void load(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <p role="status" className="ar-savemsg">
              {msg || 'Progress is stored in this browser only.'}
            </p>
          </>
        )}
      </OptionsScreen>
      {confirm && (
        <Ask
          title="Erase your Arena progress?"
          yes="Erase it"
          no="Keep it"
          yesTestId="ar-reset-yes"
          onNo={() => setConfirm(false)}
          onYes={() => {
            onReset();
            setConfirm(false);
            setMsg('Progress reset.');
          }}
        >
          Records, milestones, cosmetics and drill medals are erased. The other games are not touched.
        </Ask>
      )}
    </>
  );
}
