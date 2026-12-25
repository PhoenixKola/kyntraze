/** The practice lab: two decks face each other over a chosen position. Nothing here pays rewards or touches the record, and its choices are kept apart from the duel menu's. */
import { TIERS, TIER_INFO } from '../ai/brain';
import { ALL_DECKS, type Deck } from '../content/decks';
import { toDeck } from '../collection/economy';
import { SCENARIOS, scenarioById } from '../tutorial/scenarios';
import type { Lab as LabSave, LegendsSave } from '../save/save';
import { heroNames } from './DeckChooser';
import { Page, Painting, Seg, artUrl } from './Kit';

const SPEED = [
  { value: 'normal' as const, label: 'Normal' },
  { value: 'fast' as const, label: 'Fast' },
  { value: 'instant' as const, label: 'Instant' },
];

/** One side of the table: the champion standing there, the deck's name, and every deck as a picture you can press. */
function Side({
  tone,
  title,
  deck,
  decks,
  onPick,
  testId,
}: {
  tone: 'you' | 'foe';
  title: string;
  deck: Deck;
  decks: readonly Deck[];
  onPick: (id: string) => void;
  testId: string;
}) {
  return (
    <section className={`corner ${tone} ${deck.heroes[0]}`} aria-label={title}>
      <Painting hero={deck.heroes[0]} />
      <div>
        <header>
          <small>{title}</small>
          <h2 data-testid={`${testId}-name`}>{deck.name}</h2>
          <p>{heroNames(deck)}</p>
        </header>
        <div className="lm-thumbs" role="radiogroup" aria-label={title} data-testid={testId} data-value={deck.id}>
          {decks.map(d => (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={d.id === deck.id}
              className={`${d.heroes[0]} ${d.id === deck.id ? 'on' : ''}`}
              onClick={() => onPick(d.id)}
              title={`${d.name}: ${heroNames(d)}`}
              data-testid={`${testId}-${d.id}`}
            >
              <img src={artUrl(`cards/${d.heroes[1] ? `${d.heroes[1]}_champion` : d.champion}`)} alt="" draggable={false} />
              {d.heroes[1] && <img className="half" src={artUrl(`cards/${d.champion}`)} alt="" draggable={false} />}
              <span>{d.name}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Lab({
  save,
  onChange,
  onStart,
  onPreview,
  onBack,
}: {
  save: LegendsSave;
  onChange: (lab: LabSave) => void;
  onStart: (you: Deck, foe: Deck, lab: LabSave) => void;
  onPreview: () => void;
  onBack: () => void;
}) {
  const lab = save.lab,
    mine: Deck[] = [...save.decks.map(toDeck), ...ALL_DECKS],
    you = mine.find(d => d.id === lab.deck) ?? mine[0],
    foe = ALL_DECKS.find(d => d.id === lab.foe) ?? ALL_DECKS[1],
    scenario = scenarioById(lab.scenario);
  return (
    <Page
      testId="lg-lab"
      title="Practice Lab"
      sub="Every card is allowed. No rewards, no record."
      onBack={onBack}
      backTestId="lg-lab-back"
      art="lab_bg"
      className="lm-lab"
      right={
        <button type="button" className="kz-b" onClick={onPreview} data-testid="lg-lab-preview">
          Look through every card
        </button>
      }
      foot={
        <button
          type="button"
          className="kz-b primary"
          onClick={() => onStart(you, foe, lab)}
          data-testid="lg-lab-start"
          data-pad-default
          data-pad-start
        >
          Start practice
        </button>
      }
    >
      <Side tone="you" title="You play" deck={you} decks={mine} onPick={deck => onChange({ ...lab, deck })} testId="lg-lab-deck" />
      <section className="plan" aria-label="Setup">
        <h2 id="lg-lab-scenario-l">Where does it begin?</h2>
        <div
          className="moments"
          role="radiogroup"
          aria-labelledby="lg-lab-scenario-l"
          data-testid="lg-lab-scenario"
          data-value={scenario.id}
        >
          {SCENARIOS.map(s => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={s.id === scenario.id}
              className={s.id === scenario.id ? 'on' : ''}
              onClick={() => onChange({ ...lab, scenario: s.id })}
              data-testid={`lg-lab-scenario-${s.id}`}
            >
              <b>{s.name}</b>
              <small>{s.blurb}</small>
            </button>
          ))}
        </div>
        <Seg
          label="Opponent"
          value={lab.tier}
          onChange={tier => onChange({ ...lab, tier })}
          testId="lg-lab-tier"
          options={TIERS.map(t => ({ value: t, label: TIER_INFO[t].name }))}
          note={TIER_INFO[lab.tier].blurb}
        />
        <Seg label="Speed" value={lab.speed} onChange={speed => onChange({ ...lab, speed })} testId="lg-lab-speed" options={SPEED} />
      </section>
      <Side tone="foe" title="You face" deck={foe} decks={ALL_DECKS} onPick={f => onChange({ ...lab, foe: f })} testId="lg-lab-foe" />
    </Page>
  );
}
