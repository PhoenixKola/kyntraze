/** Getting ready for a duel: the wall of decks, the chosen one standing in the light, the opponent and one large Start. */
import { useMemo, useState } from 'react';
import { Select } from '../../app/ui/Select';
import { TIERS, TIER_INFO } from '../ai/brain';
import { CARD } from '../content/cards';
import { ALL_DECKS, DECKS, MIXED, deckCards, type Deck } from '../content/decks';
import { deployProblem, toDeck } from '../collection/economy';
import { isUnlockAll } from '../../core/profileStore';
import type { HeroId } from '../core/types';
import type { LegendsSave } from '../save/save';
import { CardFace } from './Card';
import { Page, Painting, Seg, Switch, Tabs, paintingOf } from './Kit';
import { Curve, DeckBox } from './Library';
import { Viewer } from './Viewer';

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
const KIND_NAME: Record<string, string> = { unit: 'unit', technique: 'technique', relic: 'relic', fracture: 'field' };
export const heroNames = (d: Deck) => d.heroes.map(h => CARD[`${h}_champion`].name.split(',')[0]).join(' and ');

function summary(d: Deck) {
  const cards = deckCards(d).map(id => CARD[id]),
    kinds = new Map<string, number>(),
    curve = Array(7).fill(0) as number[];
  for (const c of cards) {
    if (c.kind === 'champion' || c.kind === 'familiar') continue;
    kinds.set(c.kind, (kinds.get(c.kind) ?? 0) + 1);
    curve[Math.min(6, c.cost)]++;
  }
  const key = d.list
    .map(([id]) => CARD[id])
    .filter(c => c.kind !== 'champion' && c.kind !== 'familiar' && (c.rarity === 'epic' || c.rarity === 'rare'))
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 4);
  return { kinds: [...kinds], curve, key };
}

interface Props {
  save: LegendsSave;
  onBack: () => void;
  onStart: (d: Deck) => void;
  onSave: (s: LegendsSave) => void;
  practice: boolean;
  onPractice: (v: boolean) => void;
  showcase: boolean;
  onShowcase: (v: boolean) => void;
  note: string;
}
export function DeckChooser({ save, onBack, onStart, onSave, practice, onPractice, showcase, onShowcase, note }: Props) {
  const everything = isUnlockAll(),
    mine = useMemo(() => save.decks.map(toDeck), [save.decks]);
  const groups = [
    { id: 'starter', label: 'One hero', list: DECKS },
    { id: 'mixed', label: 'Two heroes', list: MIXED },
    ...(mine.length ? [{ id: 'mine', label: 'Your decks', list: mine }] : []),
  ] as { id: string; label: string; list: readonly Deck[] }[];
  const all = [...mine, ...ALL_DECKS],
    initial = all.find(d => d.id === save.deck) ?? DECKS[0];
  const [sel, setSel] = useState(initial.id),
    [tab, setTab] = useState(() => groups.find(g => g.list.some(d => d.id === initial.id))?.id ?? 'starter'),
    [look, setLook] = useState<string | null>(null);
  const deck = all.find(d => d.id === sel) ?? DECKS[0],
    why = deployProblem(save, deck, { practice, everything }),
    s = summary(deck),
    hero = deck.heroes[0],
    second = deck.heroes[1] as HeroId | undefined;
  return (
    <Page
      testId="lg-decks"
      title="Choose your deck"
      onBack={onBack}
      backTestId="lg-panel-x"
      className={`lm-dk ${hero}`}
      foot={
        <>
          {(why || note) && (
            <p role="status" data-testid="lg-start-why">
              {note || why}
            </p>
          )}
          <button
            type="button"
            className="kz-b primary"
            disabled={!!why}
            onClick={() => onStart(deck)}
            data-testid="lg-start"
            data-pad-start
          >
            Start the duel
          </button>
        </>
      }
    >
      <div key={hero} className="lm-sky" aria-hidden="true" style={{ backgroundImage: `url(${paintingOf(hero).back})` }} />
      <section className="wall" aria-label="Decks">
        <Tabs
          value={tab}
          onChange={setTab}
          label="Deck groups"
          testPrefix="lg-dtab"
          tabs={groups.map(g => ({ id: g.id, label: g.label }))}
        />
        <div className="lm-boxes" key={tab}>
          {(groups.find(g => g.id === tab)?.list ?? DECKS).map(d => {
            const w = deployProblem(save, d, { practice, everything });
            return (
              <button
                key={d.id}
                type="button"
                className={`lm-box pick ${sel === d.id ? 'on' : ''} ${w ? 'locked' : ''}`}
                aria-pressed={sel === d.id}
                onClick={() => setSel(d.id)}
                onDoubleClick={() => {
                  if (!w) onStart(d);
                }}
                data-testid={`lg-deck-${d.id}`}
                {...(sel === d.id ? { 'data-pad-default': true } : {})}
              >
                <DeckBox champion={d.champion} hero={d.heroes[0]} name={d.name} line={w ?? heroNames(d)} />
              </button>
            );
          })}
        </div>
      </section>
      <section className="stand" aria-label={`${deck.name} details`} data-testid="lg-dk-info" key={`d${deck.id}`}>
        <div className={`figs ${second ? 'two' : ''}`} aria-hidden="true">
          {second && <Painting hero={second} className="second" />}
          <Painting hero={hero} />
        </div>
        <div className="say">
          <h2>{deck.name}</h2>
          <p>{PLAY[deck.id] ?? deck.blurb}</p>
          <Curve list={s.curve.slice(1)} top={Math.max(1, ...s.curve)} from={1} />
          <p className="kinds">{s.kinds.map(([k, n]) => `${n} ${KIND_NAME[k] ?? k}${n === 1 ? '' : 's'}`).join(' · ')}</p>
        </div>
        {s.key.length > 0 && (
          <div className="keys">
            {s.key.map(c => (
              <button key={c.id} type="button" onClick={() => setLook(c.id)} aria-label={`Look at ${c.name}`}>
                <CardFace card={c.id} />
              </button>
            ))}
          </div>
        )}
      </section>
      <aside className="setup" aria-label="The duel">
        <Select
          label="Opponent"
          value={save.opponent}
          onChange={opponent => onSave({ ...save, opponent })}
          testId="lg-opponent"
          choices={[
            { value: 'random' as const, label: 'Anyone', hint: 'One of the other decks' },
            ...ALL_DECKS.map(d => ({ value: d.id, label: d.name, hint: heroNames(d) })),
          ]}
        />
        <Seg
          label="Difficulty"
          value={save.settings.tier}
          onChange={tier => onSave({ ...save, settings: { ...save.settings, tier } })}
          testId="lg-tier"
          options={TIERS.map(t => ({ value: t, label: TIER_INFO[t].name }))}
          note={TIER_INFO[save.settings.tier].blurb}
        />
        <Switch label="Practice" note="Any card, no rewards or record" checked={practice} onChange={onPractice} testId="lg-practice" />
        {everything && (
          <Switch
            label="Showcase duel"
            note="Full energy, champion and familiar in hand, awaken freely"
            checked={showcase}
            onChange={onShowcase}
            testId="lg-showcase"
          />
        )}
      </aside>
      {look && <Viewer id={look} list={s.key.map(c => c.id)} onId={setLook} onClose={() => setLook(null)} />}
    </Page>
  );
}
