/** B50 The Fractured Paths: the adventure's own screens: hub, hero choice, story, route map, rewards, merchant, shrine, rest, deck, codex, badges and the summary. Every choice is a call into the pure run layer (`adventure/run.ts`) and every result is saved at once. */
import { useEffect, useMemo, useState } from 'react';
import { TIER_INFO } from '../ai/brain';
import { ART } from '../content/artList';
import { CARD } from '../content/cards';
import { BARGAINS, BOSSES, CHAPTERS, NODE_HINT, NODE_NAME, ORIGINS, RELICS, RELIC_MAX, RUN, bossById, encounterById, originOf, relicById, type Encounter } from '../adventure/data';
import { finishRun, noteSeen, type Settled } from '../adventure/rewards';
import { abandon, available, bargain, bargainProblem, buyCard, buyHeal, buyRelic, buyRemove, buyUpgrade, claimReward, copiesOf, deckIssue, enter, hasRelic, leaveNode, mapOf, needsCard, newRun, priceOf, removable, removePrice, rest, restHeal, seeStory, startChapter, upgradable, type Fight, type Run, type RunNode } from '../adventure/run';
import { BADGES } from '../adventure/store';
import { BOSS_DOWN, scenes } from '../adventure/story';
import type { HeroId } from '../core/types';
import type { LegendsSave } from '../save/save';
import { CardFace } from './Card';
import { artUrl, lgArt, Medal, Seg } from './Kit';
import '../adventure.css';

const bg = (key: string) => (ART.has(key) ? { backgroundImage: `url(${artUrl(key)})` } : undefined);
const cap1 = (s: string) => s[0].toUpperCase() + s.slice(1);
const ICON: Record<string, string> = { duel: 'ad_icon_duel', elite: 'ad_icon_elite', boss: 'ad_icon_boss', shrine: 'ad_icon_shrine', merchant: 'ad_icon_merchant', rest: 'ad_icon_rest', reward: 'ad_icon_reward' };
type View = 'hub' | 'hero' | 'run' | 'codex' | 'badges' | 'how' | 'credits';

export interface AdventureProps {
  /** coming back from a duel: land on the run, not the menu */ fromDuel?: boolean;
  /** the unlock-all store: every difficulty and codex entry is open */ everything: boolean;
  /** what the last duel paid (boss and badge notes), kept by the screen that ran it */ notes: string[];
  onNotes: (n: string[]) => void;
  save: LegendsSave;
  onSave: (s: LegendsSave) => void;
  onFight: (fight: Fight, run: Run, practice: boolean) => void;
  onBack: () => void;
  makeSeed: () => number;
}

const ND: Record<string, string> = { duel: 'nd_duel', elite: 'nd_elite', boss: 'nd_boss', shrine: 'nd_shrine', merchant: 'nd_shop', rest: 'nd_rest', reward: 'nd_cache' };
function Ico({ kind, size = '' }: { kind: string; size?: string }) { if (ND[kind]) return <img className={`ico nd ${size}`} src={lgArt(ND[kind])} alt="" draggable={false}/>; return ART.has(ICON[kind]) ? <img className={`ico ${size}`} src={artUrl(ICON[kind])} alt="" draggable={false}/> : <span className={`ico plain ${size}`} aria-hidden="true">{kind[0].toUpperCase()}</span>; }

/* ------------------------------------------------------------------ story */
function Story({ hero, ids, onDone }: { hero: HeroId; ids: string[]; onDone: (read: string[]) => void }) {
  const all = useMemo(() => scenes(hero).filter(s => ids.includes(s.id)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)), [hero, ids]);
  const flat = useMemo(() => all.flatMap(s => s.lines.map((l, i) => ({ scene: s, line: l, first: i === 0 }))), [all]);
  const [at, setAt] = useState(0), cur = flat[at]; const done = () => onDone(all.map(s => s.id));
  const next = () => (at + 1 >= flat.length ? done() : setAt(at + 1));
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); } else if (e.key === 'Escape') { e.preventDefault(); done(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); });
  if (!cur) return null;
  return <main className="lg-ad lg-ad-story" data-testid="lg-story" data-scene={cur.scene.id} onClick={next}>
    <div key={cur.scene.id} className="scene" style={bg(cur.scene.art)} aria-hidden="true"/>
    <h1>{cur.scene.title}</h1>
    <section className="box" aria-live="polite"><b className="who">{cur.line.who}</b><p key={at}>{cur.line.text}</p>
      <footer><span>{at + 1} / {flat.length}</span><button type="button" className="lg-btn" onClick={e => { e.stopPropagation(); done(); }} data-testid="lg-story-skip">SKIP</button><button type="button" className="lg-btn primary" onClick={e => { e.stopPropagation(); next(); }} data-testid="lg-story-next" data-pad-default>{at + 1 >= flat.length ? 'CONTINUE' : 'NEXT'}</button></footer></section>
  </main>;
}

/* ------------------------------------------------------------------ deck */
function DeckView({ run, onClose }: { run: Run; onClose: () => void }) {
  const groups = useMemo(() => { const m = new Map<string, number>(); for (const id of run.deck) m.set(id, (m.get(id) ?? 0) + 1); return [...m].sort(([a], [b]) => CARD[a].cost - CARD[b].cost || CARD[a].name.localeCompare(CARD[b].name)); }, [run.deck]);
  const issue = deckIssue(run.deck, run.hero);
  return <div className="lg-overlay" data-pad-root=""><section className="lg-modal lg-ad-deck" role="dialog" aria-label="Your deck" data-testid="lg-ad-deck"><h2>YOUR DECK</h2>
    <p className={issue ? 'bad' : 'ok'}>{run.deck.length} cards (25 to 40, three copies at most, champions and creatures once){issue ? ` · ${issue}` : ''}</p>
    <div className="grid">{groups.map(([id, n]) => <div key={id} className="tile"><CardFace card={id} className="opening"/>{n > 1 && <b>×{n}</b>}</div>)}</div>
    <button type="button" className="lg-btn primary" onClick={onClose} data-pad-default data-pad-cancel data-testid="lg-ad-deck-close">CLOSE</button></section></div>;
}
function Pick({ title, cards, note, onPick, onCancel }: { title: string; cards: string[]; note: string; onPick: (id: string) => void; onCancel: () => void }) {
  return <div className="lg-overlay" data-pad-root=""><section className="lg-modal lg-ad-pick" role="dialog" aria-label={title} data-testid="lg-ad-cardpick"><h2>{title}</h2><p>{note}</p>
    <div className="grid">{cards.map(id => <button key={id} type="button" className="tile pickable" onClick={() => onPick(id)} data-testid={`lg-ad-pick-${id}`}><CardFace card={id} className="opening"/>{CARD[`${id}+`] && !id.endsWith('+') && <em>→ {CARD[`${id}+`].text.split('(')[1]?.replace(/[().]/g, '') ?? 'upgraded'}</em>}</button>)}</div>
    <button type="button" className="lg-btn quiet" onClick={onCancel} data-pad-cancel data-testid="lg-ad-pick-cancel">BACK</button></section></div>;
}

/* ------------------------------------------------------------------ the route map */
function Bar({ label, v, max, cls }: { label: string; v: number; max: number; cls: string }) { return <div className={`bar ${cls}`} role="meter" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={max}><i style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%` }}/><b>{label} {v}/{max}</b></div>; }
function EncounterCard({ e, run }: { e: Encounter; run: Run }) {
  const boss = e.boss ? bossById(e.boss) : null, passive = e.passive ? CARD[e.passive] : null, first = e.phases[0], arrive = e.arrive ? CARD[e.arrive.unit.card] : null, foeCore = e.core + run.ascension * 2;
  return <div className="enc" data-testid="lg-ad-enc" data-enc={e.id}>
    {boss && ART.has(boss.art) && <div className="splash" style={bg(boss.art)} role="img" aria-label={boss.name}/>}
    <h3>{e.name}</h3><p className="blurb">{boss ? boss.title : e.blurb}</p>
    <ul className="facts"><li><b>Core</b> {foeCore} (yours {run.core}/{RUN.core})</li><li><b>Skill</b> {TIER_INFO[run.ascension >= 2 && e.kind !== 'duel' ? 'ascendant' : e.tier].name}</li><li><b>Glints</b> {e.glints}+</li>{arrive && <li><b>Arrives</b> round 3: {arrive.name}</li>}</ul>
    {boss && <div className="intent" data-testid="lg-ad-intent"><small>BOSS INTENT</small><p>{boss.reveal}</p><p><b>Rule.</b> {boss.rule}</p>{passive && <p><b>{passive.name}.</b> {passive.text}</p>}{first && <p><b>At half Core, {first.name}.</b> {first.text}</p>}</div>}
    {!boss && passive && <div className="intent"><small>TWIST</small><p><b>{passive.name}.</b> {passive.text}</p></div>}
  </div>;
}
function MapView({ run, commit, enterFight, openDeck, leave }: { run: Run; commit: (r: Run, extra?: (s: LegendsSave) => Settled) => void; enterFight: (run: Run, practice?: boolean) => void; openDeck: () => void; leave: () => void }) {
  const map = useMemo(() => mapOf(run), [run.seed, run.chapter]), ch = CHAPTERS[run.chapter - 1];
  const open = new Set(available(run)), [sel, setSel] = useState<string | null>(null);
  const pick = map.find(n => n.id === (run.stage === 'fight' ? run.node : sel)) ?? null;
  const edges = map.flatMap(n => n.next.map(t => ({ a: n, b: map.find(m => m.id === t)! })));
  const status = (n: RunNode) => (run.cleared.includes(n.id) ? 'cleared' : n.id === run.node ? 'now' : open.has(n.id) ? 'open' : 'locked');
  const stateText = (n: RunNode) => ({ cleared: 'cleared', now: 'current', open: 'available', locked: 'not reachable yet' })[status(n)];
  const enc = pick?.enc ? encounterById(pick.enc) : null;
  const go = (n: RunNode) => {
    if (!open.has(n.id)) return; const e = n.enc ? encounterById(n.enc) : null, next = enter(run, n.id);
    commit(next, s => ({ save: noteSeen(s, { bosses: e?.boss ? [e.boss] : [], encounters: e ? [e.id] : [] }), notes: [] }));
    if (next.stage === 'fight') enterFight(next);
  };
  return (
    <main className="lg-ad lg-ad-map" data-testid="lg-ad-map" data-chapter={run.chapter} data-stage={run.stage}>
      <div className="board" style={bg(ch.map)}>
        <svg className="edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {edges.map(({ a, b }) => (
            <line
              key={`${a.id}-${b.id}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className={`${run.cleared.includes(a.id) || run.at === a.id ? 'walked' : ''} ${open.has(b.id) && (run.at === a.id || (run.at === null && a.layer === 0)) ? 'next' : ''}`}
            />
          ))}
        </svg>
        {map.map(n => (
          <button
            key={n.id}
            type="button"
            className={`node ${n.kind} ${status(n)} ${pick?.id === n.id ? 'sel' : ''}`}
            style={{ left: `${n.x}%`, top: `${n.y}%` }}
            onClick={() => setSel(n.id)}
            aria-label={`${NODE_NAME[n.kind]}${n.enc ? `: ${encounterById(n.enc).name}` : ''}, ${stateText(n)}`}
            data-testid={`lg-ad-node-${n.id}`}
            data-kind={n.kind}
            data-state={status(n)}
            {...(open.has(n.id) && !sel ? { 'data-pad-default': true } : {})}
          >
            <Ico kind={n.kind} />
            {status(n) === 'cleared' && (
              <i className="tick" aria-hidden="true">
                ✓
              </i>
            )}
            <span className="tag">{NODE_NAME[n.kind]}</span>
          </button>
        ))}
      </div>
      <header className="top">
        <div>
          <small>
            CHAPTER {run.chapter} OF {RUN.chapters}
          </small>
          <h1>{ch.name}</h1>
        </div>
        <p>{ch.blurb}</p>
      </header>
      <aside className="side">
        {pick ? (
          <div className="preview" data-testid="lg-ad-preview">
            <div className="head">
              <Ico kind={pick.kind} size="sm" />
              <b>{NODE_NAME[pick.kind]}</b>
              <small>{stateText(pick)}</small>
            </div>
            <p className="hint">{NODE_HINT[pick.kind]}</p>
            {enc && <EncounterCard e={enc} run={run} />}
            {open.has(pick.id) && (
              <button type="button" className="lg-btn primary" onClick={() => go(pick)} data-testid="lg-ad-go" data-pad-default>
                {enc ? 'ENTER THE DUEL' : `ENTER: ${NODE_NAME[pick.kind].toUpperCase()}`}
              </button>
            )}
            {run.stage === 'fight' && pick.id === run.node && (
              <>
                <p className="resume" data-testid="lg-ad-resume-note">
                  You were in this duel. Resuming restarts it from its first turn with the same opponent and shuffle; nothing from the unfinished duel was kept.
                </p>
                <button type="button" className="lg-btn primary" onClick={() => enterFight(run)} data-testid="lg-ad-resume" data-pad-default>
                  RESUME THE DUEL
                </button>
              </>
            )}
            {!open.has(pick.id) && run.stage === 'map' && <p className="locked">Not reachable from where you stand.</p>}
          </div>
        ) : (
          <div className="preview" data-testid="lg-ad-preview">
            <p className="hint">
              Choose a glowing node. Every route ends at {bossById(ch.boss).name}.{' '}
              {ch.optional ? `A legend, ${bossById(ch.optional).name}, guards an optional branch.` : ''}
            </p>
          </div>
        )}
      </aside>
      <footer className="bottom">
        <Bar label="CORE" v={run.core} max={RUN.core} cls="core" />
        <span className="glints" title="Glints are this run’s own currency" data-testid="lg-ad-glints">
          ◆ {run.glints}
        </span>
        <span className="relics" aria-label="Relics">
          {run.relics.map(id => {
            const r = relicById(id)!;
            return (
              <i key={id} title={`${r.name}: ${r.text}`} tabIndex={0} data-testid={`lg-ad-relic-${id}`}>
                {r.glyph}
              </i>
            );
          })}
          {Array.from({ length: RELIC_MAX - run.relics.length }, (_, i) => (
            <i key={`e${i}`} className="empty" aria-hidden="true">
              ·
            </i>
          ))}
        </span>
        <button type="button" className="lg-btn" onClick={openDeck} data-testid="lg-ad-deck-open">
          <Medal n="deck" size="sm" />
          DECK {run.deck.length}
        </button>
        <button type="button" className="lg-btn quiet" onClick={leave} data-testid="lg-ad-leave">
          <Medal n="travel" size="sm" />
          PATHS MENU
        </button>
      </footer>
    </main>
  );
}

/* ------------------------------------------------------------------ node panels */
function Panel({ title, art, children, testId }: { title: string; art: string; children: React.ReactNode; testId: string }) { return <main className="lg-ad lg-ad-node" data-testid={testId}><div className="scene" style={bg(art)} aria-hidden="true"/><section className="sheet"><h1>{title}</h1>{children}</section></main>; }
function RewardView({ run, notes, commit }: { run: Run; notes: string[]; commit: (r: Run, extra?: (s: LegendsSave) => Settled) => void }) {
  const o = run.offer!; const [card, setCard] = useState<string | null>(null), [relic, setRelic] = useState<string | null>(null); if (o.t !== 'cards') return null;
  const boss = run.fight === null && run.node ? mapOf(run).find(n => n.id === run.node) : null, enc = boss?.enc ? encounterById(boss.enc) : null;
  const done = () => commit(claimReward(run, { card: card ?? undefined, relic: relic ?? undefined }));
  return (
    <Panel title={enc?.boss ? 'THE GUARDIAN FALLS' : 'SPOILS'} art={CHAPTERS[run.chapter - 1].scene} testId="lg-ad-reward">
      {enc?.boss && <p className="line">{BOSS_DOWN[enc.boss]}</p>}
      {notes.length > 0 && (
        <ul className="lg-rewards" data-testid="lg-ad-notes">
          {notes.map(n => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <p className="line">
        +{o.glints} Glints
        {o.from === 'duel'
          ? ` and ${RUN.afterglow} Core back from the afterglow`
          : o.from === 'elite'
            ? ` and ${RUN.afterglowElite} Core back from the afterglow`
            : ''}
        . {o.cards.length ? 'Take one card for your deck, or skip for 8 more Glints.' : 'Your deck is full (40), so there is no card to add.'}
      </p>
      {o.cards.length > 0 && (
        <div className="offer" role="radiogroup" aria-label="Card reward">
          {o.cards.map(id => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={card === id}
              className={`tile pickable ${card === id ? 'on' : ''}`}
              onClick={() => setCard(card === id ? null : id)}
              data-testid={`lg-ad-offer-${id}`}
            >
              <CardFace card={id} className="opening" />
              <small>{copiesOf(run.deck, id)} in deck</small>
            </button>
          ))}
        </div>
      )}
      {o.relics.length > 0 && (
        <>
          <p className="line">
            Choose a relic (you carry {run.relics.length} of {RELIC_MAX}).
          </p>
          <div className="relic-offer" role="radiogroup" aria-label="Relic reward">
            {o.relics.map(id => {
              const r = relicById(id)!;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={relic === id}
                  className={`relic-card ${relic === id ? 'on' : ''}`}
                  onClick={() => setRelic(relic === id ? null : id)}
                  data-testid={`lg-ad-relicoffer-${id}`}
                >
                  <b>
                    {r.glyph} {r.name}
                  </b>
                  <span>{r.text}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="row">
        <button type="button" className="lg-btn primary" onClick={done} data-testid="lg-ad-take" data-pad-default>
          {card ? 'TAKE THE CARD' : o.cards.length ? 'SKIP THE CARD' : 'CONTINUE'}
          {relic ? ' AND THE RELIC' : ''}
        </button>
      </div>
    </Panel>
  );
}
function MerchantView({ run, commit }: { run: Run; commit: (r: Run) => void }) {
  const o = run.offer!, [say, setSay] = useState(''), [mode, setMode] = useState<null | 'remove' | 'upgrade'>(null); if (o.t !== 'merchant') return null;
  const act = (r: { ok: true; run: Run } | { ok: false; why: string }) => { if (r.ok) { setSay(''); commit(r.run); } else setSay(r.why); };
  return (
    <Panel title="THE MERCHANT" art="ad_story_prologue" testId="lg-ad-merchant">
      <p className="line">
        You have <b data-testid="lg-ad-m-glints">◆ {run.glints}</b>. {hasRelic(run, 'seal_ledger') ? 'The Seal Ledger takes 20% off.' : ''}
      </p>
      <div className="offer">
        {o.cards.map((c, i) => (
          <div key={c.id} className={`shopitem ${c.sold ? 'sold' : ''}`}>
            <CardFace card={c.id} className="opening" />
            <button type="button" className="lg-btn" disabled={c.sold} onClick={() => act(buyCard(run, i))} data-testid={`lg-ad-buy-${c.id}`}>
              {c.sold ? 'SOLD' : `BUY ◆ ${c.price}`}
            </button>
          </div>
        ))}
      </div>
      <div className="services">
        {o.relic && (
          <button type="button" className="lg-btn" disabled={o.relic.sold} onClick={() => act(buyRelic(run))} data-testid="lg-ad-buy-relic">
            {o.relic.sold ? 'RELIC SOLD' : `RELIC: ${relicById(o.relic.id)!.name} ◆ ${o.relic.price}`}
            <small>{relicById(o.relic.id)!.text}</small>
          </button>
        )}
        <button type="button" className="lg-btn" disabled={o.healed} onClick={() => act(buyHeal(run))} data-testid="lg-ad-buy-heal">
          {o.healed ? 'HEALED' : `HEAL ${RUN.heal} CORE ◆ ${priceOf(run, RUN.healPrice)}`}
        </button>
        <button type="button" className="lg-btn" onClick={() => setMode('remove')} disabled={!removable(run).length} data-testid="lg-ad-remove-open">
          REMOVE A CARD ◆ {removePrice(run)}
          <small>{removable(run).length ? 'Trim your deck (25 cards at least)' : 'Your deck is at its minimum'}</small>
        </button>
        <button type="button" className="lg-btn" onClick={() => setMode('upgrade')} disabled={!upgradable(run.deck).length} data-testid="lg-ad-upgrade-open">
          UPGRADE A CARD ◆ {priceOf(run, RUN.upgradePrice)}
          <small>An adventure-only upgraded copy</small>
        </button>
      </div>
      {say && (
        <p className="bad" role="alert" data-testid="lg-ad-say">
          {say}
        </p>
      )}
      <div className="row">
        <button type="button" className="lg-btn primary" onClick={() => commit(leaveNode(run))} data-testid="lg-ad-m-leave" data-pad-default>
          LEAVE
        </button>
      </div>
      {mode && (
        <Pick
          title={mode === 'remove' ? `REMOVE A CARD (◆ ${removePrice(run)})` : `UPGRADE A CARD (◆ ${priceOf(run, RUN.upgradePrice)})`}
          note={mode === 'remove' ? 'It leaves your deck for the rest of this run.' : 'The card becomes its upgraded copy for the rest of this run.'}
          cards={mode === 'remove' ? removable(run) : upgradable(run.deck)}
          onCancel={() => setMode(null)}
          onPick={id => {
            act(mode === 'remove' ? buyRemove(run, id) : buyUpgrade(run, id));
            setMode(null);
          }}
        />
      )}
    </Panel>
  );
}
function ShrineView({ run, commit }: { run: Run; commit: (r: Run) => void }) {
  const o = run.offer!, [say, setSay] = useState(''), [pickFor, setPickFor] = useState<string | null>(null); if (o.t !== 'shrine') return null;
  const take = (id: string, card?: string) => { const r = bargain(run, id, card); if (r.ok) { setSay(''); commit(r.run); } else setSay(r.why); };
  return <Panel title="THE SHRINE" art="ad_story_defeat" testId="lg-ad-shrine"><p className="line">A bargain is offered. Take nothing, or take one.</p>
    <div className="bargains">{o.options.map(id => { const b = BARGAINS.find(x => x.id === id)!, why = bargainProblem(run, id), need = needsCard(id); return (
      <button
        key={id}
        type="button"
        className="bargain"
        disabled={!!why}
        onClick={() => (need ? setPickFor(id) : take(id))}
        data-testid={`lg-ad-bargain-${id}`}
      >
        <b>{b.name}</b>
        <span>{b.text}</span>
        <em>PAY: {b.cost}</em>
        <em>GET: {b.gain}</em>
        {why && <small>{why}</small>}
      </button>
    ); })}</div>
    {say && <p className="bad" role="alert" data-testid="lg-ad-say">{say}</p>}
    <div className="row"><button type="button" className="lg-btn primary" onClick={() => commit(leaveNode(run))} data-testid="lg-ad-s-leave" data-pad-default>WALK AWAY</button></div>
    {pickFor && <Pick title={needsCard(pickFor) === 'remove' ? 'REMOVE A CARD' : 'UPGRADE A CARD'} note="This is permanent for the rest of the run." cards={needsCard(pickFor) === 'remove' ? removable(run) : upgradable(run.deck)} onCancel={() => setPickFor(null)} onPick={id => { setPickFor(null); take(pickFor, id); }}/>}
  </Panel>;
}
function RestView({ run, commit }: { run: Run; commit: (r: Run) => void }) {
  const [up, setUp] = useState(false), [say, setSay] = useState(''); const heal = restHeal(run);
  const act = (r: { ok: true; run: Run } | { ok: false; why: string }) => (r.ok ? commit(r.run) : setSay(r.why));
  return <Panel title="A QUIET FIRE" art="ad_story_end" testId="lg-ad-rest"><p className="line">Your Core is {run.core} of {RUN.core}. Rest once.</p>
    <div className="services big"><button type="button" className="lg-btn primary" onClick={() => act(rest(run, 'heal'))} disabled={run.core >= RUN.core} data-testid="lg-ad-rest-heal">REST<small>Heal {Math.min(heal, RUN.core - run.core)} Core</small></button>
      <button type="button" className="lg-btn" onClick={() => setUp(true)} disabled={!upgradable(run.deck).length} data-testid="lg-ad-rest-upgrade">TEMPER<small>Upgrade one card for this run</small></button></div>
    {say && <p className="bad" role="alert">{say}</p>}
    {up && <Pick title="TEMPER A CARD" note="It becomes its upgraded copy for the rest of this run." cards={upgradable(run.deck)} onCancel={() => setUp(false)} onPick={id => { setUp(false); act(rest(run, 'upgrade', id)); }}/>}
  </Panel>;
}

/* ------------------------------------------------------------------ hub, hero choice, codex, badges, summary */
function Hub({ save, onNew, onContinue, setView, onBack }: { save: LegendsSave; onNew: () => void; onContinue: () => void; setView: (v: View) => void; onBack: () => void }) {
  const run = save.adventure.run, p = save.adventure.profile, live = run && !run.result;
  return (
    <main className="lg-ad lg-ad-hub" data-testid="lg-ad-hub">
      <div className="scene" style={bg('ad_key')} aria-hidden="true" />
      <div className="title">
        <p>FRACTURE LEGENDS</p>
        <h1>THE FRACTURED PATHS</h1>
        <h2>A card adventure across five realms</h2>
      </div>
      <nav className="menu" aria-label="The Fractured Paths">
        {live && (
          <button type="button" className="primary" onClick={onContinue} data-testid="lg-ad-continue" data-pad-default data-pad-start>
            <Medal n="travel" />
            <span className="tx">
              <b>CONTINUE THE RUN</b>
              <small>
                {cap1(run.hero)} · chapter {run.chapter} of {RUN.chapters} · Core {run.core}/{RUN.core} · {run.deck.length} cards
                {run.stage === 'fight' ? ' · duel in progress (it restarts)' : ''}
              </small>
            </span>
            <i className="go">›</i>
          </button>
        )}
        <button
          type="button"
          className={live ? '' : 'primary'}
          onClick={onNew}
          data-testid="lg-ad-new"
          {...(live ? {} : { 'data-pad-default': true, 'data-pad-start': true })}
        >
          <Medal n="play" />
          <span className="tx">
            <b>{live ? 'START A NEW RUN' : 'BEGIN A RUN'}</b>
            <small>{live ? 'This replaces your run in progress (you will be asked)' : 'Choose a hero. A new route every time.'}</small>
          </span>
          <i className="go">›</i>
        </button>
        <button type="button" onClick={() => setView('codex')} data-testid="lg-ad-codex-open">
          <Medal n="keywords" />
          <span className="tx">
            <b>CODEX</b>
            <small>
              {p.seen.bosses.length} of {BOSSES.length} guardians met · {p.seen.relics.length} of {RELICS.length} relics
            </small>
          </span>
          <i className="go">›</i>
        </button>
        <button type="button" onClick={() => setView('badges')} data-testid="lg-ad-badges-open">
          <Medal n="milestone" />
          <span className="tx">
            <b>BADGES &amp; RECORD</b>
            <small>
              {p.badges.length} of {BADGES.length} badges · {p.victories} won, {p.defeats} lost
            </small>
          </span>
          <i className="go">›</i>
        </button>
        <button type="button" onClick={() => setView('how')} data-testid="lg-ad-how-open">
          <Medal n="coach" />
          <span className="tx">
            <b>HOW IT WORKS</b>
            <small>Rules of a run, in one page</small>
          </span>
          <i className="go">›</i>
        </button>
        <button type="button" className="back" onClick={onBack} data-testid="lg-ad-back" data-pad-cancel>
          ← BACK TO FRACTURE LEGENDS
        </button>
      </nav>
    </main>
  );
}
function HeroPick({ save, everything, onBegin, onBack }: { everything: boolean; save: LegendsSave; onBegin: (h: HeroId, asc: number) => void; onBack: () => void }) {
  const p = save.adventure.profile, top = everything ? RUN.maxAscension : p.unlocked, [hero, setHero] = useState<HeroId>('kai'), [asc, setAsc] = useState(0), o = originOf(hero), r = relicById(o.relic)!;
  return (
    <main className="lg-ad lg-ad-hero" data-testid="lg-ad-hero">
      <div className="scene" style={bg(o.art)} aria-hidden="true" />
      <section className="sheet">
        <h1>CHOOSE YOUR ORIGIN</h1>
        <div className="origins" role="radiogroup" aria-label="Hero">
          {ORIGINS.map(x => (
            <button
              key={x.hero}
              type="button"
              role="radio"
              aria-checked={hero === x.hero}
              className={`origin ${x.hero} ${hero === x.hero ? 'on' : ''}`}
              onClick={() => setHero(x.hero)}
              data-testid={`lg-ad-origin-${x.hero}`}
              {...(hero === x.hero ? { 'data-pad-default': true } : {})}
            >
              <span className="art" style={bg(x.art)} />
              <b>{cap1(x.hero)}</b>
              <small>
                {x.realm} · {p.heroWins[x.hero]} wins
              </small>
            </button>
          ))}
        </div>
        <div className="detail">
          <h2>{o.name}</h2>
          <p>{o.line}</p>
          <p>
            <b>Start:</b> the {cap1(hero)} starter deck (30 cards, adventure rules: 25 to 40 cards), {RUN.core} Core, {RUN.startGlints} Glints and the relic{' '}
            <b>
              {r.glyph} {r.name}
            </b>
            : {r.text}
          </p>
        </div>
        {top === 0 ? (
          <p className="asc" data-testid="lg-ad-asc">
            Difficulty: <b>Standard</b> <small>more levels unlock as you win</small>
          </p>
        ) : (
          <Seg
            label="Difficulty"
            value={String(asc)}
            onChange={v => setAsc(Number(v))}
            testId="lg-ad-asc"
            note={asc === 0 ? 'The standard route.' : `Foes have ${asc * 2} more Core${asc >= 2 ? ', legends play at full skill' : ''}.`}
            options={Array.from({ length: top + 1 }, (_, i) => ({ value: String(i), label: i === 0 ? 'Standard' : `Ascension ${i}` }))}
          />
        )}
        <div className="row">
          <button type="button" className="lg-btn quiet" onClick={onBack} data-pad-cancel data-testid="lg-ad-hero-back">
            BACK
          </button>
          <button type="button" className="lg-btn primary" onClick={() => onBegin(hero, asc)} data-testid="lg-ad-begin" data-pad-start>
            WALK THE PATH
          </button>
        </div>
      </section>
    </main>
  );
}
function Codex({ save, everything, onBack }: { everything: boolean; save: LegendsSave; onBack: () => void }) {
  const p = everything ? { ...save.adventure.profile, seen: { ...save.adventure.profile.seen, bosses: BOSSES.map(b => b.id), relics: RELICS.map(r => r.id) } } : save.adventure.profile, [tab, setTab] = useState<'bosses' | 'relics'>('bosses');
  return <main className="lg-ad lg-ad-codex" data-testid="lg-ad-codex"><section className="sheet"><h1>CODEX</h1>
    <div className="tabs" role="tablist">{(['bosses', 'relics'] as const).map(t => <button key={t} type="button" role="tab" aria-selected={tab === t} className={`lg-btn ${tab === t ? 'primary' : ''}`} onClick={() => setTab(t)} data-testid={`lg-ad-tab-${t}`}>{t === 'bosses' ? `GUARDIANS ${p.seen.bosses.length}/${BOSSES.length}` : `RELICS ${p.seen.relics.length}/${RELICS.length}`}</button>)}</div>
    {tab === 'bosses' ? <div className="entries">{BOSSES.map(b => { const seen = p.seen.bosses.includes(b.id); return (
      <article key={b.id} className={`entry ${seen ? '' : 'unknown'}`} data-testid={`lg-ad-boss-${b.id}`}>
        <div className="splash" style={seen ? bg(b.art) : undefined} />
        <div>
          <h3>{seen ? b.name : '???'}</h3>
          <small>{seen ? `${b.title} · ${CHAPTERS[b.chapter - 1].realm}${b.optional ? ' · optional' : ''}` : 'Not met yet'}</small>
          {seen && (
            <>
              <p>{b.reveal}</p>
              <p>
                <b>Rule.</b> {b.rule}
              </p>
              <p className="kills">Defeated {p.bossKills[b.id] ?? 0} time(s)</p>
            </>
          )}
        </div>
      </article>
    ); })}</div>
      : <div className="entries relics">{RELICS.map(r => { const seen = p.seen.relics.includes(r.id); return <article key={r.id} className={`entry ${seen ? '' : 'unknown'}`} data-testid={`lg-ad-codex-relic-${r.id}`}><b className="glyph">{seen ? r.glyph : '?'}</b><div><h3>{seen ? r.name : '???'}</h3><p>{seen ? r.text : 'Not found yet'}</p></div></article>; })}</div>}
    <button type="button" className="lg-btn primary" onClick={onBack} data-pad-default data-pad-cancel data-testid="lg-ad-codex-back">BACK</button></section></main>;
}
function Badges({ save, onBack }: { save: LegendsSave; onBack: () => void }) {
  const p = save.adventure.profile;
  return <main className="lg-ad lg-ad-codex" data-testid="lg-ad-badges"><section className="sheet"><h1>BADGES &amp; RECORD</h1>
    <p className="line">{p.runs} runs · {p.victories} won · {p.defeats} lost · best chapter {p.bestChapter || '-'} · difficulty unlocked: {p.unlocked}</p>
    <div className="entries relics">{BADGES.map(b => { const have = p.badges.includes(b.id); return <article key={b.id} className={`entry ${have ? 'have' : 'unknown'}`} data-testid={`lg-ad-badge-${b.id}`}><b className="glyph">{have ? '★' : '☆'}</b><div><h3>{b.name}</h3><p>{b.text}</p></div></article>; })}</div>
    <button type="button" className="lg-btn primary" onClick={onBack} data-pad-default data-pad-cancel data-testid="lg-ad-badges-back">BACK</button></section></main>;
}
function How({ onBack }: { onBack: () => void }) {
  const pts: [string, string, React.ReactNode][] = [
    ['travel', 'Five realms, one route each', <>Pick a hero and walk five chapters. Each chapter is a map of nodes; you choose your path, and the route is different every run.</>],
    ['deck', 'Your deck grows', <>After a duel take one card of three (or skip for Glints). Your deck must stay between 25 and 40 cards, three copies at most, champions and creatures once. Upgraded copies (+) exist only inside the adventure.</>],
    ['goal', 'Core carries over', <>You start with {RUN.core} Core and it is not refilled between duels. Winning gives back {RUN.afterglow} (an elite {RUN.afterglowElite}); a rest heals {RUN.heal}; a guardian's fall heals {RUN.chapterHeal}; merchants and shrines can heal more at a price. A tie goes to you.</>],
    ['milestone', 'Glints are only for this run', <>They buy cards, relics, healing, upgrades and trims. They do not exist outside the adventure.</>],
    ['attack', 'Guardians have public rules', <>Each one arrives with its own rule in force and changes phase at half Core. You can read both before you fight.</>],
    ['template', 'Saving', <>The run is saved after every node. If you quit during a duel, it restarts from its first turn with the same opponent and shuffle. Defeat ends the run; the next starts fresh.</>],
    ['server', 'Nothing leaks out', <>Adventure cards, upgrades and relics never enter your collection decks, standard duels or online play. Shards and a few cards are rewarded once, through your normal profile.</>]];
  return <main className="lg-ad lg-ad-codex lg-ad-how2" data-testid="lg-ad-how"><div className="scene" style={bg('ad_key')} aria-hidden="true"/>
    <header className="hw-head"><button type="button" className="lg-btn quiet" onClick={onBack} data-testid="lg-ad-how-back" data-pad-default data-pad-cancel>← BACK</button><div><small>THE FRACTURED PATHS</small><h1>HOW A RUN WORKS</h1></div></header>
    <ol className="hw-grid">{pts.map(([ic, t, body], i) => <li key={t} style={{ '--i': i } as React.CSSProperties}><Medal n={ic} size="lg"/><i className="n">{i + 1}</i><b>{t}</b><p>{body}</p></li>)}</ol></main>;
}
function Credits({ onBack }: { onBack: () => void }) {
  return (
    <main className="lg-ad lg-ad-credits" data-testid="lg-ad-credits">
      <div className="scene" style={bg('ad_story_end')} aria-hidden="true" />
      <div className="roll">
        <h1>THE FRACTURED PATHS</h1>
        {[
          ['Design & code', 'KYNTRAZE'],
          ['Illustration', 'Painted with ImageGen: realms, guardians, heroes and emblems'],
          ['Guardians', BOSSES.map(b => b.name).join(' · ')],
          ['Realms', CHAPTERS.map(c => c.realm).join(' · ')],
          ['With thanks', 'Everyone who walks the Paths'],
        ].map(([h, t]) => (
          <section key={h}>
            <small>{h}</small>
            <p>{t}</p>
          </section>
        ))}
      </div>
      <button type="button" className="lg-btn primary" onClick={onBack} data-pad-default data-pad-cancel data-testid="lg-ad-credits-back">
        BACK
      </button>
    </main>
  );
}
function Summary({ run, notes, onNew, onHub, onCredits, onPractice }: { run: Run; notes: string[]; onNew: () => void; onHub: () => void; onCredits: () => void; onPractice: (() => void) | null }) {
  const won = run.result === 'victory', o = originOf(run.hero), s = run.stats;
  return (
    <main className={`lg-ad lg-ad-summary ${won ? 'won' : 'lost'}`} data-testid="lg-ad-summary" data-result={run.result}>
      <div className="scene" style={bg(won ? 'ad_story_end' : 'ad_story_defeat')} aria-hidden="true" />
      <section className="sheet">
        <small>{o.name}</small>
        <h1>{won ? 'THE SEAM IS CLOSED' : 'THE PATH ENDS'}</h1>
        <p className="line">
          {won ? 'You walked all five realms and broke the Sovereign.' : `Defeated${run.cause ? ` by ${run.cause}` : ''} in chapter ${run.chapter}.`}
        </p>
        <dl className="stats">
          <div>
            <dt>Duels won</dt>
            <dd>
              {s.wins}/{s.fights}
            </dd>
          </div>
          <div>
            <dt>Guardians</dt>
            <dd>{run.defeated.length}</dd>
          </div>
          <div>
            <dt>Elites</dt>
            <dd>{s.elites}</dd>
          </div>
          <div>
            <dt>Cards taken</dt>
            <dd>{s.cards}</dd>
          </div>
          <div>
            <dt>Upgrades</dt>
            <dd>{s.upgraded}</dd>
          </div>
          <div>
            <dt>Removed</dt>
            <dd>{s.removed}</dd>
          </div>
          <div>
            <dt>Glints earned</dt>
            <dd>{s.glints}</dd>
          </div>
          <div>
            <dt>Bargains</dt>
            <dd>{s.bargains}</dd>
          </div>
          <div>
            <dt>Rounds played</dt>
            <dd>{s.rounds}</dd>
          </div>
        </dl>
        <p className="line">
          Deck: {run.deck.length} cards · Relics: {run.relics.map(id => relicById(id)!.name).join(', ') || 'none'}
        </p>
        {run.defeated.length > 0 && <p className="line">Guardians beaten: {run.defeated.map(b => bossById(b).name).join(', ')}</p>}
        {notes.length > 0 && (
          <ul className="lg-rewards" data-testid="lg-ad-notes">
            {notes.map(n => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <div className="row">
          {won && (
            <button type="button" className="lg-btn" onClick={onCredits} data-testid="lg-ad-credits-open">
              CREDITS
            </button>
          )}
          {onPractice && (
            <button type="button" className="lg-btn" onClick={onPractice} data-testid="lg-ad-practice">
              PRACTICE THE LAST DUEL (UNRANKED)
            </button>
          )}
          <button type="button" className="lg-btn" onClick={onHub} data-testid="lg-ad-summary-hub">
            PATHS MENU
          </button>
          <button type="button" className="lg-btn primary" onClick={onNew} data-testid="lg-ad-again" data-pad-default>
            {won ? 'WALK A NEW PATH' : 'TRY A NEW PATH'}
          </button>
        </div>
      </section>
    </main>
  );
}

/* ------------------------------------------------------------------ the adventure */
export function Adventure({ save, onSave, onFight, onBack, makeSeed, notes, onNotes, everything, fromDuel }: AdventureProps) {
  const run = save.adventure.run;
  const [view, setView] = useState<View>(fromDuel && save.adventure.run ? 'run' : 'hub'), [modal, setModal] = useState<null | 'deck' | 'newrun' | 'abandon'>(null), setNotes = onNotes;
  const commit = (next: Run, extra?: (s: LegendsSave) => Settled) => {
    let s: LegendsSave = { ...save, adventure: { ...save.adventure, run: next } }; const out: string[] = [];
    if (extra) { const r = extra(s); s = r.save; out.push(...r.notes); }
    s = noteSeen(s, { relics: next.relics });
    if (run && !run.result && next.result) { const r = finishRun(s, next); s = r.save; out.push(...r.notes); }
    setNotes(out); onSave(s);
  };
  const enterFight = (r: Run, practice = false) => { const f = practice ? r.last : r.fight; if (f) onFight(f, r, practice); };
  const begin = (hero: HeroId, asc: number) => { const r = newRun(hero, makeSeed(), asc); setNotes([]); setView('run'); onSave({ ...save, adventure: { ...save.adventure, run: r } }); };
  const wantsNew = () => (run && !run.result ? setModal('newrun') : setView('hero'));
  const dialog = (title: string, text: string, ok: string, onOk: () => void, testId: string) => (
    <div className="lg-overlay" data-pad-root="">
      <section className="lg-modal" role="alertdialog" aria-label={title} data-testid={testId}>
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="lg-column">
          <button type="button" className="lg-btn danger" onClick={onOk} data-testid={`${testId}-ok`}>
            {ok}
          </button>
          <button type="button" className="lg-btn primary" onClick={() => setModal(null)} data-pad-default data-pad-cancel data-testid={`${testId}-no`}>
            KEEP PLAYING
          </button>
        </div>
      </section>
    </div>
  );

  if (view === 'codex') return <Codex save={save} everything={everything} onBack={() => setView('hub')}/>;
  if (view === 'badges') return <Badges save={save} onBack={() => setView('hub')}/>;
  if (view === 'how') return <How onBack={() => setView('hub')}/>;
  if (view === 'credits') return <Credits onBack={() => setView('run')}/>;
  if (view === 'hero') return <HeroPick save={save} everything={everything} onBegin={begin} onBack={() => setView('hub')}/>;
  if (view === 'hub' || !run) return <><Hub save={save} onNew={wantsNew} onContinue={() => setView('run')} setView={setView} onBack={onBack}/>
    {modal === 'newrun' && dialog('REPLACE YOUR RUN?', 'Starting a new run abandons the one in progress. It will count as a defeat in your record.', 'ABANDON AND START A NEW RUN', () => { if (run) commit(abandon(run)); setModal(null); setView('hero'); }, 'lg-ad-newrun')}</>;

  const readScenes = (ids: string[], then: (r: Run) => Run) => { let r = run; for (const id of ids) r = seeStory(r, id); commit(then(r), s => ({ save: noteSeen(s, { scenes: ids }), notes: [] })); };
  if (run.stage === 'story') { const ids = [...(run.chapter === 1 && !run.story.includes('prologue') ? ['prologue'] : []), `ch${run.chapter}`]; return <Story key={ids.join()} hero={run.hero} ids={ids} onDone={read => readScenes(read, startChapter)}/>; }
  const endScene = run.result === 'victory' ? 'end' : 'defeat';
  if (run.stage === 'over') {
    if (!run.story.includes(endScene)) return <Story key={endScene} hero={run.hero} ids={[endScene]} onDone={read => readScenes(read, r => r)}/>;
    return <Summary run={run} notes={notes} onNew={() => setView('hero')} onHub={() => setView('hub')} onCredits={() => setView('credits')} onPractice={run.result === 'defeat' && run.last ? () => enterFight(run, true) : null}/>;
  }
  const stageView = run.stage === 'reward' ? <RewardView run={run} notes={notes} commit={r => commit(r)}/>
    : run.stage === 'merchant' ? <MerchantView run={run} commit={commit}/> : run.stage === 'shrine' ? <ShrineView run={run} commit={commit}/> : run.stage === 'rest' ? <RestView run={run} commit={commit}/> : null;
  return <>{stageView ?? <MapView run={run} commit={commit} enterFight={enterFight} openDeck={() => setModal('deck')} leave={() => setView('hub')}/>}
    {stageView && <button type="button" className="lg-btn lg-ad-deck-fab" onClick={() => setModal('deck')} data-testid="lg-ad-deck-open">DECK {run.deck.length} · CORE {run.core} · ◆ {run.glints}</button>}
    {modal === 'deck' && <DeckView run={run} onClose={() => setModal(null)}/>}
    {run.stage === 'map' && <button type="button" className="lg-btn danger lg-ad-abandon" onClick={() => setModal('abandon')} data-testid="lg-ad-abandon">ABANDON RUN</button>}
    {modal === 'abandon' && dialog('ABANDON THIS RUN?', 'The run ends as a defeat. Your collection and profile are kept.', 'ABANDON THE RUN', () => { setModal(null); commit(abandon(run)); }, 'lg-ad-abandon-dialog')}</>;
}
