/** The Fracture Legends home: the duel waits with your deck's champion, the two journeys beside it, everything else on one shelf. */
import type { CSSProperties } from 'react';
import { isUnlockAll } from '../../core/profileStore';
import { ArtCover } from '../../ui/ArtCover';
import { useExitLabel } from '../../ui/exitLabel';
import { findDeck } from '../collection/economy';
import { LESSONS } from '../tutorial/lessons';
import { PUZZLES } from '../tutorial/puzzles';
import type { LegendsSave } from '../save/save';
import type { Kept } from '../save/suspended';
import { deckById } from '../content/decks';
import { Ic, Painting, bgOf, lgArt } from './Kit';

export type Door = 'duel' | 'adventure' | 'online' | 'academy' | 'puzzles' | 'library' | 'lab' | 'champions' | 'rules' | 'options';

export function Home({
  save,
  everything,
  note,
  onNote,
  onOpen,
  onExit,
  kept,
  onResume,
  rootRef,
}: {
  save: LegendsSave;
  everything: boolean;
  note: string;
  onNote: (s: string) => void;
  onOpen: (d: Door) => void;
  onExit: () => void;
  /** an ordinary duel left half way */ kept: Kept | null;
  onResume: () => void;
  rootRef: React.RefObject<HTMLElement | null>;
}) {
  const exitLabel = useExitLabel(),
    r = save.record,
    run = save.adventure.run,
    live = !!run && !run.result,
    won = save.adventure.profile.victories,
    done = LESSONS.filter(l => save.academy.done.includes(l.id)).length,
    deck = findDeck(save, save.deck);
  const art = (n: string): CSSProperties => ({ backgroundImage: `url(${lgArt(n)})` });
  const shelf: [Door, string, string, string, string, string][] = [
    ['library', 'rs_shard', 'Collection', everything ? 'Every card is yours' : `${save.shards} Echo Shards`, 'lg-library-open', 'lib_bg'],
    ['champions', 'ra_champion', 'Champions', 'Forms and fusions', 'lg-champions-open', 'arena_kai'],
    [
      'academy',
      'ac_confirm',
      'Academy',
      save.academy.graduated ? 'Graduated' : `${done} of ${LESSONS.length} lessons`,
      'lg-academy-open',
      'academy_bg',
    ],
    ['puzzles', 'ac_attack', 'Puzzles', `${save.puzzles.length} of ${PUZZLES.length} solved`, 'lg-puzzles-open', 'lesson_5'],
    ['lab', 'ac_react', 'Practice Lab', 'Try any moment', 'lg-lab-open', 'lab_bg'],
    ['rules', 'st_oath', 'Rules', 'How a duel works', 'lg-rules-open', 'tutor'],
  ];
  return (
    <main ref={rootRef} className="lm lm-home" data-testid="lg-title">
      <div className="lm-bg" aria-hidden="true" style={bgOf('key_title')} />
      <section className="lm-home-col">
        <header>
          <h1>Fracture Legends</h1>
          {isUnlockAll() && <p data-testid="lg-unlocked">Everything unlocked, in a separate save</p>}
        </header>
        <nav aria-label="Fracture Legends">
          <button
            type="button"
            className={`lm-door duel ${deck.heroes[0]}`}
            onClick={() => onOpen('duel')}
            data-testid="lg-duel-open"
            data-pad-default
            data-pad-start
          >
            <span className="art" style={art('tile_duel')} aria-hidden="true" />
            <Painting hero={deck.heroes[0]} />
            <span className="say">
              <b>Duel</b>
              <small>
                {deck.name}
                {r.wins || r.losses || r.draws ? ` · ${r.wins} won, ${r.losses} lost${r.draws ? `, ${r.draws} drawn` : ''}` : ''}
              </small>
            </span>
          </button>
          {kept && (
            <button type="button" className="kz-b primary lm-resume" onClick={onResume} data-testid="lg-resume-duel">
              <b>Continue duel</b>
              <small>
                Round {kept.round} against {deckById(kept.opponent)?.name ?? 'the computer'}
              </small>
            </button>
          )}
          <button
            type="button"
            className={`lm-door ${live ? 'live' : ''}`}
            onClick={() => onOpen('adventure')}
            data-testid="lg-adventure-open"
          >
            <span className="art" style={art('tile_paths')} aria-hidden="true" />
            <span className="say">
              <b>The Fractured Paths</b>
              <small>
                {live
                  ? `Chapter ${run.chapter} of 5 is waiting`
                  : won
                    ? `${won} won · a new route every run`
                    : 'A card adventure in five realms'}
              </small>
            </span>
          </button>
          <button type="button" className="lm-door" onClick={() => onOpen('online')} data-testid="lg-online-open">
            <span className="art" style={art('tile_online')} aria-hidden="true" />
            <span className="say">
              <b>Online duels</b>
              <small>Play a friend with a code</small>
            </span>
          </button>
          <div className="lm-shelf">
            {shelf.map(([id, icon, title, line, test, pic]) => (
              <button key={id} type="button" onClick={() => onOpen(id)} data-testid={test}>
                <span className="pic" style={bgOf(pic)} aria-hidden="true" />
                <Ic n={icon} />
                <span className="say">
                  <b>{title}</b>
                  <small>{line}</small>
                </span>
              </button>
            ))}
          </div>
        </nav>
        <footer>
          <button type="button" className="lm-back" onClick={onExit} data-testid="lg-back" data-pad-cancel>
            <i aria-hidden="true" />
            <span>{exitLabel}</span>
          </button>
          <button type="button" className="kz-b" onClick={() => onOpen('options')} data-testid="lg-options-open">
            Options
          </button>
        </footer>
      </section>
      {note && (
        <p className="lm-note" role="alert">
          {note}
          <button type="button" onClick={() => onNote('')} aria-label="Dismiss">
            ×
          </button>
        </p>
      )}
      <ArtCover />
    </main>
  );
}
