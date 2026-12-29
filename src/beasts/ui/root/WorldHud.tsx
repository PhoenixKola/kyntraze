import type { Journal as JournalData } from '../../core/progress';
import { type ZoneInfo, ZONE_BY_ID } from '../../content/campaign';
import { type Goal, zoneName } from '../goal';
import { chapterOf } from '../../core/session';
import { Coin, CreatureImg, Icon, bArt, nameOf } from '../kit';
import { maxHp } from '../../core/stats';
import { PauseMenu } from '../../../ui/Frame';
import type { Journey } from './useJourney';
import type { WorldActions } from './useWorld';
/** Place, party and the buttons over the map. */
export function WorldHud({
  journey,
  journal,
  world,
  z,
  goal,
}: {
  journey: Journey;
  journal: JournalData;
  world: WorldActions;
  z: ZoneInfo;
  goal: Goal;
}) {
  const { setScreen, setMenu } = journey;
  const { openJournal } = world;
  return (
    <header className="bs-hud">
      <div className="bs-hud-l">
        <b>{z.name}</b>
        <small>
          Chapter {chapterOf(journal)} · {journal.keeper.name}
        </small>
        <button type="button" className="bs-goal" onClick={() => openJournal('quests', 'world')} data-testid="bs-goal">
          <i aria-hidden />
          <span>{goal.text}</span>
          {goal.zone && goal.zone !== journal.zone && <em>{zoneName(goal.zone)}</em>}
        </button>
      </div>
      <div className="bs-hud-r">
        <span className="bs-hud-coins" title="Coins">
          <Coin n={journal.coins} />
        </span>
        {(
          [
            ['party', 'party', 'Party', 'P', () => setScreen('party')],
            ['journal', 'book', 'Journal', 'J', () => openJournal('species', 'world')],
            ['menu', 'cog', 'Menu', 'Esc', () => setMenu(true)],
          ] as const
        ).map(([id, icon, label, k, go]) => (
          <button
            key={id}
            type="button"
            className="bs-hud-btn"
            onClick={go}
            data-testid={`hud-${id}`}
            aria-label={label}
            {...(id === 'menu' ? { 'data-pad-cancel': true } : {})}
          >
            <span>
              <Icon n={icon} size={22} />
            </span>
            <b>
              {label} <kbd>{k}</kbd>
            </b>
          </button>
        ))}
      </div>
    </header>
  );
}

/** The pause menu of the journey. */
export function WorldPause({ journey, journal, world }: { journey: Journey; journal: JournalData; world: WorldActions }) {
  const { menu, setMenu, setScreen, recordsBack, setOpts } = journey;
  const { openJournal } = world;
  return (
    menu && (
      <PauseMenu
        kicker={ZONE_BY_ID[journal.zone].name}
        note={`Chapter ${chapterOf(journal)} · ${journal.keeper.name}`}
        onClose={() => setMenu(false)}
        entries={[
          { id: 'resume', label: 'Resume', hint: 'Back to the adventure.', testId: 'menu-resume', run: () => setMenu(false) },
          {
            id: 'party',
            label: 'Party',
            hint: 'Your team, the storage and their techniques.',
            run: () => {
              setMenu(false);
              setScreen('party');
            },
          },
          {
            id: 'journal',
            label: 'Field Journal',
            hint: 'Species, quests, the atlas and milestones.',
            run: () => {
              setMenu(false);
              openJournal('species', 'world');
            },
          },
          {
            id: 'records',
            label: 'Records',
            hint: 'What you have done on this journey.',
            run: () => {
              setMenu(false);
              recordsBack.current = 'world';
              setScreen('records');
            },
          },
          {
            id: 'options',
            label: 'Options',
            hint: 'Sound, battles, display and backups.',
            testId: 'menu-options',
            run: () => {
              setMenu(false);
              setOpts(true);
            },
          },
          {
            id: 'home',
            label: 'Save and exit',
            hint: 'Your place is kept.',
            testId: 'menu-home',
            run: () => {
              setMenu(false);
              setScreen('home');
            },
          },
        ]}
        art={{ src: bArt(`npc/keeper${journal.keeper.look}.webp`), className: 'bs-pause-keeper' }}
        side={
          <ul className="kz-team" aria-label="Your team">
            {journal.team.map(c => (
              <li key={c.uid} className={c.hp <= 0 ? 'down' : ''}>
                <span className="pic bs-pausepic">
                  <CreatureImg id={c.species} rare={c.rare} className="mini" />
                </span>
                <b>{nameOf(c)}</b>
                <em>Lv {c.level}</em>
                <span className="hp">
                  <u style={{ '--p': c.hp / maxHp(c) } as React.CSSProperties} />
                </span>
              </li>
            ))}
          </ul>
        }
      />
    )
  );
}
