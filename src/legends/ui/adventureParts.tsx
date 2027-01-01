/** Pieces shared by the screens of the adventure. */
import { ART } from '../content/artList';
import { artUrl, lgArt, Ic, Dialog } from './Kit';
import { type ReactNode, type CSSProperties, useMemo, useState, useEffect } from 'react';
import { relicById, RUN, RELIC_MAX } from '../adventure/data';
import { type Run, deckIssue } from '../adventure/run';
import { Num } from '../../ui/Num';
import type { HeroId } from '../core/types';
import { scenes } from '../adventure/story';
import { capital } from '../../core/format';
import { CARD } from '../content/cards';
import { CardFace } from './Card';
import { Viewer } from './Viewer';

export const bg = (key: string) => (ART.has(key) ? { backgroundImage: `url(${artUrl(key)})` } : undefined);
export const ND: Record<string, string> = {
  duel: 'nd_duel',
  elite: 'nd_elite',
  boss: 'nd_boss',
  shrine: 'nd_shrine',
  merchant: 'nd_shop',
  rest: 'nd_rest',
  reward: 'nd_cache',
};
export const Emblem = ({ kind }: { kind: string }) => <img className="emblem" src={lgArt(ND[kind])} alt="" draggable={false} />;
export const Glints = ({ n }: { n: number }) => (
  <span className="glints">
    <Ic n="rs_glint" />
    <b>{n}</b>
  </span>
);
/** a painted object of the road: a relic, a bargain or a service */
export const Painted = ({ n }: { n: string }) => <img className="lm-painted" src={artUrl(`relics/${n}`)} alt="" draggable={false} />;
export const Seal = ({ id, children }: { id: string; children?: ReactNode }) => {
  const r = relicById(id)!;
  return (
    <span className="lm-relic" title={`${r.name}: ${r.text}`} tabIndex={0} data-testid={`lg-ad-relic-${id}`}>
      <Painted n={id} />
      {children}
    </span>
  );
};
/** What you carry through the run, the same bar on every screen of it. */
export function Status({ run, openDeck }: { run: Run; openDeck: () => void }) {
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
      <span role="img" className="relics" aria-label="Relics">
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
export function Story({ hero, ids, onDone }: { hero: HeroId; ids: string[]; onDone: (read: string[]) => void }) {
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
          {cur.line.who !== 'NARRATOR' && <b>{capital(cur.line.who.toLowerCase())}</b>}
          <p>{cur.line.text}</p>
        </div>
      </section>
      <footer>
        <span role="img" aria-label={`Line ${at + 1} of ${flat.length}`}>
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
export function DeckView({ run, onClose }: { run: Run; onClose: () => void }) {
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
export function Pick({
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
/* ------------------------------------------------------------------ the stops: spoils, merchant, shrine, fire */
export function Stop({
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
export const Say = ({ children }: { children: string }) =>
  children ? (
    <p className="oops" role="alert" data-testid="lg-ad-say">
      {children}
    </p>
  ) : null;
