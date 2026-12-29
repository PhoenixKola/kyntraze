/** "Win this round": the page with the tables, the plate beside a table in play, and its end. */
import { useState, type CSSProperties } from 'react';
import type { DuelController } from '../presentation/controller';
import { PUZZLES, type Puzzle } from '../tutorial/puzzles';
import { Page, Painting } from './Kit';
import { Verdict } from './Verdict';

export interface PuzzleEnd {
  puzzle: Puzzle;
  onRetry: () => void;
  onNext: (() => void) | null;
}
const LEVEL = ['', 'Easy', 'Medium', 'Hard'];

export function Puzzles({ done, onPick, onBack }: { done: readonly string[]; onPick: (p: Puzzle) => void; onBack: () => void }) {
  const next = PUZZLES.find(p => !done.includes(p.id)) ?? PUZZLES[0];
  return (
    <Page
      testId="lg-puzzles"
      title="Win this round"
      sub={`${done.length} of ${PUZZLES.length} solved. One table, one hand, one attack.`}
      onBack={onBack}
      backTestId="lg-puzzles-back"
      art="lab_bg"
      className="lm-puz"
    >
      <div className="tables" role="group" aria-label="Puzzles">
        {PUZZLES.map((p, i) => (
          <button
            key={p.id}
            type="button"
            className={`${p.hero} ${done.includes(p.id) ? 'done' : ''} ${p === next ? 'next' : ''}`}
            style={{ '--i': i } as CSSProperties}
            onClick={() => onPick(p)}
            data-testid={`lg-puzzle-${p.id}`}
            autoFocus={p === next}
            {...(p === next ? { 'data-pad-default': true } : {})}
          >
            <span className="pic" aria-hidden="true">
              <Painting hero={p.hero} />
            </span>
            <span className="say">
              <b>{p.name}</b>
              <small>
                {LEVEL[p.level]}
                {done.includes(p.id) ? ' · solved' : ''}
              </small>
            </span>
            <i aria-hidden="true">{done.includes(p.id) ? '✓' : i + 1}</i>
          </button>
        ))}
      </div>
    </Page>
  );
}

/** beside the table: what has to happen, a hint for those who want one, and a fresh start */
export function PuzzlePlate({ end }: { end: PuzzleEnd }) {
  const [hint, setHint] = useState(false);
  return (
    <aside className="lg-puz" data-testid="lg-puzzle-plate">
      <b>Win this round</b>
      <button type="button" onClick={() => setHint(h => !h)} aria-expanded={hint} data-testid="lg-puzzle-hint">
        Hint
      </button>
      <button type="button" onClick={end.onRetry} data-testid="lg-puzzle-retry">
        Start again
      </button>
      {hint && (
        <p role="status" data-testid="lg-puzzle-hint-text">
          {end.puzzle.hint}
        </p>
      )}
    </aside>
  );
}

export function PuzzleResult({
  ctl,
  end,
  hero,
  onLeave,
}: {
  ctl: DuelController;
  end: PuzzleEnd;
  hero: string | null;
  onLeave: () => void;
}) {
  const won = !ctl.missed,
    left = ctl.view.players[1].core,
    onward = won && end.onNext;
  return (
    <Verdict
      outcome={won ? 'won' : 'lost'}
      label="Puzzle result"
      title={won ? 'Solved' : 'Not this time'}
      hero={hero ?? `${end.puzzle.hero}_champion`}
      line={
        won ? (
          <>
            <b>{end.puzzle.name}.</b> {end.onNext ? 'The next table is ready.' : 'That was the last table.'}
          </>
        ) : (
          `The enemy Core still has ${left}. This table can be won, however they block.`
        )
      }
      stats={[]}
      actions={
        <>
          {onward && (
            <button type="button" className="kz-b primary" onClick={onward} data-testid="lg-puzzle-next" data-pad-default autoFocus>
              Next puzzle
            </button>
          )}
          <button
            type="button"
            className={`kz-b ${onward ? '' : 'primary'}`}
            onClick={end.onRetry}
            data-testid="lg-puzzle-replay"
            {...(onward ? {} : { 'data-pad-default': true, autoFocus: true })}
          >
            {won ? 'Play it again' : 'Try again'}
          </button>
          <button type="button" className="kz-b" onClick={onLeave} data-testid="lg-puzzle-leave" data-pad-cancel>
            All puzzles
          </button>
        </>
      }
    />
  );
}
