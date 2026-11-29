/** What both players may know about a champion: its chain of forms, what each stage asks for and how far it has come. */
import { TOP, formId, overdriveId } from '../content/champions';
import { CARD } from '../content/cards';
import { goalsOf, nextForm } from '../core/board';
import { RULES, type HeroId, type SnapUnit } from '../core/types';
import { CardFace } from './Card';

const states = (hero: HeroId) => [`${hero}_champion`, ...Array.from({ length: TOP[hero] }, (_, i) => formId(hero, i + 1))];

export function Chain({ hero, unit }: { hero: HeroId; unit?: SnapUnit }) {
  const list = states(hero), now = unit?.def;
  return <div className="lg-chain" data-testid={`lg-chain-${hero}`}>
    {list.map((id, stage) => { const c = CARD[id], current = !!unit && !unit.overdrive && unit.form === stage; return <section key={id} className={now === id ? 'now' : ''} data-testid={`lg-chain-${id}`}>
      <h3>{stage === 0 ? 'Summoned' : `Awaken · ${c.cost} energy`}</h3><CardFace card={id}/><p>{c.text}</p>
      {c.goals ? <ul>{current ? goalsOf(unit).map(g => <li key={g.on} className={g.done ? 'done' : ''}><b>{g.have}/{g.need}</b> {g.label}</li>) : c.goals.map(g => <li key={g.on}><b>{g.need}×</b> {g.label}</li>)}</ul> : <ul><li>Highest form: may fuse with {CARD[`${hero}_beast`].name}</li></ul>}
    </section>; })}
    <section className={`overdrive ${now === overdriveId(hero) ? 'now' : ''}`} data-testid={`lg-chain-${overdriveId(hero)}`}>
      <h3>Fusion · {RULES.fusion} energy</h3><CardFace card={overdriveId(hero)}/><p>{CARD[overdriveId(hero)].text}</p>
      <ul><li>Highest form and a living {CARD[`${hero}_beast`].name}</li><li>Lasts until the next round ends; once per duel</li></ul>
    </section>
    <section className="beast"><h3>Familiar</h3><CardFace card={`${hero}_beast`}/><p>{CARD[`${hero}_beast`].text}</p></section>
  </div>;
}

/** The small always-visible tracker for a champion on the table. */
export function Tracker({ unit, index, mine, fusedUntil, round, onOpen }: { unit: SnapUnit; index: number; mine: boolean; fusedUntil: number | null; round: number; onOpen: () => void }) {
  const hero = CARD[unit.card].hero!, next = nextForm(unit);
  return <button type="button" className={`lg-tracker ${mine ? 'you' : 'them'} ${hero}`} onClick={onOpen} style={index ? { [mine ? 'bottom' : 'top']: `calc(${(mine ? 138 : 128) + index * 92} * var(--u))` } : undefined} data-testid={`lg-tracker-${mine ? 0 : 1}${index ? '-b' : ''}`} aria-label={`${mine ? 'Your' : 'Enemy'} champion ${CARD[unit.def].name}. Open its chain`}>
    <b>{CARD[unit.def].name}</b>
    <span className="pips" aria-hidden="true">{states(hero).map((id, i) => <u key={id} className={i <= unit.form ? 'on' : ''}/>)}<u className={`od ${unit.overdrive ? 'on' : ''}`}/></span>
    {unit.overdrive ? <small className="done">OVERDRIVE · {fusedUntil !== null && fusedUntil > round ? 'ends next round' : 'ends this round'}</small>
      : next ? goalsOf(unit).map(g => <small key={g.on} className={g.done ? 'done' : ''} title={g.label}><i>{g.have}/{g.need}</i> {g.label}</small>)
        : <small className="done">Highest form · fuse with {CARD[`${hero}_beast`].name}</small>}
    <em>{next ? `Next: ${next.name} (${next.cost})` : 'VIEW CHAIN'}</em>
  </button>;
}
