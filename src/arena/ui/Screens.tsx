/** Heroes gallery, Records / Milestones / Cosmetics, and Options (sound, graphics, controls, accessibility, gameplay, data). */
import { useEffect, useRef, useState } from 'react';
import { HEROES } from '../content/kits';
import { COSMETICS, COSMETIC_BY_ID, MILESTONES, type CosmeticKind } from '../content/progression';
import { HERO_IDS, type HeroId } from '../core/types';
import { ACTION_LABEL, DEFAULT_BINDINGS, keyLabel, type Action, type Bindings } from '../presentation/input';
import { exportProfile, importProfile, type Profile, type RecordRow, type Settings } from '../save/save';
import { Ic, type IconName } from './icons';
import { Back, Bars, Btn, Chip, Modal, Segmented, Slider, Tabs, Toggle, abilityIcon, arArt, formArt, portrait, starArt } from './kit';

export function HeroesScreen({ onBack, onTry }: { onBack: () => void; onTry: (h: HeroId) => void }) {
  const [h, setH] = useState<HeroId>('kai'), [form, setForm] = useState(0), d = HEROES[h];
  const fi = Math.min(form, d.forms.length - 1), f = d.forms[fi], art = formArt(h, fi, 'hero'), back = formArt(h, fi, 'back');
  return (
    <main className="ar-screen ar-heroes" data-testid="ar-heroes" style={{ '--hc': d.accent } as React.CSSProperties}>
      <header className="ar-top">
        <Back onClick={onBack} />
        <h2>Heroes</h2>
        <div className="ar-hero-pick" role="tablist" aria-label="Hero">
          {HERO_IDS.map(id => (
            <button
              key={id}
              role="tab"
              aria-selected={h === id}
              className={h === id ? 'on' : ''}
              style={{ '--pc': HEROES[id].accent } as React.CSSProperties}
              onClick={() => {
                setH(id);
                setForm(0);
              }}
              data-testid={`ar-gal-${id}`}
            >
              <img src={portrait(id)} alt="" width={36} height={36} />
              <b>{HEROES[id].name}</b>
            </button>
          ))}
        </div>
      </header>
      <div className="ar-hg">
        <section className="ar-hstage" key={h}>
          <div className="ar-hs-glow" aria-hidden />
          {back && <div className="ar-hs-back" key={`b${fi}`} style={{ backgroundImage: `url(${back.src})` }} aria-hidden />}
          <img
            className="ar-hs-art"
            key={fi}
            data-form={art ? 1 : 0}
            style={art ? ({ '--ex': art.eyes[0] } as React.CSSProperties) : undefined}
            src={art ? art.src : starArt(h)}
            alt={`${d.name}, ${f.name}`}
          />
          <div className="ar-hs-motes" aria-hidden>
            {[...Array(12)].map((_, i) => (
              <i key={i} style={{ left: `${8 + ((i * 37) % 84)}%`, animationDelay: `${(i * 0.7) % 5}s`, animationDuration: `${5 + (i % 4)}s` }} />
            ))}
          </div>
          <div className="ar-hs-name">
            <small>{d.title}</small>
            <h2>{d.name}</h2>
            <div className="ar-hs-chips">
              <Chip tone="gold">{d.role}</Chip>
              <Chip>{f.name}</Chip>
            </div>
          </div>
          <div className="ar-forms" role="tablist" aria-label="Forms">
            {d.forms.map((fm, i) => (
              <button key={fm.id} role="tab" aria-selected={fi === i} className={fi === i ? 'on' : ''} onClick={() => setForm(i)}>
                <b>{fm.name}</b>
                <small>{fm.threshold ? `${fm.threshold} Resonance` : 'Start'}</small>
              </button>
            ))}
          </div>
        </section>
        <section className="ar-hinfo">
          <p className="ar-hblurb">{d.blurb}</p>
          <div className="ar-hirow">
            <Bars stats={d.stats} />
            <div className="ar-hfam">
              <small>Familiar</small>
              <b>{d.familiar}</b>
              <span className="ar-dim">bound to the signature</span>
            </div>
          </div>
          <h3>Abilities</h3>
          <ul className="ar-abil">
            {d.abilities.map((a, i) => (
              <li key={a.id}>
                <img src={abilityIcon(h, i, a)} alt="" width={52} height={52} />
                <span>
                  <b>{a.name}</b>
                  <small>
                    {a.slot === 2 ? 'Signature' : `Ability ${i + 1}`} · {a.cd}s · {a.cost} energy
                  </small>
                  <em>{a.blurb}</em>
                </span>
              </li>
            ))}
          </ul>
          <div className="ar-hform">
            <h3>{f.name}</h3>
            <p>
              {f.blurb}
              {f.mods.dur ? ` About ${f.mods.dur}s: +${Math.round((f.mods.speed - 1) * 100)}% speed, +${Math.round((f.mods.strike - 1) * 100)}% strike.` : ''}
            </p>
          </div>
          <Btn kind="primary" onClick={() => onTry(h)} data-testid="ar-try">
            Try {d.name} in practice
          </Btn>
        </section>
      </div>
    </main>
  );
}

const KINDS: { v: CosmeticKind; label: string }[] = [{ v: 'core', label: 'Cores' }, { v: 'trail', label: 'Trails' }, { v: 'banner', label: 'Banners' }, { v: 'emblem', label: 'Emblems' }, { v: 'celebration', label: 'Celebrations' }];
const SETTING_KEY: Record<CosmeticKind, 'coreSkin' | 'trail' | 'banner' | 'emblem' | 'celebration'> = { core: 'coreSkin', trail: 'trail', banner: 'banner', emblem: 'emblem', celebration: 'celebration' };
const artFor = (kind: CosmeticKind, i: number) => arArt(`cosm/${kind === 'celebration' ? 'celeb' : kind}${i}.webp`);
const RING = (pct: number, label: string) => <svg viewBox="0 0 64 64" className="ar-ring" role="img" aria-label={`${label} ${pct}%`}><circle cx="32" cy="32" r="27" className="bg"/><circle cx="32" cy="32" r="27" className="fg" strokeDasharray={`${(pct / 100) * 169.6} 169.6`}/><text x="32" y="37" textAnchor="middle">{pct}%</text></svg>;
export function RecordsScreen({ profile, onBack, onSettings, onPlay, initial = 'records' }: { profile: Profile; onBack: () => void; onSettings: (p: Partial<Settings>) => void; onPlay?: () => void; initial?: 'records' | 'milestones' | 'cosmetics' }) {
  const [tab, setTab] = useState(initial), [page, setPage] = useState(0), [kind, setKind] = useState<CosmeticKind>('core'), [filter, setFilter] = useState<'all' | RecordRow['kind']>('all'), t = profile.totals;
  const rows = profile.records.filter(r => filter === 'all' || r.kind === filter), pages = Math.max(1, Math.ceil(rows.length / 6)), pg = Math.min(page, pages - 1), done = MILESTONES.filter(m => profile.milestones[m.id]).length;
  const winPct = t.matches ? Math.round((t.wins / t.matches) * 100) : 0, top = Math.max(1, ...HERO_IDS.map(h => t.byHero[h] ?? 0)), drills = Object.values(profile.drills).filter(m => m.medal > 0).length;
  const tiles: [string, IconName, number | string, string?][] = [['Matches', 'stadium', t.matches], ['Goals', 'ball', t.goals], ['Assists', 'assist', t.assists], ['Saves', 'shield', t.saves], ['Awakenings', 'bolt', t.forms], ['Cups won', 'trophy', t.cupsWon, `${t.cupsFinished} finished`], ['Drills passed', 'target', drills, 'of 8'], ['Milestones', 'star', done, `of ${MILESTONES.length}`]];
  return (
    <main className="ar-screen ar-records" data-testid="ar-records">
      <header className="ar-top">
        <Back onClick={onBack} />
        <h2>Records &amp; Cosmetics</h2>
        <span />
      </header>
      <Tabs
        label="Section"
        value={tab}
        onChange={setTab}
        tabs={[
          { v: 'records', label: 'Records' },
          { v: 'milestones', label: 'Milestones', badge: `${done}/${MILESTONES.length}` },
          { v: 'cosmetics', label: 'Cosmetics' },
        ]}
      />
      {tab === 'records' && (
        <div className="ar-rec">
          <div className="ar-rec-left">
            <section className="ar-rec-hero">
              <img src={arArt(`crest/c${((profile.setup.crest % 8) + 8) % 8}.webp`)} alt="" width={72} height={72} />
              <div>
                <small>Your club</small>
                <h3>{profile.setup.clubName}</h3>
                <span className="ar-rec-wdl">
                  <b className="w">{t.wins}W</b>
                  <b className="d">{t.draws}D</b>
                  <b className="l">{t.losses}L</b>
                </span>
              </div>
              {RING(winPct, 'Win rate')}
            </section>
            <div className="ar-rec-tiles">
              {tiles.map(([l, ic, v, sub]) => (
                <div key={l} className="ar-rt">
                  <i aria-hidden>
                    <Ic n={ic} size={18} />
                  </i>
                  <b>{v}</b>
                  <small>{l}</small>
                  {sub && <em>{sub}</em>}
                </div>
              ))}
            </div>
            <section className="ar-rec-most">
              <h3>Most played</h3>
              {HERO_IDS.map(h => (
                <div key={h} className="ar-mp" style={{ '--pc': HEROES[h].accent } as React.CSSProperties}>
                  <img src={portrait(h)} alt="" width={30} height={30} />
                  <b>{HEROES[h].name}</b>
                  <span>
                    <i style={{ width: `${((t.byHero[h] ?? 0) / top) * 100}%` }} />
                  </span>
                  <em>{t.byHero[h] ?? 0}</em>
                </div>
              ))}
            </section>
          </div>
          <section className="ar-rec-hist">
            <div className="ar-row-head">
              <h3>Match history</h3>
              <Segmented
                label="Filter"
                value={filter}
                onChange={v => {
                  setFilter(v);
                  setPage(0);
                }}
                options={[
                  { v: 'all', label: 'All' },
                  { v: 'quick', label: 'Quick' },
                  { v: 'cup', label: 'Cup' },
                  { v: 'online', label: 'Online' },
                ]}
              />
            </div>
            {rows.length === 0 ? (
              <div className="ar-empty">
                <span aria-hidden>
                  <Ic n="ball" size={34} />
                </span>
                <b>No matches on record yet</b>
                <p>Finish a match and it appears here with the score, your hero and your stats.</p>
                {onPlay && (
                  <Btn kind="primary" onClick={onPlay}>
                    Play a quick match
                  </Btn>
                )}
              </div>
            ) : (
              <ul className="ar-hist">
                {rows.slice(pg * 6, pg * 6 + 6).map(r => (
                  <li key={r.id} data-w={r.winner < 0 ? 'd' : r.winner === 0 ? 'w' : 'l'}>
                    <i>{r.winner < 0 ? 'D' : r.winner === 0 ? 'W' : 'L'}</i>
                    <b>
                      {r.score[0]}–{r.score[1]}
                    </b>
                    <span>
                      <strong>{HEROES[r.hero].name}</strong> · {r.mode} · {r.kind}
                      {r.overtime ? ' · OT' : ''}
                    </span>
                    <small>
                      {r.goals}G {r.assists}A {r.saves}S
                    </small>
                    <time>{new Date(r.at).toLocaleDateString()}</time>
                  </li>
                ))}
              </ul>
            )}
            {pages > 1 && (
              <div className="ar-pager">
                <Btn kind="quiet" disabled={pg === 0} onClick={() => setPage(pg - 1)}>
                  Previous
                </Btn>
                <span>
                  Page {pg + 1} of {pages}
                </span>
                <Btn kind="quiet" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>
                  Next
                </Btn>
              </div>
            )}
          </section>
        </div>
      )}
      {tab === 'milestones' && (
        <section className="ar-card ar-fill">
          <ul className="ar-miles">
            {MILESTONES.map(m => {
              const got = !!profile.milestones[m.id],
                rw = m.reward ? COSMETIC_BY_ID[m.reward] : null;
              return (
                <li key={m.id} data-done={got ? 1 : 0} data-testid={`ar-ms-${m.id}`}>
                  <i aria-hidden>
                    <Ic n={got ? 'star' : 'lock'} size={16} />
                  </i>
                  <span>
                    <b>{m.name}</b>
                    <small>{m.text}</small>
                  </span>
                  <em>{rw ? `Reward: ${rw.name}` : 'Bragging rights'}</em>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {tab === 'cosmetics' && (
        <section className="ar-card ar-fill">
          <Segmented label="Category" value={kind} onChange={setKind} options={KINDS} />
          <div className="ar-cosm">
            {COSMETICS.filter(c => c.kind === kind).map(c => {
              const own = profile.owned.includes(c.id),
                key = SETTING_KEY[kind],
                on = profile.settings[key] === c.index;
              return (
                <button
                  key={c.id}
                  className={`ar-cos ${on ? 'on' : ''}`}
                  disabled={!own}
                  onClick={() => onSettings({ [key]: c.index } as Partial<Settings>)}
                  aria-pressed={on}
                  data-testid={`ar-cos-${c.id}`}
                >
                  <span className="ar-cos-art" style={{ backgroundImage: `url(${artFor(kind, c.index)})` }} />
                  <b>{c.name}</b>
                  <small>{own ? c.blurb : `Locked · ${MILESTONES.find(m => m.reward === c.id)?.name ?? ''}`}</small>
                  {on && <Chip tone="gold">Equipped</Chip>}
                </button>
              );
            })}
          </div>
          <p className="ar-dim ar-small">
            Cosmetics are visual only. They never change physics, stats or fairness. Online opponents see your equipped banner and emblem.
          </p>
        </section>
      )}
    </main>
  );
}

type OptTab = 'sound' | 'graphics' | 'controls' | 'access' | 'data';
const OPT_TABS: { v: OptTab; label: string; blurb: string; icon: IconName }[] = [
  { v: 'sound', label: 'Sound', blurb: 'Mix the stadium: crowd and music, effects and interface.', icon: 'sound' },
  { v: 'graphics', label: 'Graphics', blurb: 'Effects, camera shake and replays.', icon: 'graphics' },
  { v: 'controls', label: 'Controls', blurb: 'Rebind every key. Mouse buttons keep strike and pass.', icon: 'controls' },
  { v: 'access', label: 'Accessibility', blurb: 'Colour, motion and readability.', icon: 'access' },
  { v: 'data', label: 'Data', blurb: 'Back up, restore or reset your progress.', icon: 'data' },
];
const BIND_GROUPS: { label: string; keys: Action[] }[] = [
  { label: 'Movement', keys: ['up', 'down', 'left', 'right'] }, { label: 'Combat', keys: ['strike', 'pass', 'boost', 'dash'] },
  { label: 'Abilities', keys: ['abilityA', 'abilityB', 'signature', 'form'] }, { label: 'Team and system', keys: ['ping', 'pause', 'skip'] },
];
export function OptionsPanel({ settings, onChange, onClose, profile, onImport, onReset, inMatch = false }: { settings: Settings; onChange: (p: Partial<Settings>) => void; onClose: () => void; profile: Profile; onImport: (p: Profile) => void; onReset: () => void; inMatch?: boolean }) {
  const [tab, setTab] = useState<OptTab>('sound'), [capture, setCapture] = useState<Action | null>(null), [msg, setMsg] = useState(''), [confirm, setConfirm] = useState(false), fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!capture) return; const on = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape')
        onChange({
          bindings: {
            ...settings.bindings,
            [capture]: [
              e.code,
              ...settings.bindings[capture].filter(c => c !== e.code && !c.startsWith('Mouse')).slice(0, 1),
              ...settings.bindings[capture].filter(c => c.startsWith('Mouse')),
            ].slice(0, 3),
          } as Bindings,
        });
      setCapture(null);
    };
    window.addEventListener('keydown', on, true); return () => window.removeEventListener('keydown', on, true);
  }, [capture, settings.bindings, onChange]);
  const rebindConflict = (a: Action) => (Object.keys(settings.bindings) as Action[]).find(o => o !== a && settings.bindings[o].some(c => settings.bindings[a][0] === c));
  const cur = OPT_TABS.find(t => t.v === tab)!;
  return (
    <Modal title="Options" kicker={inMatch ? 'PAUSED' : 'SETTINGS'} onClose={onClose} wide bare testId="ar-options">
      <div className="ar-opt">
        <nav
          className="ar-opt-nav"
          role="tablist"
          aria-label="Options"
          aria-orientation="vertical"
          onKeyDown={e => {
            const i = OPT_TABS.findIndex(t => t.v === tab),
              n = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : -1;
            if (n >= 0 && n < OPT_TABS.length) {
              e.preventDefault();
              setTab(OPT_TABS[n].v);
            }
          }}
        >
          <div className="ar-opt-brand">
            <small>{inMatch ? 'PAUSED' : 'SETTINGS'}</small>
            <h2>Options</h2>
          </div>
          {OPT_TABS.map(t => (
            <button
              key={t.v}
              role="tab"
              aria-selected={tab === t.v}
              tabIndex={tab === t.v ? 0 : -1}
              className={tab === t.v ? 'on' : ''}
              onClick={() => setTab(t.v)}
            >
              <Ic n={t.icon} size={19} />
              <span>{t.label}</span>
            </button>
          ))}
          <Btn kind="primary" className="ar-opt-done" onClick={onClose} data-testid="ar-options-done">
            Done
          </Btn>
        </nav>
        <section className="ar-opt-pane" role="tabpanel" aria-label={cur.label}>
          <header>
            <h3>{cur.label}</h3>
            <p>{cur.blurb}</p>
          </header>
          <div className="ar-opt-body" key={tab}>
            {tab === 'sound' && (
              <>
                <div className="ar-opt-master">
                  <Toggle on={settings.muted} onChange={v => onChange({ muted: v })} label="Mute all" hint="Silence everything, including menu sounds." />
                  <Slider label="Master volume" value={settings.master} onChange={v => onChange({ master: v })} />
                </div>
                <div className="ar-opt-cards">
                  <Slider label="Music and crowd" value={settings.music} onChange={v => onChange({ music: v })} />
                  <Slider label="Effects" value={settings.sfx} onChange={v => onChange({ sfx: v })} />
                  <Slider label="Interface" value={settings.ui} onChange={v => onChange({ ui: v })} />
                </div>
              </>
            )}
            {tab === 'graphics' && (
              <div className="ar-opt-cards two">
                <Toggle on={settings.shake} onChange={v => onChange({ shake: v })} label="Screen shake" hint="Impact and goal camera shake." />
                <Toggle
                  on={settings.reducedFx}
                  onChange={v => onChange({ reducedFx: v })}
                  label="Reduced effects"
                  hint="Fewer particles, no ability glow bloom."
                />
                <Toggle
                  on={settings.replays}
                  onChange={v => onChange({ replays: v })}
                  label="Goal replays"
                  hint="Instant replay after each goal. Skip with Enter."
                />
                <Toggle
                  on={settings.hideCosmetics}
                  onChange={v => onChange({ hideCosmetics: v })}
                  label="Hide cosmetics"
                  hint="Use the plain core, banners and emblems."
                />
              </div>
            )}
            {tab === 'controls' && (
              <>
                {BIND_GROUPS.map(g => (
                  <div key={g.label} className="ar-bind-group">
                    <h4>{g.label}</h4>
                    <div className="ar-bind">
                      {g.keys.map(a => (
                        <div key={a} className="ar-bind-row">
                          <span>{ACTION_LABEL[a]}</span>
                          <button
                            type="button"
                            className={capture === a ? 'on' : ''}
                            onClick={() => setCapture(capture === a ? null : a)}
                            aria-label={`Rebind ${ACTION_LABEL[a]}`}
                          >
                            {capture === a ? <em>Press a key…</em> : settings.bindings[a].map(c => <kbd key={c}>{keyLabel(c)}</kbd>)}
                          </button>
                          {rebindConflict(a) && <small className="warn">Also used by {ACTION_LABEL[rebindConflict(a)!]}</small>}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="ar-opt-foot">
                  <Btn kind="quiet" onClick={() => onChange({ bindings: JSON.parse(JSON.stringify(DEFAULT_BINDINGS)) as Bindings })}>
                    Restore default controls
                  </Btn>
                  <p className="ar-dim ar-small">
                    Click a key, then press the new one. Esc cancels. Gamepad: left stick move, right stick aim, X strike, B pass, RT boost, A dash, LB/RB
                    abilities, Y signature, LT awaken, Start pause.
                  </p>
                </div>
              </>
            )}
            {tab === 'access' && (
              <div className="ar-opt-cards two">
                <Toggle
                  on={settings.colorblind}
                  onChange={v => onChange({ colorblind: v })}
                  label="Colour-blind team colours"
                  hint="Blue versus orange. Rings also differ: solid versus dashed."
                />
                <Toggle
                  on={settings.reducedMotion}
                  onChange={v => onChange({ reducedMotion: v })}
                  label="Reduced motion"
                  hint="Calmer camera, no banner sweeps. Follows your system setting."
                />
                <Toggle on={settings.hints} onChange={v => onChange({ hints: v })} label="Aim and pass hints" hint="Show the aim arrow and best pass target." />
                <Toggle on={settings.aimHelp} onChange={v => onChange({ aimHelp: v })} label="Light aim help" hint="Turns a strike that would just miss into the goal mouth." />
                <Toggle on={settings.follow} onChange={v => onChange({ follow: v })} label="Follow camera" hint="Move in on you and the core. Off shows the whole pitch." />
                <Toggle
                  on={settings.textLarge}
                  onChange={v => onChange({ textLarge: v })}
                  label="Larger interface text"
                  hint="Scales menus and the match HUD."
                />
              </div>
            )}
            {tab === 'data' && (
              <>
                <div className="ar-opt-cards two">
                  <button
                    type="button"
                    className="ar-opt-act"
                    onClick={() => {
                      const blob = new Blob([exportProfile(profile)], { type: 'application/json' }),
                        a = document.createElement('a');
                      a.href = URL.createObjectURL(blob);
                      a.download = 'fracture-arena-save.json';
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
                      setMsg('Backup downloaded.');
                    }}
                  >
                    <b>Export save</b>
                    <small>Download a backup file of your progress.</small>
                  </button>
                  <button type="button" className="ar-opt-act" onClick={() => fileRef.current?.click()}>
                    <b>Import save</b>
                    <small>Restore from a backup file.</small>
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    hidden
                    aria-label="Import save file"
                    onChange={async e => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 300_000) {
                        setMsg('That file is too large to be a Fracture Arena save.');
                        return;
                      }
                      const p = importProfile(await f.text());
                      if (p) {
                        onImport(p);
                        setMsg('Save imported.');
                      } else setMsg('That file is not a valid Fracture Arena save. Nothing was changed.');
                      e.target.value = '';
                    }}
                  />
                  <button type="button" className="ar-opt-act danger" onClick={() => setConfirm(true)}>
                    <b>Reset progress</b>
                    <small>Erase records, milestones and cosmetics.</small>
                  </button>
                </div>
                <p role="status" className="ar-opt-msg">
                  {msg || 'Progress is stored in this browser only.'}
                </p>
                {confirm && (
                  <div className="ar-confirm" role="alertdialog" aria-label="Confirm reset">
                    <b>Reset all Fracture Arena progress?</b>
                    <span>Records, milestones, cosmetics and drill medals are erased. Other KYNTRAZE games are not touched.</span>
                    <div>
                      <Btn
                        kind="danger"
                        onClick={() => {
                          onReset();
                          setConfirm(false);
                          setMsg('Progress reset.');
                        }}
                        data-testid="ar-reset-yes"
                      >
                        Erase progress
                      </Btn>
                      <Btn onClick={() => setConfirm(false)} autoFocus>
                        Keep it
                      </Btn>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </Modal>
  );
}
