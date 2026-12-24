/** The card library: browse, filter, inspect and craft the collection, build and share decks, and follow the milestones. */
import { Num } from '../../ui/Num';
import { useEffect, useState, type CSSProperties } from 'react';
import { artUrl, Chips, Ic, LgClose as ModalX, Medal } from './Kit';
import { MILESTONES, PAY, RARITY_NAME, cap, collected, craft, decodeDeck, deployProblem, encodeDeck, expand, missing, ownedCount, price, toDeck } from '../collection/economy';
import { ART } from '../content/artList';
import { CARD, CARDS, KEYWORDS } from '../content/cards';
import { DECKS, deckProblem } from '../content/decks';
import { LEGENDS_HEROES, RULES, type Allegiance, type CardDef, type HeroId } from '../core/types';
import type { LegendsSave, Preset } from '../save/save';
import { ALLEGIANCE, CardFace, keywordsIn, kindLabel } from './Card';
import { Chain } from './Champions';

const sidesOf = (): Allegiance[] => [...LEGENDS_HEROES, 'neutral'], KINDS = ['champion', 'familiar', 'unit', 'technique', 'relic', 'fracture'] as const, PER_PAGE = 12;
const SORTS = { allegiance: 'Allegiance', cost: 'Cost', name: 'Name', rarity: 'Rarity' } as const;
const RANK = { common: 0, rare: 1, epic: 2, champion: 3 } as const;
interface Filters { q: string; side: string; kind: string; cost: string; rarity: string; keyword: string; own: string; sort: keyof typeof SORTS }
const CLEAR: Filters = { q: '', side: 'all', kind: 'all', cost: 'all', rarity: 'all', keyword: 'all', own: 'all', sort: 'allegiance' };
const matches = (c: CardDef, q: string) => !q || `${c.name} ${c.text} ${c.boost?.text ?? ''} ${kindLabel(c)}`.toLowerCase().includes(q.trim().toLowerCase());
const Crest = ({ side }: { side: Allegiance }) => (ART.has(`crest_${side}`) ? <img className="lg-crest" src={artUrl(`crest_${side}`)} alt=""/> : null);

interface Props { save: LegendsSave; everything: boolean; onSave: (s: LegendsSave) => void; onBack: () => void }
export function Library({ save, everything, onSave, onBack }: Props) {
  const [tab, setTab] = useState<'cards' | 'decks' | 'milestones'>('cards'), [editing, setEditing] = useState<Preset | null>(null);
  return (
    <main className="lg-library" data-testid="lg-library">
      <div
        className={`lg-library-bg ${ART.has('lib_bg') ? '' : 'plain'}`}
        aria-hidden="true"
        style={ART.has('lib_bg') ? { backgroundImage: `url(${artUrl('lib_bg')})` } : undefined}
      />
      <header>
        <button type="button" className="lg-btn" onClick={() => (editing ? setEditing(null) : onBack())} data-testid="lg-library-back" data-pad-cancel>
          ← {editing ? 'DECKS' : 'LEGENDS'}
        </button>
        <h1>{editing ? 'DECK BUILDER' : 'COLLECTION & DECKS'}</h1>
        <p data-testid="lg-shards">
          <Ic n="rs_shard" /> <b>{everything ? '∞' : <Num value={save.shards} />}</b> Echo Shards · <b data-testid="lg-collected">{collected(save, everything)}</b>/
          {CARDS.length} cards
        </p>
      </header>
      {editing ? (
        <Editor
          key={editing.id}
          preset={editing}
          save={save}
          everything={everything}
          onDone={p => {
            onSave({ ...save, decks: save.decks.some(d => d.id === p.id) ? save.decks.map(d => (d.id === p.id ? p : d)) : [...save.decks, p] });
            setEditing(null);
          }}
        />
      ) : (
        <>
          <nav role="tablist">
            {(['cards', 'decks', 'milestones'] as const).map(t => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={`lg-btn lgf-tabbtn ${tab === t ? 'primary' : ''}`}
                onClick={() => setTab(t)}
                data-testid={`lg-tab-${t}`}
                {...(tab === t ? { 'data-pad-default': true } : {})}
              >
                <Medal n={t === 'cards' ? 'card' : t === 'decks' ? 'deck' : 'milestone'} size="sm" />
                {t.toUpperCase()}
              </button>
            ))}
          </nav>
          {tab === 'cards' ? (
            <Browser save={save} everything={everything} onSave={onSave} />
          ) : tab === 'decks' ? (
            <Decks save={save} everything={everything} onSave={onSave} onEdit={setEditing} />
          ) : (
            <Milestones save={save} everything={everything} />
          )}
        </>
      )}
    </main>
  );
}

function Browser({ save, everything, onSave }: Omit<Props, 'onBack'>) {
  const SIDES = sidesOf(), [f, setF] = useState<Filters>(CLEAR), [page, setPage] = useState(0), [open, setOpen] = useState<string | null>(null);
  const set = (patch: Partial<Filters>) => { setF({ ...f, ...patch }); setPage(0); };
  const list = CARDS.filter(c => matches(c, f.q) && (f.side === 'all' || c.allegiance === f.side) && (f.kind === 'all' || c.kind === f.kind) && (f.cost === 'all' || (f.cost === '6' ? c.cost >= 6 : c.cost === Number(f.cost))) && (f.rarity === 'all' || c.rarity === f.rarity)
    && (f.keyword === 'all' || keywordsIn(c).some(k => k.name === KEYWORDS[f.keyword as keyof typeof KEYWORDS].name)) && (f.own === 'all' || (f.own === 'owned') === ownedCount(save, c.id, everything) > 0))
    .sort((a, b) => (f.sort === 'cost' ? a.cost - b.cost : f.sort === 'rarity' ? RANK[b.rarity] - RANK[a.rarity] : f.sort === 'allegiance' ? SIDES.indexOf(a.allegiance) - SIDES.indexOf(b.allegiance) : 0) || a.name.localeCompare(b.name));
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE)), at = Math.min(page, pages - 1);
  return <section className="lg-browse">
    <aside className="lg-filters lgf-filters" aria-label="Filters">
      <label className="lg-search"><Medal n="search" size="sm"/><input type="search" value={f.q} maxLength={60} placeholder="Search name or effect" aria-label="Search" onChange={e => set({ q: e.target.value })} data-testid="lg-search"/></label>
      <Chips label="Allegiance" value={f.side} onChange={side => set({ side })} testId="lg-f-side" options={[{ value: 'all', label: 'All' }, ...SIDES.map(sd => ({ value: sd, label: ALLEGIANCE[sd], icon: sd === 'neutral' ? undefined : <Crest side={sd}/> }))]}/>
      <Chips label="Type" value={f.kind} onChange={kind => set({ kind })} testId="lg-f-kind" options={[{ value: 'all', label: 'All' }, ...KINDS.map(k => ({ value: k as string, label: k[0].toUpperCase() + k.slice(1) }))]}/>
      <Chips label="Cost" value={f.cost} onChange={cost => set({ cost })} testId="lg-f-cost" className="tight" options={[{ value: 'all', label: 'Any' }, ...['1', '2', '3', '4', '5', '6'].map(n => ({ value: n, label: n === '6' ? '6+' : n }))]}/>
      <Chips label="Rarity" value={f.rarity} onChange={rarity => set({ rarity })} testId="lg-f-rarity" options={[{ value: 'all', label: 'All' }, ...Object.entries(RARITY_NAME).map(([value, label]) => ({ value, label, icon: <Ic n={`ra_${value}`}/> }))]}/>
      <Chips label="Keyword" value={f.keyword} onChange={keyword => set({ keyword })} testId="lg-f-keyword" options={[{ value: 'all', label: 'Any' }, ...Object.entries(KEYWORDS).filter(([k]) => k !== 'exhausted').map(([k, v]) => ({ value: k, label: v.name }))]}/>
      <Chips label="Owned" value={f.own} onChange={own => set({ own })} testId="lg-f-own" options={[{ value: 'all', label: 'All' }, { value: 'owned', label: 'Owned' }, { value: 'missing', label: 'Not owned' }]}/>
      <Chips label="Sort by" value={f.sort} onChange={sort => set({ sort: sort as Filters['sort'] })} testId="lg-f-sort" options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))}/>
      <button type="button" className="lg-btn quiet" onClick={() => set(CLEAR)} data-testid="lg-f-reset">RESET FILTERS</button>
    </aside>
    <div className="lgf-results">
    <div className="lg-grid">{list.slice(at * PER_PAGE, (at + 1) * PER_PAGE).map(c => { const have = ownedCount(save, c.id, everything); return (
      <button
        key={c.id}
        type="button"
        className={have ? '' : 'unowned'}
        onClick={() => setOpen(c.id)}
        data-testid={`lg-card-${c.id}`}
        aria-label={`${c.name}, ${have} of ${cap(c.id)} owned`}
      >
        <CardFace card={c.id} />
        <Ic n={`ra_${c.rarity}`} className="lg-rar" />
        <em>{have ? `${have}/${cap(c.id)}` : `NOT OWNED · ${price(c.id)}`}</em>
      </button>
    ); })}
      {!list.length && <p>No card matches those filters.</p>}</div>
    <footer><button type="button" className="lg-btn" disabled={at === 0} onClick={() => setPage(at - 1)} data-testid="lg-prev">‹ PREVIOUS</button><span data-testid="lg-page">{list.length} cards · page {at + 1} of {pages}</span><button type="button" className="lg-btn" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} data-testid="lg-next">NEXT ›</button></footer></div>
    {open && <Inspector id={open} save={save} everything={everything} onSave={onSave} onClose={() => setOpen(null)}/>}
  </section>;
}

function Inspector({ id, save, everything, onSave, onClose }: { id: string; save: LegendsSave; everything: boolean; onSave: (s: LegendsSave) => void; onClose: () => void }) {
  const c = CARD[id], have = ownedCount(save, id, everything), tried = craft(save, id), [zoom, setZoom] = useState(false);
  const chain = c.kind === 'champion' || c.kind === 'familiar' ? (c.hero as HeroId) : null;
  return <div className="lg-overlay" data-pad-root="" data-testid="lg-inspector"><section className={`lg-modal ${chain ? 'chain' : 'card'}`} role="dialog" aria-label={c.name}><ModalX onClose={onClose} testId="lg-inspector-x"/>
    <h2>{c.name}</h2>
    {!zoom && <div className="lg-inspect-row"><CardFace card={id} className="big"/><div>
        <p><Ic n={`ra_${c.rarity}`}/> <b>{RARITY_NAME[c.rarity]}</b> · {ALLEGIANCE[c.allegiance]} {kindLabel(c)} · cost {c.cost}</p>
        <p className="lg-rules-full" data-testid="lg-rules-full">{c.text}</p>
        <ul>{c.boost && <li><b>{c.boost.with ? 'Linked' : 'Awakened'}</b> {c.boost.text}</li>}{keywordsIn(c).map(k => <li key={k.name}><b>{k.name}</b> {k.text}</li>)}</ul>
        <p data-testid="lg-owned">Owned {have} of {cap(id)}</p>
        {!everything && <><button type="button" className="lg-btn primary" disabled={!tried.ok} onClick={() => { if (tried.ok) onSave(tried.save); }} data-testid="lg-craft">CRAFT A COPY · {price(id)}</button>{!tried.ok && <small data-testid="lg-craft-why">{tried.why}</small>}</>}
        <button type="button" className="lg-btn" onClick={() => setZoom(true)} data-testid="lg-zoom"><Medal n="preview" size="sm"/>VIEW ILLUSTRATION</button></div></div>}
    {zoom && <Zoomer id={id} onClose={() => setZoom(false)}/>}
    {chain && !zoom && <><h3>Evolution and fusion</h3><Chain hero={chain}/></>}
    <button type="button" className="lg-btn" onClick={onClose} data-pad-default data-pad-cancel>CLOSE</button>
  </section></div>;
}

/** The big illustration: a wide stage with a blurred glow of the art behind it, a slow tilt that follows the pointer, and the card's text beside it. */
function Zoomer({ id, onClose }: { id: string; onClose: () => void }) {
  const c = CARD[id], [tilt, setTilt] = useState({ x: 0, y: 0 });
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); onClose(); } }; window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true); }, [onClose]);
  const src = artUrl(`cards/${id}`);
  return (
    <div
      className="lgf-zoomer"
      data-lg-layer=""
      data-pad-root=""
      role="dialog"
      aria-label={`${c.name}, illustration`}
      data-testid="lg-zoomer"
      onPointerDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glow" aria-hidden="true" style={{ backgroundImage: `url(${src})` }} />
      <button
        type="button"
        className="lgf-art"
        aria-label="Close the large illustration"
        onClick={onClose}
        data-pad-default
        data-pad-cancel
        onPointerMove={e => {
          const r = e.currentTarget.getBoundingClientRect();
          setTilt({ x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 });
        }}
        onPointerLeave={() => setTilt({ x: 0, y: 0 })}
        style={{ '--rx': `${-tilt.y * 5}deg`, '--ry': `${tilt.x * 7}deg`, '--sx': `${50 + tilt.x * 40}%`, '--sy': `${50 + tilt.y * 40}%` } as CSSProperties}
      >
        <img src={src} alt={c.name} draggable={false} />
        <i aria-hidden="true" />
      </button>
      <aside>
        <small>
          {ALLEGIANCE[c.allegiance]} · {kindLabel(c)}
        </small>
        <h2>{c.name}</h2>
        <p>{c.text}</p>
        {c.boost && (
          <p className="boost">
            <b>{c.boost.with ? 'Linked' : 'Awakened'}</b> {c.boost.text}
          </p>
        )}
        <button type="button" className="lg-btn primary" onClick={onClose}>
          CLOSE
        </button>
      </aside>
    </div>
  );
}

const newId = () => `p${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
function Decks({ save, everything, onSave, onEdit }: Omit<Props, 'onBack'> & { onEdit: (p: Preset) => void }) {
  const [code, setCode] = useState(''), [note, setNote] = useState(''), [removing, setRemoving] = useState<string | null>(null), [shared, setShared] = useState('');
  const full = save.decks.length >= PAY.presets;
  const add = (name: string, cards: Record<string, number>) => { const p = { id: newId(), name, cards: { ...cards } }; onSave({ ...save, decks: [...save.decks, p] }); return p; };
  const load = () => { const r = decodeDeck(code); if (!r.ok) { setNote(r.why); return; } const p = add(r.name, r.cards), short = missing(save, expand(p.cards), everything); setNote(`Imported “${p.name}” as a new deck.${short.length ? ` You are missing ${short.length} of its cards, so it can only be played in practice.` : ''}`); setCode(''); };
  return (
    <section className="lg-decklist" data-testid="lg-decklist">
      <div className="lg-decktools lgf-decktools">
        <button
          type="button"
          className="lg-btn primary"
          disabled={full}
          onClick={() => onEdit({ id: newId(), name: `Deck ${save.decks.length + 1}`, cards: {} })}
          data-testid="lg-deck-new"
        >
          + NEW DECK
        </button>
        <input
          value={code}
          onChange={e => setCode(e.target.value)}
          placeholder="Paste a deck code (KZL1.…)"
          aria-label="Deck code to import"
          data-testid="lg-code-in"
        />
        <button type="button" className="lg-btn" disabled={!code.trim() || full} onClick={load} data-testid="lg-code-import">
          IMPORT
        </button>
      </div>
      {note && (
        <p className="lg-note-line" role="status" data-testid="lg-deck-note">
          {note}
        </p>
      )}
      {shared && (
        <label className="lg-share">
          Deck code (select and copy)
          <textarea readOnly rows={3} value={shared} onFocus={e => e.target.select()} data-testid="lg-code-out" />
        </label>
      )}
      <div className="lg-presets lgf-presets">
        {save.decks.map(p => {
          const d = toDeck(p),
            why = deployProblem(save, d, { everything }),
            count = expand(p.cards).length;
          return (
            <article key={p.id} className={why ? 'bad' : 'ok'} data-testid={`lg-preset-${p.id}`}>
              <img className="th" src={artUrl(`cards/${d.champion}`)} alt="" draggable={false} />
              <div className="nm">
                <Crest side={d.heroes[0]} />
                <input
                  value={p.name}
                  maxLength={40}
                  aria-label="Deck name"
                  onChange={e => onSave({ ...save, decks: save.decks.map(x => (x.id === p.id ? { ...x, name: e.target.value || 'Deck' } : x)) })}
                  data-testid="lg-preset-name"
                />
                <small className="st">
                  <i className="bar" style={{ '--p': Math.min(1, count / RULES.deck) } as CSSProperties} />
                  {count}/{RULES.deck} · {why ?? 'Ready to duel'}
                </small>
              </div>
              <div className="acts">
                <button type="button" className="lg-btn" onClick={() => onEdit(p)} data-testid="lg-preset-edit">
                  EDIT
                </button>
                <button
                  type="button"
                  className="lg-btn"
                  disabled={full}
                  onClick={() => add(`${p.name} copy`.slice(0, 40), p.cards)}
                  data-testid="lg-preset-copy"
                >
                  DUPLICATE
                </button>
                <button type="button" className="lg-btn" onClick={() => setShared(encodeDeck(p))} data-testid="lg-preset-share">
                  CODE
                </button>
                <button
                  type="button"
                  className="lg-btn danger"
                  onClick={() => {
                    if (removing !== p.id) {
                      setRemoving(p.id);
                      return;
                    }
                    onSave({ ...save, deck: save.deck === p.id ? 'kai' : save.deck, decks: save.decks.filter(x => x.id !== p.id) });
                    setRemoving(null);
                  }}
                  data-testid="lg-preset-delete"
                >
                  {removing === p.id ? 'CONFIRM DELETE' : 'DELETE'}
                </button>
              </div>
            </article>
          );
        })}
        {!save.decks.length && <p>No decks of your own yet. Start a new one, or copy a starter:</p>}
      </div>
      <div className="lg-copy lgf-templates">
        <h3>Start from a template</h3>
        <div>
          {DECKS.map(d => (
            <button
              key={d.id}
              type="button"
              className="lgf-tpl"
              disabled={full}
              onClick={() => add(`${d.name} copy`, Object.fromEntries(d.list))}
              data-testid={`lg-copy-${d.id}`}
              title="Makes an editable deck from this list. It does not grant cards you do not own."
            >
              <img src={artUrl(`cards/${d.champion}`)} alt="" draggable={false} />
              <span>
                <small>Use as template</small>
                <b>{d.name}</b>
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function Editor({ preset, save, everything, onDone }: { preset: Preset; save: LegendsSave; everything: boolean; onDone: (p: Preset) => void }) {
  const [name, setName] = useState(preset.name), [cards, setCards] = useState(preset.cards), [q, setQ] = useState(''), [all, setAll] = useState(false);
  const [sides, setSides] = useState<HeroId[]>(() => { const h = [...new Set(Object.keys(preset.cards).map(id => CARD[id].allegiance).filter((a): a is HeroId => a !== 'neutral'))].slice(0, 2); return h.length ? h : ['kai']; });
  const list = expand(cards), allowed = (id: string) => CARD[id].allegiance === 'neutral' || sides.includes(CARD[id].allegiance as HeroId), invalid = Object.keys(cards).filter(id => !allowed(id));
  const change = (id: string, by: number) => setCards(c => { const n = Math.max(0, Math.min(cap(id), (c[id] ?? 0) + by)), next = { ...c, [id]: n }; if (!n) delete next[id]; return next; });
  const why = invalid.length ? `${invalid.length} card${invalid.length > 1 ? 's are' : ' is'} outside the chosen allegiances` : deckProblem(list), short = missing(save, list, everything);
  const pool = CARDS.filter(c => allowed(c.id) && matches(c, q) && (all || ownedCount(save, c.id, everything) > 0)).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  const curve = [1, 2, 3, 4, 5, 6].map(n => list.filter(id => (n === 6 ? CARD[id].cost >= 6 : CARD[id].cost === n)).length), tallest = Math.max(1, ...curve);
  const kinds = KINDS.map(k => [k, list.filter(id => CARD[id].kind === k).length] as const).filter(([, n]) => n);
  return (
    <section className="lg-editor" data-testid="lg-editor">
      <div className="lg-pool">
        <div className="lg-sides" role="group" aria-label="Allegiances (one or two)">
          {LEGENDS_HEROES.map(h => (
            <button
              key={h}
              type="button"
              className={sides.includes(h) ? `on ${h}` : h}
              aria-pressed={sides.includes(h)}
              onClick={() => setSides(s => (s.includes(h) ? (s.length > 1 ? s.filter(x => x !== h) : s) : [...s, h].slice(-2)))}
              data-testid={`lg-side-${h}`}
            >
              <Crest side={h} />
              {ALLEGIANCE[h]}
            </button>
          ))}
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search" aria-label="Search the pool" data-testid="lg-pool-search" />
          <label className="chk">
            <input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} data-testid="lg-pool-all" />
            Show cards I do not own
          </label>
        </div>
        <ul>
          {pool.map(c => {
            const have = ownedCount(save, c.id, everything),
              used = cards[c.id] ?? 0;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={used >= cap(c.id) || (!all && used >= have) || list.length >= RULES.deck}
                  onClick={() => change(c.id, 1)}
                  data-testid={`lg-add-${c.id}`}
                  title={c.text}
                >
                  <i>{c.cost}</i>
                  <img src={artUrl(`cards/${c.id}`)} alt="" loading="lazy" />
                  <span>
                    <b>{c.name}</b>
                    <small>{kindLabel(c)}</small>
                  </span>
                  <em className={used > have ? 'short' : ''}>
                    {used}/{cap(c.id)}
                    {have < cap(c.id) ? ` · own ${have}` : ''}
                  </em>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <aside>
        <input value={name} maxLength={40} onChange={e => setName(e.target.value)} aria-label="Deck name" data-testid="lg-editor-name" />
        <p className={why ? 'bad' : 'ok'} data-testid="lg-editor-status">
          <b>
            {list.length}/{RULES.deck}
          </b>{' '}
          {why ?? (short.length ? `Missing ${short.length} card${short.length > 1 ? 's' : ''}: playable in practice only` : 'Ready to duel')}
        </p>
        {invalid.length > 0 && (
          <button
            type="button"
            className="lg-btn danger"
            onClick={() => setCards(c => Object.fromEntries(Object.entries(c).filter(([id]) => allowed(id))))}
            data-testid="lg-remove-invalid"
          >
            REMOVE {invalid.length} OUTSIDE CARD{invalid.length > 1 ? 'S' : ''}
          </button>
        )}
        <div className="lg-curve" aria-label={`Cost curve: ${curve.join(', ')}`}>
          {curve.map((n, i) => (
            <span key={i}>
              <u style={{ '--h': n / tallest } as CSSProperties} />
              <small>{i === 5 ? '6+' : i + 1}</small>
              <b>{n}</b>
            </span>
          ))}
        </div>
        <p className="small">{kinds.map(([k, n]) => `${n} ${k}`).join(' · ') || 'No cards yet'}</p>
        <ol>
          {Object.keys(cards)
            .sort((a, b) => CARD[a].cost - CARD[b].cost || CARD[a].name.localeCompare(CARD[b].name))
            .map(id => (
              <li key={id} className={!allowed(id) || cards[id] > ownedCount(save, id, everything) ? 'bad' : ''}>
                <button type="button" onClick={() => change(id, -1)} data-testid={`lg-remove-${id}`} aria-label={`Remove one ${CARD[id].name}`}>
                  <i>{CARD[id].cost}</i>
                  <span>{CARD[id].name}</span>
                  <b>×{cards[id]}</b>
                </button>
              </li>
            ))}
        </ol>
        <button
          type="button"
          className="lg-btn primary"
          onClick={() => onDone({ id: preset.id, name: name.trim() || 'Deck', cards })}
          data-testid="lg-editor-save"
          data-pad-default
        >
          SAVE{why ? ' DRAFT' : ' DECK'}
        </button>
      </aside>
    </section>
  );
}

function Milestones({ save, everything }: { save: LegendsSave; everything: boolean }) {
  return (
    <section className="lg-milestones" data-testid="lg-milestones">
      <div className="lg-pay">
        {ART.has('reward') && <img src={artUrl('reward')} alt="" />}
        <p>
          {everything
            ? 'Everything is unlocked in this separate profile; there is nothing to earn.'
            : `Winning a duel of at least ${PAY.minRounds} rounds pays ${PAY.firstWin} Echo Shards the first time against a deck and ${PAY.repeatWin} after that. Practice and showcase duels pay nothing. A copy you already own is paid in shards.`}
        </p>
      </div>
      <ul className="lgf-ms">
        {MILESTONES.map((m, i) => {
          const [have, need] = m.progress(save),
            done = everything || save.claimed.includes(m.id);
          return (
            <li
              key={m.id}
              className={done ? 'done' : ''}
              style={{ '--i': i, '--p': Math.min(1, have / Math.max(1, need)) } as CSSProperties}
              data-testid={`lg-milestone-${m.id}`}
            >
              <Medal n={done ? 'milestone' : i % 2 ? 'goal' : 'attack'} size="lg" />
              <div>
                <b>{m.title}</b>
                <span>{m.text}</span>
                <i className="bar" />
                <small>{m.cards.length ? m.cards.map(id => CARD[id].name).join(', ') : `${m.shards} Echo Shards`}</small>
              </div>
              <em>{done ? 'CLAIMED' : `${Math.min(have, need)}/${need}`}</em>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
