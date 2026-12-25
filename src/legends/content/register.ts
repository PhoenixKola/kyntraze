/** Local registration of a Legends champion authored after B64. A bundle is the hero's champion card, companion card, deckable cards, linked form and
 * Overdrive states, opening passive and goals, plus one legal starter list that proves a 30-card deck can be built. Registration is validated first and
 * is all-or-nothing: any error rolls the shared catalogs back and throws. `register` returns an `undo` so an isolated test can leave the module as it
 * found it. The shipped 120 cards and 13 linked states are untouched. */
import { RULES, LEGENDS_HEROES, type CardDef, type Goal, type HeroId, type Trigger } from '../core/types';
import { CARD, CARDS, UPGRADES, isStandard } from './cards';
import { BASE, FORMS, TOP, formId, overdriveId } from './champions';
import { ALL_DECKS, DECKS, deckProblem, type Deck } from './decks';
import { upgradeOf } from './passives';

export interface LegendsBundle {
  hero: string;
  base: { triggers: Trigger[]; goals: Goal[] };
  /** deckable cards: allegiance = hero; exactly one champion and one familiar */ cards: CardDef[];
  /** linked states: one form per transformation stage (1..n, ids `<hero>_f<n>`) and one Overdrive (`<hero>_od`); never deck cards */ states: CardDef[];
  /** a legal 30-card list (the hero's cards plus neutral cards); it proves deck assembly and is offered as the hero's starter deck */ starter: [
    card: string,
    copies: number,
  ][];
  /** the starter deck's title and one-line pitch in the deck list (default: the character's name) */ deck?: {
    name: string;
    blurb: string;
  };
}
type Reg = { get(id: string): { name?: string; modes: Partial<Record<string, unknown>>; forms: readonly { stage: number }[] } | undefined };
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export function validateLegendsBundle(b: LegendsBundle, reg: Reg): string[] {
  const e: string[] = [],
    c = reg.get(b.hero);
  if (!c || !c.modes.legends) return [`${b.hero}: not a Legends champion in the active registry`];
  if (own(BASE, b.hero) || LEGENDS_HEROES.includes(b.hero as HeroId)) e.push(`${b.hero}: already registered`);
  const ids = new Set<string>();
  for (const x of [...b.cards, ...b.states]) {
    if (ids.has(x.id) || own(CARD, x.id)) e.push(`${x.id}: duplicate card id`);
    ids.add(x.id);
  }
  for (const x of b.cards) {
    if (x.allegiance !== b.hero) e.push(`${x.id}: allegiance must be ${b.hero}`);
    if (x.kind === 'form' || x.kind === 'overdrive') e.push(`${x.id}: a linked state is not a deck card`);
    if (!['common', 'rare', 'epic', 'champion'].includes(x.rarity)) e.push(`${x.id}: bad rarity`);
    if (!x.name || !x.text) e.push(`${x.id}: name and text are required`);
  }
  const champs = b.cards.filter(x => x.kind === 'champion'),
    fams = b.cards.filter(x => x.kind === 'familiar');
  if (champs.length !== 1 || champs[0].id !== `${b.hero}_champion` || champs[0].hero !== b.hero || champs[0].stage !== 0)
    e.push(`${b.hero}: exactly one champion card with id ${b.hero}_champion, hero ${b.hero}, stage 0`);
  if (fams.length !== 1) e.push(`${b.hero}: exactly one companion (familiar) card`);
  const stages = c.forms.filter(f => f.stage > 0).map(f => f.stage),
    forms = b.states.filter(x => x.kind === 'form'),
    ods = b.states.filter(x => x.kind === 'overdrive');
  for (const s of stages)
    if (!forms.some(x => x.id === formId(b.hero as HeroId, s) && x.stage === s && x.hero === b.hero))
      e.push(`${b.hero}: missing form state ${formId(b.hero as HeroId, s)} (stage ${s})`);
  for (const x of forms) if (!stages.includes(x.stage ?? -1)) e.push(`${x.id}: stage ${x.stage} is not a form of the character`);
  if (ods.length !== 1 || ods[0].id !== overdriveId(b.hero as HeroId) || ods[0].cost !== RULES.fusion)
    e.push(`${b.hero}: exactly one Overdrive state ${overdriveId(b.hero as HeroId)} costing ${RULES.fusion}`);
  for (const x of b.states) if (x.allegiance !== b.hero) e.push(`${x.id}: allegiance must be ${b.hero}`);
  for (const s of stages) {
    const prev = s === 1 ? b.base.goals : forms.find(x => x.stage === s - 1)?.goals;
    if (!prev?.length) e.push(`${b.hero}: stage ${s - 1} needs awakening goals`);
    if (!forms.find(x => x.stage === s)?.triggers?.length) e.push(`${formId(b.hero as HeroId, s)}: a form needs a passive trigger`);
    if (!b.cards.some(x => x.boost?.at === s)) e.push(`${b.hero}: a Technique that grows at stage ${s} is required`);
  }
  if (!b.base.triggers.length || !b.base.goals.length) e.push(`${b.hero}: the opening passive and goals are required`);
  return e;
}
/** Register, validate the assembled catalogs (including a legal starter deck), and roll back on any error. */
export function registerLegendsHero(b: LegendsBundle, reg: Reg): () => void {
  const pre = validateLegendsBundle(b, reg);
  if (pre.length) throw new Error(`Legends bundle "${b.hero}" is incomplete: ${pre.join('; ')}`);
  const hero = b.hero as HeroId,
    ups = b.cards.map(upgradeOf).filter((x): x is CardDef => !!x),
    added = [...b.cards, ...b.states, ...ups];
  const deck: Deck = {
    id: b.hero,
    heroes: [hero],
    name: b.deck?.name ?? reg.get(b.hero)?.name ?? b.hero,
    champion: `${b.hero}_champion`,
    blurb: b.deck?.blurb ?? '',
    list: b.starter,
  };
  const undo = () => {
    for (const x of added) delete CARD[x.id];
    for (const list of [CARDS, FORMS, UPGRADES]) for (let i = list.length - 1; i >= 0; i--) if (added.includes(list[i])) list.splice(i, 1);
    for (const list of [DECKS, ALL_DECKS] as Deck[][]) {
      const i = list.indexOf(deck);
      if (i >= 0) list.splice(i, 1);
    }
    delete BASE[b.hero];
    delete TOP[b.hero];
    const i = LEGENDS_HEROES.indexOf(hero);
    if (i >= 0) LEGENDS_HEROES.splice(i, 1);
  };
  CARDS.push(...b.cards);
  FORMS.push(...b.states);
  UPGRADES.push(...ups);
  for (const x of added) CARD[x.id] = x;
  BASE[b.hero] = b.base;
  TOP[b.hero] = Math.max(0, ...b.states.filter(x => x.kind === 'form').map(x => x.stage ?? 0));
  LEGENDS_HEROES.push(hero);
  const list = b.starter.flatMap(([id, n]) => Array<string>(n).fill(id)),
    why = [deckProblem(list), ...b.cards.filter(x => !isStandard(x.id)).map(x => `${x.id}: not a standard card`)].filter(Boolean);
  if (why.length) {
    undo();
    throw new Error(`Legends bundle "${b.hero}" is incomplete: ${why.join('; ')}`);
  }
  (DECKS as Deck[]).push(deck);
  (ALL_DECKS as Deck[]).splice(DECKS.length - 1, 0, deck);
  return undo;
}
