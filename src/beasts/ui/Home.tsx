/** The Beasts home: the road goes on in a painted plate with the keeper's own creatures on it; everything else is a tag beside it. */
import type { CSSProperties, ReactNode } from 'react';
import type { Journal } from '../core/progress';
import { STARTERS } from '../content/species';
import { completionPct, chapterOf } from '../core/session';
import { ZONE_BY_ID } from '../content/campaign';
import { bArt } from './kit';
import { BackBtn, Standing, landOf, pic } from './Page';
import { ArtCover } from '../../ui/ArtCover';
import { useExitLabel } from '../../ui/exitLabel';
import { useEscapeBack } from '../../ui/useEscapeBack';

export function Home({
  journal,
  unlockAll,
  onContinue,
  onNew,
  onDuel,
  onTower,
  onRecords,
  onOptions,
  onExit,
  onAtlas,
}: {
  journal: Journal | null;
  unlockAll: boolean;
  onContinue: () => void;
  onNew: () => void;
  onDuel: () => void;
  onTower: () => void;
  onRecords: () => void;
  onOptions: () => void;
  onExit: () => void;
  onAtlas: () => void;
}) {
  const exitLabel = useExitLabel();
  useEscapeBack(true, onExit);
  const tag = (id: string, name: string, say: ReactNode, go: () => void, wait?: string) => (
    <button
      type="button"
      className="bm-tag"
      onClick={() => {
        if (!wait) go();
      }}
      aria-disabled={wait ? true : undefined}
      data-why={wait}
      data-testid={id}
    >
      <b>{name}</b>
      <small>{wait ?? say}</small>
    </button>
  );
  const plate = (
    id: string,
    scene: string,
    team: { species: string; rare?: true }[],
    name: string,
    say: ReactNode,
    go: () => void,
    done?: number,
  ) => (
    <button type="button" className="bm-plate" onClick={go} data-pad-default data-testid={id} style={{ '--p': done ?? 0 } as CSSProperties}>
      <i style={pic(scene)} aria-hidden="true" />
      <Standing team={team} />
      <span className="say">
        <b>{name}</b>
        <small>{say}</small>
        {done !== undefined && <em>{done}%</em>}
      </span>
    </button>
  );
  return (
    <main className="bm bm-home" data-testid="bs-home" aria-label="Fracture Beasts">
      <div className="bm-bg" style={pic(bArt('key/title.webp'))} aria-hidden="true" />
      <div className="bm-motes" aria-hidden="true">
        {Array.from({ length: 22 }, (_, i) => (
          <i
            key={i}
            style={
              {
                '--x': `${(i * 47) % 100}%`,
                '--d': `${9 + ((i * 7) % 9)}s`,
                '--s': `${(i * 1.3) % 9}s`,
                '--z': `${0.3 + ((i * 13) % 10) / 10}em`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <header className="bm-head">
        <BackBtn onClick={onExit} label={exitLabel} testId="bs-exit" />
        <div className="bm-right">
          <button type="button" className="kz-b" onClick={onOptions} data-testid="bs-options">
            Options
          </button>
        </div>
      </header>
      <div className="bm-logo">
        <h1>
          <small>Fracture</small> <strong>Beasts</strong>
        </h1>
        <p>Discover them. Befriend them. Watch them become more.</p>
      </div>
      {journal
        ? plate(
            'bs-continue',
            landOf(journal.zone),
            journal.team,
            'Continue Journey',
            <>
              {ZONE_BY_ID[journal.zone].name} · Chapter {chapterOf(journal)} · {journal.keeper.name}
            </>,
            onContinue,
            completionPct(journal),
          )
        : plate(
            'bs-new',
            bArt('bg/meadow.webp'),
            STARTERS.map(species => ({ species })),
            'Begin Your Journey',
            'Choose a partner and step into the Haven',
            onNew,
          )}
      <nav className="bm-tags" aria-label="Fracture Beasts menu">
        {journal && tag('bs-new', 'New Journey', 'Start over', onNew)}
        {tag('bs-duel', 'Friend Duel', 'Online or practice', onDuel)}
        {tag(
          'bs-tower-open',
          'Echo Tower',
          journal?.tower.run
            ? `Floor ${journal.tower.run.floor} waits`
            : journal?.tower.best
              ? `Best: floor ${journal.tower.best}`
              : 'Climb with your team',
          onTower,
          journal ? undefined : 'After you begin',
        )}
        {tag('bs-atlas-home', 'Field Journal', 'Creatures, realms, quests', onAtlas, journal ? undefined : 'After you begin')}
        {tag('bs-records', 'Records', 'All you have done', onRecords, journal ? undefined : 'After you begin')}
      </nav>
      {unlockAll && (
        <p className="bm-test" data-testid="bs-unlock">
          Unlock-all test journal, kept apart from your own.
        </p>
      )}
      <ArtCover />
    </main>
  );
}
