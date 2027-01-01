/** What stands on the table when a round or a lesson is over. */
import type { Tournament } from '../../core/tournament';
import type { FightLog, Match } from '../../core/match';
import { Modal } from '../Trial';
import { neutralAt } from '../../core/pace';
import { Face } from '../Standings';
import { Btn } from '../kit';
import { Act } from '../Page';
import type { BattleResult } from '../../core/battle/shared';
import type { ViewUnit } from '../../presentation/Actor';
import { Meter } from '../Meter';
import { ReportButton } from '../Report';

export function RoundBoard({
  t,
  onWatch,
  onClose,
  spectating,
}: {
  t: Tournament;
  onWatch: (f: FightLog, label: string) => void;
  onClose: () => void;
  spectating: boolean;
}) {
  const m = t.match,
    out = m.outcome ?? m.last?.pairs ?? [],
    round = m.outcome ? m.round : (m.last?.round ?? m.round),
    nm = (s: number) => (s === 0 ? 'You' : t.ids[s].name);
  return (
    <Modal
      title="All fights"
      kicker={`Round ${round}`}
      onClose={onClose}
      actions={
        <button type="button" className="kz-b primary" onClick={onClose} data-pad-default data-testid="cv-board-close">
          {spectating ? 'Continue' : 'Done'}
        </button>
      }
    >
      <ul className="cv-fights" data-testid="cv-fights">
        {out.map((o, i) => {
          const f = m.fights.find(x => x.a === o.a && x.b === o.b && x.neutral === o.neutral),
            label = o.neutral
              ? `${nm(o.a)} vs ${neutralAt(m, round)?.name ?? 'Neutral'}`
              : `${nm(o.a)} vs ${o.b !== null ? nm(o.b) : `${nm(o.a)}'s echo`}`;
          const win = o.winner === null ? 'Draw' : o.neutral ? (o.winner === o.a ? 'Cleared' : 'Failed') : `${nm(o.winner)} won`;
          return (
            <li key={i} className={o.a === 0 || o.b === 0 ? 'mine' : ''}>
              <span className="who">
                <Face id={t.ids[o.a]} you={o.a === 0} size={26} />
                <b>{label}</b>
              </span>
              <span className="res">{win}</span>
              <small>
                {o.neutral
                  ? o.damage[0]
                    ? `−${o.damage[0]} Integrity`
                    : 'no loss'
                  : `${o.b === null ? '' : `${nm(o.a)} −${o.damage[0]} · ${nm(o.b)} −${o.damage[1]}`}${o.b === null ? `−${o.damage[0]} Integrity (echo)` : ''}`}{' '}
                · {Math.round(o.ticks / 20)}s
              </small>
              {f && (
                <Btn v="quiet" onClick={() => onWatch(f, label)} data-testid={`cv-watch-${i}`}>
                  WATCH
                </Btn>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
export function ResultCard({
  m,
  r,
  seats,
  onNext,
  nameOf,
  tournament,
  onBoard,
  online,
}: {
  m: Match;
  r: BattleResult;
  seats: ViewUnit[];
  onNext: () => void;
  nameOf: (s: number) => string;
  tournament: boolean;
  onBoard: () => void;
  online?: { eliminated: boolean; left: number; onContinue: () => void };
}) {
  const L = m.last!,
    you = L.winner === 0 ? 'win' : L.winner !== null || (L.kind === 'neutral' && L.damage[0] > 0) ? 'loss' : 'draw',
    n = L.kind === 'neutral' ? neutralAt(m, L.round) : null,
    foeName = n ? n.name : nameOf(L.foe ?? -1);
  const gain = L.income[0] ?? 0,
    me = m.seats[0],
    lastRound = m.phase !== 'over' && (m.round >= m.roundCap || me.integrity - L.damage[0] <= 0);
  return (
    <section className={`cv-result ${you}`} aria-label="Round result" data-testid="cv-result" data-outcome={you} data-kind={L.kind}>
      <header>
        <strong>{you === 'win' ? 'VICTORY' : you === 'loss' ? 'DEFEAT' : 'DRAW'}</strong>
        <small>
          {n ? `${n.name} · ` : tournament ? `vs ${foeName}${L.echo ? ' (echo of their formation)' : ''} · ` : ''}
          {r.reason === 'cap'
            ? 'Time ran out: decided by remaining health'
            : r.reason === 'draw'
              ? 'Nothing left standing on either side'
              : `Round ${L.round} · ${(r.ticks / 20).toFixed(1)} s`}
        </small>
      </header>
      <Meter r={r} units={seats} names={['YOU', foeName.split(' ')[0].toUpperCase()]} />
      <footer>
        <span className="loss">
          {L.damage[0] > 0 ? `You lose ${L.damage[0]} Integrity` : 'You keep your Integrity'}
          {L.kind === 'pvp' && L.damage[1] > 0 && !L.echo ? ` · ${foeName} loses ${L.damage[1]}` : ''}
          {n && L.winner === 0 ? ' · Reward waiting' : ''}
          {gain > 0 ? ` · +${gain} Aether next planning` : ''}
        </span>
        <ReportButton r={r} units={seats} you={0} menu />
        {tournament && (
          <Act onClick={onBoard} data-testid="cv-allfights">
            All fights
          </Act>
        )}
        {online ? (
          online.eliminated ? (
            <Act main big onClick={online.onContinue} data-testid="cv-ol-continue" data-pad-default>
              Continue
            </Act>
          ) : (
            <span className="cv-nextin" role="timer" data-testid="cv-ol-nextin">
              NEXT ROUND IN {online.left}s
            </span>
          )
        ) : (
          <Act main big onClick={onNext} data-testid="cv-next" data-pad-default>
            {lastRound ? 'Continue' : `Next: round ${m.round + 1}`}
          </Act>
        )}
      </footer>
    </section>
  );
}
export function LessonOver({ m, onExit }: { m: Match; onExit: () => void }) {
  return (
    <div className="cv-scrim over" data-pad-root="">
      <section className="cv-modal end" role="dialog" aria-modal="true" aria-label="Lesson finished">
        <h2>PRACTICE MATCH OVER</h2>
        <p className="cv-lede">{m.winner === 0 ? 'You won the practice rounds.' : 'The practice rival won this time.'}</p>
        <div className="cv-modal-actions">
          <Btn v="primary" onClick={onExit} data-pad-default>
            BACK
          </Btn>
        </div>
      </section>
    </div>
  );
}
