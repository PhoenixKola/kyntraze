/** The Convergence home: a hive of painted doors over the table where the four heroes wait. */
import type { CSSProperties, ReactNode } from 'react';
import type { Progress } from '../core/progress';
import { useEscapeBack } from '../../ui/useEscapeBack';
import { UNITS } from '../content/units';
import { lessonStatus } from './Academy';
import { ArtCover } from '../../ui/ArtCover';
import { cvArt } from './kit';
import { BackBtn, bg } from './Page';
import { ordinal } from './Standings';

export type Door = 'setup' | 'academy' | 'practice' | 'online' | 'compendium' | 'records';
interface HomeProps {
  pr: Progress;
  tables: number;
  why?: string;
  failed: boolean;
  unlockAll: boolean;
  exitLabel: string;
  onExit: () => void;
  onGo: (d: Door) => void;
  onOptions: () => void;
  /** a tournament that can be continued */ left: { round: number; integrity: number } | null;
  onResume: () => void;
  children: ReactNode;
}
export function Home({ pr, tables, why, failed, unlockAll, exitLabel, onExit, onGo, onOptions, left, onResume, children }: HomeProps) {
  const st = lessonStatus(pr);
  useEscapeBack(true, onExit);
  const door = (id: Door, cls: string, testId: string, art: string, name: string, say: ReactNode, wait?: string) => (
    <button
      type="button"
      className={`cm-door ${cls}`}
      onClick={() => onGo(id)}
      aria-disabled={wait ? true : undefined}
      data-why={wait}
      data-testid={testId}
      {...(id === 'setup' ? { 'data-pad-default': true } : {})}
    >
      <i style={bg(cvArt(art))} aria-hidden="true" />
      <span>
        <b>{name}</b>
        <small>{say}</small>
      </span>
    </button>
  );
  return (
    <main className="cm cm-home" data-testid="cv-menu" aria-label="Fracture Convergence" data-unlock={unlockAll ? '1' : '0'}>
      <div className="cm-bg" style={bg(cvArt('key.webp'))} aria-hidden="true" />
      <header className="cm-head">
        <BackBtn onClick={onExit} label={exitLabel} testId="cv-back" />
        <div className="cm-right">
          {pr.crest !== 'none' && <img className="cm-crest" src={cvArt(`cosmetics/${pr.crest}.webp`)} alt="" />}
          <dl className="cm-tally" aria-label="Your record">
            <div>
              <dt>{pr.played === 1 ? 'tournament' : 'tournaments'}</dt>
              <dd data-testid="cv-rec-played">{pr.played}</dd>
            </div>
            <div>
              <dt>won</dt>
              <dd>{pr.firstPlaces}</dd>
            </div>
            <div>
              <dt>best</dt>
              <dd>{pr.best ? ordinal(pr.best) : '–'}</dd>
            </div>
          </dl>
          <button type="button" className="kz-b" onClick={onOptions} data-testid="cv-options-btn">
            Options
          </button>
        </div>
      </header>
      <div className="cm-logo">
        <h1>
          <small>Fracture</small> <strong>Convergence</strong>
        </h1>
        <p>Draft your team. Place it on the board. Then watch the fight you built.</p>
      </div>
      <nav className="cm-hive" aria-label="Play and learn" style={{ '--done': st.done } as CSSProperties}>
        {door(
          'setup',
          'play',
          'cv-play',
          'home/play.webp',
          'Play tournament',
          pr.played ? 'Outlast seven rival conductors.' : 'Your first tournament: outlast seven rivals.',
          why,
        )}
        {door(
          'academy',
          `academy ${st.done ? '' : 'new'}`,
          'cv-academy-btn',
          'academy/hall.webp',
          'Academy',
          st.done === 0 ? 'New? Start here' : `${st.done} of 6 lessons done`,
          why,
        )}
        {door('practice', 'practice', 'cv-practice-btn', 'home/practice.webp', 'Practice', 'Test any fight', why)}
        {door(
          'online',
          'online',
          'cv-online-btn',
          'online/lobby.webp',
          'Play with friends',
          tables ? `${tables} ${tables === 1 ? 'table' : 'tables'} played` : 'Up to 8 players',
          why,
        )}
        {door('compendium', 'compendium', 'cv-compendium-btn', 'units/leviathan.webp', 'Compendium', `${UNITS.length} units, every relic`)}
        {door('records', 'records', 'cv-records-btn', 'records/hall.webp', 'Hall of Conductors', `${pr.badges.length} of 12 badges`)}
      </nav>
      {left && !why && (
        <button type="button" className="kz-b primary cm-resume" onClick={onResume} data-testid="cv-resume-run">
          <b>Continue tournament</b>
          <small>
            Round {left.round}, {left.integrity} Integrity
          </small>
        </button>
      )}
      {(failed || unlockAll) && (
        <div className="cm-notes">
          {failed && <p role="alert">The battle art could not be loaded. Check your connection and re-enter this mode.</p>}
          {unlockAll && <p>Unlock-all test save: cosmetics only, kept apart from your own.</p>}
        </div>
      )}
      {children}
      <ArtCover />
    </main>
  );
}
