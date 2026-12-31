/** Compendium reference pages: traits, relics, doctrines, the core rules and the six neutral encounters. A wall of emblems on the left, the chosen one in full on the right; all values come from the same content tables the match reads. */
import { useState } from 'react';
import { RULES } from '../core/match';
import { SHORT } from '../core/pace';
import { TRAITS } from '../content/synergy';
import { RELICS, type RelicFamily } from '../content/relics';
import { DOCTRINES, DOCTRINE_ROUNDS } from '../content/doctrines';
import { ALL_NEUTRALS } from '../content/neutrals';
import { UNITS } from '../content/units';
import { cvArt } from './kit';
import { Slice, moveTile } from './Page';

export type LoreTab = 'traits' | 'relics' | 'doctrines' | 'mechanics' | 'neutrals';
const FAMILY: Record<RelicFamily, string> = {
  guard: 'Guard',
  haste: 'Haste',
  casting: 'Casting',
  focus: 'Focus',
  support: 'Support',
  formation: 'Formation',
  sustain: 'Sustain',
};
export const LORE_TABS: { v: LoreTab; label: string }[] = [
  { v: 'traits', label: 'Traits' },
  { v: 'relics', label: 'Relics' },
  { v: 'doctrines', label: 'Doctrines' },
  { v: 'mechanics', label: 'Rules' },
  { v: 'neutrals', label: 'Encounters' },
];
interface Card {
  id: string;
  name: string;
  tag: string;
  text: string[];
  img?: string;
  units?: string[];
  steps?: [string, string][];
  marks?: readonly number[];
}
const MECH: Card[] = [
  {
    id: 'econ',
    name: 'Aether and interest',
    tag: 'Economy',
    text: [
      `Each round you earn ${RULES.baseIncome} Aether, plus a win or loss streak bonus.`,
      `Every 10 Aether you hold earns 1 more at the start of the round, up to ${RULES.interestCap}. Saving is a real choice.`,
      `Shop rerolls cost ${RULES.reroll} Aether. Training costs ${RULES.xpCost} Aether for ${RULES.xpBuy} XP.`,
    ],
    img: 'ico/aether.webp',
  },
  {
    id: 'level',
    name: 'Level and the shop',
    tag: 'Growth',
    text: [
      `You start at level ${RULES.level} and can reach ${RULES.maxLevel}. Level raises the number of units you may field and the odds of higher tiers in your shop.`,
      'Three copies of a unit combine into the next rank. Combining keeps your relics.',
    ],
    img: 'ico/level.webp',
  },
  {
    id: 'pool',
    name: 'The shared pool',
    tag: 'Shop',
    text: [
      'All eight players draw from one finite pool. When a rival buys a unit it is gone from your shop; sold units return to the pool.',
      'Scouting what rivals field tells you which units you can still find.',
    ],
    img: 'ico/hero.webp',
  },
  {
    id: 'integ',
    name: 'Integrity and damage',
    tag: 'Survival',
    text: [
      `Every player starts with ${RULES.integrity} Integrity. Losing a fight costs ${RULES.dmgBase} plus one for every ${RULES.dmgRamp} rounds played plus your opponent's surviving units, capped at ${RULES.dmgCap}.`,
      'At 0 Integrity you are out. Placements are fixed by elimination order, then by Integrity.',
    ],
    img: 'ico/integrity.webp',
  },
  {
    id: 'echo',
    name: 'Pairings and the echo',
    tag: 'Rounds',
    text: [
      'Each round pairs the players still in. With an odd number, one player fights an echo of another board.',
      'The echo gives no extra reward and costs the echoed player nothing.',
    ],
    img: 'ico/combat.webp',
  },
  {
    id: 'prep',
    name: 'The planning clock',
    tag: 'Rounds',
    text: [
      `You have ${RULES.prepSeconds} seconds to plan each round. The clock stops while the game is paused or the tab is hidden, and a background tab never skips a round.`,
      'You can lock early with Ready. Locked boards cannot change.',
    ],
    img: 'ico/timer.webp',
  },
  {
    id: 'cap',
    name: 'The round cap',
    tag: 'Rounds',
    text: [
      `A tournament lasts at most ${RULES.maxRounds} rounds. If more than one player is left, placements follow Integrity.`,
      `A short tournament lasts at most ${SHORT.rounds}: you earn ${SHORT.income} more Aether and more XP each round, losses cost more, and there are ${SHORT.prepSeconds} seconds to plan.`,
    ],
    img: 'ico/lock.webp',
  },
];
function cards(tab: LoreTab): Card[] {
  if (tab === 'traits')
    return TRAITS.map(t => ({
      id: t.id,
      name: t.id,
      tag: t.kind === 'origin' ? 'Origin' : 'Role',
      text: [t.blurb],
      steps: t.tiers.map(x => [`${x.at}`, x.text]),
      img: `traits/${t.id}.webp`,
      units: UNITS.filter(u => u.origin === t.id || u.role === t.id).map(u => u.id),
    }));
  if (tab === 'relics')
    return RELICS.map(r => ({
      id: r.id,
      name: r.name,
      tag: FAMILY[r.family],
      text: [r.text, r.rule ? r.rule.text : 'Any unit can wear it.'],
      img: `relics/${r.id}.webp`,
    }));
  if (tab === 'doctrines')
    return DOCTRINES.map(d => ({
      id: d.id,
      name: d.name,
      tag: { economy: 'Economy', combat: 'Combat', formation: 'Formation' }[d.kind],
      text: [d.text, 'You choose one of three after each of these rounds. It stays for the whole tournament.'],
      marks: DOCTRINE_ROUNDS,
      img: `doctrines/${d.id}.webp`,
    }));
  if (tab === 'neutrals')
    return ALL_NEUTRALS.map(n => ({
      id: n.id,
      name: n.name,
      tag: `Round ${n.round}`,
      text: [n.lesson, 'Clear it for a choice of Aether or a relic.'],
      img: `neutrals/${n.id}.webp`,
      units: n.units.map(u => u.def),
    }));
  return MECH;
}
const SAY: Record<LoreTab, string> = {
  traits: 'Units that share an origin or a role wake a trait together.',
  relics: 'Every unit can carry three.',
  doctrines: 'A lasting rule of your own, three times in a tournament.',
  mechanics: 'What decides a tournament, one idea at a time.',
  neutrals: 'Six rounds without a rival. One of two encounters waits in each, with a reward for winning.',
};
export function Lore({ tab, onUnit }: { tab: LoreTab; onUnit: (id: string) => void }) {
  const all = cards(tab),
    [at, setAt] = useState(all[0].id),
    c = all.find(x => x.id === at) ?? all[0];
  return (
    <section className={`cm-lore ${tab}`} data-testid={`cv-lore-${tab}`} aria-label={`${tab} reference`}>
      <div className="list" onKeyDown={moveTile}>
        {all.map(x => (
          <button
            key={x.id}
            type="button"
            className={x.id === c.id ? 'on' : ''}
            aria-pressed={x.id === c.id}
            onClick={() => setAt(x.id)}
            onFocus={() => setAt(x.id)}
            data-testid={`cv-lore-card-${x.id}`}
          >
            <img src={cvArt(x.img!)} alt="" draggable={false} />
            <b>{x.name}</b>
          </button>
        ))}
      </div>
      <article key={c.id}>
        <div className="seal" aria-hidden="true">
          <i />
          <img src={cvArt(`large/${c.img!}`)} alt="" draggable={false} />
        </div>
        <div className="say">
          <small>{c.tag}</small>
          <h2>{c.name}</h2>
          {c.text.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
          {c.steps && (
            <ol className="steps">
              {c.steps.map(([n, t]) => (
                <li key={n}>
                  <b>{n}</b>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          )}
          {c.marks && (
            <ol className="marks">
              {c.marks.map(n => (
                <li key={n}>
                  <small>Round</small>
                  <b>{n}</b>
                </li>
              ))}
            </ol>
          )}
        </div>
        {c.units && (
          <div className="cm-slices">
            {c.units.map((d, i) => (
              <Slice key={`${d}${i}`} def={d} i={i} onClick={() => onUnit(d)} />
            ))}
          </div>
        )}
        {!c.units && <p className="hint">{SAY[tab]}</p>}
      </article>
    </section>
  );
}
