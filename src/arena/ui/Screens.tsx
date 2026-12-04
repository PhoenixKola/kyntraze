/** Heroes gallery, Records / Milestones / Cosmetics, and Options (sound, graphics, controls, accessibility, gameplay, data). */
import { useEffect, useRef, useState } from 'react';
import { HEROES } from '../content/kits';
import { COSMETICS, COSMETIC_BY_ID, MILESTONES, type CosmeticKind } from '../content/progression';
import { HERO_IDS, type HeroId } from '../core/types';
import { ACTION_LABEL, DEFAULT_BINDINGS, keyLabel, type Action, type Bindings } from '../presentation/input';
import { exportProfile, importProfile, type Profile, type RecordRow, type Settings } from '../save/save';
import { Back, Bars, Btn, Chip, Modal, Segmented, Slider, Stat, Tabs, Toggle, abilityIcon, arArt, portrait } from './kit';
import { ControlsList } from './MatchScreen';

export function HeroesScreen({ onBack, onTry }: { onBack: () => void; onTry: (h: HeroId) => void }) {
  const [h, setH] = useState<HeroId>('kai'), [form, setForm] = useState(0), d = HEROES[h];
  const f = d.forms[Math.min(form, d.forms.length - 1)];
  return (
    <main className="ar-screen ar-heroes" data-testid="ar-heroes" style={{ '--hc': d.accent } as React.CSSProperties}>
      <header className="ar-top"><Back onClick={onBack}/><h2>Heroes</h2><span/></header>
      <div className="ar-hero-pick" role="tablist" aria-label="Hero">{HERO_IDS.map(id => <button key={id} role="tab" aria-selected={h === id} className={h === id ? 'on' : ''} onClick={() => { setH(id); setForm(0); }} data-testid={`ar-gal-${id}`}><img src={portrait(id)} alt="" width={44} height={44}/><b>{HEROES[id].name}</b></button>)}</div>
      <div className="ar-hero-body">
        <section className="ar-hero-stage"><img className="ar-hero-img" src={portrait(h, Math.min(form, 2))} alt={`${d.name}, ${f.name}`}/><div className="ar-hero-name"><small>{d.title}</small><h2>{d.name}</h2><Chip tone="gold">{d.role}</Chip></div></section>
        <section className="ar-card">
          <p>{d.blurb}</p><p className="ar-dim">{d.style}</p><Bars stats={d.stats}/>
          <h3>Familiar</h3><p><b>{d.familiar}</b> <span className="ar-dim">· bound to the signature ability</span></p>
          <h3>Abilities</h3>
          <ul className="ar-abil">{d.abilities.map((a, i) => <li key={a.id}><img src={abilityIcon(h, i)} alt="" width={48} height={48}/><span><b>{a.name}</b><small>{a.slot === 2 ? 'Signature' : `Ability ${i + 1}`} · {a.cd}s · {a.cost} energy</small><em>{a.blurb}</em></span></li>)}</ul>
          <h3>Awakening <small>build Resonance by passing, saving and striking</small></h3>
          <div className="ar-forms" role="tablist" aria-label="Forms">{d.forms.map((fm, i) => <button key={fm.id} role="tab" aria-selected={form === i} className={form === i ? 'on' : ''} onClick={() => setForm(i)}><b>{fm.name}</b><small>{fm.threshold ? `${fm.threshold} Resonance` : 'Start'}</small></button>)}</div>
          <p className="ar-dim ar-small">{f.blurb}{f.mods.dur ? ` Lasts about ${f.mods.dur}s. Bonuses stay small: ${Math.round((f.mods.speed - 1) * 100)}% speed, ${Math.round((f.mods.strike - 1) * 100)}% strike.` : ''}</p>
          <Btn kind="primary" onClick={() => onTry(h)} data-testid="ar-try">Try {d.name} in practice</Btn>
        </section>
      </div>
    </main>
  );
}

const KINDS: { v: CosmeticKind; label: string }[] = [{ v: 'core', label: 'Cores' }, { v: 'trail', label: 'Trails' }, { v: 'banner', label: 'Banners' }, { v: 'emblem', label: 'Emblems' }, { v: 'celebration', label: 'Celebrations' }];
const SETTING_KEY: Record<CosmeticKind, 'coreSkin' | 'trail' | 'banner' | 'emblem' | 'celebration'> = { core: 'coreSkin', trail: 'trail', banner: 'banner', emblem: 'emblem', celebration: 'celebration' };
const artFor = (kind: CosmeticKind, i: number) => arArt(`cosm/${kind === 'celebration' ? 'celeb' : kind}${i}.webp`);
export function RecordsScreen({ profile, onBack, onSettings, initial = 'records' }: { profile: Profile; onBack: () => void; onSettings: (p: Partial<Settings>) => void; initial?: 'records' | 'milestones' | 'cosmetics' }) {
  const [tab, setTab] = useState(initial), [page, setPage] = useState(0), [kind, setKind] = useState<CosmeticKind>('core'), [filter, setFilter] = useState<'all' | RecordRow['kind']>('all'), t = profile.totals;
  const rows = profile.records.filter(r => filter === 'all' || r.kind === filter), pages = Math.max(1, Math.ceil(rows.length / 8)), pg = Math.min(page, pages - 1), done = MILESTONES.filter(m => profile.milestones[m.id]).length;
  return (
    <main className="ar-screen ar-records" data-testid="ar-records">
      <header className="ar-top"><Back onClick={onBack}/><h2>Records &amp; Cosmetics</h2><span/></header>
      <Tabs label="Section" value={tab} onChange={setTab} tabs={[{ v: 'records', label: 'Records' }, { v: 'milestones', label: 'Milestones', badge: `${done}/${MILESTONES.length}` }, { v: 'cosmetics', label: 'Cosmetics' }]}/>
      {tab === 'records' && <div className="ar-split">
        <section className="ar-card"><h3>Career</h3><div className="ar-stats"><Stat label="Matches" value={t.matches}/><Stat label="Wins" value={t.wins} sub={t.matches ? `${Math.round((t.wins / t.matches) * 100)}%` : '–'}/><Stat label="Goals" value={t.goals}/><Stat label="Assists" value={t.assists}/><Stat label="Saves" value={t.saves}/><Stat label="Awakenings" value={t.forms}/><Stat label="Cups won" value={t.cupsWon} sub={`${t.cupsFinished} finished`}/><Stat label="Drills" value={Object.values(profile.drills).filter(m => m.medal > 0).length} sub="of 8 passed"/></div>
          <h3>Most played</h3><ul className="ar-by">{HERO_IDS.map(h => <li key={h}><img src={portrait(h)} alt="" width={28} height={28}/><b>{HEROES[h].name}</b><span>{t.byHero[h] ?? 0}</span></li>)}</ul></section>
        <section className="ar-card"><div className="ar-row-head"><h3>Match history</h3><Segmented label="Filter" value={filter} onChange={v => { setFilter(v); setPage(0); }} options={[{ v: 'all', label: 'All' }, { v: 'quick', label: 'Quick' }, { v: 'cup', label: 'Cup' }, { v: 'online', label: 'Online' }]}/></div>
          {rows.length === 0 ? <p className="ar-empty">No finished matches yet. Play a Quick Play match and it will appear here.</p> : <ul className="ar-hist">{rows.slice(pg * 8, pg * 8 + 8).map(r => <li key={r.id} data-w={r.winner < 0 ? 'd' : r.winner === 0 ? 'w' : 'l'}><i>{r.winner < 0 ? 'D' : r.winner === 0 ? 'W' : 'L'}</i><b>{r.score[0]}–{r.score[1]}</b><span>{HEROES[r.hero].name} · {r.mode} · {r.kind}{r.overtime ? ' · OT' : ''}</span><small>{r.goals}G {r.assists}A {r.saves}S</small><time>{new Date(r.at).toLocaleDateString()}</time></li>)}</ul>}
          {pages > 1 && <div className="ar-pager"><Btn kind="quiet" disabled={pg === 0} onClick={() => setPage(pg - 1)}>Previous</Btn><span>Page {pg + 1} of {pages}</span><Btn kind="quiet" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>Next</Btn></div>}</section>
      </div>}
      {tab === 'milestones' && <section className="ar-card"><ul className="ar-miles">{MILESTONES.map(m => { const got = !!profile.milestones[m.id], rw = m.reward ? COSMETIC_BY_ID[m.reward] : null; return <li key={m.id} data-done={got ? 1 : 0} data-testid={`ar-ms-${m.id}`}><i aria-hidden>{got ? '★' : '☆'}</i><span><b>{m.name}</b><small>{m.text}</small></span><em>{rw ? `Reward: ${rw.name}` : 'Bragging rights'}</em></li>; })}</ul></section>}
      {tab === 'cosmetics' && <section className="ar-card"><Segmented label="Category" value={kind} onChange={setKind} options={KINDS}/>
        <div className="ar-cosm">{COSMETICS.filter(c => c.kind === kind).map(c => { const own = profile.owned.includes(c.id), key = SETTING_KEY[kind], on = profile.settings[key] === c.index; return <button key={c.id} className={`ar-cos ${on ? 'on' : ''}`} disabled={!own} onClick={() => onSettings({ [key]: c.index } as Partial<Settings>)} aria-pressed={on} data-testid={`ar-cos-${c.id}`}><span className="ar-cos-art" style={{ backgroundImage: `url(${artFor(kind, c.index)})` }}/><b>{c.name}</b><small>{own ? c.blurb : `Locked · ${MILESTONES.find(m => m.reward === c.id)?.name ?? ''}`}</small>{on && <Chip tone="gold">Equipped</Chip>}</button>; })}</div>
        <p className="ar-dim ar-small">Cosmetics are visual only. They never change physics, stats or fairness. Online opponents see your equipped banner and emblem.</p></section>}
    </main>
  );
}

type OptTab = 'sound' | 'graphics' | 'controls' | 'access' | 'data';
export function OptionsPanel({ settings, onChange, onClose, profile, onImport, onReset, inMatch = false }: { settings: Settings; onChange: (p: Partial<Settings>) => void; onClose: () => void; profile: Profile; onImport: (p: Profile) => void; onReset: () => void; inMatch?: boolean }) {
  const [tab, setTab] = useState<OptTab>('sound'), [capture, setCapture] = useState<Action | null>(null), [msg, setMsg] = useState(''), [confirm, setConfirm] = useState(false), fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!capture) return; const on = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); if (e.code !== 'Escape') onChange({ bindings: { ...settings.bindings, [capture]: [e.code, ...settings.bindings[capture].filter(c => c !== e.code && !c.startsWith('Mouse')).slice(0, 1), ...settings.bindings[capture].filter(c => c.startsWith('Mouse'))].slice(0, 3) } as Bindings }); setCapture(null); };
    window.addEventListener('keydown', on, true); return () => window.removeEventListener('keydown', on, true);
  }, [capture, settings.bindings, onChange]);
  const rebindConflict = (a: Action) => (Object.keys(settings.bindings) as Action[]).find(o => o !== a && settings.bindings[o].some(c => settings.bindings[a][0] === c));
  return (
    <Modal title="Options" kicker={inMatch ? 'PAUSED' : 'SETTINGS'} onClose={onClose} wide testId="ar-options">
      <Tabs label="Options" value={tab} onChange={setTab} tabs={[{ v: 'sound', label: 'Sound' }, { v: 'graphics', label: 'Graphics' }, { v: 'controls', label: 'Controls' }, { v: 'access', label: 'Accessibility' }, { v: 'data', label: 'Data' }]}/>
      <div className="ar-opt-body">
        {tab === 'sound' && <><Toggle on={settings.muted} onChange={v => onChange({ muted: v })} label="Mute all"/><Slider label="Master" value={settings.master} onChange={v => onChange({ master: v })}/><Slider label="Music and crowd" value={settings.music} onChange={v => onChange({ music: v })}/><Slider label="Effects" value={settings.sfx} onChange={v => onChange({ sfx: v })}/><Slider label="Interface" value={settings.ui} onChange={v => onChange({ ui: v })}/></>}
        {tab === 'graphics' && <><Toggle on={settings.shake} onChange={v => onChange({ shake: v })} label="Screen shake" hint="Impact and goal camera shake."/><Toggle on={settings.reducedFx} onChange={v => onChange({ reducedFx: v })} label="Reduced effects" hint="Fewer particles, no ability glow bloom."/><Toggle on={settings.replays} onChange={v => onChange({ replays: v })} label="Goal replays" hint="Instant replay after each goal. You can always skip with Enter."/><Toggle on={settings.hideCosmetics} onChange={v => onChange({ hideCosmetics: v })} label="Hide cosmetics" hint="Use the plain core, banners and emblems."/></>}
        {tab === 'controls' && <><p className="ar-dim ar-small">Click a key to rebind it, then press the new key. Esc cancels. Mouse buttons keep strike and pass.</p>
          <div className="ar-bind">{(Object.keys(settings.bindings) as Action[]).map(a => <div key={a} className="ar-bind-row"><span>{ACTION_LABEL[a]}</span><button type="button" className={capture === a ? 'on' : ''} onClick={() => setCapture(capture === a ? null : a)} aria-label={`Rebind ${ACTION_LABEL[a]}`}>{capture === a ? 'Press a key…' : settings.bindings[a].map(keyLabel).join(' / ')}</button>{rebindConflict(a) && <small className="warn">Also used by {ACTION_LABEL[rebindConflict(a)!]}</small>}</div>)}</div>
          <Btn kind="quiet" onClick={() => onChange({ bindings: JSON.parse(JSON.stringify(DEFAULT_BINDINGS)) as Bindings })}>Restore default controls</Btn>
          <p className="ar-dim ar-small">Gamepad: left stick move, right stick aim, X strike, B pass, RT boost, A dash, LB/RB abilities, Y signature, LT awaken, Start pause.</p></>}
        {tab === 'access' && <><Toggle on={settings.colorblind} onChange={v => onChange({ colorblind: v })} label="Colour-blind team colours" hint="Blue versus orange. Team rings also differ by outline: solid versus dashed."/><Toggle on={settings.reducedMotion} onChange={v => onChange({ reducedMotion: v })} label="Reduced motion" hint="Calmer camera, no banner sweeps. Follows your system setting automatically."/><Toggle on={settings.hints} onChange={v => onChange({ hints: v })} label="Aim and pass hints" hint="Show the aim arrow and best pass target."/><Toggle on={settings.textLarge} onChange={v => onChange({ textLarge: v })} label="Larger interface text"/>{!inMatch && <ControlsList bindings={settings.bindings}/>}</>}
        {tab === 'data' && <><p className="ar-dim ar-small">Progress is stored in this browser only. Export a backup before clearing site data.</p>
          <div className="ar-data"><Btn onClick={() => { const blob = new Blob([exportProfile(profile)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'fracture-arena-save.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); setMsg('Backup downloaded.'); }}>Export save</Btn>
            <Btn onClick={() => fileRef.current?.click()}>Import save</Btn><input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Import save file" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 300_000) { setMsg('That file is too large to be a Fracture Arena save.'); return; } const p = importProfile(await f.text()); if (p) { onImport(p); setMsg('Save imported.'); } else setMsg('That file is not a valid Fracture Arena save. Nothing was changed.'); e.target.value = ''; }}/>
            <Btn kind="danger" onClick={() => setConfirm(true)}>Reset progress…</Btn></div>
          <p role="status" className="ar-dim">{msg}</p>
          {confirm && <div className="ar-confirm" role="alertdialog" aria-label="Confirm reset"><b>Reset all Fracture Arena progress?</b><span>Records, milestones, cosmetics and drill medals are erased. Other KYNTRAZE games are not touched.</span><div><Btn kind="danger" onClick={() => { onReset(); setConfirm(false); setMsg('Progress reset.'); }} data-testid="ar-reset-yes">Erase progress</Btn><Btn onClick={() => setConfirm(false)} autoFocus>Keep it</Btn></div></div>}</>}
      </div>
      <div className="ar-modal-actions"><Btn kind="primary" onClick={onClose} data-testid="ar-options-done">Done</Btn></div>
    </Modal>
  );
}
