import { u } from './shared';
import { CARD, KEYWORDS } from '../../content/cards';
import { YOU, THEM, type DuelController } from '../../presentation/controller';
import { CardFace, keywordsIn } from '../Card';
import { Recap } from '../Recap';
import { Verdict } from '../Verdict';
import { PauseMenu } from '../../../ui/Frame';
import { heroPainting } from '../../../presentation/forms/heroArt';
import { Stakes, endLine } from './Signs';
import type { Duel } from './useDuel';
import type { Reading } from './useReading';
import type { AdventureEnd } from '../AdventureHud';
import type { OnlineSession } from '../../net/session';
import type { PuzzleEnd } from '../Puzzles';
/** The card you are reading, full size. */
export function FocusCard({ reading, duel, ctl }: { reading: Reading; duel: Duel; ctl: DuelController }) {
  const { focusCard, marksOf } = reading;
  const { held, view } = duel;
  return (
    focusCard &&
    !held &&
    !ctl.reveal?.label &&
    view.phase !== 'mulligan' && (
      <aside
        className={`lg-inspect ${focusCard.at ?? 'unit'} ${(focusCard.x ?? 0) > 700 ? 'flip' : ''}`}
        style={focusCard.x ? { left: u(Math.max(400, Math.min(960, focusCard.x)) - 114) } : undefined}
        data-testid="lg-inspect"
      >
        <CardFace card={focusCard.card} className="big" attack={focusCard.unit?.attack} health={focusCard.unit?.health} />
        <ul>
          {focusCard.unit?.relic && (
            <li>
              <b>{CARD[focusCard.unit.relic.card].name}</b> {CARD[focusCard.unit.relic.card].text}
            </li>
          )}
          {focusCard.unit &&
            marksOf(focusCard.unit).map(m => (
              <li key={m}>
                <b>
                  {KEYWORDS[m].name} {focusCard.unit!.marks[m]}
                </b>{' '}
                {KEYWORDS[m].text}
              </li>
            ))}
          {!!focusCard.unit?.guard && (
            <li>
              <b>Guard {focusCard.unit.guard}</b> {KEYWORDS.guard.text}
            </li>
          )}
          {focusCard.unit?.exhausted && (
            <li>
              <b>{KEYWORDS.exhausted.name}</b> {KEYWORDS.exhausted.text}
            </li>
          )}
          {CARD[focusCard.card].boost && (
            <li>
              <b>{CARD[focusCard.card].boost!.with ? 'Linked' : 'Awakened'}</b> {CARD[focusCard.card].boost!.text}
            </li>
          )}
          {keywordsIn(CARD[focusCard.card])
            .filter(
              k =>
                !focusCard.unit ||
                k === KEYWORDS.unshaken ||
                (Object.keys(focusCard.unit.keywords) as (keyof typeof KEYWORDS)[]).some(w => KEYWORDS[w].name === k.name),
            )
            .map(k => (
              <li key={k.name}>
                <b>{k.name}</b> {k.text}
              </li>
            ))}
        </ul>
      </aside>
    )
  );
}

/** The opening hand. */
export function Mulligan({ duel, ctl }: { duel: Duel; ctl: DuelController }) {
  const { view, me, swap, setSwap, act } = duel;
  return (
    view.phase === 'mulligan' &&
    !me.mulliganed && (
      <div className="lg-overlay lg-mulligan" data-pad-root="" data-testid="lg-mulligan">
        <section className="lm-hand" role="dialog" aria-label="Opening hand">
          <h2>Your opening hand</h2>
          {ctl.options.showcase && (
            <p data-testid="lg-showcase-note">
              Showcase duel: full energy, champion and familiar in hand, and no awakening conditions. It is not added to your record.
            </p>
          )}
          <p>{view.token === YOU ? 'You hold the first attack.' : 'The opponent attacks first.'} Select any cards to replace them once.</p>
          <div className="lg-opening">
            {me.hand.map(c => {
              const out = swap.includes(c.iid);
              return (
                <button
                  key={c.iid}
                  type="button"
                  className={out ? 'out' : ''}
                  style={{ animationDelay: `${me.hand.indexOf(c) * 130}ms` }}
                  onClick={() => setSwap(s => (out ? s.filter(i => i !== c.iid) : [...s, c.iid]))}
                  aria-pressed={out}
                  data-testid={`lg-open-${c.card}`}
                >
                  <CardFace card={c.card} className="opening" />
                  <em>{out ? 'Replace' : 'Keep'}</em>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="kz-b primary"
            disabled={!act}
            onClick={() => {
              ctl.act({ type: 'mulligan', side: YOU, cards: swap });
              setSwap([]);
            }}
            data-testid="lg-mulligan-ok"
            data-pad-default
          >
            {swap.length ? `Replace ${swap.length}` : 'Keep all'}
          </button>
        </section>
      </div>
    )
  );
}

/** The pause menu. */
export function DuelPause({
  duel,
  reading,
  ctl,
  adventure,
  online,
  puzzle,
  onLeave,
}: {
  duel: Duel;
  reading: Reading;
  ctl: DuelController;
  adventure: AdventureEnd | undefined;
  online: { session: OnlineSession; onTable: () => void } | undefined;
  puzzle: PuzzleEnd | undefined;
  onLeave: () => void;
}) {
  const { menu, view, setMenu } = duel;
  const { mine, foeFace } = reading;
  return (
    menu === 'pause' &&
    !ctl.over && (
      <PauseMenu
        testId="lg-pause"
        label="Duel menu"
        title="Paused"
        kicker={`Round ${view.round}`}
        note="The table waits for you."
        closeTestId="lg-pause-x"
        onClose={() => setMenu(null)}
        entries={[
          { id: 'resume', label: 'Resume', hint: 'Back to the table.', testId: 'lg-resume', run: () => setMenu(null) },
          {
            id: 'rules',
            label: 'Rules',
            hint: 'How a duel is played, chapter by chapter.',
            testId: 'lg-pause-rules',
            run: () => setMenu('rules'),
          },
          {
            id: 'options',
            label: 'Options',
            hint: 'Pace, sound and help.',
            testId: 'lg-pause-options',
            run: () => setMenu('options'),
          },
          ...(puzzle
            ? [
                {
                  id: 'retry',
                  label: 'Start again',
                  hint: 'Sets the table as it was.',
                  testId: 'lg-puzzle-again',
                  run: puzzle.onRetry,
                },
              ]
            : ctl.run
              ? []
              : [
                  {
                    id: 'concede',
                    label: 'Concede',
                    hint: adventure ? 'Gives up this duel and ends the run.' : 'Gives up this duel.',
                    tone: 'danger' as const,
                    testId: 'lg-concede',
                    run: () => setMenu('concede'),
                  },
                ]),
          {
            id: 'leave',
            label: puzzle
              ? 'Back to the puzzles'
              : ctl.run
                ? 'Leave the lesson'
                : online
                  ? 'Leave the table'
                  : adventure
                    ? 'Back to the paths'
                    : 'Leave',
            hint: puzzle
              ? 'Choose another table.'
              : ctl.run
                ? 'Return to the Academy.'
                : online
                  ? 'This forfeits the duel.'
                  : adventure
                    ? ctl.options.onMove
                      ? 'Your place is kept: the duel continues when you return.'
                      : 'This practice is not kept.'
                    : ctl.options.onMove
                      ? 'Your place is kept: continue from the Legends title.'
                      : 'The duel is not saved.',
            testId: 'lg-leave',
            run: onLeave,
          },
        ]}
        art={heroPainting(mine.hero, mine.stage)}
        side={<Stakes duel={duel} foe={foeFace} name={online ? `${online.session.foe}’s Core` : 'Enemy Core'} />}
      />
    )
  );
}

/** The end of a duel. */
export function DuelResult({
  duel,
  reading,
  ctl,
  adventure,
  online,
  onRematch,
  onChangeDeck,
  onLeave,
}: {
  duel: Duel;
  reading: Reading;
  ctl: DuelController;
  adventure: AdventureEnd | undefined;
  online: { session: OnlineSession; onTable: () => void } | undefined;
  onRematch: () => void;
  onChangeDeck: () => void;
  onLeave: () => void;
}) {
  const { view } = duel;
  const { stood } = reading;
  return (
    ctl.over &&
    !ctl.run &&
    !ctl.options.puzzle &&
    !adventure &&
    !online &&
    view.outcome && (
      <Verdict
        outcome={view.outcome.winner === null ? 'draw' : view.outcome.winner === YOU ? 'won' : 'lost'}
        label="Duel result"
        title={view.outcome.winner === null ? 'Draw' : view.outcome.winner === YOU ? 'Victory' : 'Defeat'}
        hero={stood(view.outcome.winner)}
        line={endLine(view.outcome)}
        stats={[
          ['Rounds', view.round],
          ['Your Core', Math.max(0, view.players[YOU].core)],
          ['Enemy Core', Math.max(0, view.players[THEM].core)],
        ]}
        rewards={ctl.rewards}
        actions={
          <>
            <button type="button" className="kz-b primary" onClick={onRematch} data-testid="lg-rematch" data-pad-default autoFocus>
              Duel again
            </button>
            <button type="button" className="kz-b" onClick={onChangeDeck} data-testid="lg-change">
              Change deck
            </button>
            <button type="button" className="kz-b" onClick={onLeave} data-testid="lg-to-title" data-pad-cancel>
              Leave
            </button>
          </>
        }
      >
        <Recap ctl={ctl} />
        {ctl.options.practice && <p className="quiet">Practice duel: no rewards.</p>}
      </Verdict>
    )
  );
}
