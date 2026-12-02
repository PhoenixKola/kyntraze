/** Rules and options, shared by the Legends title and the duel's menu. */
import { useState, type ReactNode } from 'react';
import { Seg, Switch, Tabs } from './Kit';
import { TIERS, TIER_INFO } from '../ai/brain';
import { KEYWORDS } from '../content/cards';
import { RULES } from '../core/types';
import type { Settings, Speed } from '../save/save';

type Chapter = 'goal' | 'turns' | 'cards' | 'champions' | 'keywords' | 'controls';
const CHAPTERS: { id: Chapter; label: string }[] = [{ id: 'goal', label: 'The goal' }, { id: 'turns', label: 'Turns & attacks' }, { id: 'cards', label: 'Cards' }, { id: 'champions', label: 'Champions' }, { id: 'keywords', label: 'Keywords' }, { id: 'controls', label: 'Controls' }];
/** A short paged field guide; one chapter at a time so nothing needs a long scroll. */
export function Rules() {
  const [ch, setCh] = useState<Chapter>('goal');
  const sec = (title: string, body: ReactNode) => <section className="lg-panel"><h3>{title}</h3><p>{body}</p></section>;
  return <div className="lg-rules" data-testid="lg-rules">
    <Tabs value={ch} onChange={setCh} label="Rules chapters" testPrefix="lg-rules-tab" tabs={CHAPTERS}/>
    <div className="lg-rules-body lgp-scroll">
      {ch === 'goal' && <>
        {sec('The goal', <>Bring the opposing Core from {RULES.core} to 0. If both fall at the same moment, the Core that is less broken wins; an exact tie, or reaching round {RULES.rounds}, is a draw. Needing to draw from an empty deck loses.</>)}
        {sec('Fracture Surge', <>From round {RULES.surge}, the table fractures: at the start of each round both Cores take damage, 1 in round {RULES.surge} and 1 more every round after. Stalling cannot win, so duels end in about a dozen rounds.</>)}
        {sec('Energy', <>Your energy grows by 1 each round, up to {RULES.energyMax}, and refills. Up to {RULES.reserveMax} unspent energy is banked as <b>reserve</b>, which pays only for Techniques and is spent first.</>)}</>}
      {ch === 'turns' && <>
        {sec('Rounds and turns', <>Each round one player holds the <b>attack token</b>; it alternates. Players take turns: play one card, attack, or pass. Two passes in a row end the round. You draw 1 card each new round (hand limit {RULES.handMax}). Your champion and its familiar always lie within the first {RULES.call} cards you will see, and the opening hand counts.</>)}
        {sec('Attacking', <>The token holder sends 1 to {RULES.slots} ready units, once per round. The defender may give each attacker one ready blocker. Both sides may then answer with Reactive Techniques. Attackers and blockers strike at the same moment; unblocked attackers hit the Core. A lane stays blocked even if its blocker leaves.</>)}
        {sec('Techniques', <><b>Deliberate</b> Techniques are played on your turn and can be answered. <b>Reactive</b> ones only answer an attack or another Technique. When both players pass, the answers resolve newest first. A Technique whose targets are gone does nothing.</>)}</>}
      {ch === 'cards' && <>
        {sec('Cards', <>Units and champions stand in your {RULES.slots} slots. A <b>Relic</b> equips one ally (one per unit). A <b>Fracture</b> fills your single field slot. Decks have {RULES.deck} cards, at most {RULES.copies} of each and one champion.</>)}</>}
      {ch === 'champions' && <>
        {sec('Awakening', <>Your champion starts in its first state. When the current stage’s conditions are met (both players can see them), <b>awakening</b> is a main action that costs normal energy. It keeps damage, exhaustion, relic and slot, heals nothing, and cannot skip a stage. A champion that leaves the table loses all of it.</>)}
        {sec('Fusion', <>A champion at its highest form may fuse with its own living familiar for {RULES.fusion} normal energy, once per duel. The familiar leaves the table and its slot is held. The Overdrive lasts until the end of the next round; the familiar then returns Exhausted. If the champion falls or leaves while fused, the familiar is lost with it.</>)}</>}
      {ch === 'keywords' && <section className="lg-panel wide"><h3>Keywords</h3><dl>{Object.values(KEYWORDS).map(k => <div key={k.name}><dt>{k.name}</dt><dd>{k.text}</dd></div>)}</dl></section>}
      {ch === 'controls' && <section className="lg-panel wide"><h3>Controls</h3><p>Click a card, then its slot or target, then confirm. <kbd>1</kbd>–<kbd>8</kbd> pick a hand card, <kbd>Tab</kbd> moves between choices, <kbd>Enter</kbd> confirms, <kbd>Esc</kbd> cancels or opens the menu, <kbd>A</kbd> attacks, <kbd>W</kbd> awakens, <kbd>F</kbd> fuses, <kbd>P</kbd> passes, <kbd>S</kbd> skips an animation.</p></section>}
    </div>
  </div>;
}
const SPEEDS: { value: Speed; label: string; hint: string }[] = [{ value: 'normal', label: 'Normal', hint: 'Full presentation' }, { value: 'fast', label: 'Fast', hint: 'About twice as quick' }, { value: 'instant', label: 'Instant', hint: 'Results only' }];
export function LegendsOptions({ settings, onSettings }: { settings: Settings; onSettings: (s: Settings) => void }) {
  const sw = (key: 'reduced' | 'sound' | 'autoPass' | 'coach', label: string, note: string) => <Switch label={label} note={note} checked={settings[key]} onChange={v => onSettings({ ...settings, [key]: v })} testId={`lg-opt-${key}`}/>;
  return <div className="lg-options">
    <section className="lg-panel"><h3>Pace</h3>
      <Seg label="Animation speed" value={settings.speed} onChange={speed => onSettings({ ...settings, speed })} testId="lg-opt-speed" options={SPEEDS}/>
      {sw('reduced', 'Reduced flashes and camera shake', 'Calmer effects, same information')}</section>
    <section className="lg-panel"><h3>Sound</h3>
      {sw('sound', 'Duel sound effects', 'Hits, draws and announcements')}
      <Seg label="Duel effect volume" value={settings.volume} onChange={volume => onSettings({ ...settings, volume })} testId="lg-opt-volume" options={[{ value: 'full' as const, label: 'Full' }, { value: 'half' as const, label: 'Half' }, { value: 'low' as const, label: 'Low' }]} note="Music and overall volume follow the main Settings screen."/></section>
    <section className="lg-panel"><h3>Play</h3>
      {sw('autoPass', 'Auto-pass', 'Pass for me when passing is the only possible answer')}
      {sw('coach', 'Coach hints', 'One short tip when a choice matters')}
      <Seg label="Opponent difficulty" value={settings.tier} onChange={tier => onSettings({ ...settings, tier })} testId="lg-opt-tier" options={TIERS.map(t => ({ value: t, label: TIER_INFO[t].name }))} note={TIER_INFO[settings.tier].blurb}/></section>
  </div>;
}
