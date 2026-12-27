import { type Encounter, bossById, encounterById, NODE_NAME, NODE_HINT } from '../adventure/encounters';
import { type Run, mapOf, available, type RunNode, enter } from '../adventure/run';
import { CARD } from '../content/cards';
import { TIER_INFO } from '../ai/brain';
import { Glints, Emblem, bg } from './adventureParts';
import type { Commit } from './AdventureStops';
import { type ReactNode, useMemo, useState } from 'react';
import { CHAPTERS, RUN } from '../adventure/data';
import { noteSeen } from '../adventure/rewards';
import { Page, artUrl } from './Kit';
import { ART } from '../content/artList';

/* ------------------------------------------------------------------ the route map */
export function EncounterCard({ e, run }: { e: Encounter; run: Run }) {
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
export function MapView({
  run,
  kept,
  commit,
  enterFight,
  status,
  leave,
  abandon: quit,
}: {
  run: Run;
  /** the duel in progress was left half way and can go on */ kept: boolean;
  commit: Commit;
  enterFight: (run: Run, practice?: boolean) => void;
  status: ReactNode;
  leave: () => void;
  abandon: (() => void) | null;
}) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the map depends on the seed and the chapter only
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
                  {kept
                    ? 'You were in this duel. It continues where you left it.'
                    : 'You were in this duel. It starts again from its first turn, with the same opponent and shuffle; nothing from the unfinished duel was kept.'}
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
