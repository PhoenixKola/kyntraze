/** The practice lab: choose your deck, the opponent and how hard it thinks, a known position and the speed. Nothing here pays rewards or touches the record, and its choices are kept apart from the duel menu's. */
import { useEffect } from 'react';
import { TIERS, TIER_INFO } from '../ai/brain';
import { CARD } from '../content/cards';
import { ALL_DECKS, type Deck } from '../content/decks';
import { toDeck } from '../collection/economy';
import { SCENARIOS, scenarioById } from '../tutorial/scenarios';
import type { Lab as LabSave, LegendsSave } from '../save/save';
import { ART } from '../content/artList';
import { CardFace } from './Card';
import { artUrl, Medal, Seg } from './Kit';

const GEMS: Record<string, string> = { initiate: '◆', adept: '◆◆', ascendant: '◆◆◆' };
const SPEED = [{ value: 'normal' as const, label: 'Normal', hint: 'Full presentation', glyph: '›' }, { value: 'fast' as const, label: 'Fast', hint: 'About twice as quick', glyph: '››' }, { value: 'instant' as const, label: 'Instant', hint: 'Results only', glyph: '›››' }];
const heroNames = (d: Deck) => d.heroes.map(h => CARD[`${h}_champion`].name.split(',')[0]).join(' + ');

/** One side of the table: the champion card, the deck's name, and every deck as a thumbnail you can press. */
function Side({ tone, title, deck, decks, onPick, testId }: { tone: 'you' | 'foe'; title: string; deck: Deck; decks: readonly Deck[]; onPick: (id: string) => void; testId: string }) {
  return <section className={`lgf-lab-side ${tone}`} aria-label={title}>
    <header><small>{title}</small><h2 data-testid={`${testId}-name`}>{deck.name}</h2><p>{heroNames(deck)}</p></header>
    <div className="face"><CardFace card={deck.champion} className="deck"/></div>
    <div className="lgf-decks" role="radiogroup" aria-label={title} data-testid={testId} data-value={deck.id}>{decks.map(d => <button key={d.id} type="button" role="radio" aria-checked={d.id === deck.id} className={d.id === deck.id ? 'on' : ''} onClick={() => onPick(d.id)} title={`${d.name}: ${heroNames(d)}`} data-testid={`${testId}-${d.id}`}>
      <img src={artUrl(`cards/${d.champion}`)} alt="" draggable={false} loading="lazy"/><b>{d.name}</b></button>)}</div>
  </section>;
}

export function Lab({ save, onChange, onStart, onPreview, onBack }: { save: LegendsSave; onChange: (lab: LabSave) => void; onStart: (you: Deck, foe: Deck, lab: LabSave) => void; onPreview: () => void; onBack: () => void }) {
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onBack(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onBack]);
  const lab = save.lab, mine: Deck[] = [...save.decks.map(toDeck), ...ALL_DECKS], you = mine.find(d => d.id === lab.deck) ?? mine[0], foe = ALL_DECKS.find(d => d.id === lab.foe) ?? ALL_DECKS[1], scenario = scenarioById(lab.scenario);
  return (
    <main className="lg-lab lgf-lab" data-testid="lg-lab">
      <div className="lg-lab-bg" aria-hidden="true" style={ART.has('lab_bg') ? { backgroundImage: `url(${artUrl('lab_bg')})` } : undefined} />
      <header className="lgf-lab-head">
        <button type="button" className="lg-btn quiet" onClick={onBack} data-testid="lg-lab-back" data-pad-cancel>
          ← LEGENDS TITLE
        </button>
        <div>
          <small>FRACTURE LEGENDS</small>
          <h1>PRACTICE LAB</h1>
          <p>Every card is allowed. No rewards, no record. Rehearse a moment, or play a whole duel at the speed you like.</p>
        </div>
      </header>
      <div className="lgf-lab-grid">
        <Side tone="you" title="YOUR DECK" deck={you} decks={mine} onPick={deck => onChange({ ...lab, deck })} testId="lg-lab-deck" />
        <section className="lgf-lab-mid" aria-label="Setup">
          <Seg
            label="Opponent difficulty"
            value={lab.tier}
            onChange={tier => onChange({ ...lab, tier })}
            testId="lg-lab-tier"
            options={TIERS.map(t => ({ value: t, label: TIER_INFO[t].name, glyph: GEMS[t] }))}
            note={TIER_INFO[lab.tier].blurb}
          />
          <div className="lg-field">
            <span className="lg-fl" id="lg-lab-scenario-l">
              Starting position
            </span>
            <div className="lgf-scen" role="radiogroup" aria-labelledby="lg-lab-scenario-l" data-testid="lg-lab-scenario" data-value={scenario.id}>
              {SCENARIOS.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={s.id === scenario.id}
                  className={s.id === scenario.id ? 'on' : ''}
                  onClick={() => onChange({ ...lab, scenario: s.id })}
                  data-testid={`lg-lab-scenario-${s.id}`}
                >
                  <i>{i + 1}</i>
                  <span>
                    <b>{s.name}</b>
                    <small>{s.blurb}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <Seg label="Animation speed" value={lab.speed} onChange={speed => onChange({ ...lab, speed })} testId="lg-lab-speed" options={SPEED} />
        </section>
        <Side tone="foe" title="OPPONENT DECK" deck={foe} decks={ALL_DECKS} onPick={f => onChange({ ...lab, foe: f })} testId="lg-lab-foe" />
      </div>
      <footer className="lgf-lab-foot">
        <button type="button" className="lg-btn primary big" onClick={() => onStart(you, foe, lab)} data-testid="lg-lab-start" data-pad-default>
          <Medal n="play" size="sm" />
          START PRACTICE
        </button>
        <button type="button" className="lg-btn big" onClick={onPreview} data-testid="lg-lab-preview">
          <Medal n="preview" size="sm" />
          PREVIEW EVERY CARD
        </button>
      </footer>
    </main>
  );
}
