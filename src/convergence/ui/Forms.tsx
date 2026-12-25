/** The awakening ladder of a hero, or the Bond rule of a celestial familiar, with live pair status. Rules text comes from content/forms.ts so it cannot drift from the fight. */
import { defOf } from '../content/units';
import { BOND, FAM_OF, FAM_UNIT, FORM_COUNT, HERO_FORMS, OD_TICKS, OVERDRIVE, RES, type FamId, type HeroId } from '../content/forms';
import { abilityText } from '../content/describe';

export const heroOfFamiliar = (def: string): HeroId | null => {
  const f = defOf(def).foe;
  if (!f?.startsWith('fam-')) return null;
  return (Object.keys(FAM_OF) as HeroId[]).find(h => `fam-${FAM_OF[h]}` === f) ?? null;
};
export const hasFormsTab = (def: string) => !!defOf(def).hero || heroOfFamiliar(def) !== null;
export function FormsPanel({ def, partnerOnBoard }: { def: string; partnerOnBoard: boolean }) {
  const hero = (defOf(def).hero as HeroId | undefined) ?? heroOfFamiliar(def);
  if (!hero) return null;
  const isHero = !!defOf(def).hero,
    fam = FAM_OF[hero] as FamId,
    famName = defOf(FAM_UNIT[fam]).name,
    ov = OVERDRIVE[hero],
    n = FORM_COUNT[hero];
  const link = (
    <p className={`cv-pair ${partnerOnBoard ? 'on' : ''}`} data-testid="cv-pair-status">
      {partnerOnBoard ? (
        <>
          <b>Paired.</b> {isHero ? famName : defOf(hero).name} is on your board: Bond can build.
        </>
      ) : (
        <>
          <b>Not paired.</b> {isHero ? `Deploy ${famName}` : `Deploy ${defOf(hero).name}`} to build Bond. Alone, each is still a full unit.
        </>
      )}
    </p>
  );
  return (
    <div className="cv-forms" data-testid="cv-forms">
      {link}
      {isHero && (
        <ol className="cv-ladder">
          {HERO_FORMS[hero].slice(0, n).map(f => (
            <li key={f.id} className={f.stage === 0 ? 'base' : ''}>
              <header>
                <i>{f.stage === 0 ? 'Base' : `Form ${f.stage}`}</i>
                <b>{f.name}</b>
                <small>{f.stage === 0 ? 'From the start' : `At Resonance ${f.need}`}</small>
              </header>
              <p>{f.blurb}</p>
              <p className="cv-note">
                <b>Signature</b> {f.stage === 0 ? defOf(def).ability.name : f.ability.name}
                {f.range ? ` · range ${f.range}` : ''}
              </p>
              <p className="cv-note counter">
                <b>Counterplay</b> {f.counter}
              </p>
            </li>
          ))}
        </ol>
      )}
      {isHero && (
        <p className="cv-note">
          <b>Resonance</b> fills from hits you land (+{RES.hit}), resolved casts (+{RES.cast}) and damage you take. It resets every round.
        </p>
      )}
      <div className="cv-od">
        <h4>{ov.name}</h4>
        <p>{ov.blurb}</p>
        <p className="cv-note">
          Fuses automatically, once per round, when the hero is in its final form and Bond is full ({BOND.full}). Bond fills from {famName}{' '}
          hits (+{BOND.famHit}) and casts (+{BOND.famCast}), and from the hero's own (+{BOND.heroHit}/+{BOND.heroCast}). Lasts{' '}
          {OD_TICKS / 20} s: attack and cadence rise, the signature changes, and {famName} cannot be targeted. It then returns to the
          nearest free cell.
        </p>
      </div>
      {!isHero && <p className="cv-note">{abilityText(defOf(def), 1)}</p>}
    </div>
  );
}
