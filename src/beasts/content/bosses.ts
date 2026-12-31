/** Rules of the great fights. A boss is one large creature against two of yours: it changes at set points of its health, follows a rhythm you can learn, and shows it before it happens. */
import type { Affinity, MoveDef } from '../core/types';
import { HUNT_BOSSES } from './hunts';

export interface BossPhase {
  /** starts when health falls to this part */ below: number;
  name: string;
  say: string;
  perks: string[];
  acts?: 2;
}
export interface BossDef {
  id: string;
  /** what the player should understand, in one sentence */ rule: string;
  hp: number;
  poise: number;
  phases: BossPhase[];
  /** the great attack and when it comes: every `every` turns, first on turn `from` */ great?: {
    move: string;
    every: number;
    from: number;
  };
  /** elements it wears in turn, one every other turn */ shift?: Affinity[];
}
const g = (
  id: string,
  name: string,
  aff: Affinity,
  cat: 'phys' | 'spirit',
  power: number,
  text: string,
  o: Partial<MoveDef> = {},
): MoveDef => ({
  id,
  name,
  aff,
  cat,
  power,
  acc: 100,
  cost: 0,
  prio: 0,
  effects: [],
  text,
  great: true,
  ...o,
});
/** Great attacks belong to bosses only; nobody learns them. They gather for a turn, so there is always one turn to answer. */
export const GREAT_MOVES: MoveDef[] = [
  g('gr_overgrow', 'Forest Rising', 'verdant', 'phys', 62, 'Roots burst up under both of your creatures. It cannot be dodged.', {
    charge: true,
    spread: true,
  }),
  g('gr_eruption', 'Eruption', 'flame', 'spirit', 74, 'The ground erupts under both of your creatures. It cannot be dodged.', {
    charge: true,
    spread: true,
    effects: [{ k: 'inflict', status: 'scorch', chance: 100, dur: 2, to: 'foe' }],
  }),
  g('gr_flood', 'Great Flood', 'tide', 'spirit', 68, 'A wall of water over both of your creatures. It cannot be dodged.', {
    charge: true,
    spread: true,
  }),
  g('gr_dive', 'Thunder Dive', 'storm', 'phys', 112, 'Drops on one creature from far above. Blocking hardly helps: dodge it.', {
    charge: true,
  }),
  g('gr_collapse', 'Mountain Fall', 'stone', 'phys', 118, 'Falls on one creature with its whole weight. Blocking hardly helps: dodge it.', {
    charge: true,
  }),
  g('gr_threads', 'Closing Web', 'umbral', 'spirit', 60, 'Threads close around both of your creatures and silence them.', {
    charge: true,
    spread: true,
    effects: [{ k: 'inflict', status: 'silence', chance: 100, dur: 2, to: 'foe' }],
  }),
  g('gr_rend', 'Rend the Fold', 'umbral', 'phys', 120, 'Tears at one creature. Blocking hardly helps: dodge it.', { charge: true }),
  g('gr_judgement', 'Last Light', 'flame', 'spirit', 84, 'Light falls on both of your creatures. It cannot be dodged.', {
    charge: true,
    spread: true,
  }),
];
export const BOSSES: BossDef[] = [
  { id: 'moss_golem', rule: 'Watch what it is about to do, and break its stance.', hp: 0.6, poise: 4, phases: [] },
  {
    id: 'briar_sentinel',
    rule: 'It regrows until you break its stance.',
    hp: 1.9,
    poise: 6,
    phases: [
      { below: 1, name: 'Rooted', say: 'Its roots sink deep and it begins to regrow.', perks: ['b_regrow'] },
      { below: 0.5, name: 'Bramble Wall', say: 'Thorns close around it.', perks: ['b_regrow', 'b_thorns'] },
    ],
    great: { move: 'gr_overgrow', every: 4, from: 3 },
  },
  {
    id: 'cinder_colossus',
    rule: 'Every few turns it erupts. Break it while it gathers and nothing comes.',
    hp: 1.9,
    poise: 6,
    phases: [
      { below: 1, name: 'Banked Fire', say: 'Heat gathers under its skin.', perks: [] },
      { below: 0.5, name: 'Open Furnace', say: 'Its chest splits open and burns white.', perks: ['b_rage'] },
    ],
    great: { move: 'gr_eruption', every: 3, from: 2 },
  },
  {
    id: 'tide_oracle',
    rule: 'It changes its element every other turn. Look before you strike.',
    hp: 1.9,
    poise: 6,
    phases: [
      { below: 1, name: 'Still Water', say: 'Its scales begin to change colour.', perks: ['b_scale'] },
      { below: 0.45, name: 'Rising Water', say: 'The water around it starts to climb.', perks: ['b_scale', 'b_halo'] },
    ],
    great: { move: 'gr_flood', every: 4, from: 4 },
    shift: ['tide', 'stone', 'storm', 'verdant'],
  },
  {
    id: 'tempest_roc',
    rule: 'When it climbs, prepare to dodge. High up it is hard to hurt.',
    hp: 2.1,
    poise: 6,
    phases: [
      { below: 1, name: 'Circling', say: 'It circles above the spire.', perks: ['b_soar'] },
      { below: 0.5, name: 'Eye of the Storm', say: 'The storm closes in around it.', perks: ['b_soar', 'b_haste'] },
    ],
    great: { move: 'gr_dive', every: 3, from: 2 },
  },
  {
    id: 'obsidian_titan',
    rule: 'Its plates halve all damage until its stance is broken.',
    hp: 1.5,
    poise: 7,
    phases: [
      { below: 1, name: 'Black Plates', say: 'Its plates lock together.', perks: ['b_plates'] },
      { below: 0.4, name: 'Bare Core', say: 'The plates fall away and it rages.', perks: ['b_rage'] },
    ],
    great: { move: 'gr_collapse', every: 4, from: 3 },
  },
  {
    id: 'gloom_weaver',
    rule: 'It hides its next move and pulls at your energy.',
    hp: 1.9,
    poise: 7,
    phases: [
      { below: 1, name: 'Veiled', say: 'It draws a veil over itself.', perks: ['b_veil'] },
      { below: 0.5, name: 'Tightening Threads', say: 'The veil tears. Its threads pull tight.', perks: ['b_drain', 'b_rage'] },
    ],
    great: { move: 'gr_threads', every: 4, from: 3 },
  },
  {
    id: 'fracture_avatar',
    rule: 'Below half its health a second self appears and it acts twice.',
    hp: 2.2,
    poise: 8,
    phases: [
      { below: 1, name: 'Whole', say: 'The fracture takes a shape.', perks: [] },
      { below: 0.65, name: 'Hidden Half', say: 'One half of it slips out of sight.', perks: ['b_veil'] },
      { below: 0.35, name: 'Second Self', say: 'It splits in two and both halves move.', perks: ['b_mirror'], acts: 2 },
    ],
    great: { move: 'gr_rend', every: 4, from: 3 },
  },
  {
    id: 'fold_seraph',
    rule: 'Its halo returns every turn until its stance is broken.',
    hp: 2.2,
    poise: 8,
    phases: [
      { below: 1, name: 'Halo', say: 'Light closes around it like a shell.', perks: ['b_halo'] },
      { below: 0.65, name: 'Turning Light', say: 'The light runs through every colour.', perks: ['b_halo', 'b_scale'] },
      { below: 0.3, name: 'Last Dawn', say: 'It opens every wing.', perks: ['b_rage', 'b_haste'] },
    ],
    great: { move: 'gr_judgement', every: 4, from: 4 },
    shift: ['flame', 'storm', 'umbral', 'tide'],
  },
  {
    id: 'solar_wyrmling_echo',
    rule: 'It burns hotter below half its health.',
    hp: 4.2,
    poise: 6,
    phases: [
      { below: 1, name: 'Sunrise', say: 'It gathers the morning.', perks: [] },
      { below: 0.5, name: 'High Noon', say: 'It burns at its brightest.', perks: ['b_rage', 'b_halo'] },
    ],
    great: { move: 'gr_eruption', every: 4, from: 3 },
  },
  {
    id: 'ember_kit_echo',
    rule: 'You cannot see what it plans, and it acts twice when it is hurt.',
    hp: 4.6,
    poise: 5,
    phases: [
      { below: 1, name: 'Mirage', say: 'Which of the nine tails is real?', perks: ['b_veil'] },
      { below: 0.45, name: 'Nine at Once', say: 'All of them were real.', perks: ['b_mirror'], acts: 2 },
    ],
  },
  {
    id: 'dawn_fledgling_echo',
    rule: 'When it climbs, prepare to dodge.',
    hp: 3.4,
    poise: 5,
    phases: [
      { below: 1, name: 'First Flight', say: 'It climbs on the morning wind.', perks: ['b_soar'] },
      { below: 0.5, name: 'Dawn Chorus', say: 'Its song heals it.', perks: ['b_soar', 'b_regrow'] },
    ],
    great: { move: 'gr_dive', every: 3, from: 3 },
  },
  {
    id: 'abyssal_warden_echo',
    rule: 'Its halo returns every turn until its stance is broken.',
    hp: 3.4,
    poise: 7,
    phases: [
      { below: 1, name: 'Anchored', say: 'It sets its anchor.', perks: ['b_halo'] },
      { below: 0.4, name: 'Loosed Chains', say: 'The chains come free.', perks: ['b_rage', 'b_drain'] },
    ],
    great: { move: 'gr_threads', every: 4, from: 3 },
  },
  {
    id: 'orvath_echo',
    rule: 'Its plates halve all damage until its stance is broken.',
    hp: 2.7,
    poise: 7,
    phases: [
      { below: 1, name: 'Far Weight', say: 'Everything near it grows heavy.', perks: ['b_plates'] },
      { below: 0.4, name: 'Falling Star', say: 'It begins to fall.', perks: ['b_rage'] },
    ],
    great: { move: 'gr_collapse', every: 4, from: 2 },
  },
];
export const BOSS: Record<string, BossDef> = Object.fromEntries([...BOSSES, ...HUNT_BOSSES].map(b => [b.id, b]));
/** the phase a boss is in at this part of its health */
export const phaseAt = (b: BossDef, part: number): number => {
  let n = 0;
  b.phases.forEach((p, i) => {
    if (part <= p.below) n = i;
  });
  return n;
};
/** the great attack begins to gather on this turn */
export const greatTurn = (b: BossDef, turn: number): boolean =>
  !!b.great && turn >= b.great.from && (turn - b.great.from) % b.great.every === 0;
