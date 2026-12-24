/** What both players may know about a champion: its chain of forms, what each stage asks for and how far it has come. */
import { TOP, formId, overdriveId } from '../content/champions';
import { CARD } from '../content/cards';
import { goalsOf, nextForm } from '../core/board';
import { RULES, type HeroId, type SnapUnit } from '../core/types';
import { CardArt, CardFace } from './Card';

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

/** The small always-visible tracker for a champion on the table: its stages and how far the next one is. Pointing at it spells the goals out. */
export function Tracker({ unit, index, mine, fusedUntil, round, onOpen }: { unit: SnapUnit; index: number; mine: boolean; fusedUntil: number | null; round: number; onOpen: () => void }) {
  const hero = CARD[unit.card].hero!, next = nextForm(unit), goals = next ? goalsOf(unit) : [];
  return <button type="button" className={`lg-tracker ${mine ? 'you' : 'them'} ${index ? 'second' : ''} ${hero}`} onClick={onOpen} data-testid={`lg-tracker-${mine ? 0 : 1}${index ? '-b' : ''}`} aria-label={`${mine ? 'Your' : 'Enemy'} champion ${CARD[unit.def].name}. Open its chain`}>
    <span className="next" aria-hidden="true"><CardArt card={next?.id ?? unit.def}/></span>
    <span className="pips" aria-hidden="true">{states(hero).map((id, i) => <u key={id} className={i <= unit.form ? 'on' : ''}/>)}<u className={`od ${unit.overdrive ? 'on' : ''}`}/></span>
    <b>{unit.overdrive ? 'OVERDRIVE' : next ? <>{goals.map(g => <i key={g.on} className={g.done ? 'done' : ''}>{g.have}/{g.need}</i>)} <span className="words">TO AWAKEN</span></> : 'HIGHEST FORM'}</b>
    <span className="more"><strong>{CARD[unit.def].name}</strong>
      {unit.overdrive ? <small className="done">{fusedUntil !== null && fusedUntil > round ? 'Overdrive ends next round' : 'Overdrive ends this round'}</small>
        : next ? goals.map(g => <small key={g.on} className={g.done ? 'done' : ''}><i>{g.have}/{g.need}</i> {g.label}</small>)
          : <small className="done">May fuse with {CARD[`${hero}_beast`].name}</small>}
      {next && <em>Next: {next.name} · {next.cost} energy</em>}</span>
  </button>;
}
