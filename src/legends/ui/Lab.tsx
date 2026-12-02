/** The practice lab: choose your deck, the opponent and how hard it thinks, a known position and the speed. Nothing here pays rewards or touches the record, and its choices are kept apart from the duel menu's. */
import { useEffect } from 'react';
import { Select } from '../../app/ui/Select';
import { TIERS, TIER_INFO } from '../ai/brain';
import { CARD } from '../content/cards';
import { ALL_DECKS, type Deck } from '../content/decks';
import { toDeck } from '../collection/economy';
import { SCENARIOS, scenarioById } from '../tutorial/scenarios';
import type { Lab as LabSave, LegendsSave } from '../save/save';
import { ART } from '../content/artList';
import { CardFace, artUrl } from './Card';

export function Lab({ save, onChange, onStart, onPreview, onBack }: { save: LegendsSave; onChange: (lab: LabSave) => void; onStart: (you: Deck, foe: Deck, lab: LabSave) => void; onPreview: () => void; onBack: () => void }) {
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement | null)?.closest?.('.kt-select.open')) { e.preventDefault(); onBack(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onBack]);
  const lab = save.lab, mine: Deck[] = [...save.decks.map(toDeck), ...ALL_DECKS], you = mine.find(d => d.id === lab.deck) ?? mine[0], foe = ALL_DECKS.find(d => d.id === lab.foe) ?? ALL_DECKS[1], scenario = scenarioById(lab.scenario);
  const deckChoices = (list: readonly Deck[]) => list.map(d => ({ value: d.id, label: d.name, hint: d.heroes.map(h => CARD[`${h}_champion`].name.split(',')[0]).join(' and ') }));
  return <main className="lg-lab" data-testid="lg-lab">
    <div className="lg-lab-bg" aria-hidden="true" style={ART.has('lab_bg') ? { backgroundImage: `url(${artUrl('lab_bg')})` } : undefined}/>
    <header><button type="button" className="lg-btn quiet" onClick={onBack} data-testid="lg-lab-back" data-pad-cancel>← LEGENDS TITLE</button><div><h1>PRACTICE LAB</h1><p>Every card is allowed. No rewards, no record. Rehearse a moment, or play a whole duel at the speed you like.</p></div></header>
    <section className="lg-lab-grid">
      <div className="pick"><Select label="Your deck" value={you.id} onChange={deck => onChange({ ...lab, deck })} testId="lg-lab-deck" choices={deckChoices(mine)}/><div className="face"><CardFace card={you.champion} className="deck"/></div></div>
      <div className="pick"><Select label="Opponent deck" value={foe.id} onChange={f => onChange({ ...lab, foe: f })} testId="lg-lab-foe" choices={deckChoices(ALL_DECKS)}/><div className="face"><CardFace card={foe.champion} className="deck"/></div></div>
      <div className="pick wide"><Select label="Opponent difficulty" value={lab.tier} onChange={tier => onChange({ ...lab, tier })} testId="lg-lab-tier" choices={TIERS.map(t => ({ value: t, label: TIER_INFO[t].name, hint: TIER_INFO[t].blurb }))}/>
        <Select label="Starting position" value={scenario.id} onChange={s => onChange({ ...lab, scenario: s })} testId="lg-lab-scenario" choices={SCENARIOS.map(s => ({ value: s.id, label: s.name, hint: s.blurb }))}/>
        <Select label="Animation speed" value={lab.speed} onChange={speed => onChange({ ...lab, speed })} testId="lg-lab-speed" choices={[{ value: 'normal' as const, label: 'Normal', hint: 'Full presentation' }, { value: 'fast' as const, label: 'Fast', hint: 'About twice as quick' }, { value: 'instant' as const, label: 'Instant', hint: 'Results only' }]}/></div>
    </section>
    <footer><button type="button" className="lg-btn primary" onClick={() => onStart(you, foe, lab)} data-testid="lg-lab-start" data-pad-default>START PRACTICE</button><button type="button" className="lg-btn" onClick={onPreview} data-testid="lg-lab-preview">PREVIEW EVERY CARD</button></footer>
  </main>;
}
