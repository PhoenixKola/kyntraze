/** The collection: a binder of cards, a shelf of decks with their builder, and the milestones as each hero's trophies. */
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Num } from '../../ui/Num';
import { byTouch } from '../../ui/touch';
import {
  MILESTONES,
  PAY,
  RARITY_NAME,
  cap,
  collected,
  craft,
  decodeDeck,
  deployProblem,
  encodeDeck,
  expand,
  missing,
  ownedCount,
  price,
  toDeck,
} from '../collection/economy';
import { completeDeck } from '../collection/complete';
import { ART } from '../content/artList';
import { CARD, CARDS, KEYWORDS } from '../content/cards';
import { DECKS, deckCards, deckProblem } from '../content/decks';
import { LEGENDS_HEROES, RULES, type Allegiance, type CardDef, type HeroId } from '../core/types';
import type { LegendsSave, Preset } from '../save/save';
import { ALLEGIANCE, CardFace, SIGIL, keywordsIn, kindLabel } from './Card';
import { Chips, Dialog, Gem, Ic, Page, Painting, Tabs, artUrl, paintingOf } from './Kit';
import { Viewer } from './Viewer';

const sidesOf = (): Allegiance[] => [...LEGENDS_HEROES, 'neutral'],
  KINDS = ['champion', 'familiar', 'unit', 'technique', 'relic', 'fracture'] as const,
  PER_PAGE = 12;
const SORTS = { allegiance: 'Allegiance', cost: 'Cost', name: 'Name', rarity: 'Rarity' } as const;
const RANK = { common: 0, rare: 1, epic: 2, champion: 3 } as const;
interface Filters {
  q: string;
  side: string;
  kind: string;
  cost: string;
  rarity: string;
  keyword: string;
  own: string;
  sort: keyof typeof SORTS;
}
const CLEAR: Filters = { q: '', side: 'all', kind: 'all', cost: 'all', rarity: 'all', keyword: 'all', own: 'all', sort: 'allegiance' };
const COSTS = [{ value: 'all', label: 'Any' }, ...['1', '2', '3', '4', '5', '6'].map(n => ({ value: n, label: n === '6' ? '6+' : n }))];
const matches = (c: CardDef, q: string) =>
  !q || `${c.name} ${c.text} ${c.boost?.text ?? ''} ${kindLabel(c)}`.toLowerCase().includes(q.trim().toLowerCase());
const atCost = (c: CardDef, cost: string) => cost === 'all' || (cost === '6' ? c.cost >= 6 : c.cost === Number(cost));
/** the mark of an allegiance: its painted crest, or its sigil until one is painted */
const Crest = ({ side }: { side: Allegiance }) =>
  ART.has(`crest_${side}`) ? (
    <img className="lm-crest" src={artUrl(`crest_${side}`)} alt="" />
  ) : (
    <i className={`lm-crest ${side}`} aria-hidden="true">
      {SIGIL[side]}
    </i>
  );
const Find = ({ value, onChange, testId, label }: { value: string; onChange: (q: string) => void; testId: string; label: string }) => (
  <label className="lm-find">
    <i aria-hidden="true" />
    <input
      type="search"
      value={value}
      maxLength={60}
      placeholder={label}
      aria-label={label}
      onChange={e => onChange(e.target.value)}
      data-testid={testId}
    />
  </label>
);

interface Props {
  save: LegendsSave;
  everything: boolean;
  onSave: (s: LegendsSave) => void;
  onBack: () => void;
}
export function Library({ save, everything, onSave, onBack }: Props) {
  const [tab, setTab] = useState<'cards' | 'decks' | 'milestones'>('cards'),
    [editing, setEditing] = useState<Preset | null>(null);
  const store = (p: Preset) => {
    onSave({ ...save, decks: save.decks.some(d => d.id === p.id) ? save.decks.map(d => (d.id === p.id ? p : d)) : [...save.decks, p] });
    setEditing(null);
  };
  return (
    <Page
      testId="lg-library"
      title={editing ? 'Deck builder' : 'Collection'}
      onBack={() => (editing ? setEditing(null) : onBack())}
      backTestId="lg-library-back"
      backLabel={editing ? 'Decks' : 'Back'}
      art="lib_bg"
      className={`lm-lib ${editing ? 'building' : tab}`}
      mid={
        !editing && (
          <Tabs
            value={tab}
            onChange={setTab}
            label="Collection"
            testPrefix="lg-tab"
            tabs={[
              { id: 'cards', label: 'Cards' },
              { id: 'decks', label: 'Decks', count: save.decks.length || undefined },
              { id: 'milestones', label: 'Milestones' },
            ]}
          />
        )
      }
      right={
        <p className="lm-purse" data-testid="lg-shards">
          <Ic n="rs_shard" />
          <b>{everything ? '∞' : <Num value={save.shards} />}</b>
          <span>Echo Shards</span>
          <i>
            <b data-testid="lg-collected">{collected(save, everything)}</b> of {CARDS.length} cards
          </i>
        </p>
      }
    >
      {editing ? (
        <Editor key={editing.id} preset={editing} save={save} everything={everything} onDone={store} />
      ) : tab === 'cards' ? (
        <Binder save={save} everything={everything} onSave={onSave} />
      ) : tab === 'decks' ? (
        <Decks save={save} everything={everything} onSave={onSave} onEdit={setEditing} />
      ) : (
        <Milestones save={save} everything={everything} />
      )}
    </Page>
  );
}

/** Two leaves of six cards. The wheel, the arrows and Page Up/Down turn them. */
function Binder({ save, everything, onSave }: Omit<Props, 'onBack'>) {
  const SIDES = sidesOf(),
    [f, setF] = useState<Filters>(CLEAR),
    [page, setPage] = useState(0),
    [way, setWay] = useState('next'),
    [open, setOpen] = useState<string | null>(null),
    [more, setMore] = useState(false),
    wheel = useRef(0);
  const set = (patch: Partial<Filters>) => {
    setF({ ...f, ...patch });
    setPage(0);
  };
  const list = CARDS.filter(
    c =>
      matches(c, f.q) &&
      (f.side === 'all' || c.allegiance === f.side) &&
      (f.kind === 'all' || c.kind === f.kind) &&
      atCost(c, f.cost) &&
      (f.rarity === 'all' || c.rarity === f.rarity) &&
      (f.keyword === 'all' || keywordsIn(c).some(k => k.name === KEYWORDS[f.keyword as keyof typeof KEYWORDS].name)) &&
      (f.own === 'all' || (f.own === 'owned') === ownedCount(save, c.id, everything) > 0),
  ).sort(
    (a, b) =>
      (f.sort === 'cost'
        ? a.cost - b.cost
        : f.sort === 'rarity'
          ? RANK[b.rarity] - RANK[a.rarity]
          : f.sort === 'allegiance'
            ? SIDES.indexOf(a.allegiance) - SIDES.indexOf(b.allegiance)
            : 0) || a.name.localeCompare(b.name),
  );
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE)),
    at = Math.min(page, pages - 1),
    hidden = [f.kind, f.rarity, f.keyword, f.own].filter(v => v !== 'all').length + (f.sort === 'allegiance' ? 0 : 1);
  const turn = (by: number) => {
    const to = at + by;
    if (to < 0 || to >= pages) return;
    setWay(by > 0 ? 'next' : 'prev');
    setPage(to);
  };
  const slot = (c: CardDef | undefined, i: number) => {
    if (!c) return <span key={`e${i}`} className="empty" aria-hidden="true" />;
    const have = ownedCount(save, c.id, everything),
      max = cap(c.id);
    return (
      <button
        key={c.id}
        type="button"
        className={have ? '' : 'unowned'}
        onClick={() => setOpen(c.id)}
        data-testid={`lg-card-${c.id}`}
        aria-label={`${c.name}, ${have} of ${max} owned`}
      >
        <CardFace card={c.id} />
        <em>
          {have ? (
            Array.from({ length: max }, (_, k) => <i key={k} className={k < have ? 'on' : ''} />)
          ) : (
            <>
              <Ic n="rs_shard" />
              {price(c.id)}
            </>
          )}
        </em>
      </button>
    );
  };
  const shown = list.slice(at * PER_PAGE, (at + 1) * PER_PAGE),
    leaf = (from: number) => <div className="leaf">{Array.from({ length: 6 }, (_, i) => slot(shown[from + i], from + i))}</div>;
  return (
    <section className="lm-binder">
      <div className="lm-bar">
        <Chips
          className="bare"
          label="Allegiance"
          value={f.side}
          onChange={side => set({ side })}
          testId="lg-f-side"
          options={[
            { value: 'all', label: 'All' },
            ...SIDES.map(sd => ({ value: sd as string, label: ALLEGIANCE[sd], icon: <Crest side={sd} /> })),
          ]}
        />
        <Chips className="round" label="Cost" value={f.cost} onChange={cost => set({ cost })} testId="lg-f-cost" options={COSTS} />
        <Find value={f.q} onChange={q => set({ q })} testId="lg-search" label="Search name or effect" />
        <button type="button" className={`kz-b ${hidden ? 'lit' : ''}`} onClick={() => setMore(true)} data-testid="lg-f-more">
          Filters{hidden ? ` (${hidden})` : ''}
        </button>
        <button type="button" className="kz-b" onClick={() => set(CLEAR)} data-testid="lg-f-reset">
          Reset
        </button>
      </div>
      <div
        className="lm-book"
        onWheel={e => {
          if (e.timeStamp - wheel.current < 260 || Math.abs(e.deltaY) < 8) return;
          wheel.current = e.timeStamp;
          turn(e.deltaY > 0 ? 1 : -1);
        }}
      >
        <button
          type="button"
          className="lm-arrow prev"
          disabled={at === 0}
          onClick={() => turn(-1)}
          data-testid="lg-prev"
          aria-label="Previous page"
        />
        <div className={`leaves ${way}`} key={`${at}${f.side}${f.cost}${f.kind}`} data-testid="lg-leaves">
          {list.length ? (
            <>
              {leaf(0)}
              {leaf(6)}
            </>
          ) : (
            <p className="none">
              No card matches.{' '}
              <button type="button" className="kz-b" onClick={() => set(CLEAR)}>
                Show every card
              </button>
            </p>
          )}
        </div>
        <button
          type="button"
          className="lm-arrow next"
          disabled={at >= pages - 1}
          onClick={() => turn(1)}
          data-testid="lg-next"
          aria-label="Next page"
        />
      </div>
      <p className="lm-folio" data-testid="lg-page">
        {list.length} cards{' '}
        <span>
          page {at + 1} of {pages}
        </span>
      </p>
      {more && (
        <Dialog
          title="Filters"
          size="m"
          onClose={() => setMore(false)}
          closeTestId="lg-f-close"
          actions={
            <>
              <button type="button" className="kz-b" onClick={() => set(CLEAR)}>
                Reset
              </button>
              <button type="button" className="kz-b primary" onClick={() => setMore(false)} data-pad-default data-testid="lg-f-done">
                Show {list.length} cards
              </button>
            </>
          }
        >
          <Chips
            label="Type"
            value={f.kind}
            onChange={kind => set({ kind })}
            testId="lg-f-kind"
            options={[{ value: 'all', label: 'All' }, ...KINDS.map(k => ({ value: k as string, label: k[0].toUpperCase() + k.slice(1) }))]}
          />
          <Chips
            label="Rarity"
            value={f.rarity}
            onChange={rarity => set({ rarity })}
            testId="lg-f-rarity"
            options={[
              { value: 'all', label: 'All' },
              ...Object.entries(RARITY_NAME).map(([value, label]) => ({ value, label, icon: <Gem rarity={value} /> })),
            ]}
          />
          <Chips
            label="Keyword"
            value={f.keyword}
            onChange={keyword => set({ keyword })}
            testId="lg-f-keyword"
            options={[
              { value: 'all', label: 'Any' },
              ...Object.entries(KEYWORDS)
                .filter(([k]) => k !== 'exhausted' && k !== 'unshaken')
                .map(([k, v]) => ({ value: k, label: v.name })),
            ]}
          />
          <Chips
            label="Owned"
            value={f.own}
            onChange={own => set({ own })}
            testId="lg-f-own"
            options={[
              { value: 'all', label: 'All' },
              { value: 'owned', label: 'Owned' },
              { value: 'missing', label: 'Not owned' },
            ]}
          />
          <Chips
            label="Sort by"
            value={f.sort}
            onChange={sort => set({ sort: sort as Filters['sort'] })}
            testId="lg-f-sort"
            options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))}
          />
        </Dialog>
      )}
      {open && (
        <Viewer
          id={open}
          list={list.map(c => c.id)}
          onId={setOpen}
          onClose={() => setOpen(null)}
          foot={<Owned id={open} save={save} everything={everything} onSave={onSave} />}
        />
      )}
    </section>
  );
}
function Owned({ id, save, everything, onSave }: { id: string; save: LegendsSave; everything: boolean; onSave: (s: LegendsSave) => void }) {
  const have = ownedCount(save, id, everything),
    tried = craft(save, id);
  return (
    <>
      <p data-testid="lg-owned">
        Owned {have} of {cap(id)}
        <span aria-hidden="true">
          {Array.from({ length: cap(id) }, (_, k) => (
            <i key={k} className={k < have ? 'on' : ''} />
          ))}
        </span>
      </p>
      {!everything && (
        <button
          type="button"
          className="kz-b primary"
          disabled={!tried.ok}
          onClick={() => {
            if (tried.ok) onSave(tried.save);
          }}
          data-testid="lg-craft"
        >
          Craft a copy
          <Ic n="rs_shard" />
          {price(id)}
        </button>
      )}
      {!everything && !tried.ok && <small data-testid="lg-craft-why">{tried.why}</small>}
    </>
  );
}

/** A deck as a box with its champion on the front. */
export const DeckBox = ({
  champion,
  hero,
  name,
  line,
  count,
  children,
}: {
  champion: string;
  hero: HeroId;
  name: ReactNode;
  line?: ReactNode;
  count?: number;
  children?: ReactNode;
}) => (
  <>
    <span className={`lm-boxart ${hero}`} aria-hidden="true">
      <img src={ART.has(champion) ? artUrl(`cards/${champion}`) : paintingOf(hero).src} alt="" draggable={false} loading="lazy" />
      <Crest side={hero} />
      {count !== undefined && <u style={{ '--p': Math.min(1, count / RULES.deck) } as CSSProperties} />}
    </span>
    <span className="lm-boxsay">
      <b>{name}</b>
      {line && <small>{line}</small>}
    </span>
    {children}
  </>
);

const newId = () => `p${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
function Decks({ save, everything, onSave, onEdit }: Omit<Props, 'onBack'> & { onEdit: (p: Preset) => void }) {
  const [code, setCode] = useState(''),
    [note, setNote] = useState(''),
    [removing, setRemoving] = useState<string | null>(null),
    [shared, setShared] = useState('');
  const full = save.decks.length >= PAY.presets,
    put = (decks: Preset[]) => onSave({ ...save, decks });
  const add = (name: string, cards: Record<string, number>) => {
    const p = { id: newId(), name, cards: { ...cards } };
    put([...save.decks, p]);
    return p;
  };
  const load = () => {
    const r = decodeDeck(code);
    if (!r.ok) {
      setNote(r.why);
      return;
    }
    const p = add(r.name, r.cards),
      short = missing(save, expand(p.cards), everything);
    setNote(
      `Imported “${p.name}” as a new deck.${short.length ? ` You are missing ${short.length} of its cards, so it can only be played in practice.` : ''}`,
    );
    setCode('');
  };
  const remove = (p: Preset) => {
    if (removing !== p.id) {
      setRemoving(p.id);
      return;
    }
    onSave({ ...save, deck: save.deck === p.id ? 'kai' : save.deck, decks: save.decks.filter(x => x.id !== p.id) });
    setRemoving(null);
  };
  return (
    <section className="lm-shelves" data-testid="lg-decklist">
      <div className="lm-boxes">
        <button
          type="button"
          className="lm-box fresh"
          disabled={full}
          onClick={() => onEdit({ id: newId(), name: `Deck ${save.decks.length + 1}`, cards: {} })}
          data-testid="lg-deck-new"
          data-pad-default
        >
          <span className="lm-boxart" aria-hidden="true" />
          <span className="lm-boxsay">
            <b>New deck</b>
            <small>{full ? `${PAY.presets} decks is the most you can keep` : 'Pick a hero and choose 30 to 40 cards'}</small>
          </span>
        </button>
        {save.decks.map(p => {
          const d = toDeck(p),
            why = deployProblem(save, d, { everything }),
            count = expand(p.cards).length;
          return (
            <article key={p.id} className={`lm-box own ${why ? 'bad' : ''}`} data-testid={`lg-preset-${p.id}`}>
              <DeckBox
                champion={d.champion}
                hero={d.heroes[0]}
                count={count}
                name={
                  <input
                    value={p.name}
                    maxLength={40}
                    aria-label="Deck name"
                    onChange={e => put(save.decks.map(x => (x.id === p.id ? { ...x, name: e.target.value || 'Deck' } : x)))}
                    data-testid="lg-preset-name"
                  />
                }
                line={why ?? 'Ready to duel'}
              >
                <span className="acts">
                  <button type="button" className="kz-b" onClick={() => onEdit(p)} data-testid="lg-preset-edit">
                    Edit
                  </button>
                  <button
                    type="button"
                    className="kz-b"
                    disabled={full}
                    onClick={() => add(`${p.name} copy`.slice(0, 40), p.cards)}
                    data-testid="lg-preset-copy"
                  >
                    Copy
                  </button>
                  <button type="button" className="kz-b" onClick={() => setShared(encodeDeck(p))} data-testid="lg-preset-share">
                    Share
                  </button>
                  <button
                    type="button"
                    className={`kz-b ${removing === p.id ? 'danger' : ''}`}
                    onClick={() => remove(p)}
                    data-testid="lg-preset-delete"
                  >
                    {removing === p.id ? 'Sure?' : 'Delete'}
                  </button>
                </span>
              </DeckBox>
            </article>
          );
        })}
      </div>
      <h2>Start from a ready deck</h2>
      <div className="lm-boxes ready">
        {DECKS.map(d => (
          <button
            key={d.id}
            type="button"
            className="lm-box"
            disabled={full}
            onClick={() => {
              const held: Record<string, number> = {};
              for (const id of deckCards(d)) held[id] = (held[id] ?? 0) + 1;
              add(`${d.name} copy`, held);
            }}
            data-testid={`lg-copy-${d.id}`}
            title="Makes a copy you can edit. It does not give you cards you do not own."
          >
            <DeckBox champion={d.champion} hero={d.heroes[0]} name={d.name} line="Make a copy" />
          </button>
        ))}
      </div>
      <div className="lm-code">
        <label>
          Deck code from a friend
          <input value={code} onChange={e => setCode(e.target.value)} placeholder="KZL1.…" data-testid="lg-code-in" />
        </label>
        <button type="button" className="kz-b" disabled={!code.trim() || full} onClick={load} data-testid="lg-code-import">
          Add this deck
        </button>
        {note && (
          <p role="status" data-testid="lg-deck-note">
            {note}
          </p>
        )}
        {shared && (
          <label className="wide">
            Your deck code, ready to copy
            <textarea readOnly rows={2} value={shared} onFocus={e => e.target.select()} data-testid="lg-code-out" />
          </label>
        )}
      </div>
    </section>
  );
}

function Editor({
  preset,
  save,
  everything,
  onDone,
}: {
  preset: Preset;
  save: LegendsSave;
  everything: boolean;
  onDone: (p: Preset) => void;
}) {
  const [name, setName] = useState(preset.name),
    [cards, setCards] = useState(preset.cards),
    [q, setQ] = useState(''),
    [cost, setCost] = useState('all'),
    [all, setAll] = useState(false),
    [look, setLook] = useState<string | null>(null);
  const [sides, setSides] = useState<HeroId[]>(() => {
    const h = [
      ...new Set(
        Object.keys(preset.cards)
          .map(id => CARD[id].allegiance)
          .filter((a): a is HeroId => a !== 'neutral'),
      ),
    ].slice(0, 2);
    return h.length ? h : ['kai'];
  });
  const list = expand(cards),
    allowed = (id: string) => CARD[id].allegiance === 'neutral' || sides.includes(CARD[id].allegiance as HeroId),
    invalid = Object.keys(cards).filter(id => !allowed(id));
  const change = (id: string, by: number) =>
    setCards(c => {
      const n = Math.max(0, Math.min(cap(id), (c[id] ?? 0) + by)),
        next = { ...c, [id]: n };
      if (!n) delete next[id];
      return next;
    });
  const fill = () => {
    const size = list.length < RULES.deckMin ? RULES.deckMin : RULES.deck;
    setCards(completeDeck(cards, sides, id => ownedCount(save, id, everything), size));
  };
  const why = invalid.length
      ? `${invalid.length} card${invalid.length > 1 ? 's are' : ' is'} outside the chosen heroes`
      : deckProblem(list),
    short = missing(save, list, everything);
  const pool = CARDS.filter(c => allowed(c.id) && matches(c, q) && atCost(c, cost) && (all || ownedCount(save, c.id, everything) > 0)).sort(
    (a, b) => a.cost - b.cost || a.name.localeCompare(b.name),
  );
  const curve = [1, 2, 3, 4, 5, 6].map(n => list.filter(id => (n === 6 ? CARD[id].cost >= 6 : CARD[id].cost === n)).length),
    tallest = Math.max(1, ...curve);
  const kinds = KINDS.map(k => [k, list.filter(id => CARD[id].kind === k).length] as const).filter(([, n]) => n);
  return (
    <section className="lm-build" data-testid="lg-editor">
      <div className="pool">
        <div className="lm-bar">
          <div className="lm-sides" role="group" aria-label="Heroes (one or two)">
            {LEGENDS_HEROES.map(h => (
              <button
                key={h}
                type="button"
                className={`${h} ${sides.includes(h) ? 'on' : ''}`}
                aria-pressed={sides.includes(h)}
                onClick={() => setSides(s => (s.includes(h) ? (s.length > 1 ? s.filter(x => x !== h) : s) : [...s, h].slice(-2)))}
                data-testid={`lg-side-${h}`}
              >
                <Crest side={h} />
                <span>{ALLEGIANCE[h]}</span>
              </button>
            ))}
          </div>
          <Chips className="round" label="Cost" value={cost} onChange={setCost} testId="lg-pool-cost" options={COSTS} />
          <Find value={q} onChange={setQ} testId="lg-pool-search" label="Search" />
          <label className="lm-tick">
            <input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} data-testid="lg-pool-all" />
            Show cards I do not own
          </label>
        </div>
        <ul>
          {pool.map(c => {
            const have = ownedCount(save, c.id, everything),
              used = cards[c.id] ?? 0,
              max = cap(c.id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  className={`${used ? 'used' : ''} ${have ? '' : 'unowned'}`}
                  disabled={used >= max || (!all && used >= have) || list.length >= RULES.deck}
                  onClick={() => change(c.id, 1)}
                  onContextMenu={e => {
                    e.preventDefault();
                    setLook(c.id);
                  }}
                  data-testid={`lg-add-${c.id}`}
                  data-hold
                  aria-label={`Add ${c.name}, ${used} of ${max} in the deck`}
                >
                  <CardFace card={c.id} />
                  <em className={used > have ? 'short' : ''}>
                    {Array.from({ length: max }, (_, k) => (
                      <i key={k} className={k < used ? 'on' : k < have ? '' : 'none'} />
                    ))}
                  </em>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <aside>
        <input
          className="nm"
          value={name}
          maxLength={40}
          onChange={e => setName(e.target.value)}
          aria-label="Deck name"
          data-testid="lg-editor-name"
        />
        <p
          className={`fill ${why ? 'bad' : 'ok'}`}
          data-testid="lg-editor-status"
          style={{ '--p': Math.min(1, list.length / RULES.deck) } as CSSProperties}
        >
          <b>
            {list.length}/{RULES.deck}
          </b>{' '}
          <span>
            {why ??
              (short.length ? `Missing ${short.length} card${short.length > 1 ? 's' : ''}: playable in practice only` : 'Ready to duel')}
          </span>
        </p>
        {invalid.length > 0 && (
          <button
            type="button"
            className="kz-b danger"
            onClick={() => setCards(c => Object.fromEntries(Object.entries(c).filter(([id]) => allowed(id))))}
            data-testid="lg-remove-invalid"
          >
            Remove {invalid.length} outside card{invalid.length > 1 ? 's' : ''}
          </button>
        )}
        {!invalid.length && list.length < RULES.deck && (
          <button type="button" className="kz-b" onClick={fill} title="Adds cards you own that suit the deck" data-testid="lg-editor-fill">
            {list.length < RULES.deckMin ? `Complete to ${RULES.deckMin} cards` : `Fill up to ${RULES.deck} cards`}
          </button>
        )}
        <Curve list={curve} top={tallest} from={1} />
        <p className="kinds">
          {kinds.map(([k, n]) => `${n} ${k}${n > 1 ? 's' : ''}`).join(' · ') ||
            `Choose a card on the left to begin. ${byTouch('Hold', 'Right-click')} one to read it large.`}
        </p>
        <ol>
          {Object.keys(cards)
            .sort((a, b) => CARD[a].cost - CARD[b].cost || CARD[a].name.localeCompare(CARD[b].name))
            .map(id => (
              <li key={id} className={!allowed(id) || cards[id] > ownedCount(save, id, everything) ? 'bad' : ''}>
                <button
                  type="button"
                  onClick={() => change(id, -1)}
                  onContextMenu={e => {
                    e.preventDefault();
                    setLook(id);
                  }}
                  data-testid={`lg-remove-${id}`}
                  data-hold
                  aria-label={`Remove one ${CARD[id].name}`}
                  style={{ backgroundImage: `linear-gradient(90deg, #100b22 34%, rgb(16 11 34 / .25)), url(${artUrl(`cards/${id}`)})` }}
                >
                  <i>{CARD[id].cost}</i>
                  <span>{CARD[id].name}</span>
                  <b>{cards[id] > 1 ? `×${cards[id]}` : ''}</b>
                </button>
              </li>
            ))}
        </ol>
        <button
          type="button"
          className="kz-b primary"
          onClick={() => onDone({ id: preset.id, name: name.trim() || 'Deck', cards })}
          data-testid="lg-editor-save"
          data-pad-default
        >
          {why ? 'Save as a draft' : 'Save deck'}
        </button>
      </aside>
      {look && <Viewer id={look} list={pool.map(c => c.id)} onId={setLook} onClose={() => setLook(null)} />}
    </section>
  );
}
/** How many cards there are of each cost. */
export const Curve = ({ list, top, from }: { list: number[]; top: number; from: number }) => {
  const name = (i: number) => (i === list.length - 1 ? '6+' : String(i + from));
  return (
    <div className="lm-curve" role="img" aria-label={`Cards by cost: ${list.map((n, i) => `${name(i)}: ${n}`).join(', ')}`}>
      {list.map((n, i) => (
        <span key={i}>
          <b>{n || ''}</b>
          <u style={{ '--h': n / top } as CSSProperties} />
          <small>{name(i)}</small>
        </span>
      ))}
    </div>
  );
};

function Milestones({ save, everything }: { save: LegendsSave; everything: boolean }) {
  const row = (m: (typeof MILESTONES)[number]) => {
    const [have, need] = m.progress(save),
      done = everything || save.claimed.includes(m.id);
    return (
      <li
        key={m.id}
        className={done ? 'done' : ''}
        data-testid={`lg-milestone-${m.id}`}
        style={{ '--p': done ? 1 : Math.min(1, have / Math.max(1, need)) } as CSSProperties}
      >
        <i aria-hidden="true">
          {done ? (
            '✓'
          ) : (
            <>
              {Math.min(have, need)}
              <small>/{need}</small>
            </>
          )}
        </i>
        <span>
          <b>{m.title.split(' · ').pop()}</b>
          <small>{m.text}</small>
          {(m.cards.length > 0 || m.shards > 0) && (
            <em>{m.cards.length ? m.cards.map(id => CARD[id].name).join(', ') : `${m.shards} Echo Shards`}</em>
          )}
        </span>
      </li>
    );
  };
  return (
    <section className="lm-trophies" data-testid="lg-milestones">
      <div className="heroes">
        {LEGENDS_HEROES.map(h => (
          <article key={h} className={h}>
            <Painting hero={h} />
            <h2>{ALLEGIANCE[h]}</h2>
            <ul>{MILESTONES.filter(m => m.id.endsWith(`:${h}`)).map(row)}</ul>
          </article>
        ))}
      </div>
      <div className="all">
        <ul>{MILESTONES.filter(m => !m.id.includes(':')).map(row)}</ul>
        <p>
          {everything
            ? 'Everything is unlocked in this separate save; there is nothing left to earn.'
            : `A won duel of at least ${PAY.minRounds} rounds pays ${PAY.firstWin} Echo Shards the first time against a deck and ${PAY.repeatWin} after that. A copy you already own is paid in shards.`}
        </p>
      </div>
    </section>
  );
}
