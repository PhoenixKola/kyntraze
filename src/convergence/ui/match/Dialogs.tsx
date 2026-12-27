import type { TableView } from './useTableView';
import type { Fight } from './useFight';
import { Btn, unitPainting } from '../kit';
import { Modal } from '../Trial';
import { Ask, PauseMenu } from '../../../ui/Frame';
import { ordinal } from '../Standings';
import type { TableState } from './useTableState';
import type { Board } from './useBoard';
/** You were eliminated. */
export function OutCard({ state, bout }: { state: TableState; bout: Fight }) {
  const { phase, t, m, on, setPhase, setScouting, setBanner, onExit } = state;
  const { skipToEnd } = bout;
  return (
    phase === 'out' &&
    t && (
      <div className="cv-scrim" data-pad-root="">
        <section className="cv-modal end loss" role="dialog" aria-modal="true" aria-label="You were eliminated" data-testid="cv-out">
          <h2>ELIMINATED</h2>
          <p className="cv-lede">
            Your Integrity reached zero in round {m.history[m.history.length - 1]?.round}. You placed{' '}
            <b>{ordinal(m.seats.filter(s => !s.eliminated).length + 1)}</b> or lower.{' '}
            {on
              ? 'The other conductors keep fighting. Stay to watch the standings change round by round, or leave the table.'
              : 'Rival Conductors keep fighting; you can watch every remaining round, or go straight to the final result.'}
          </p>
          <div className="cv-modal-actions">
            <Btn
              v="primary"
              onClick={() => {
                setPhase('watch');
                setScouting(null);
                setBanner('SPECTATING');
              }}
              data-testid="cv-out-watch"
              data-pad-default
            >
              WATCH THE REST
            </Btn>
            {!on && (
              <Btn onClick={skipToEnd} data-testid="cv-out-skip">
                SEE FINAL RESULT
              </Btn>
            )}
            <Btn v="quiet" onClick={onExit} data-testid="cv-out-leave">
              LEAVE
            </Btn>
          </div>
        </section>
      </div>
    )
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
                <dt>Conductors left</dt>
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
