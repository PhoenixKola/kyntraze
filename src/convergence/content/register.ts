/** Local registration of a Convergence hero authored after B64: the hero unit, its separately recruitable companion unit, the ordered forms (base first,
 * ability / Resonance gate / multipliers), the Overdrive fusion and the unit-to-hero ownership maps. Validated first and all-or-nothing; `undo` restores
 * the shared tables for an isolated test. Rank (stars) stays independent of forms; the shipped 32 units and 13 forms are untouched. */
import { FAM_OF, FAM_UNIT, FORM_ABILITY, FORM_COUNT, HERO_FORMS, HERO_OF_UNIT, OVERDRIVE, type FormDef, type OverdriveDef } from './forms';
import { UNIT, UNITS, type UnitDef } from './units';

export interface ConvergenceBundle {
  hero: string;
  unit: UnitDef;
  familiar: UnitDef;
  forms: FormDef[];
  overdrive: OverdriveDef;
}
type Reg = {
  get(id: string): { modes: Partial<Record<string, unknown>>; forms: readonly { stage: number }[]; companion: { id: string } } | undefined;
};
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export function validateConvergenceBundle(b: ConvergenceBundle, reg: Reg): string[] {
  const e: string[] = [],
    c = reg.get(b.hero);
  if (!c || !c.modes.convergence) return [`${b.hero}: not a Convergence recruit in the active registry`];
  if (has(HERO_FORMS, b.hero)) e.push(`${b.hero}: already registered`);
  for (const u of [b.unit, b.familiar]) {
    if (has(UNIT, u.id)) e.push(`${u.id}: duplicate unit id`);
    if (![1, 2, 3, 4, 5].includes(u.tier)) e.push(`${u.id}: bad tier`);
    if (!(u.hp > 0 && u.atk > 0 && u.range >= 1 && u.windup > 0 && u.move > 0)) e.push(`${u.id}: stats must be positive`);
  }
  if (b.unit.id === b.familiar.id) e.push('hero and companion units need different ids');
  if (b.unit.hero !== b.hero) e.push(`${b.unit.id}: hero must be ${b.hero}`);
  if (b.familiar.familiar !== c.companion.id) e.push(`${b.familiar.id}: familiar must be the canonical companion ${c.companion.id}`);
  if (b.unit.familiar || b.familiar.hero) e.push('a hero unit is not a companion and vice versa');
  const want = c.forms.map(f => f.stage),
    got = b.forms.map(f => f.stage);
  if (JSON.stringify(want) !== JSON.stringify(got))
    e.push(`${b.hero}: forms must cover stages ${want.join(',')} in order (got ${got.join(',')})`);
  b.forms.forEach((f, i) => {
    if (f.hero !== b.hero) e.push(`${f.id}: hero must be ${b.hero}`);
    if (i === 0 ? f.need !== 0 : f.need <= b.forms[i - 1].need) e.push(`${f.id}: Resonance gates must start at 0 and ascend`);
    if (!(f.hpMul > 0 && f.atkMul > 0 && f.hpMul <= 2 && f.atkMul <= 2)) e.push(`${f.id}: bounded multipliers (0..2]`);
    if (!f.ability?.id || has(FORM_ABILITY, f.ability.id)) e.push(`${f.id}: ability id missing or already used`);
  });
  if (
    b.overdrive.hero !== b.hero ||
    b.overdrive.fam !== c.companion.id ||
    !b.overdrive.ability?.id ||
    has(FORM_ABILITY, b.overdrive.ability.id)
  )
    e.push(`${b.hero}: Overdrive must name this hero, its companion and a new ability id`);
  const ids = [...b.forms.map(f => f.ability.id), b.overdrive.ability.id];
  if (new Set(ids).size !== ids.length) e.push(`${b.hero}: duplicate ability ids in forms`);
  return e;
}
export function registerConvergenceHero(b: ConvergenceBundle, reg: Reg): () => void {
  const errs = validateConvergenceBundle(b, reg);
  if (errs.length) throw new Error(`Convergence bundle "${b.hero}" is incomplete: ${errs.join('; ')}`);
  const comp = reg.get(b.hero)!.companion.id,
    abilities = [...b.forms.map(f => f.ability), b.overdrive.ability];
  UNITS.push(b.unit, b.familiar);
  UNIT[b.unit.id] = b.unit;
  UNIT[b.familiar.id] = b.familiar;
  FAM_OF[b.hero] = comp;
  FAM_UNIT[comp] = b.familiar.id;
  HERO_OF_UNIT[b.unit.id] = b.hero;
  HERO_FORMS[b.hero] = b.forms;
  FORM_COUNT[b.hero] = b.forms.length;
  OVERDRIVE[b.hero] = b.overdrive;
  for (const a of abilities) FORM_ABILITY[a.id] = a;
  return () => {
    for (const u of [b.unit, b.familiar]) {
      delete UNIT[u.id];
      const i = UNITS.indexOf(u);
      if (i >= 0) UNITS.splice(i, 1);
    }
    delete FAM_OF[b.hero];
    delete FAM_UNIT[comp];
    delete HERO_OF_UNIT[b.unit.id];
    delete HERO_FORMS[b.hero];
    delete FORM_COUNT[b.hero];
    delete OVERDRIVE[b.hero];
    for (const a of abilities) delete FORM_ABILITY[a.id];
  };
}
