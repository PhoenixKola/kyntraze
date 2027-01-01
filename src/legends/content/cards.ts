/** The core set: 156 deckable cards (24 per hero allegiance for five heroes, B66 added Astra's, and 36 neutral, 12 of them the Rift host). Data only: every cost, target and effect is machine-readable. Fracture cards fill the one field slot. B44 ids are unchanged. */
import { NEUTRAL } from './cards/neutral';
import { RIFT, TOKENS } from './cards/rift';
import { ASTRA } from './cards/astra';
import { VEX } from './cards/vex';
import { SORA } from './cards/sora';
import { REN } from './cards/ren';
import { KAI } from './cards/kai';
import type { CardDef } from '../core/types';
import { CALLS } from './calls';
import { FORMS } from './champions';
import { PASSIVES, upgradeOf } from './passives';

export const CONTENT_VERSION = 'b51.2';

/** every deckable card */
export const CARDS: CardDef[] = [...KAI, ...REN, ...SORA, ...VEX, ...ASTRA, ...NEUTRAL, ...RIFT];
/** every definition by id, linked champion states included */
/** adventure-only upgrade copies (`id+`) of every deckable card; not part of CARDS */
export const UPGRADES: CardDef[] = CARDS.map(upgradeOf).filter((c): c is CardDef => !!c);
export const CARD: Record<string, CardDef> = Object.fromEntries(
  [...CARDS, ...CALLS, ...FORMS, ...TOKENS, ...PASSIVES, ...UPGRADES].map(c => [c.id, c]),
);
/** playable from a hand in an adventure deck: any real card or its upgrade; never a linked state or an encounter passive */
export const isDeckable = (c: CardDef) => c.kind !== 'form' && c.kind !== 'overdrive' && !c.recall && !c.token && !c.id.startsWith('rule_');
/** a card the standard game knows: the core cards, never an adventure upgrade, an encounter rule or a linked state */
export const isStandard = (id: string) =>
  Object.hasOwn(CARD, id) &&
  CARD[id].kind !== 'form' &&
  CARD[id].kind !== 'overdrive' &&
  !CARD[id].base &&
  !CARD[id].recall &&
  !CARD[id].token &&
  !id.startsWith('rule_');
export const baseId = (id: string) => CARD[id]?.base ?? id;
export const isUnitCard = (c: CardDef) => c.kind === 'unit' || c.kind === 'champion' || c.kind === 'familiar';
export const KEYWORDS: Record<
  'barrier' | 'ward' | 'breach' | 'guard' | 'exhausted' | 'unshaken' | 'brand' | 'trace' | 'oath' | 'weight',
  { name: string; text: string }
> = {
  barrier: { name: 'Barrier', text: 'Prevents the next damage this unit would take, then is gone.' },
  ward: { name: 'Ward', text: 'Cancels the next enemy Technique that targets only this unit, then is gone. Does not stop attacks.' },
  breach: {
    name: 'Breach',
    text: 'Attack damage beyond the blocker’s health and Guard carries through to the Core. A blocker with Barrier stops it.',
  },
  guard: { name: 'Guard', text: 'Guard N prevents the next N damage, until the round ends.' },
  exhausted: { name: 'Exhausted', text: 'Has attacked or blocked, or was locked down. Cannot attack or block until next round.' },
  unshaken: {
    name: 'Unshaken',
    text: 'A champion’s highest form. It gains Ward when it awakens into that form or arrives in it, and the other side cannot exhaust it.',
  },
  brand: {
    name: 'Ash Brand',
    text: 'Ren’s mark (up to 3). A branded unit takes 1 extra damage every time it is damaged. Some Techniques consume the stacks.',
  },
  trace: {
    name: 'Star Trace',
    text: 'Sora’s mark (up to 3). Does nothing alone: Sora’s Techniques consume it or strike harder. 1 stack fades at each round’s end.',
  },
  weight: {
    name: 'Gravity Weight',
    text: 'Astra’s mark (up to 3). Does nothing alone: Astra’s Techniques and units consume it or strike harder. 1 stack fades at each round’s end.',
  },
  oath: { name: 'Oath Mark', text: 'Vex’s mark (up to 2). Each stack gives -1 attack. 1 stack fades at each round’s end.' },
};
