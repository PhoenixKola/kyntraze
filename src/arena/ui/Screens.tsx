/** Heroes gallery, Records / Milestones / Cosmetics, and Options (sound, graphics, controls, accessibility, gameplay, data). */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ask } from '../../ui/Frame';
import { ActRow, DemoFlash, DemoSound, DemoText, KeyRows, OptionsScreen, SliderRow, SwitchRow, type OptionTab } from '../../ui/Options';
import { HEROES } from '../content/kits';
import { COSMETICS, COSMETIC_BY_ID, MILESTONES, type CosmeticKind } from '../content/progression';
import { HERO_IDS, type HeroId } from '../core/types';
import { ACTION_LABEL, DEFAULT_BINDINGS, keyLabel, type Action, type Bindings } from '../presentation/input';
import { exportProfile, importProfile, type Profile, type RecordRow, type Settings } from '../save/save';
import { Ic, type IconName } from './icons';
import { Back, Bars, Btn, Chip, Segmented, Tabs, abilityIcon, arArt, formArt, portrait, starArt } from './kit';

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
const OPT_TABS: readonly OptionTab<OptTab>[] = ([['sound', 'Sound', 'sound'], ['graphics', 'Graphics', 'graphics'], ['controls', 'Controls', 'controls'], ['access', 'Accessibility', 'access'], ['data', 'Save data', 'data']] as const).map(([id, label, icon]) => ({ id, label, icon: <Ic n={icon} size={19}/> }));
const BIND_GROUPS: { label: string; keys: Action[] }[] = [
  { label: 'Movement', keys: ['up', 'down', 'left', 'right'] }, { label: 'Combat', keys: ['strike', 'pass', 'boost', 'dash'] },
  { label: 'Abilities', keys: ['abilityA', 'abilityB', 'signature', 'form'] }, { label: 'Team and system', keys: ['ping', 'pause', 'skip'] },
];
const PAD_KEYS: readonly (readonly [string, string])[] = [['L-stick', 'Move'], ['R-stick', 'Aim'], ['X', 'Strike'], ['B', 'Pass'], ['RT', 'Boost'], ['A', 'Dash'], ['LB RB', 'Abilities'], ['Y', 'Signature'], ['LT', 'Awaken'], ['Start', 'Pause']];
export function OptionsPanel({ settings: s, onChange, onClose, profile, onImport, onReset, inMatch = false }: { settings: Settings; onChange: (p: Partial<Settings>) => void; onClose: () => void; profile: Profile; onImport: (p: Profile) => void; onReset: () => void; inMatch?: boolean }) {
  const [tab, setTab] = useState<OptTab>('sound'), [capture, setCapture] = useState<Action | null>(null), [msg, setMsg] = useState(''), [confirm, setConfirm] = useState(false), fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!capture) return;
    const on = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      const now = s.bindings[capture], next = [e.code, ...now.filter(c => c !== e.code && !c.startsWith('Mouse')).slice(0, 1), ...now.filter(c => c.startsWith('Mouse'))].slice(0, 3);
      if (e.code !== 'Escape') onChange({ bindings: { ...s.bindings, [capture]: next } as Bindings });
      setCapture(null);
    };
    window.addEventListener('keydown', on, true); return () => window.removeEventListener('keydown', on, true);
  }, [capture, s.bindings, onChange]);
  const clash = (a: Action) => (Object.keys(s.bindings) as Action[]).find(o => o !== a && s.bindings[o].some(c => s.bindings[a][0] === c));
  const vol = (k: 'master' | 'music' | 'sfx' | 'ui', label: string, note: string) => <SliderRow label={label} note={note} value={s[k]} onChange={v => onChange({ [k]: v })} show={<DemoSound level={k === 'master' ? s.master : s.master * s[k]} off={s.muted}/>}/>;
  const flip = (k: 'shake' | 'reducedFx' | 'replays' | 'hideCosmetics' | 'colorblind' | 'reducedMotion' | 'hints' | 'aimHelp' | 'follow' | 'textLarge', label: string, note: string, show?: ReactNode) => <SwitchRow label={label} note={note} show={show} on={s[k]} onChange={v => onChange({ [k]: v })}/>;
  const save = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportProfile(profile)], { type: 'application/json' })); a.download = 'fracture-arena-save.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000); setMsg('Backup downloaded.');
  };
  const load = async (f?: File) => {
    if (!f) return; if (f.size > 300_000) { setMsg('That file is too large to be a Fracture Arena save.'); return; }
    const p = importProfile(await f.text()); if (p) onImport(p); setMsg(p ? 'Save imported.' : 'That file is not a valid Fracture Arena save. Nothing was changed.');
  };
  return (
    <>
      <OptionsScreen<OptTab> kicker={inMatch ? 'Match paused' : 'Fracture Arena'} tabs={OPT_TABS} tab={tab} onTab={setTab} onClose={onClose} testId="ar-options" doneTestId="ar-options-done" className="ar-optpage">
        {tab === 'sound' && <>
          {vol('master', 'Master volume', 'Everything you hear.')}{vol('music', 'Music and crowd', 'The score and the stadium around the pitch.')}{vol('sfx', 'Effects', 'Strikes, saves, abilities and the core.')}{vol('ui', 'Interface', 'Menus and the match HUD.')}
          <SwitchRow label="Mute everything" note="Silences all of it without changing the sliders." on={s.muted} onChange={v => onChange({ muted: v })} show={<DemoSound level={s.master} off={s.muted}/>}/></>}
        {tab === 'graphics' && <>
          {flip('shake', 'Screen shake', 'The camera kicks on hard strikes and goals.')}{flip('reducedFx', 'Reduced effects', 'Fewer particles and no glow around abilities.', <DemoFlash calm={s.reducedFx}/>)}
          {flip('replays', 'Goal replays', 'An instant replay after each goal. Skip it with Enter.')}{flip('hideCosmetics', 'Hide cosmetics', 'Uses the plain core, banners and emblems.')}</>}
        {tab === 'controls' && <>
          {BIND_GROUPS.map(g => (
            <section key={g.label} className="ar-binds"><h4>{g.label}</h4>
              <div>{g.keys.map(a => (
                <div key={a} className={clash(a) ? 'clash' : ''}><span>{ACTION_LABEL[a]}{clash(a) && <small>Also used by {ACTION_LABEL[clash(a)!]}</small>}</span>
                  <button type="button" className={capture === a ? 'on' : ''} onClick={() => setCapture(capture === a ? null : a)} aria-label={`Rebind ${ACTION_LABEL[a]}`} {...(capture === a ? { 'data-capture': true } : {})}>{capture === a ? <em>Press a key</em> : s.bindings[a].map(c => <kbd key={c}>{keyLabel(c)}</kbd>)}</button></div>
              ))}</div></section>
          ))}
          <ActRow label="Default controls" note="Choose an action, then press its new key. Escape cancels. This puts every key back." action="Restore" onClick={() => onChange({ bindings: JSON.parse(JSON.stringify(DEFAULT_BINDINGS)) as Bindings })}/>
          <KeyRows title="Controller" rows={PAD_KEYS}/></>}
        {tab === 'access' && <>
          {flip('colorblind', 'Colour-blind team colours', 'Blue against orange. The rings also differ: solid and dashed.')}{flip('reducedMotion', 'Reduced motion', 'A calmer camera and no sweeping banners. It follows your system setting.', <DemoFlash calm={s.reducedMotion}/>)}
          {flip('hints', 'Aim and pass hints', 'Shows the aim arrow and the best pass target.')}{flip('aimHelp', 'Light aim help', 'Turns a strike that would just miss into the goal mouth.')}
          {flip('follow', 'Follow camera', 'Moves in on you and the core. Off shows the whole pitch.')}{flip('textLarge', 'Larger interface text', 'Scales the menus and the match HUD.', <DemoText large={s.textLarge}/>)}</>}
        {tab === 'data' && <>
          <ActRow label="Back up" note="Downloads a file with your records, milestones and cosmetics." action="Export" onClick={save}/>
          <ActRow label="Restore" note="Replaces your progress with a backup file, after checking it." action="Import" onClick={() => fileRef.current?.click()}/>
          <ActRow label="Start over" note="Erases records, milestones, cosmetics and drill medals." action="Reset" danger onClick={() => setConfirm(true)}/>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Import save file" onChange={e => { void load(e.target.files?.[0]); e.target.value = ''; }}/>
          <p role="status" className="ar-savemsg">{msg || 'Progress is stored in this browser only.'}</p></>}
      </OptionsScreen>
      {confirm && (
        <Ask title="Erase your Arena progress?" yes="Erase it" no="Keep it" yesTestId="ar-reset-yes" onNo={() => setConfirm(false)} onYes={() => { onReset(); setConfirm(false); setMsg('Progress reset.'); }}>
          Records, milestones, cosmetics and drill medals are erased. The other games are not touched.
        </Ask>
      )}
    </>
  );
}
