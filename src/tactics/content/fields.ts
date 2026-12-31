/** Conditions of the ground: one rule that touches both sides for a whole battle. The numbers live in RULES.field; the engine reads them in core/ground.ts. */
import type { FieldId } from '../core/types';

export const FIELDS: Record<FieldId, { name: string; text: string; tip: string; icon: string }> = {
  burning: {
    name: 'Burning Ground',
    text: 'Everyone loses 3% of their health at the end of their own turn (bosses 1%). It never defeats anyone.',
    tip: 'A hero who guards is spared.',
    icon: 'ground_burning',
  },
  resonant: {
    name: 'Resonant Air',
    text: 'Hits on a weakness deal 20% more and fill the Link gauge twice as fast.',
    tip: 'Bring heroes whose element your foes are weak to.',
    icon: 'ground_resonant',
  },
  hardened: {
    name: 'Hardened Shells',
    text: 'Foes take 20% less damage until their guard is broken, and 25% more while it is.',
    tip: 'Break first, then spend your best techniques.',
    icon: 'ground_hardened',
  },
  eclipse: {
    name: 'Eclipse',
    text: 'Heroes gain Drive half again as fast.',
    tip: 'Awaken sooner and more often.',
    icon: 'ground_eclipse',
  },
  duel: {
    name: 'Duelling Ground',
    text: 'A perfect dodge or parry gives 10 Energy. An attack nobody answers hits 15% harder.',
    tip: 'Your timing decides this one.',
    icon: 'ground_duel',
  },
};
