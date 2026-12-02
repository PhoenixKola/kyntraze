/** Rules and options, shared by the Legends title and the duel's menu. */
import { Select } from '../../app/ui/Select';
import { TIERS, TIER_INFO } from '../ai/brain';
import { KEYWORDS } from '../content/cards';
import { RULES } from '../core/types';
import type { Settings, Speed } from '../save/save';

export function Rules() {
  return <div className="lg-rules" data-testid="lg-rules">
    <section><h3>The goal</h3><p>Bring the opposing Core from {RULES.core} to 0. If both fall at the same moment, the Core that is less broken wins; an exact tie, or reaching round {RULES.rounds}, is a draw. Needing to draw from an empty deck loses.</p></section>
    <section><h3>Fracture Surge</h3><p>From round {RULES.surge}, the table fractures: at the start of each round both Cores take damage, 1 in round {RULES.surge} and 1 more every round after. Stalling cannot win, so duels end in about a dozen rounds.</p></section>
    <section><h3>Energy</h3><p>Your energy grows by 1 each round, up to {RULES.energyMax}, and refills. Up to {RULES.reserveMax} unspent energy is banked as <b>reserve</b>, which pays only for Techniques and is spent first.</p></section>
    <section><h3>Rounds and turns</h3><p>Each round one player holds the <b>attack token</b>; it alternates. Players take turns: play one card, attack, or pass. Two passes in a row end the round. You draw 1 card each new round (hand limit {RULES.handMax}). Your champion and its familiar always lie within the first {RULES.call} cards you will see, and the opening hand counts.</p></section>
    <section><h3>Attacking</h3><p>The token holder sends 1 to {RULES.slots} ready units, once per round. The defender may give each attacker one ready blocker. Both sides may then answer with Reactive Techniques. Attackers and blockers strike at the same moment; unblocked attackers hit the Core. A lane stays blocked even if its blocker leaves.</p></section>
    <section><h3>Techniques</h3><p><b>Deliberate</b> Techniques are played on your turn and can be answered. <b>Reactive</b> ones only answer an attack or another Technique. When both players pass, the answers resolve newest first. A Technique whose targets are gone does nothing.</p></section>
    <section><h3>Cards</h3><p>Units and champions stand in your {RULES.slots} slots. A <b>Relic</b> equips one ally (one per unit). A <b>Fracture</b> fills your single field slot. Decks have {RULES.deck} cards, at most {RULES.copies} of each and one champion.</p></section>
    <section><h3>Champions</h3><p>Your champion starts in its first state. When the current stage’s conditions are met (both players can see them), <b>awakening</b> is a main action that costs normal energy. It keeps damage, exhaustion, relic and slot, heals nothing, and cannot skip a stage. A champion that leaves the table loses all of it.</p></section>
    <section><h3>Fusion</h3><p>A champion at its highest form may fuse with its own living familiar for {RULES.fusion} normal energy, once per duel. The familiar leaves the table and its slot is held. The Overdrive lasts until the end of the next round; the familiar then returns Exhausted. If the champion falls or leaves while fused, the familiar is lost with it.</p></section>
    <section className="wide"><h3>Keywords</h3><dl>{Object.values(KEYWORDS).map(k => <div key={k.name}><dt>{k.name}</dt><dd>{k.text}</dd></div>)}</dl></section>
    <section className="wide"><h3>Controls</h3><p>Click a card, then its slot or target, then confirm. <kbd>1</kbd>–<kbd>8</kbd> pick a hand card, <kbd>Tab</kbd> moves between choices, <kbd>Enter</kbd> confirms, <kbd>Esc</kbd> cancels or opens the menu, <kbd>A</kbd> attacks, <kbd>W</kbd> awakens, <kbd>F</kbd> fuses, <kbd>P</kbd> passes, <kbd>S</kbd> skips an animation.</p></section>
  </div>;
}
const SPEEDS: { value: Speed; label: string; hint: string }[] = [{ value: 'normal', label: 'Normal', hint: 'Full presentation' }, { value: 'fast', label: 'Fast', hint: 'About twice as quick' }, { value: 'instant', label: 'Instant', hint: 'Results only' }];
export function LegendsOptions({ settings, onSettings }: { settings: Settings; onSettings: (s: Settings) => void }) {
  const check = (key: 'reduced' | 'sound' | 'autoPass' | 'coach', label: string) => <label className="chk"><input type="checkbox" checked={settings[key]} onChange={e => onSettings({ ...settings, [key]: e.target.checked })} data-testid={`lg-opt-${key}`}/>{label}</label>;
  return <div className="lg-options">
    <Select label="Animation speed" value={settings.speed} onChange={speed => onSettings({ ...settings, speed })} testId="lg-opt-speed" choices={SPEEDS}/>
    {check('reduced', 'Reduced flashes and camera shake')}
    {check('sound', 'Duel sound effects')}
    <Select label="Duel effect volume" value={settings.volume} onChange={volume => onSettings({ ...settings, volume })} testId="lg-opt-volume" choices={[{ value: 'full' as const, label: 'Full' }, { value: 'half' as const, label: 'Half' }, { value: 'low' as const, label: 'Low' }]}/>
    {check('autoPass', 'Pass for me when passing is the only possible answer')}
    {check('coach', 'Coach hints: one short tip when a choice matters')}
    <Select label="Opponent difficulty" value={settings.tier} onChange={tier => onSettings({ ...settings, tier })} testId="lg-opt-tier" choices={TIERS.map(t => ({ value: t, label: TIER_INFO[t].name, hint: TIER_INFO[t].blurb }))}/>
    <small>Music and overall volume follow the main Settings screen.</small>
  </div>;
}
