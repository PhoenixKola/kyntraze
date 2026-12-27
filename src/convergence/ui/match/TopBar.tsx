import { RULES } from '../../core/match';
import { Btn, Ico } from '../kit';
import { neutralIcon } from '../data';
import { Face } from '../Standings';
import { PracticeOdds } from './Practice';
import type { TableState } from './useTableState';
import type { TableView } from './useTableView';
import type { Board } from './useBoard';
/** Round, phase, clock, Integrity and the next opponent. */
export function TopBar({ state, shown, board }: { state: TableState; shown: TableView; board: Board }) {
  const { layout, setMenu, me, phase, m, time, t, versus, on } = state;
  const { phaseLabel, clockOn, timeText, nextName, foeSeatNo, readyN, foeSeat } = shown;
  const { encounter } = board;
  return (
    <header className="cv-top" style={{ height: layout.insets.top }}>
      <Btn
        v="quiet"
        className="cv-back"
        onClick={() => setMenu('leave')}
        data-pad-cancel
        data-testid="cv-leave"
        aria-label="Leave to the Convergence menu"
      >
        ‹<span className="wd"> MENU</span>
      </Btn>
      <div className="cv-seat you">
        <Ico n="integrity" />
        <span className="who">YOU</span>
        <i className="cv-bar">
          <u style={{ width: `${(me.integrity / RULES.integrity) * 100}%` }} />
        </i>
        <b data-testid="cv-integrity">{me.integrity}</b>
      </div>
      <div className={`cv-phase p-${phase}`} data-testid="cv-phase" data-phase={phase}>
        <small>
          ROUND <b data-testid="cv-round">{Math.min(m.round, m.roundCap)}</b> / {m.roundCap}
        </small>
        <strong>{phaseLabel}</strong>
        <span className="cv-clock" data-testid="cv-clock" data-low={phase === 'prep' && clockOn && time <= 10 ? '1' : '0'}>
          {timeText}
        </span>
      </div>
      {t ? (
        <div
          role="group"
          className="cv-next"
          data-testid="cv-next-opp"
          aria-label={nextName ? `Next opponent: ${nextName}` : encounter ? `Neutral encounter: ${encounter.name}` : 'Round status'}
        >
          {versus && ['prep', 'locked', 'combat', 'result'].includes(phase) ? (
            <>
              {foeSeatNo !== null ? (
                <Face id={t.ids[foeSeatNo]} size={28} />
              ) : (
                <img src={neutralIcon(versus.neutral!)} alt="" width={28} height={28} />
              )}
              <span>
                <small>{versus.neutral ? 'ENCOUNTER' : phase === 'prep' ? 'NEXT OPPONENT' : 'OPPONENT'}</small>
                <b>{versus.name}</b>
              </span>
              {phase === 'prep' && !on && <PracticeOdds m={m} rival={versus.name.split(' ')[0]} fixed={!!versus.neutral} />}
            </>
          ) : (
            <span>
              <small>RIVALS</small>
              <b>{readyN} alive</b>
            </span>
          )}
        </div>
      ) : (
        foeSeat && (
          <div className="cv-seat foe">
            <b data-testid="cv-foe-integrity">{foeSeat.integrity}</b>
            <i className="cv-bar">
              <u style={{ width: `${(foeSeat.integrity / RULES.integrity) * 100}%` }} />
            </i>
            <span className="who">RIVAL</span>
            <Ico n="integrity" />
          </div>
        )
      )}
      {layout.compact && (
        <Btn
          v="quiet"
          onClick={() => setMenu('panels')}
          data-testid="cv-panels-btn"
          aria-label="Traits, standings, relics and unit details"
        >
          <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
            <path d="M2 2h6v6H2zM10 2h6v6h-6zM2 10h6v6H2zM10 10h6v6h-6z" fill="currentColor" />
          </svg>
          <span className="wd">PANELS ▾</span>
        </Btn>
      )}
      <Btn
        v="quiet"
        className="cv-pause"
        onClick={() => setMenu('pause')}
        data-testid="cv-pause"
        aria-label={on ? 'Menu (the clock keeps running)' : 'Pause menu'}
      >
        {on ? '☰' : '❚❚'}
      </Btn>
    </header>
  );
}
