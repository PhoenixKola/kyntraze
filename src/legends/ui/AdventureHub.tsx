/** The adventure outside a run: start, heroes, codex, badges, credits and the result. */
import type { LegendsSave } from '../save/save';
import { CHAPTERS, RUN, originOf, relicById, ORIGINS, RELICS } from '../adventure/data';
import { Page, Painting, Ic, Seg, Tabs, artUrl } from './Kit';
import { bg, Emblem, Painted } from './adventureParts';
import { capital } from '../../core/format';
import { BOSSES, bossById } from '../adventure/encounters';
import { BADGES } from '../adventure/store';
import type { HeroId } from '../core/types';
import { useState, type CSSProperties } from 'react';
import type { Run } from '../adventure/run';
import { useStaged } from '../../ui/Stages';
import { Num } from '../../ui/Num';

export type View = 'hub' | 'hero' | 'run' | 'codex' | 'badges' | 'how' | 'credits';
/* ------------------------------------------------------------------ hub, hero choice, codex, badges, summary */
export function Hub({
  save,
  kept,
  onNew,
  onContinue,
  setView,
  onBack,
}: {
  save: LegendsSave;
  /** the duel in progress was left half way and can go on */ kept: boolean;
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
                {capital(run.hero)} in {ch!.name}, chapter {run.chapter} of {RUN.chapters}
                {run.stage !== 'fight' ? '' : kept ? '. The duel goes on' : '. The duel starts again'}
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
export function HeroPick({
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
            Walk the path as {capital(hero)}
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
              <b>{capital(x.hero)}</b>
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
            <Painted n={r.id} />
          </span>
          <span>
            <b>{r.name}</b> {r.text}
          </span>
        </p>
      </section>
    </Page>
  );
}
export function Codex({ save, everything, onBack }: { everything: boolean; save: LegendsSave; onBack: () => void }) {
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
                  {seen ? <Painted n={r.id} /> : <i>?</i>}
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
export function Badges({ save, onBack }: { save: LegendsSave; onBack: () => void }) {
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
export function How({ onBack }: { onBack: () => void }) {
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
      'The run is saved after every stop. A duel you leave goes on where you left it. Defeat ends the run; the next starts fresh.',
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
export function Credits({ onBack }: { onBack: () => void }) {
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
export function Summary({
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
          <div role="group" className="fallen" aria-label="Guardians beaten">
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
