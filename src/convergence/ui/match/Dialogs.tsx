import type { CSSProperties } from 'react';
import type { TableView } from './useTableView';
import type { Fight } from './useFight';
import { RULES } from '../../core/match';
import { standings } from '../../core/tournament';
import { cvArt, unitPainting } from '../kit';
import { Act, Slice, bg } from '../Page';
import { Modal } from '../Trial';
import { Ask, PauseMenu } from '../../../ui/Frame';
import { Face, ordinal } from '../Standings';
import type { TableState } from './useTableState';
import type { Board } from './useBoard';
/** You are out: the place you finished in, the team that got you there, who is still standing, and what to do next. */
export function OutCard({ state, bout }: { state: TableState; bout: Fight }) {
  const { phase, t, me, on, acc, setPhase, setScouting, setBanner, onExit } = state;
  if (phase !== 'out' || !t) return null;
  const rows = standings(t),
    place = rows.findIndex(r => r.seat === 0) + 1,
    left = rows.filter(r => !r.eliminated).length,
    field = Object.values(me.board).map(u => me.pieces[u].def),
    hist = acc.current.hist,
    last = hist[hist.length - 1];
  return (
    <div
      className={`cm cm-end cm-out ${place <= 4 ? 'top' : 'low'}`}
      role="dialog"
      aria-modal="true"
      aria-label="You were eliminated"
      data-testid="cv-out"
      data-pad-root=""
    >
      <div className="cm-bg" style={bg(cvArt('outcome/loss.webp'))} aria-hidden="true" />
      <header>
        <h2>
          <b>{ordinal(place)}</b> <span>of {rows.length}</span>
        </h2>
        <div>
          <p className="line">{last && last.res === 'loss' ? `Eliminated by ${last.foe}` : 'You are eliminated'}</p>
          <p>
            Your Integrity ran out in round {t.match.history[t.match.history.length - 1]?.round}. {me.wins} won, {me.losses} lost.
          </p>
        </div>
      </header>
      <section className="cm-team" aria-label="Your team">
        {field.length ? (
          <div className="cm-slices">
            {field.map((d, i) => (
              <Slice
                key={i}
                def={d}
                i={i}
                note={acc.current.byDef[d] ? `${acc.current.byDef[d].toLocaleString('en-US')} damage` : undefined}
              />
            ))}
          </div>
        ) : (
          <p>You had no unit on the board at the end.</p>
        )}
        <ol className="cm-fights" aria-label="Fight history">
          {hist.map(h => (
            <li
              key={h.round}
              className={h.res === 'win' ? 'w' : h.res === 'loss' ? 'l' : 'd'}
              title={`Round ${h.round} against ${h.foe}: ${h.res === 'win' ? 'won' : h.res === 'loss' ? 'lost' : 'drawn'}${h.lost ? `, ${h.lost} Integrity lost` : ''}`}
            >
              {h.round}
            </li>
          ))}
        </ol>
      </section>
      <section className="cm-board" aria-label="Standings">
        <p className="still">
          <b>{left}</b> still fighting for the crown
        </p>
        <ol>
          {rows.map((r, i) => (
            <li
              key={r.seat}
              className={`${r.seat === 0 ? 'me' : ''} ${r.eliminated ? 'gone' : ''}`}
              style={{ '--i': i, '--hp': Math.max(0, r.integrity) / RULES.integrity } as CSSProperties}
            >
              <b className="pl">{i + 1}</b>
              <Face id={r.id} you={r.seat === 0} size={34} />
              <span>
                <b>{r.seat === 0 ? 'You' : r.id.name}</b>
              </span>
              <small className="wl">
                {r.wins} won, {r.losses} lost
              </small>
              <b className="hp" title="Integrity left">
                {r.eliminated ? 'Out' : r.integrity}
              </b>
            </li>
          ))}
        </ol>
      </section>
      <footer>
        <Act
          main
          big
          onClick={() => {
            setPhase('watch');
            setScouting(null);
            setBanner('SPECTATING');
          }}
          data-testid="cv-out-watch"
          data-pad-default
        >
          Watch the rest
        </Act>
        {!on && (
          <Act onClick={bout.skipToEnd} data-testid="cv-out-skip">
            See the final result
          </Act>
        )}
        <Act onClick={onExit} data-testid="cv-out-leave" data-pad-cancel>
          Leave
        </Act>
      </footer>
    </div>
  );
}

/** Every panel in one sheet, for small screens. */
export function PanelsSheet({ state, shown }: { state: TableState; shown: TableView }) {
  const { menu, setMenu } = state;
  const { sheet, scoutInfo, traits, holdings, rival } = shown;
  return (
    menu === 'panels' && (
      <Modal title="Overview" size="xl" onClose={() => setMenu(null)}>
        <div className="cv-panels">
          {sheet}
          {scoutInfo}
          {traits}
          {holdings}
          {rival}
        </div>
      </Modal>
    )
  );
}

/** The pause menu. */
export function Paused({ state, board }: { state: TableState; board: Board }) {
  const { menu, on, m, setMenu, t, me } = state;
  const { lead } = board;
  return (
    menu === 'pause' && (
      <PauseMenu
        title={on ? 'Menu' : 'Paused'}
        kicker={`Round ${m.round}`}
        note={on ? 'The table plays on while this menu is open.' : 'The planning clock is stopped.'}
        onClose={() => setMenu(null)}
        entries={[
          {
            id: 'resume',
            label: 'Resume',
            hint: on ? 'Back to the table.' : 'Back to the table, exactly where it stopped.',
            testId: 'cv-resume',
            run: () => setMenu(null),
          },
          {
            id: 'options',
            label: 'Options',
            hint: 'Sound, arena, battle speed and the planning timer.',
            testId: 'cv-open-options',
            run: () => setMenu('options'),
          },
          {
            id: 'leave',
            label: t ? 'Leave tournament' : 'Leave lesson',
            hint: on ? 'A bot takes your seat.' : t ? 'Your place is kept. Continue from the Convergence menu.' : 'Return to the Academy.',
            tone: 'danger',
            testId: 'cv-pause-leave',
            run: () => setMenu('leave'),
          },
        ]}
        art={lead && { src: unitPainting(lead.def), className: 'cv-pause-star' }}
        side={
          <dl className="kz-facts">
            <div>
              <dt>Integrity</dt>
              <dd>{me.integrity}</dd>
            </div>
            <div>
              <dt>Level</dt>
              <dd>{me.level}</dd>
            </div>
            <div>
              <dt>Aether</dt>
              <dd>{me.aether}</dd>
            </div>
            {t && (
              <div>
                <dt>Players left</dt>
                <dd>{m.seats.filter(x => x.integrity > 0).length}</dd>
              </div>
            )}
          </dl>
        }
      />
    )
  );
}

/** Asks before leaving. */
export function LeaveAsk({ state }: { state: TableState }) {
  const { menu, t, onExit, setMenu, on } = state;
  return (
    menu === 'leave' && (
      <Ask
        title={t ? 'Leave the tournament?' : 'Leave this lesson?'}
        yes="Leave"
        no="Keep playing"
        yesTestId="cv-leave-yes"
        noTestId="cv-leave-no"
        onYes={onExit}
        onNo={() => setMenu(null)}
      >
        {on
          ? 'A bot plays your seat for the rest of the tournament and you cannot rejoin this table. Nothing is added to your records.'
          : t
            ? 'Your place is kept on this device, even if you close the game. A fight that has begun counts as fought. Starting a new tournament replaces this one.'
            : 'Your progress in this lesson is not kept. Completed lessons stay completed.'}
      </Ask>
    )
  );
}
