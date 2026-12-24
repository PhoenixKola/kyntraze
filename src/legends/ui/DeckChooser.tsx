/** Choosing a deck is separate from starting: a list, an inspector for the selected deck, the duel setup and one explicit Start. */
import { useMemo, useState } from 'react';
import { Select } from '../../app/ui/Select';
import { TIERS, TIER_INFO } from '../ai/brain';
import { CARD } from '../content/cards';
import { ALL_DECKS, DECKS, MIXED, deckCards, type Deck } from '../content/decks';
import { TOP, formId } from '../content/champions';
import { deployProblem, toDeck } from '../collection/economy';
import { isUnlockAll } from '../../core/profileStore';
import type { HeroId } from '../core/types';
import type { LegendsSave } from '../save/save';
import { CardFace } from './Card';
import { Gem, Ic, Page, Seg, Switch, Tabs } from './Kit';

const PLAY: Record<string, string> = {
  kai: 'Combo. Chain cheap Techniques to build momentum, then land the dragon.',
  ren: 'Aggro. Brand, break through guards and finish fast.',
  sora: 'Control. Trace and lock targets while support keeps allies alive.',
  vex: 'Defence. Block, prevent, and punish whoever attacks.',
  astra: 'Control. Weigh the enemy board with Gravity Weight, then collapse it in one turn.',
  orbital_dawn: 'Tempo and setup. Astra weighs the board; Kai’s momentum finishes it.',
  solar_ash: 'Heavy fire. Big bodies and area damage behind two champions.',
  star_oath: 'Attrition. Lock down, weaken and outlast with great creatures.',
  dawn_pursuit: 'Tempo. Cheap Techniques and steady cards, converging late.',
  ruinbreakers: 'Exchanges. Win every trade, then finish the marked.',
};
const KIND_NAME: Record<string, string> = { champion: 'Champion', unit: 'Units', familiar: 'Familiar', technique: 'Techniques', relic: 'Relics', fracture: 'Fields' };
const HERO_NAME: Record<HeroId, string> = { kai: 'Kai', ren: 'Ren', sora: 'Sora', vex: 'Vex', astra: 'Astra' };

function summary(d: Deck) {
  const cards = deckCards(d).map(id => CARD[id]), kinds = new Map<string, number>(), curve = Array(7).fill(0) as number[];
  for (const c of cards) { kinds.set(c.kind, (kinds.get(c.kind) ?? 0) + 1); if (c.kind !== 'champion' && c.kind !== 'familiar') curve[Math.min(6, c.cost)]++; }
  const key = d.list.map(([id]) => CARD[id]).filter(c => c.kind !== 'champion' && c.kind !== 'familiar' && (c.rarity === 'epic' || c.rarity === 'rare')).sort((a, b) => b.cost - a.cost).slice(0, 4);
  const path = d.heroes.map(h => ({ hero: h, forms: Array.from({ length: TOP[h] }, (_, i) => CARD[formId(h, i + 1)].name) }));
  return { total: cards.length, kinds: [...kinds], curve, key, path };
}

export function DeckChooser({ save, onBack, onStart, onSave, practice, onPractice, showcase, onShowcase, note }: { save: LegendsSave; onBack: () => void; onStart: (d: Deck) => void; onSave: (s: LegendsSave) => void; practice: boolean; onPractice: (v: boolean) => void; showcase: boolean; onShowcase: (v: boolean) => void; note: string }) {
  const everything = isUnlockAll();
  const mine = useMemo(() => save.decks.map(toDeck), [save.decks]);
  const groups = [{ id: 'starter', label: 'Starter decks', list: DECKS }, { id: 'mixed', label: 'Mixed decks', list: MIXED }, ...(mine.length ? [{ id: 'mine', label: 'Your decks', list: mine }] : [])] as { id: string; label: string; list: readonly Deck[] }[];
  const all = [...mine, ...ALL_DECKS], initial = all.find(d => d.id === save.deck) ?? DECKS[0];
  const [sel, setSel] = useState(initial.id), [tab, setTab] = useState(() => groups.find(g => g.list.some(d => d.id === initial.id))?.id ?? 'starter');
  const deck = all.find(d => d.id === sel) ?? DECKS[0], why = deployProblem(save, deck, { practice, everything }), s = summary(deck), top = Math.max(1, ...s.curve);
  const list = groups.find(g => g.id === tab)?.list ?? DECKS;
  return <Page testId="lg-decks" kicker="Fracture Legends" title="Choose your deck" sub="Pick a deck, read what it does, set the duel, then start." onBack={onBack} backTestId="lg-panel-x" art="key_title"
    foot={<>{(why || note) && <p className="lg-foot-why" role="status" data-testid="lg-start-why">{note || why}</p>}
      <button type="button" className="lg-btn primary lg-start" disabled={!!why} onClick={() => onStart(deck)} data-testid="lg-start" data-pad-start><Ic n="ac_attack"/>Start duel · {deck.name}</button></>}>
    <div className="lg-dk">
      <section className="lg-dk-list" aria-label="Decks">
        <Tabs value={tab} onChange={setTab} label="Deck groups" testPrefix="lg-dtab" tabs={groups.map(g => ({ id: g.id, label: g.label, count: g.list.length }))}/>
        <div className="lgp-scroll lg-dk-rows">{list.map(d => { const w = deployProblem(save, d, { practice, everything }); return <button key={d.id} type="button" className={`lg-deck ${d.heroes[0]} ${sel === d.id ? 'on' : ''} ${w ? 'locked' : ''}`} aria-pressed={sel === d.id} onClick={() => setSel(d.id)} data-testid={`lg-deck-${d.id}`} {...(sel === d.id ? { 'data-pad-default': true } : {})}>
          <CardFace card={d.champion} className="deck"/><span><b>{d.name}</b><small>{PLAY[d.id] ?? d.blurb}</small>{w ? <em className="lock">Locked · {w}</em> : <em>{d.heroes.map(h => HERO_NAME[h]).join(' + ')}{save.deck === d.id ? ' · last played' : ''}</em>}</span></button>; })}</div>
      </section>
      <section className="lg-panel lg-dk-info" aria-label={`${deck.name} details`} data-testid="lg-dk-info">
        <div className="lg-dk-head"><div className="lg-dk-card"><CardFace card={deck.champion}/></div>
          <div><h2>{deck.name}</h2><p className="lg-dk-play">{PLAY[deck.id] ?? deck.blurb}</p><p className="lg-dk-blurb">{deck.blurb}</p>
            <div className="lg-dk-tags">{s.kinds.map(([k, n]) => <span className="lg-chip" key={k}>{n} {KIND_NAME[k] ?? k}</span>)}</div></div></div>
        <div className="lg-dk-cols">
          <div><h3>Energy curve</h3><div className="lg-curve" role="img" aria-label={`Cards by cost: ${s.curve.map((n, i) => `${i === 6 ? '6+' : i}: ${n}`).join(', ')}`}>{s.curve.map((n, i) => <span key={i}><i style={{ height: `${Math.round(n / top * 100)}%` }}/><b>{n}</b><small>{i === 6 ? '6+' : i}</small></span>)}</div></div>
          <div><h3>Key cards</h3><ul className="lg-dk-key">{s.key.length ? s.key.map(c => <li key={c.id}><Gem rarity={c.rarity}/><b>{c.name}</b><small>{c.cost} energy</small></li>) : <li><small>A plain, even list.</small></li>}</ul></div>
          <div><h3>Awakening path</h3><ul className="lg-dk-key">{s.path.map(p => <li key={p.hero}><b>{HERO_NAME[p.hero]}</b><small>{p.forms.join(' › ')} › Overdrive</small></li>)}</ul></div>
        </div>
        <div className="lg-dk-setup">
          <Select label="Opponent" value={save.opponent} onChange={opponent => onSave({ ...save, opponent })} testId="lg-opponent" choices={[{ value: 'random' as const, label: 'Random', hint: 'One of the other decks' }, ...ALL_DECKS.map(d => ({ value: d.id, label: d.name, hint: d.heroes.map(h => CARD[`${h}_champion`].name.split(',')[0]).join(' and ') }))]}/>
          <Seg label="Difficulty" value={save.settings.tier} onChange={tier => onSave({ ...save, settings: { ...save.settings, tier } })} testId="lg-tier" options={TIERS.map(t => ({ value: t, label: TIER_INFO[t].name }))} note={TIER_INFO[save.settings.tier].blurb}/>
          <Switch label="Practice" note="Any card, no rewards or record" checked={practice} onChange={onPractice} testId="lg-practice"/>
          {everything && <Switch label="Showcase duel" note="Full energy, champion and familiar in hand, awaken freely" checked={showcase} onChange={onShowcase} testId="lg-showcase"/>}
        </div>
      </section>
    </div>
  </Page>;
}
