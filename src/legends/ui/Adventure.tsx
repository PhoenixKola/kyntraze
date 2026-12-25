/** B50 The Fractured Paths: the adventure's own screens: hub, hero choice, story, route map, rewards, merchant, shrine, rest, deck, codex, badges and the summary. Every choice is a call into the pure run layer (`adventure/run.ts`) and every result is saved at once. */
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Num } from '../../ui/Num';
import { Ask } from '../../ui/Frame';
import { useStaged } from '../../ui/Stages';
import { TIER_INFO } from '../ai/brain';
import { ART } from '../content/artList';
import { CARD } from '../content/cards';
import {
  BARGAINS,
  BOSSES,
  CHAPTERS,
  NODE_HINT,
  NODE_NAME,
  ORIGINS,
  RELICS,
  RELIC_MAX,
  RUN,
  bossById,
  encounterById,
  originOf,
  relicById,
  type Encounter,
} from '../adventure/data';
import { finishRun, noteSeen, type Settled } from '../adventure/rewards';
import {
  abandon,
  available,
  bargain,
  bargainProblem,
  buyCard,
  buyHeal,
  buyRelic,
  buyRemove,
  buyUpgrade,
  claimReward,
  copiesOf,
  deckIssue,
  enter,
  hasRelic,
  leaveNode,
  mapOf,
  needsCard,
  newRun,
  priceOf,
  removable,
  removePrice,
  rest,
  restHeal,
  seeStory,
  startChapter,
  upgradable,
  type Fight,
  type Run,
  type RunNode,
} from '../adventure/run';
import { BADGES } from '../adventure/store';
import { BOSS_DOWN, scenes } from '../adventure/story';
import type { HeroId } from '../core/types';
import type { LegendsSave } from '../save/save';
import { CardFace } from './Card';
import { Dialog, Ic, Page, Painting, Seg, Tabs, artUrl, lgArt } from './Kit';
import { Viewer } from './Viewer';

const bg = (key: string) => (ART.has(key) ? { backgroundImage: `url(${artUrl(key)})` } : undefined);
const cap1 = (s: string) => s[0].toUpperCase() + s.slice(1);
type View = 'hub' | 'hero' | 'run' | 'codex' | 'badges' | 'how' | 'credits';
type Commit = (r: Run, extra?: (s: LegendsSave) => Settled) => void;
type Turn = { ok: true; run: Run } | { ok: false; why: string };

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

const ND: Record<string, string> = {
  duel: 'nd_duel',
  elite: 'nd_elite',
  boss: 'nd_boss',
  shrine: 'nd_shrine',
  merchant: 'nd_shop',
  rest: 'nd_rest',
  reward: 'nd_cache',
};
const Emblem = ({ kind }: { kind: string }) => <img className="emblem" src={lgArt(ND[kind])} alt="" draggable={false} />;
const Glints = ({ n }: { n: number }) => (
  <span className="glints">
    <Ic n="rs_glint" />
    <b>{n}</b>
  </span>
);
const Seal = ({ id, children }: { id: string; children?: ReactNode }) => {
  const r = relicById(id)!;
  return (
    <span className="lm-relic" title={`${r.name}: ${r.text}`} tabIndex={0} data-testid={`lg-ad-relic-${id}`}>
      <i aria-hidden="true">{r.glyph}</i>
      {children}
    </span>
  );
};

/** What you carry through the run, the same bar on every screen of it. */
function Status({ run, openDeck }: { run: Run; openDeck: () => void }) {
  return (
    <div className="lm-carry">
      <span
        className={`core ${run.core <= 8 ? 'low' : ''}`}
        role="img"
        aria-label={`Core ${run.core} of ${RUN.core}`}
        style={{ '--p': run.core / RUN.core } as CSSProperties}
      >
        <Ic n="rs_core" />
        <b>
          <Num value={run.core} />
        </b>
        <u />
      </span>
      <span className="glints" title="Glints are this run’s own currency" data-testid="lg-ad-glints">
        <Ic n="rs_glint" />
        <b>
          <Num value={run.glints} />
        </b>
      </span>
      <span className="relics" aria-label="Relics">
        {run.relics.map(id => (
          <Seal key={id} id={id} />
        ))}
        {Array.from({ length: RELIC_MAX - run.relics.length }, (_, i) => (
          <span key={i} className="lm-relic none" aria-hidden="true" />
        ))}
      </span>
      <button type="button" className="kz-b" onClick={openDeck} data-testid="lg-ad-deck-open">
        Deck <b>{run.deck.length}</b>
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ story */
function Story({ hero, ids, onDone }: { hero: HeroId; ids: string[]; onDone: (read: string[]) => void }) {
  const all = useMemo(
    () =>
      scenes(hero)
        .filter(s => ids.includes(s.id))
        .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)),
    [hero, ids],
  );
  const flat = useMemo(() => all.flatMap(s => s.lines.map((l, i) => ({ scene: s, line: l, first: i === 0 }))), [all]);
  const [at, setAt] = useState(0),
    cur = flat[at];
  const done = () => onDone(all.map(s => s.id));
  const next = () => (at + 1 >= flat.length ? done() : setAt(at + 1));
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        next();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        done();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
  if (!cur) return null;
  const voice = cur.line.who.toLowerCase() === hero;
  return (
    <main className={`lm lm-story ${voice ? 'spoken' : ''}`} data-testid="lg-story" data-scene={cur.scene.id} onClick={next}>
      <div key={cur.scene.id} className="lm-bg" style={bg(cur.scene.art)} aria-hidden="true" />
      {cur.first && <h1 key={`t${cur.scene.id}`}>{cur.scene.title}</h1>}
      <section aria-live="polite" key={at}>
        {voice && <img src={artUrl(`table/pt_${hero}`)} alt="" draggable={false} />}
        <div>
          {cur.line.who !== 'NARRATOR' && <b>{cap1(cur.line.who.toLowerCase())}</b>}
          <p>{cur.line.text}</p>
        </div>
      </section>
      <footer>
        <span aria-label={`Line ${at + 1} of ${flat.length}`}>
          {flat.map((_, i) => (
            <i key={i} className={i <= at ? 'on' : ''} />
          ))}
        </span>
        <button
          type="button"
          className="kz-b"
          onClick={e => {
            e.stopPropagation();
            done();
          }}
          data-testid="lg-story-skip"
        >
          Skip
        </button>
        <button
          type="button"
          className="kz-b primary"
          onClick={e => {
            e.stopPropagation();
            next();
          }}
          data-testid="lg-story-next"
          data-pad-default
        >
          {at + 1 >= flat.length ? 'Go on' : 'Next'}
        </button>
      </footer>
    </main>
  );
}

/* ------------------------------------------------------------------ deck */
function DeckView({ run, onClose }: { run: Run; onClose: () => void }) {
  const [look, setLook] = useState<string | null>(null),
    issue = deckIssue(run.deck, run.hero);
  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const id of run.deck) m.set(id, (m.get(id) ?? 0) + 1);
    return [...m].sort(([a], [b]) => CARD[a].cost - CARD[b].cost || CARD[a].name.localeCompare(CARD[b].name));
  }, [run.deck]);
  return (
    <>
      <Dialog
        title="Your deck"
        sub={`${run.deck.length} cards. Keep between 25 and 40, three copies at most, champions and creatures once.${issue ? ` ${issue}` : ''}`}
        size="xl"
        onClose={onClose}
        testId="lg-ad-deck"
        closeTestId="lg-ad-deck-close"
      >
        <div className="lm-spread">
          {groups.map(([id, n]) => (
            <button key={id} type="button" onClick={() => setLook(id)} aria-label={`${CARD[id].name}, ${n} in the deck`}>
              <CardFace card={id} />
              {n > 1 && <b>×{n}</b>}
            </button>
          ))}
        </div>
      </Dialog>
      {look && <Viewer id={look} list={groups.map(g => g[0])} onId={setLook} onClose={() => setLook(null)} closeTestId="lg-ad-look-x" />}
    </>
  );
}
function Pick({
  title,
  cards,
  note,
  onPick,
  onCancel,
}: {
  title: string;
  cards: string[];
  note: string;
  onPick: (id: string) => void;
  onCancel: () => void;
}) {
  return (
    <Dialog title={title} sub={note} size="xl" onClose={onCancel} testId="lg-ad-cardpick" closeTestId="lg-ad-pick-cancel">
      <div className="lm-spread">
        {cards.map(id => (
          <button key={id} type="button" onClick={() => onPick(id)} data-testid={`lg-ad-pick-${id}`}>
            <CardFace card={id} />
            {CARD[`${id}+`] && !id.endsWith('+') && <em>{CARD[`${id}+`].text.split('(')[1]?.replace(/[().]/g, '') ?? 'upgraded'}</em>}
          </button>
        ))}
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ the route map */
function EncounterCard({ e, run }: { e: Encounter; run: Run }) {
  const boss = e.boss ? bossById(e.boss) : null,
    passive = e.passive ? CARD[e.passive] : null,
    first = e.phases[0],
    arrive = e.arrive ? CARD[e.arrive.unit.card] : null,
    foeCore = e.core + run.ascension * 2;
  return (
    <div className="enc" data-testid="lg-ad-enc" data-enc={e.id}>
      <h2>{e.name}</h2>
      <p>{boss ? boss.title : e.blurb}</p>
      <dl>
        <div>
          <dt>Their Core</dt>
          <dd>{foeCore}</dd>
        </div>
        <div>
          <dt>Your Core</dt>
          <dd>{run.core}</dd>
        </div>
        <div>
          <dt>Skill</dt>
          <dd>{TIER_INFO[run.ascension >= 2 && e.kind !== 'duel' ? 'ascendant' : e.tier].name}</dd>
        </div>
        <div>
          <dt>Pays</dt>
          <dd>
            <Glints n={e.glints} />
          </dd>
        </div>
      </dl>
      {boss && (
        <div className="intent" data-testid="lg-ad-intent">
          <p>{boss.reveal}</p>
          <p>
            <b>Rule.</b> {boss.rule}
          </p>
          {passive && (
            <p>
              <b>{passive.name}.</b> {passive.text}
            </p>
          )}
          {first && (
            <p>
              <b>At half Core, {first.name}.</b> {first.text}
            </p>
          )}
        </div>
      )}
      {!boss && passive && (
        <div className="intent">
          <p>
            <b>{passive.name}.</b> {passive.text}
          </p>
        </div>
      )}
      {arrive && (
        <p className="intent">
          <b>{arrive.name}</b> joins them in round 3.
        </p>
      )}
    </div>
  );
}
function MapView({
  run,
  commit,
  enterFight,
  status,
  leave,
  abandon: quit,
}: {
  run: Run;
  commit: Commit;
  enterFight: (run: Run, practice?: boolean) => void;
  status: ReactNode;
  leave: () => void;
  abandon: (() => void) | null;
}) {
  const map = useMemo(() => mapOf(run).map(n => ({ ...n, y: 50 + (n.y - 50) * 1.55 })), [run.seed, run.chapter]),
    ch = CHAPTERS[run.chapter - 1];
  const open = new Set(available(run)),
    [sel, setSel] = useState<string | null>(null);
  const pick = map.find(n => n.id === (run.stage === 'fight' ? run.node : sel)) ?? null;
  const edges = map.flatMap(n => n.next.map(t => ({ a: n, b: map.find(m => m.id === t)! })));
  const stateOf = (n: RunNode) => (run.cleared.includes(n.id) ? 'cleared' : n.id === run.node ? 'now' : open.has(n.id) ? 'open' : 'locked');
  const stateText = (n: RunNode) => ({ cleared: 'cleared', now: 'current', open: 'available', locked: 'not reachable yet' })[stateOf(n)];
  const enc = pick?.enc ? encounterById(pick.enc) : null,
    guardian = bossById(ch.boss),
    art = enc?.boss ? bossById(enc.boss).art : pick ? null : guardian.art;
  const go = (n: RunNode) => {
    if (!open.has(n.id)) return;
    const e = n.enc ? encounterById(n.enc) : null,
      next = enter(run, n.id);
    commit(next, s => ({ save: noteSeen(s, { bosses: e?.boss ? [e.boss] : [], encounters: e ? [e.id] : [] }), notes: [] }));
    if (next.stage === 'fight') enterFight(next);
  };
  return (
    <Page
      testId="lg-ad-map"
      title={ch.name}
      sub={ch.blurb}
      onBack={leave}
      backTestId="lg-ad-leave"
      backLabel="Paths"
      art={ch.map}
      className={`lm-map ${run.hero}`}
      attrs={{ 'data-chapter': run.chapter, 'data-stage': run.stage }}
      right={
        <ol className="lm-realms" aria-label={`Chapter ${run.chapter} of ${RUN.chapters}`}>
          {CHAPTERS.map(c => (
            <li key={c.n} className={c.n < run.chapter ? 'done' : c.n === run.chapter ? 'on' : ''} title={c.name}>
              {c.n}
            </li>
          ))}
        </ol>
      }
      foot={
        <>
          {status}
          {quit && (
            <button type="button" className="lm-word" onClick={quit} data-testid="lg-ad-abandon">
              Abandon this run
            </button>
          )}
        </>
      }
    >
      <div className="trail">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {edges.map(({ a, b }) => {
            const m = (a.x + b.x) / 2;
            return (
              <path
                key={`${a.id}-${b.id}`}
                d={`M ${a.x} ${a.y} C ${m} ${a.y}, ${m} ${b.y}, ${b.x} ${b.y}`}
                className={`${(run.cleared.includes(a.id) || run.at === a.id) && (run.cleared.includes(b.id) || b.id === run.node) ? 'walked' : ''} ${open.has(b.id) && (run.at === a.id || (run.at === null && a.layer === 0)) ? 'next' : ''}`}
              />
            );
          })}
        </svg>
        {map.map(n => (
          <button
            key={n.id}
            type="button"
            className={`node ${n.kind} ${stateOf(n)} ${pick?.id === n.id ? 'sel' : ''}`}
            style={{ left: `${n.x}%`, top: `${n.y}%` }}
            onClick={() => setSel(n.id)}
            onDoubleClick={() => go(n)}
            aria-label={`${NODE_NAME[n.kind]}${n.enc ? `: ${encounterById(n.enc).name}` : ''}, ${stateText(n)}`}
            data-testid={`lg-ad-node-${n.id}`}
            data-kind={n.kind}
            data-state={stateOf(n)}
            {...(open.has(n.id) && !sel ? { 'data-pad-default': true } : {})}
          >
            <Emblem kind={n.kind} />
            {(n.id === run.at || n.id === run.node) && <img className="me" src={artUrl(`table/pt_${run.hero}`)} alt="" draggable={false} />}
            <span>{NODE_NAME[n.kind]}</span>
          </button>
        ))}
      </div>
      <aside className="ahead" key={pick?.id ?? 'none'} data-testid="lg-ad-preview">
        {art && ART.has(art) && <div className="splash" style={bg(art)} aria-hidden="true" />}
        <div className="read">
          {pick ? (
            <>
              <p className="kind">
                <Emblem kind={pick.kind} />
                {NODE_NAME[pick.kind]}
                {stateOf(pick) === 'cleared' ? ', behind you' : ''}
              </p>
              {enc ? (
                <EncounterCard e={enc} run={run} />
              ) : (
                <>
                  <h2>
                    {
                      { shrine: 'A bargain', merchant: 'The merchant', rest: 'A quiet fire', reward: 'An unguarded cache' }[
                        pick.kind as string
                      ]
                    }
                  </h2>
                  <p>{NODE_HINT[pick.kind]}</p>
                </>
              )}
              {run.stage === 'fight' && pick.id === run.node && (
                <p className="again" data-testid="lg-ad-resume-note">
                  You were in this duel. It starts again from its first turn, with the same opponent and shuffle; nothing from the
                  unfinished duel was kept.
                </p>
              )}
              {!open.has(pick.id) && run.stage === 'map' && stateOf(pick) !== 'cleared' && (
                <p className="again">You cannot reach it from where you stand.</p>
              )}
            </>
          ) : (
            <>
              <p className="kind">
                <Emblem kind="boss" />
                The guardian of this realm
              </p>
              <h2>{guardian.name}</h2>
              <p>
                Every route ends here. Choose a glowing stop to begin.
                {ch.optional ? ` A legend, ${bossById(ch.optional).name}, guards a branch you may avoid.` : ''}
              </p>
            </>
          )}
        </div>
        {pick && open.has(pick.id) && (
          <button type="button" className="kz-b primary" onClick={() => go(pick)} data-testid="lg-ad-go" data-pad-default>
            {enc ? 'Enter the duel' : 'Go there'}
          </button>
        )}
        {run.stage === 'fight' && pick?.id === run.node && (
          <button type="button" className="kz-b primary" onClick={() => enterFight(run)} data-testid="lg-ad-resume" data-pad-default>
            Resume the duel
          </button>
        )}
      </aside>
    </Page>
  );
}

/* ------------------------------------------------------------------ the stops: spoils, merchant, shrine, fire */
function Stop({
  title,
  line,
  art,
  children,
  acts,
  status,
  testId,
  className = '',
}: {
  title: string;
  line: ReactNode;
  art: CSSProperties | undefined;
  children: ReactNode;
  acts: ReactNode;
  status: ReactNode;
  testId: string;
  className?: string;
}) {
  return (
    <main className={`lm lm-stop ${className}`} data-testid={testId}>
      <div className="lm-bg" style={art} aria-hidden="true" />
      <header>
        <h1>{title}</h1>
        <p>{line}</p>
      </header>
      <div className="goods">{children}</div>
      <footer className="lm-foot">
        {status}
        <div className="acts">{acts}</div>
      </footer>
    </main>
  );
}
const Say = ({ children }: { children: string }) =>
  children ? (
    <p className="oops" role="alert" data-testid="lg-ad-say">
      {children}
    </p>
  ) : null;
function RewardView({ run, notes, commit, status }: { run: Run; notes: string[]; commit: Commit; status: ReactNode }) {
  const o = run.offer!,
    [card, setCard] = useState<string | null>(null),
    [relic, setRelic] = useState<string | null>(null),
    staged = useStaged(1000);
  if (o.t !== 'cards') return null;
  const boss = run.fight === null && run.node ? mapOf(run).find(n => n.id === run.node) : null,
    enc = boss?.enc ? encounterById(boss.enc) : null,
    heal = o.from === 'duel' ? RUN.afterglow : o.from === 'elite' ? RUN.afterglowElite : 0;
  return (
    <Stop
      title={enc?.boss ? 'The guardian falls' : 'Spoils'}
      testId="lg-ad-reward"
      className="reward"
      art={bg(enc?.boss ? bossById(enc.boss).art : CHAPTERS[run.chapter - 1].scene)}
      status={status}
      line={
        <>
          {enc?.boss && <>{BOSS_DOWN[enc.boss]} </>}You gain <Glints n={o.glints} />
          {heal ? ` and ${heal} Core` : ''}.{' '}
          {o.cards.length ? 'Take one card, or leave them for 8 more Glints.' : 'Your deck is full, so there is no card to add.'}
        </>
      }
      acts={
        <button
          type="button"
          className="kz-b primary"
          onClick={() => commit(claimReward(run, { card: card ?? undefined, relic: relic ?? undefined }))}
          data-testid="lg-ad-take"
          data-pad-default
        >
          {card ? 'Take the card' : o.cards.length ? 'Leave the cards' : 'Go on'}
          {relic ? ' and the relic' : ''}
        </button>
      }
    >
      {notes.length > 0 && (
        <ul className="won" data-testid="lg-ad-notes">
          {notes.map(n => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {o.cards.length > 0 && (
        <div className="lm-offer" role="radiogroup" aria-label="Card reward" {...staged}>
          {o.cards.map((id, i) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={card === id}
              className={`${card === id ? 'on' : ''} ${card && card !== id ? 'off' : ''}`}
              style={{ '--i': i } as CSSProperties}
              onClick={() => setCard(card === id ? null : id)}
              data-testid={`lg-ad-offer-${id}`}
            >
              <CardFace card={id} />
              <small>{copiesOf(run.deck, id)} in your deck</small>
            </button>
          ))}
        </div>
      )}
      {o.relics.length > 0 && (
        <div className="lm-relics" role="radiogroup" aria-label="Relic reward">
          <p>
            And a relic. You carry {run.relics.length} of {RELIC_MAX}.
          </p>
          {o.relics.map(id => {
            const r = relicById(id)!;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={relic === id}
                className={relic === id ? 'on' : ''}
                onClick={() => setRelic(relic === id ? null : id)}
                data-testid={`lg-ad-relicoffer-${id}`}
              >
                <span className="lm-relic" aria-hidden="true">
                  <i>{r.glyph}</i>
                </span>
                <b>{r.name}</b>
                <small>{r.text}</small>
              </button>
            );
          })}
        </div>
      )}
    </Stop>
  );
}
function MerchantView({ run, commit, status }: { run: Run; commit: Commit; status: ReactNode }) {
  const o = run.offer!,
    [say, setSay] = useState(''),
    [mode, setMode] = useState<null | 'remove' | 'upgrade'>(null);
  if (o.t !== 'merchant') return null;
  const act = (r: Turn) => {
      if (r.ok) {
        setSay('');
        commit(r.run);
      } else setSay(r.why);
    },
    relic = o.relic && relicById(o.relic.id)!,
    trims = removable(run).length,
    tempers = upgradable(run.deck).length;
  const price = (n: number) => (
    <span className={`price ${run.glints < n ? 'short' : ''}`}>
      <Ic n="rs_glint" />
      {n}
    </span>
  );
  return (
    <Stop
      title="The merchant"
      testId="lg-ad-merchant"
      className="shop"
      art={{ backgroundImage: `url(${lgArt('tile_workshop')})` }}
      status={status}
      line={
        hasRelic(run, 'seal_ledger') ? 'The Seal Ledger takes 20% off everything.' : 'Glints are worth nothing beyond this run. Spend them.'
      }
      acts={
        <>
          <Say>{say}</Say>
          <button
            type="button"
            className="kz-b primary"
            onClick={() => commit(leaveNode(run))}
            data-testid="lg-ad-m-leave"
            data-pad-default
          >
            Leave the stall
          </button>
        </>
      }
    >
      <div className="lm-offer">
        {o.cards.map((c, i) => (
          <button
            key={c.id}
            type="button"
            className={c.sold ? 'sold' : ''}
            disabled={c.sold}
            style={{ '--i': i } as CSSProperties}
            onClick={() => act(buyCard(run, i))}
            data-testid={`lg-ad-buy-${c.id}`}
            aria-label={`Buy ${CARD[c.id].name} for ${c.price} Glints`}
          >
            <CardFace card={c.id} />
            {c.sold ? <small>Sold</small> : price(c.price)}
          </button>
        ))}
      </div>
      <div className="lm-services">
        {o.relic && relic && (
          <button type="button" disabled={o.relic.sold} onClick={() => act(buyRelic(run))} data-testid="lg-ad-buy-relic">
            <span className="lm-relic" aria-hidden="true">
              <i>{relic.glyph}</i>
            </span>
            <b>{relic.name}</b>
            <small>{relic.text}</small>
            {o.relic.sold ? <span className="price">Sold</span> : price(o.relic.price)}
          </button>
        )}
        <button type="button" disabled={o.healed} onClick={() => act(buyHeal(run))} data-testid="lg-ad-buy-heal">
          <Ic n="rs_core" />
          <b>Heal {RUN.heal} Core</b>
          <small>
            You stand at {run.core} of {RUN.core}
          </small>
          {o.healed ? <span className="price">Healed</span> : price(priceOf(run, RUN.healPrice))}
        </button>
        <button type="button" onClick={() => setMode('remove')} disabled={!trims} data-testid="lg-ad-remove-open">
          <Ic n="ac_cancel" />
          <b>Remove a card</b>
          <small>{trims ? 'A smaller deck finds its best cards sooner' : 'Your deck is at its minimum'}</small>
          {price(removePrice(run))}
        </button>
        <button type="button" onClick={() => setMode('upgrade')} disabled={!tempers} data-testid="lg-ad-upgrade-open">
          <Ic n="ac_confirm" />
          <b>Temper a card</b>
          <small>A stronger copy, for this run only</small>
          {price(priceOf(run, RUN.upgradePrice))}
        </button>
      </div>
      {mode && (
        <Pick
          title={
            mode === 'remove'
              ? `Remove a card for ${removePrice(run)} Glints`
              : `Temper a card for ${priceOf(run, RUN.upgradePrice)} Glints`
          }
          note={
            mode === 'remove'
              ? 'It leaves your deck for the rest of this run.'
              : 'The card becomes its upgraded copy for the rest of this run.'
          }
          cards={mode === 'remove' ? removable(run) : upgradable(run.deck)}
          onCancel={() => setMode(null)}
          onPick={id => {
            act(mode === 'remove' ? buyRemove(run, id) : buyUpgrade(run, id));
            setMode(null);
          }}
        />
      )}
    </Stop>
  );
}
function ShrineView({ run, commit, status }: { run: Run; commit: Commit; status: ReactNode }) {
  const o = run.offer!,
    [say, setSay] = useState(''),
    [pickFor, setPickFor] = useState<string | null>(null);
  if (o.t !== 'shrine') return null;
  const take = (id: string, card?: string) => {
    const r = bargain(run, id, card);
    if (r.ok) {
      setSay('');
      commit(r.run);
    } else setSay(r.why);
  };
  return (
    <Stop
      title="The shrine"
      testId="lg-ad-shrine"
      className="shrine"
      art={bg('ad_story_defeat')}
      status={status}
      line="Something listens here. Take one bargain, or none."
      acts={
        <>
          <Say>{say}</Say>
          <button
            type="button"
            className="kz-b primary"
            onClick={() => commit(leaveNode(run))}
            data-testid="lg-ad-s-leave"
            data-pad-default
          >
            Walk away
          </button>
        </>
      }
    >
      <div className="lm-bargains">
        {o.options.map((id, i) => {
          const b = BARGAINS.find(x => x.id === id)!,
            why = bargainProblem(run, id);
          return (
            <button
              key={id}
              type="button"
              disabled={!!why}
              style={{ '--i': i } as CSSProperties}
              onClick={() => (needsCard(id) ? setPickFor(id) : take(id))}
              data-testid={`lg-ad-bargain-${id}`}
            >
              <h2>{b.name}</h2>
              <p>{b.text}</p>
              <span className="give">{b.cost}</span>
              <span className="get">{b.gain}</span>
              {why && <small>{why}</small>}
            </button>
          );
        })}
      </div>
      {pickFor && (
        <Pick
          title={needsCard(pickFor) === 'remove' ? 'Remove a card' : 'Temper a card'}
          note="This is permanent for the rest of the run."
          cards={needsCard(pickFor) === 'remove' ? removable(run) : upgradable(run.deck)}
          onCancel={() => setPickFor(null)}
          onPick={id => {
            setPickFor(null);
            take(pickFor, id);
          }}
        />
      )}
    </Stop>
  );
}
function RestView({ run, commit, status }: { run: Run; commit: Commit; status: ReactNode }) {
  const [up, setUp] = useState(false),
    [say, setSay] = useState(''),
    heal = Math.min(restHeal(run), RUN.core - run.core),
    act = (r: Turn) => (r.ok ? commit(r.run) : setSay(r.why));
  return (
    <Stop
      title="A quiet fire"
      testId="lg-ad-rest"
      className="fire"
      art={bg('ad_story_end')}
      status={status}
      line="There is time for one thing before the road goes on."
      acts={<Say>{say}</Say>}
    >
      <div className="lm-bargains two">
        <button
          type="button"
          onClick={() => act(rest(run, 'heal'))}
          disabled={run.core >= RUN.core}
          data-testid="lg-ad-rest-heal"
          data-pad-default
        >
          <h2>Rest</h2>
          <p>Sleep until the fire burns low.</p>
          <span className="get">{heal > 0 ? `Heal ${heal} Core` : 'Your Core is whole'}</span>
        </button>
        <button type="button" onClick={() => setUp(true)} disabled={!upgradable(run.deck).length} data-testid="lg-ad-rest-upgrade">
          <h2>Temper</h2>
          <p>Hold one card over the flames.</p>
          <span className="get">Upgrade a card for this run</span>
        </button>
      </div>
      {up && (
        <Pick
          title="Temper a card"
          note="It becomes its upgraded copy for the rest of this run."
          cards={upgradable(run.deck)}
          onCancel={() => setUp(false)}
          onPick={id => {
            setUp(false);
            act(rest(run, 'upgrade', id));
          }}
        />
      )}
    </Stop>
  );
}

/* ------------------------------------------------------------------ hub, hero choice, codex, badges, summary */
function Hub({
  save,
  onNew,
  onContinue,
  setView,
  onBack,
}: {
  save: LegendsSave;
  onNew: () => void;
  onContinue: () => void;
  setView: (v: View) => void;
  onBack: () => void;
}) {
  const run = save.adventure.run,
    p = save.adventure.profile,
    live = !!run && !run.result,
    ch = live ? CHAPTERS[run.chapter - 1] : null;
  return (
    <Page
      testId="lg-ad-hub"
      title="The Fractured Paths"
      sub="Walk five realms with one hero and a deck that grows on the way."
      onBack={onBack}
      backTestId="lg-ad-back"
      art="ad_key"
      className="lm-hub"
    >
      <nav aria-label="The Fractured Paths">
        {live && (
          <button
            type="button"
            className={`lm-door live ${run.hero}`}
            onClick={onContinue}
            data-testid="lg-ad-continue"
            data-pad-default
            data-pad-start
          >
            <span className="art" style={bg(ch!.scene)} aria-hidden="true" />
            <Painting hero={run.hero} />
            <span className="say">
              <b>Continue</b>
              <small>
                {cap1(run.hero)} in {ch!.name}, chapter {run.chapter} of {RUN.chapters}
                {run.stage === 'fight' ? '. The duel starts again' : ''}
              </small>
              <span className="facts">
                <span>
                  <Ic n="rs_core" />
                  {run.core}/{RUN.core}
                </span>
                <span>
                  <Ic n="rs_glint" />
                  {run.glints}
                </span>
                <span>{run.deck.length} cards</span>
              </span>
            </span>
          </button>
        )}
        <button
          type="button"
          className={`lm-door begin ${live ? 'small' : ''}`}
          onClick={onNew}
          data-testid="lg-ad-new"
          {...(live ? {} : { 'data-pad-default': true, 'data-pad-start': true })}
        >
          <span className="art" style={bg('ad_story_prologue')} aria-hidden="true" />
          <span className="say">
            <b>{live ? 'Start a new run' : 'Begin a run'}</b>
            <small>{live ? 'It replaces the one in progress; you will be asked' : 'Choose a hero. The route is new every time'}</small>
          </span>
        </button>
        <div className="lm-shelf">
          <button type="button" onClick={() => setView('codex')} data-testid="lg-ad-codex-open">
            <Emblem kind="boss" />
            <b>Codex</b>
            <small>
              {p.seen.bosses.length} of {BOSSES.length} guardians met
            </small>
          </button>
          <button type="button" onClick={() => setView('badges')} data-testid="lg-ad-badges-open">
            <Emblem kind="reward" />
            <b>Badges</b>
            <small>
              {p.badges.length} of {BADGES.length} · {p.victories} won, {p.defeats} lost
            </small>
          </button>
          <button type="button" onClick={() => setView('how')} data-testid="lg-ad-how-open">
            <Emblem kind="rest" />
            <b>How it works</b>
            <small>The rules of a run</small>
          </button>
        </div>
      </nav>
    </Page>
  );
}
function HeroPick({
  save,
  everything,
  onBegin,
  onBack,
}: {
  everything: boolean;
  save: LegendsSave;
  onBegin: (h: HeroId, asc: number) => void;
  onBack: () => void;
}) {
  const p = save.adventure.profile,
    top = everything ? RUN.maxAscension : p.unlocked,
    [hero, setHero] = useState<HeroId>('kai'),
    [asc, setAsc] = useState(0),
    o = originOf(hero),
    r = relicById(o.relic)!;
  return (
    <Page
      testId="lg-ad-hero"
      title="Who walks the paths?"
      onBack={onBack}
      backTestId="lg-ad-hero-back"
      art={o.art}
      className={`lm-origins ${hero}`}
      foot={
        <>
          {top === 0 ? (
            <p data-testid="lg-ad-asc">Standard difficulty. Harder paths open as you win.</p>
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
          <button type="button" className="kz-b primary" onClick={() => onBegin(hero, asc)} data-testid="lg-ad-begin" data-pad-start>
            Walk the path as {cap1(hero)}
          </button>
        </>
      }
    >
      <div className="banners" role="radiogroup" aria-label="Hero">
        {ORIGINS.map((x, i) => (
          <button
            key={x.hero}
            type="button"
            role="radio"
            aria-checked={hero === x.hero}
            className={`${x.hero} ${hero === x.hero ? 'on' : ''}`}
            style={{ '--i': i } as CSSProperties}
            onClick={() => setHero(x.hero)}
            onDoubleClick={() => onBegin(x.hero, asc)}
            data-testid={`lg-ad-origin-${x.hero}`}
            {...(hero === x.hero ? { 'data-pad-default': true } : {})}
          >
            <span className="art" style={bg(x.art)} aria-hidden="true" />
            <span className="say">
              <b>{cap1(x.hero)}</b>
              <small>
                {x.realm}
                {p.heroWins[x.hero] ? ` · ${p.heroWins[x.hero]} won` : ''}
              </small>
            </span>
          </button>
        ))}
      </div>
      <section className="tale" key={hero}>
        <h2>{o.name}</h2>
        <p>{o.line}</p>
        <p className="start">
          <span className="lm-relic" aria-hidden="true">
            <i>{r.glyph}</i>
          </span>
          <span>
            <b>{r.name}</b> {r.text}
          </span>
        </p>
      </section>
    </Page>
  );
}
function Codex({ save, everything, onBack }: { everything: boolean; save: LegendsSave; onBack: () => void }) {
  const p = everything
      ? {
          ...save.adventure.profile,
          seen: { ...save.adventure.profile.seen, bosses: BOSSES.map(b => b.id), relics: RELICS.map(r => r.id) },
        }
      : save.adventure.profile,
    [tab, setTab] = useState<'bosses' | 'relics'>('bosses');
  const [at, setAt] = useState(BOSSES.find(b => p.seen.bosses.includes(b.id))?.id ?? BOSSES[0].id),
    b = bossById(at),
    met = p.seen.bosses.includes(at),
    ch = CHAPTERS[b.chapter - 1];
  return (
    <Page
      testId="lg-ad-codex"
      title="Codex"
      onBack={onBack}
      backTestId="lg-ad-codex-back"
      art={tab === 'relics' ? 'ad_story_prologue' : met ? b.art : ch.scene}
      className={`lm-codex ${tab} ${met ? '' : 'unmet'}`}
      mid={
        <Tabs
          value={tab}
          onChange={setTab}
          label="Codex"
          testPrefix="lg-ad-tab"
          tabs={[
            { id: 'bosses', label: 'Guardians', count: `${p.seen.bosses.length}/${BOSSES.length}` },
            { id: 'relics', label: 'Relics', count: `${p.seen.relics.length}/${RELICS.length}` },
          ]}
        />
      }
    >
      {tab === 'bosses' ? (
        <>
          <section className="tale" key={at}>
            <h2>{met ? b.name : 'Not met yet'}</h2>
            {met ? (
              <>
                <p className="kind">
                  {b.title}, {ch.realm}
                  {b.optional ? '. You may avoid it' : ''}
                </p>
                <p>{b.reveal}</p>
                <p>
                  <b>Rule.</b> {b.rule}
                </p>
                <p className="kills">
                  {p.bossKills[b.id] ? `Beaten ${p.bossKills[b.id]} time${p.bossKills[b.id] > 1 ? 's' : ''}` : 'Never beaten'}
                </p>
              </>
            ) : (
              <p>Something waits in {ch.name}. Walk there to put a name to it.</p>
            )}
          </section>
          <div className="row" role="radiogroup" aria-label="Guardians">
            {BOSSES.map(x => {
              const seen = p.seen.bosses.includes(x.id);
              return (
                <button
                  key={x.id}
                  type="button"
                  role="radio"
                  aria-checked={x.id === at}
                  className={`${x.id === at ? 'on' : ''} ${seen ? '' : 'unknown'}`}
                  onClick={() => setAt(x.id)}
                  data-testid={`lg-ad-boss-${x.id}`}
                >
                  <span style={bg(x.art)} aria-hidden="true" />
                  <b>{seen ? x.name : '???'}</b>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="lm-seals">
          {RELICS.map(r => {
            const seen = p.seen.relics.includes(r.id);
            return (
              <article key={r.id} className={seen ? 'have' : ''} data-testid={`lg-ad-codex-relic-${r.id}`}>
                <span className="lm-relic" aria-hidden="true">
                  <i>{seen ? r.glyph : '?'}</i>
                </span>
                <h3>{seen ? r.name : 'Unknown relic'}</h3>
                <p>{seen ? r.text : 'Not found yet'}</p>
              </article>
            );
          })}
        </div>
      )}
    </Page>
  );
}
function Badges({ save, onBack }: { save: LegendsSave; onBack: () => void }) {
  const p = save.adventure.profile,
    mark = (id: string) =>
      id.startsWith('hero_') ? (
        <img src={artUrl(`table/pt_${id.slice(5)}`)} alt="" draggable={false} />
      ) : (
        <Emblem
          kind={
            {
              first_steps: 'rest',
              gate_breaker: 'boss',
              legend_hunter: 'elite',
              nine_down: 'boss',
              far_side: 'shrine',
              relic_keeper: 'reward',
              ascendant: 'elite',
            }[id] ?? 'duel'
          }
        />
      );
  return (
    <Page
      testId="lg-ad-badges"
      title="Badges"
      sub={`${p.badges.length} of ${BADGES.length} earned`}
      onBack={onBack}
      backTestId="lg-ad-badges-back"
      art="ad_story_prologue"
      className="lm-badges"
      right={
        <dl className="lm-tally">
          <div>
            <dt>Runs</dt>
            <dd>{p.runs}</dd>
          </div>
          <div>
            <dt>Won</dt>
            <dd>{p.victories}</dd>
          </div>
          <div>
            <dt>Lost</dt>
            <dd>{p.defeats}</dd>
          </div>
          <div>
            <dt>Furthest chapter</dt>
            <dd>{p.bestChapter || '–'}</dd>
          </div>
        </dl>
      }
    >
      <div className="lm-seals">
        {BADGES.map(b => {
          const have = p.badges.includes(b.id);
          return (
            <article key={b.id} className={have ? 'have' : ''} data-testid={`lg-ad-badge-${b.id}`}>
              <span className="disc" aria-hidden="true">
                {mark(b.id)}
              </span>
              <h3>{b.name}</h3>
              <p>{b.text}</p>
            </article>
          );
        })}
      </div>
    </Page>
  );
}
function How({ onBack }: { onBack: () => void }) {
  const pts: [string, string, string][] = [
    [
      'duel',
      'Five realms, one route each',
      'Pick a hero and walk five chapters. Each one is a map of stops; you choose the path, and it is different every run.',
    ],
    [
      'reward',
      'Your deck grows',
      'After a duel take one card of three, or leave them for Glints. Keep between 25 and 40 cards, three copies at most, champions and creatures once.',
    ],
    [
      'rest',
      'Core carries over',
      `You start with ${RUN.core} Core and it is not refilled. Winning gives back ${RUN.afterglow} (an elite ${RUN.afterglowElite}), a rest heals ${RUN.heal}, a guardian’s fall ${RUN.chapterHeal}. A tie goes to you.`,
    ],
    [
      'merchant',
      'Glints are for this run',
      'They buy cards, relics, healing, upgrades and trims. They do not exist outside the adventure.',
    ],
    [
      'boss',
      'Guardians have public rules',
      'Each arrives with its own rule in force and changes at half Core. You can read both before you fight.',
    ],
    [
      'elite',
      'You can stop any time',
      'The run is saved after every stop. A duel you leave starts again from its first turn. Defeat ends the run; the next starts fresh.',
    ],
    [
      'shrine',
      'Nothing leaks out',
      'Adventure cards, upgrades and relics never enter your collection, standard duels or online play. Shards and a few cards are paid once, through your profile.',
    ],
  ];
  return (
    <Page testId="lg-ad-how" title="How a run works" onBack={onBack} backTestId="lg-ad-how-back" art="ad_key" className="lm-how">
      <ol>
        {pts.map(([kind, t, text]) => (
          <li key={t}>
            <Emblem kind={kind} />
            <h2>{t}</h2>
            <p>{text}</p>
          </li>
        ))}
      </ol>
    </Page>
  );
}
function Credits({ onBack }: { onBack: () => void }) {
  return (
    <Page
      testId="lg-ad-credits"
      title="The Fractured Paths"
      onBack={onBack}
      backTestId="lg-ad-credits-back"
      art="ad_story_end"
      className="lm-credits"
    >
      <div>
        {[
          ['Design and code', 'KYNTRAZE'],
          ['Illustration', 'Painted with ImageGen: realms, guardians, heroes and emblems'],
          ['Guardians', BOSSES.map(b => b.name).join(' · ')],
          ['Realms', CHAPTERS.map(c => c.realm).join(' · ')],
          ['With thanks', 'Everyone who walks the Paths'],
        ].map(([h, t]) => (
          <section key={h}>
            <h2>{h}</h2>
            <p>{t}</p>
          </section>
        ))}
      </div>
    </Page>
  );
}
function Summary({
  run,
  notes,
  onNew,
  onHub,
  onCredits,
  onPractice,
}: {
  run: Run;
  notes: string[];
  onNew: () => void;
  onHub: () => void;
  onCredits: () => void;
  onPractice: (() => void) | null;
}) {
  const won = run.result === 'victory',
    s = run.stats,
    staged = useStaged(2200);
  const facts = (
    [
      ['Duels won', s.wins],
      ['Guardians', run.defeated.length],
      ['Elites', s.elites],
      ['Cards taken', s.cards],
      ['Tempered', s.upgraded],
      ['Removed', s.removed],
      ['Glints earned', s.glints],
      ['Rounds', s.rounds],
    ] as [string, number][]
  ).filter(([, n], i) => !i || n > 0);
  return (
    <main
      className={`lm lm-verdict run ${won ? 'won' : 'lost'} ${run.hero}`}
      data-testid="lg-ad-summary"
      data-result={run.result}
      data-pad-root=""
      {...staged}
    >
      <div className="sky" style={bg(won ? 'ad_story_end' : 'ad_story_defeat')} aria-hidden="true" />
      <Painting hero={run.hero} />
      <section>
        <h1>{won ? 'The seam is closed' : 'The path ends'}</h1>
        <p className="why">
          {won
            ? 'You walked all five realms and broke the Sovereign.'
            : `${run.cause === 'You walked away' ? 'You walked away' : `Defeated${run.cause ? ` by ${run.cause}` : ''}`} in ${CHAPTERS[run.chapter - 1].name}, chapter ${run.chapter}.`}
        </p>
        <dl>
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>
                <Num value={v} from={0} />
              </dd>
            </div>
          ))}
        </dl>
        {run.defeated.length > 0 && (
          <div className="fallen" aria-label="Guardians beaten">
            {run.defeated.map(b => (
              <span key={b} style={bg(bossById(b).art)} title={bossById(b).name}>
                <b>{bossById(b).name}</b>
              </span>
            ))}
          </div>
        )}
        {notes.length > 0 && (
          <ul data-testid="lg-ad-notes">
            {notes.map((n, i) => (
              <li key={n} style={{ '--i': i } as CSSProperties}>
                {n}
              </li>
            ))}
          </ul>
        )}
        <div className="acts">
          <button type="button" className="kz-b primary" onClick={onNew} data-testid="lg-ad-again" data-pad-default>
            {won ? 'Walk a new path' : 'Try a new path'}
          </button>
          {onPractice && (
            <button type="button" className="kz-b" onClick={onPractice} data-testid="lg-ad-practice">
              Practise the last duel
            </button>
          )}
          {won && (
            <button type="button" className="kz-b" onClick={onCredits} data-testid="lg-ad-credits-open">
              Credits
            </button>
          )}
          <button type="button" className="kz-b" onClick={onHub} data-testid="lg-ad-summary-hub" data-pad-cancel>
            Back to the paths
          </button>
        </div>
      </section>
    </main>
  );
}

/* ------------------------------------------------------------------ the adventure */
export function Adventure({ save, onSave, onFight, onBack, makeSeed, notes, onNotes, everything, fromDuel }: AdventureProps) {
  const run = save.adventure.run;
  const [view, setView] = useState<View>(fromDuel && save.adventure.run ? 'run' : 'hub'),
    [modal, setModal] = useState<null | 'deck' | 'newrun' | 'abandon'>(null),
    setNotes = onNotes;
  const commit = (next: Run, extra?: (s: LegendsSave) => Settled) => {
    let s: LegendsSave = { ...save, adventure: { ...save.adventure, run: next } };
    const out: string[] = [];
    if (extra) {
      const r = extra(s);
      s = r.save;
      out.push(...r.notes);
    }
    s = noteSeen(s, { relics: next.relics });
    if (run && !run.result && next.result) {
      const r = finishRun(s, next);
      s = r.save;
      out.push(...r.notes);
    }
    setNotes(out);
    onSave(s);
  };
  const enterFight = (r: Run, practice = false) => {
    const f = practice ? r.last : r.fight;
    if (f) onFight(f, r, practice);
  };
  const begin = (hero: HeroId, asc: number) => {
    const r = newRun(hero, makeSeed(), asc);
    setNotes([]);
    setView('run');
    onSave({ ...save, adventure: { ...save.adventure, run: r } });
  };
  const wantsNew = () => (run && !run.result ? setModal('newrun') : setView('hero'));
  const dialog = (title: string, text: string, ok: string, onOk: () => void, testId: string) => (
    <Ask
      title={title}
      yes={ok}
      no="Keep playing"
      onYes={onOk}
      onNo={() => setModal(null)}
      testId={testId}
      yesTestId={`${testId}-ok`}
      noTestId={`${testId}-no`}
    >
      {text}
    </Ask>
  );

  if (view === 'codex') return <Codex save={save} everything={everything} onBack={() => setView('hub')} />;
  if (view === 'badges') return <Badges save={save} onBack={() => setView('hub')} />;
  if (view === 'how') return <How onBack={() => setView('hub')} />;
  if (view === 'credits') return <Credits onBack={() => setView('run')} />;
  if (view === 'hero') return <HeroPick save={save} everything={everything} onBegin={begin} onBack={() => setView('hub')} />;
  if (view === 'hub' || !run)
    return (
      <>
        <Hub save={save} onNew={wantsNew} onContinue={() => setView('run')} setView={setView} onBack={onBack} />
        {modal === 'newrun' &&
          dialog(
            'Replace your run?',
            'Starting a new run abandons the one in progress. It will count as a defeat in your record.',
            'Abandon and start a new run',
            () => {
              if (run) commit(abandon(run));
              setModal(null);
              setView('hero');
            },
            'lg-ad-newrun',
          )}
      </>
    );

  const readScenes = (ids: string[], then: (r: Run) => Run) => {
    let r = run;
    for (const id of ids) r = seeStory(r, id);
    commit(then(r), s => ({ save: noteSeen(s, { scenes: ids }), notes: [] }));
  };
  if (run.stage === 'story') {
    const ids = [...(run.chapter === 1 && !run.story.includes('prologue') ? ['prologue'] : []), `ch${run.chapter}`];
    return <Story key={ids.join()} hero={run.hero} ids={ids} onDone={read => readScenes(read, startChapter)} />;
  }
  const endScene = run.result === 'victory' ? 'end' : 'defeat';
  if (run.stage === 'over') {
    if (!run.story.includes(endScene))
      return <Story key={endScene} hero={run.hero} ids={[endScene]} onDone={read => readScenes(read, r => r)} />;
    return (
      <Summary
        run={run}
        notes={notes}
        onNew={() => setView('hero')}
        onHub={() => setView('hub')}
        onCredits={() => setView('credits')}
        onPractice={run.result === 'defeat' && run.last ? () => enterFight(run, true) : null}
      />
    );
  }
  const status = <Status run={run} openDeck={() => setModal('deck')} />;
  return (
    <>
      {run.stage === 'reward' ? (
        <RewardView run={run} notes={notes} commit={r => commit(r)} status={status} />
      ) : run.stage === 'merchant' ? (
        <MerchantView run={run} commit={commit} status={status} />
      ) : run.stage === 'shrine' ? (
        <ShrineView run={run} commit={commit} status={status} />
      ) : run.stage === 'rest' ? (
        <RestView run={run} commit={commit} status={status} />
      ) : (
        <MapView
          run={run}
          commit={commit}
          enterFight={enterFight}
          status={status}
          leave={() => setView('hub')}
          abandon={run.stage === 'map' ? () => setModal('abandon') : null}
        />
      )}
      {modal === 'deck' && <DeckView run={run} onClose={() => setModal(null)} />}
      {modal === 'abandon' &&
        dialog(
          'Abandon this run?',
          'The run ends as a defeat. Your collection and profile are kept.',
          'Abandon the run',
          () => {
            setModal(null);
            commit(abandon(run));
          },
          'lg-ad-abandon-dialog',
        )}
    </>
  );
}
