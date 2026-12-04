/** Field Journal: the species atlas (seen / owned, habitats, how to find each), quests, milestones and the realm atlas, plus records. */
import { useMemo, useState } from 'react';
import { SPECIES, SPECIES_BY_ID } from '../content/species';
import { MILESTONES, OPPONENTS, QUESTS, SECRETS, ZONE_INFO, wildTable } from '../content/campaign';
import { MOVE } from '../content/moves';
import { completionPct, hasFlag, questState, zoneOpen, chapterOf } from '../core/session';
import { dexCounts, type Journal } from '../core/progress';
import { AFFINITIES } from '../core/types';
import { AFF_NAME, AffChip, AffIcon, Btn, CreatureImg, Panel, bArt } from './kit';

type Tab = 'species' | 'quests' | 'atlas' | 'milestones';
export function JournalScreen({ journal, tab: t0 = 'species', onClose }: { journal: Journal; tab?: Tab; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>(t0), [sel, setSel] = useState<string>(SPECIES[0].id), [filter, setFilter] = useState<'all' | (typeof AFFINITIES)[number]>('all'), [only, setOnly] = useState<'all' | 'owned' | 'missing'>('all');
  const cnt = dexCounts(journal);
  return <main className="bs-journal" data-testid="bs-journal">
    <header className="bs-screen-h"><h2>Field Journal</h2><span className="bs-count">Seen {cnt.seen} · Bound {cnt.owned} / {cnt.total} · Journey {completionPct(journal)}%</span><Btn v="quiet" onClick={onClose} data-pad-cancel data-testid="journal-close">Close</Btn></header>
    <div className="bs-tabs" role="tablist" aria-label="Journal sections">{([['species', 'Species'], ['quests', 'Quests'], ['atlas', 'Realm Atlas'], ['milestones', 'Milestones']] as [Tab, string][]).map(([v, l]) => <button key={v} type="button" role="tab" aria-selected={tab === v} className={tab === v ? 'on' : ''} onClick={() => setTab(v)} data-testid={`tab-${v}`}>{l}</button>)}</div>
    {tab === 'species' && <Species journal={journal} sel={sel} setSel={setSel} filter={filter} setFilter={setFilter} only={only} setOnly={setOnly}/>}
    {tab === 'quests' && <Quests journal={journal}/>}
    {tab === 'atlas' && <Atlas journal={journal}/>}
    {tab === 'milestones' && <Panel title="Milestones" className="bs-ms"><ul>{MILESTONES.map(m => { const got = journal.milestones.includes(m.id); return <li key={m.id} className={got ? 'got' : ''}><span className="bs-ms-mark" aria-hidden>{got ? '✦' : '◇'}</span><span><b>{m.name}</b><small>{m.text}</small></span></li>; })}</ul></Panel>}
  </main>;
}
function Species({ journal, sel, setSel, filter, setFilter, only, setOnly }: { journal: Journal; sel: string; setSel: (s: string) => void; filter: string; setFilter: (f: never) => void; only: string; setOnly: (o: never) => void }) {
  const list = useMemo(() => SPECIES.filter(s => (filter === 'all' || s.aff === filter) && (only === 'all' || (only === 'owned') === !!journal.owned[s.id])), [filter, only, journal.owned]);
  const sp = SPECIES_BY_ID[sel], seen = !!journal.seen[sel], owned = !!journal.owned[sel];
  const where = ZONE_INFO.filter(z => wildTable(z.id).some(e => e.species === sel));
  return <div className="bs-dex">
    <Panel className="bs-dex-list" title="Species">
      <div className="bs-filter" role="radiogroup" aria-label="Affinity filter"><button type="button" role="radio" aria-checked={filter === 'all'} className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all' as never)}>All</button>{AFFINITIES.map(a => <button key={a} type="button" role="radio" aria-checked={filter === a} className={filter === a ? 'on' : ''} onClick={() => setFilter(a as never)} aria-label={AFF_NAME[a]}><AffIcon a={a} size={16}/></button>)}
        <select value={only} onChange={e => setOnly(e.target.value as never)} aria-label="Show"><option value="all">All</option><option value="owned">Bound</option><option value="missing">Not bound</option></select></div>
      <div className="bs-dex-grid">{list.map(s => <button key={s.id} type="button" className={`bs-dex-cell ${sel === s.id ? 'on' : ''} ${journal.owned[s.id] ? 'own' : journal.seen[s.id] ? 'seen' : 'unk'}`} onClick={() => setSel(s.id)} data-testid={`dex-${s.id}`} aria-label={journal.seen[s.id] ? s.name : 'Unknown species'}><CreatureImg id={s.id} className="mini" silhouette={!journal.seen[s.id]}/><small>{journal.seen[s.id] ? s.name : '???'}</small></button>)}</div></Panel>
    <Panel className="bs-dex-detail" title={seen ? sp.name : 'Unknown species'} right={seen ? <AffChip a={sp.aff}/> : undefined}>
      <div className={`bs-portrait aff-${sp.aff}`}><CreatureImg id={sel} className="big" silhouette={!seen} scale/></div>
      {seen ? <><p className="bs-blurb">{sp.blurb}</p><p className="bs-note">{owned ? `${sp.temperament} · ${sp.role}` : 'Bind one to record its full entry.'}</p>
        <h4>Where to find it</h4><p className="bs-note">{owned || seen ? sp.hint : '???'}</p>
        {where.length > 0 && <p className="bs-note">Habitats: {where.map(z => z.name).join(', ')}</p>}
        {sp.to && <p className="bs-note">Evolves into {SPECIES_BY_ID[sp.to].name}{sp.evo ? ` (Lv ${sp.evo.level}${sp.evo.bond ? `, Bond ${sp.evo.bond}` : ''}${sp.evo.zone ? `, in ${sp.evo.zone}` : ''})` : ''}.</p>}
        {owned && <><h4>Learns</h4><div className="bs-known">{sp.learn.map(l => <span key={l.move} className="bs-kmove"><AffIcon a={MOVE[l.move].aff} size={14}/>Lv {l.level} {MOVE[l.move].name}</span>)}{sp.signature && <span className="bs-kmove eq"><AffIcon a={MOVE[sp.signature].aff} size={14}/>{MOVE[sp.signature].name} ✦</span>}</div></>}</> : <p className="bs-note">You have not met this creature yet. Explore the realms to find it.</p>}
    </Panel>
  </div>;
}
function Quests({ journal }: { journal: Journal }) {
  const states = QUESTS.map(q => ({ q, s: questState(journal, q.id) }));
  return <div className="bs-quests"><Panel title="Quests" className="bs-q-list"><ul>{states.map(({ q, s }) => <li key={q.id} className={`q-${s}`} data-testid={`quest-${q.id}`}><span className="bs-q-state" aria-label={s}>{s === 'done' ? '✓' : s === 'open' ? '!' : '·'}</span><span><b>{s === 'locked' ? 'Unknown request' : q.name}</b><small>{s === 'locked' ? 'Someone in a later realm needs help.' : `${q.giver}, ${ZONE_INFO.find(z => z.id === q.zone)!.name}`}</small>{s !== 'locked' && <p>{s === 'done' ? q.blurb : q.goal}</p>}</span></li>)}</ul></Panel>
    <Panel title="Secrets" className="bs-s-list"><p className="bs-note">{journal.secrets.length} of {SECRETS.length} found. Some need a creature’s field talent, the Field Lens or the Keeper’s Charm; none are needed to finish the story.</p><ul>{SECRETS.map(s => { const f = journal.secrets.includes(s.id); return <li key={s.id} className={f ? 'got' : ''}><b>{f ? s.name : '???'}</b><small>{f ? s.reward.text : s.hint}</small></li>; })}</ul></Panel></div>;
}
function Atlas({ journal }: { journal: Journal }) {
  return <div className="bs-atlas">{ZONE_INFO.map(z => { const o = zoneOpen(journal, z.id); return <article key={z.id} className={`bs-zone-card ${o.open ? '' : 'locked'}`} data-testid={`atlas-${z.id}`}><img src={bArt(`zone/${z.id}.webp`)} alt="" draggable={false} loading="lazy"/><div><h3>{z.name}</h3><p>{z.blurb}</p><small>Levels {z.levels[0]}–{z.levels[1]} · {o.open ? `${wildTable(z.id).length} wild species` : o.why}</small></div></article>; })}
    <p className="bs-note bs-atlas-foot">Chapter {chapterOf(journal)} of 5 · {OPPONENTS.filter(o => journal.beaten.includes(o.id)).length}/{OPPONENTS.length} opponents beaten · Seals: {['canopy', 'ashen', 'basin', 'spire'].filter(s => hasFlag(journal, `seal_${s}`)).length}/4</p></div>;
}
export function Records({ journal, onClose }: { journal: Journal; onClose: () => void }) {
  const r = journal.records, rows: [string, string | number][] = [['Battles', r.battles], ['Victories', r.wins], ['Creatures bound', r.binds], ['Evolutions', r.evolutions], ['Faints', r.faints], ['Turns fought', r.turns], ['Steps walked', Math.round(r.steps / 40)], ['Duels won / lost', `${r.duelWins} / ${r.duelLosses}`], ['Time played', `${Math.floor(r.playMs / 3600000)}h ${Math.floor(r.playMs / 60000) % 60}m`], ['Species bound', `${Object.keys(journal.owned).length}/${SPECIES.length}`], ['Journey', `${completionPct(journal)}%`]];
  return <main className="bs-records" data-testid="bs-records-screen"><header className="bs-screen-h"><h2>Records</h2><Btn v="quiet" onClick={onClose} data-pad-cancel>Close</Btn></header><Panel title={`${journal.keeper.name}’s journey`}><dl className="bs-rec">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Panel></main>;
}
