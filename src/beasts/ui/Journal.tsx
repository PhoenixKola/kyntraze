/** Field Journal: the species atlas (seen / owned, habitats, how to find each), quests, milestones and the realm atlas, plus records. */
import { ThemedSelect } from '../../ui/ThemedSelect';
import { useMemo, useState } from 'react';
import { SPECIES, SPECIES_BY_ID } from '../content/species';
import { MILESTONES, OPPONENTS, QUESTS, SECRETS, ZONE_INFO, wildTable } from '../content/campaign';
import { MOVE } from '../content/moves';
import { completionPct, hasFlag, questState, zoneOpen, chapterOf } from '../core/session';
import { dexCounts, type Journal } from '../core/progress';
import { AFFINITIES } from '../core/types';
import { AFF_NAME, AffChip, AffIcon, Btn, CreatureImg, Icon, Painting, bArt } from './kit';
import { statsFor } from '../core/stats';

type Tab = 'species' | 'quests' | 'atlas' | 'milestones';
const STAT_L = { hp: 'Health', pow: 'Power', grd: 'Guard', spi: 'Spirit', spd: 'Speed' } as const;
const Ring = ({ pct, label, value }: { pct: number; label: string; value: string }) => <div className="bj-stat"><svg viewBox="0 0 36 36" aria-hidden><circle cx="18" cy="18" r="15.5" className="bg"/><circle cx="18" cy="18" r="15.5" className="fg" strokeDasharray={`${Math.max(0, Math.min(100, pct)) * 0.974} 100`}/></svg><span><b>{value}</b><small>{label}</small></span></div>;
export function JournalScreen({ journal, tab: t0 = 'species', onClose }: { journal: Journal; tab?: Tab; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>(t0), [sel, setSel] = useState<string>(SPECIES[0].id), [filter, setFilter] = useState<'all' | (typeof AFFINITIES)[number]>('all'), [only, setOnly] = useState<'all' | 'owned' | 'missing'>('all');
  const cnt = dexCounts(journal), done = QUESTS.filter(q => questState(journal, q.id) === 'done').length, ms = journal.milestones.length;
  const tabs: [Tab, string, string][] = [['species', 'Species', `${cnt.owned}/${cnt.total}`], ['quests', 'Quests', `${done}/${QUESTS.length}`], ['atlas', 'Realm Atlas', `${ZONE_INFO.filter(z => zoneOpen(journal, z.id).open).length}/${ZONE_INFO.length}`], ['milestones', 'Milestones', `${ms}/${MILESTONES.length}`]];
  return <main className="bs-journal bj" data-testid="bs-journal">
    <img className="bj-room" src={bArt('key/title.webp')} alt="" draggable={false}/>
    <header className="bj-head">
      <div className="bj-title"><span className="bj-seal"><Icon n="book" size={26}/></span><span><small>Keeper {journal.keeper.name}</small><h2>Field Journal</h2></span></div>
      <div className="bj-stats"><Ring pct={(cnt.seen / cnt.total) * 100} value={`${cnt.seen}`} label="Seen"/><Ring pct={(cnt.owned / cnt.total) * 100} value={`${cnt.owned}`} label="Bound"/><Ring pct={completionPct(journal)} value={`${completionPct(journal)}%`} label="Journey"/></div>
      <Btn v="quiet" onClick={onClose} data-pad-cancel data-testid="journal-close">Close</Btn>
    </header>
    <nav className="bj-tabs" role="tablist" aria-label="Journal sections">{tabs.map(([v, l, n]) => <button key={v} type="button" role="tab" aria-selected={tab === v} className={tab === v ? 'on' : ''} onClick={() => setTab(v)} data-testid={`tab-${v}`}>{l}<em>{n}</em></button>)}</nav>
    <div className="bj-body">
      {tab === 'species' && <Species journal={journal} sel={sel} setSel={setSel} filter={filter} setFilter={setFilter} only={only} setOnly={setOnly}/>}
      {tab === 'quests' && <Quests journal={journal}/>}
      {tab === 'atlas' && <Atlas journal={journal}/>}
      {tab === 'milestones' && <section className="bj-card"><header className="bj-card-h"><h3>Milestones</h3><span className="bj-pill">{ms} of {MILESTONES.length} earned</span></header><ul className="bj-ms">{MILESTONES.map(m => { const got = journal.milestones.includes(m.id); return (
        <li key={m.id} className={got ? 'got' : ''}>
          <span className="bj-ms-med" aria-hidden>
            {got ? '✦' : <Icon n="seal" size={18} />}
          </span>
          <span>
            <b>{m.name}</b>
            <small>{m.text}</small>
          </span>
          {got && <em>Earned</em>}
        </li>
      ); })}</ul></section>}
    </div>
  </main>;
}
function Species({ journal, sel, setSel, filter, setFilter, only, setOnly }: { journal: Journal; sel: string; setSel: (s: string) => void; filter: string; setFilter: (f: never) => void; only: string; setOnly: (o: never) => void }) {
  const list = useMemo(() => SPECIES.filter(s => (filter === 'all' || s.aff === filter) && (only === 'all' || (only === 'owned') === !!journal.owned[s.id])), [filter, only, journal.owned]);
  const sp = SPECIES_BY_ID[sel], seen = !!journal.seen[sel], owned = !!journal.owned[sel], st = statsFor(sp, 25);
  const where = ZONE_INFO.filter(z => wildTable(z.id).some(e => e.species === sel));
  const chain: string[] = []; { let c = sp; while (c.from) c = SPECIES_BY_ID[c.from]; chain.push(c.id); while (SPECIES_BY_ID[chain[chain.length - 1]].to) chain.push(SPECIES_BY_ID[chain[chain.length - 1]].to!); }
  return (
    <div className="bs-dex bj-dex">
      <section className="bj-card bj-list">
        <header className="bj-card-h">
          <h3>Species</h3>
        </header>
        <div className="bs-filter" role="radiogroup" aria-label="Affinity filter">
          <button type="button" role="radio" aria-checked={filter === 'all'} className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all' as never)}>
            All
          </button>
          {AFFINITIES.map(a => (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={filter === a}
              className={filter === a ? 'on' : ''}
              onClick={() => setFilter(a as never)}
              aria-label={AFF_NAME[a]}
            >
              <AffIcon a={a} size={16} />
            </button>
          ))}
          <ThemedSelect
            label="Show"
            value={only}
            onChange={v => setOnly(v as never)}
            options={[
              { value: 'all', label: 'All' },
              { value: 'owned', label: 'Bound' },
              { value: 'missing', label: 'Not bound' },
            ]}
          />
        </div>
        <div className="bs-dex-grid">
          {list.map(s => (
            <button
              key={s.id}
              type="button"
              className={`bs-dex-cell ${sel === s.id ? 'on' : ''} ${journal.owned[s.id] ? 'own' : journal.seen[s.id] ? 'seen' : 'unk'}`}
              onClick={() => setSel(s.id)}
              data-testid={`dex-${s.id}`}
              aria-label={journal.seen[s.id] ? s.name : 'Unknown species'}
            >
              <CreatureImg id={s.id} className="mini" silhouette={!journal.seen[s.id]} />
              <small>{journal.seen[s.id] ? s.name : '???'}</small>
            </button>
          ))}
        </div>
      </section>
      <section className={`bj-card bj-detail aff-${sp.aff}`}>
        <div className="bj-hero">
          <div className={`bj-portrait aff-${sp.aff}`}>
            <Painting key={sel} id={sel} hidden={!seen} />
          </div>
          <div className="bj-hero-t">
            <small>{seen ? `No. ${String(SPECIES.findIndex(x => x.id === sel) + 1).padStart(2, '0')}` : 'Undiscovered'}</small>
            <h3>{seen ? sp.name : 'Unknown species'}</h3>
            {seen && (
              <div className="bj-chips">
                <AffChip a={sp.aff} />
                <span className="bj-pill">{sp.role}</span>
                <span className="bj-pill">{sp.temperament}</span>
                {owned && <span className="bj-pill good">Bound</span>}
              </div>
            )}
            {seen ? <p className="bj-blurb">{sp.blurb}</p> : <p className="bj-blurb">You have not met this creature yet. Explore the realms to find it.</p>}
            {seen && (
              <div className="bj-stats5">
                {(['hp', 'pow', 'grd', 'spi', 'spd'] as const).map(k => (
                  <div key={k}>
                    <small>{STAT_L[k]}</small>
                    <div className="bj-sbar">
                      <i style={{ width: `${Math.min(100, (sp.base[k] / 110) * 100)}%` }} />
                    </div>
                    <b>{st[k]}</b>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        {seen && (
          <div className="bj-grid2">
            <div className="bj-sub">
              <h4>Where to find it</h4>
              <p>{sp.hint}</p>
              {where.length > 0 && (
                <div className="bj-chips">
                  {where.map(z => (
                    <span key={z.id} className="bj-zone">
                      <img src={bArt(`zone/${z.id}.webp`)} alt="" draggable={false} />
                      {z.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="bj-sub">
              <h4>Evolution</h4>
              <div className="bj-evo">
                {chain.map((id, i) => (
                  <span key={id} className={`bj-evo-n ${id === sel ? 'cur' : ''}`}>
                    {i > 0 && <i aria-hidden>›</i>}
                    <CreatureImg id={id} className="mini" silhouette={!journal.seen[id]} />
                    <small>{journal.seen[id] ? SPECIES_BY_ID[id].name : '???'}</small>
                  </span>
                ))}
              </div>
              {sp.to ? (
                <p>
                  {SPECIES_BY_ID[sp.to].name}
                  {sp.evo ? ` at Lv ${sp.evo.level}${sp.evo.bond ? `, Bond ${sp.evo.bond}` : ''}${sp.evo.zone ? `, in ${sp.evo.zone}` : ''}` : ''}.
                </p>
              ) : (
                <p>This is its final form.</p>
              )}
            </div>
          </div>
        )}
        {owned && (
          <div className="bj-sub">
            <h4>Techniques</h4>
            <div className="bj-moves">
              {sp.learn.map(l => (
                <span key={l.move} className="bj-move">
                  <AffIcon a={MOVE[l.move].aff} size={16} />
                  <b>{MOVE[l.move].name}</b>
                  <em>Lv {l.level}</em>
                </span>
              ))}
              {sp.signature && (
                <span className="bj-move sig">
                  <AffIcon a={MOVE[sp.signature].aff} size={16} />
                  <b>{MOVE[sp.signature].name}</b>
                  <em>Signature</em>
                </span>
              )}
            </div>
          </div>
        )}
        {seen && !owned && <p className="bj-hint">Bind one to record its full entry.</p>}
      </section>
    </div>
  );
}
function Quests({ journal }: { journal: Journal }) {
  const states = QUESTS.map(q => ({ q, s: questState(journal, q.id) })), order = { open: 0, locked: 1, done: 2 } as const, sorted = [...states].sort((a, b) => order[a.s as keyof typeof order] - order[b.s as keyof typeof order]);
  return (
    <div className="bs-quests bj-quests">
      <section className="bj-card">
        <header className="bj-card-h">
          <h3>Quests</h3>
          <span className="bj-pill">
            {states.filter(x => x.s === 'done').length} of {QUESTS.length} done
          </span>
        </header>
        <ul className="bj-ql">
          {sorted.map(({ q, s }) => (
            <li key={q.id} className={`q-${s}`} data-testid={`quest-${q.id}`}>
              <span className="bj-qb" aria-label={s}>
                {s === 'done' ? '✓' : s === 'open' ? '!' : '?'}
              </span>
              <span className="bj-qt">
                <b>{s === 'locked' ? 'Unknown request' : q.name}</b>
                <small>{s === 'locked' ? 'Someone in a later realm needs help.' : `${q.giver} · ${ZONE_INFO.find(z => z.id === q.zone)!.name}`}</small>
                {s !== 'locked' && <p>{s === 'done' ? q.blurb : q.goal}</p>}
              </span>
              <em>{s === 'done' ? 'Done' : s === 'open' ? 'Active' : 'Locked'}</em>
            </li>
          ))}
        </ul>
      </section>
      <section className="bj-card">
        <header className="bj-card-h">
          <h3>Secrets</h3>
          <span className="bj-pill">
            {journal.secrets.length} of {SECRETS.length} found
          </span>
        </header>
        <p className="bj-lead">Some need a creature’s field talent, the Field Lens or the Keeper’s Charm. None are needed to finish the story.</p>
        <ul className="bj-sl">
          {SECRETS.map(s => {
            const f = journal.secrets.includes(s.id);
            return (
              <li key={s.id} className={f ? 'got' : ''}>
                <span className="bj-qb">{f ? '✦' : '?'}</span>
                <span className="bj-qt">
                  <b>{f ? s.name : 'Hidden secret'}</b>
                  <small>{f ? s.reward.text : s.hint}</small>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
function Atlas({ journal }: { journal: Journal }) {
  const seals = ['canopy', 'ashen', 'basin', 'spire'], beaten = OPPONENTS.filter(o => journal.beaten.includes(o.id)).length;
  return (
    <div className="bj-atlas">
      <div className="bj-strip">
        <span>
          <small>Chapter</small>
          <b>
            {chapterOf(journal)} <i>of 5</i>
          </b>
        </span>
        <span>
          <small>Opponents beaten</small>
          <b>
            {beaten} <i>/ {OPPONENTS.length}</i>
          </b>
        </span>
        <span className="bj-seals">
          <small>Realm Seals</small>
          <span>
            {seals.map(x => (
              <img
                key={x}
                className={hasFlag(journal, `seal_${x}`) ? '' : 'off'}
                src={bArt(`ui/seal_${x}.webp`)}
                alt={`${x} seal ${hasFlag(journal, `seal_${x}`) ? 'earned' : 'not earned'}`}
                draggable={false}
              />
            ))}
          </span>
        </span>
      </div>
      <div className="bs-atlas bj-zones">
        {ZONE_INFO.map((z, i) => {
          const o = zoneOpen(journal, z.id);
          return (
            <article key={z.id} className={`bs-zone-card bj-zone-card ${o.open ? '' : 'locked'}`} data-testid={`atlas-${z.id}`}>
              <div className="bj-zimg">
                <img src={bArt(`zone/${z.id}.webp`)} alt="" draggable={false} />
                <span className="bj-znum">{i + 1}</span>
                <span className={`bj-zstate ${o.open ? 'open' : ''}`}>{o.open ? 'Open' : 'Sealed'}</span>
              </div>
              <div className="bj-zt">
                <h3>{z.name}</h3>
                <p>{z.blurb}</p>
                <div className="bj-chips">
                  <span className="bj-pill">
                    Lv {z.levels[0]}–{z.levels[1]}
                  </span>
                  <span className="bj-pill">{o.open ? `${wildTable(z.id).length} wild species` : o.why}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
export function Records({ journal, onClose }: { journal: Journal; onClose: () => void }) {
  const r = journal.records, mins = Math.floor(r.playMs / 60000), groups: { t: string; rows: [string, string | number, string][] }[] = [
    { t: 'Adventure', rows: [['Journey', `${completionPct(journal)}%`, 'Share of the story and world complete'], ['Time played', `${Math.floor(mins / 60)}h ${mins % 60}m`, 'Across this journal'], ['Steps walked', Math.round(r.steps / 40).toLocaleString(), 'Through every realm']] },
    { t: 'Battles', rows: [['Battles', r.battles, 'Fought in total'], ['Victories', r.wins, 'Won'], ['Turns fought', r.turns, 'Across every battle'], ['Faints', r.faints, 'Creatures that fell'], ['Duels won / lost', `${r.duelWins} / ${r.duelLosses}`, 'Against other keepers']] },
    { t: 'Collection', rows: [['Species bound', `${Object.keys(journal.owned).length}/${SPECIES.length}`, 'In the Field Journal'], ['Creatures bound', r.binds, 'Bindings made'], ['Evolutions', r.evolutions, 'Forms awakened']] }];
  return <main className="bs-records bj" data-testid="bs-records-screen"><img className="bj-room" src={bArt('key/title.webp')} alt="" draggable={false}/>
    <header className="bj-head"><div className="bj-title"><span className="bj-seal"><Icon n="scroll" size={26}/></span><span><small>Keeper {journal.keeper.name}</small><h2>Records</h2></span></div><Btn v="quiet" onClick={onClose} data-pad-cancel data-testid="records-close">Close</Btn></header>
    <div className="bj-body bj-rec">{groups.map(g => <section key={g.t} className="bj-card"><header className="bj-card-h"><h3>{g.t}</h3></header><div className="bj-tiles">{g.rows.map(([k, v, h]) => <div key={k} className="bj-tile"><small>{k}</small><b>{v}</b><span>{h}</span></div>)}</div></section>)}</div></main>;
}
