/** Authored story text: the opening, chapter beats, seal ceremonies, the Fracture's truth, the finale, epilogue and credits. */
import type { Line } from '../ui/Misc';
export const INTRO = (name: string, partner: string): Line[] => [
  { who: 'Elder Maro', portrait: 'elder_maro', text: `${name}. Come in, come in. The lanterns have been restless all week.` },
  {
    who: 'Elder Maro',
    portrait: 'elder_maro',
    text: 'The realms have always lain close together, stitched by what we call the Fold. Lately the stitching frays. Beasts wander where they never did, and the old seals grow warm.',
  },
  {
    who: 'Elder Maro',
    portrait: 'elder_maro',
    text: `Keepers do not command creatures. We resonate with them. ${partner} chose you as much as you chose it, and that is the whole craft.`,
  },
  {
    who: 'Elder Maro',
    portrait: 'elder_maro',
    text: 'Visit Professor Alder in the Academy for a lesson, then walk to the Verdant Canopy. Four guardians keep four Realm Seals. Earn them, and we may learn why the Fold is failing.',
  },
];
export const ACADEMY_PRE: Line[] = [
  {
    who: 'Professor Alder',
    portrait: 'academy_master',
    text: 'Welcome! Three rules. One: the affinity wheel. Flame beats Verdant beats Stone beats Storm beats Tide beats Umbral beats Flame. Beating it deals half again as much; losing to it, a third less.',
  },
  {
    who: 'Professor Alder',
    portrait: 'academy_master',
    text: 'Two: energy. Every technique costs energy; you start with 60 and regain 15 each turn. Brace to regain 25 more and halve the next blow.',
  },
  {
    who: 'Professor Alder',
    portrait: 'academy_master',
    text: 'Three: rhythm. When you strike, a ring closes around the target. Press Space as it meets the inner circle and the blow lands harder. Press the same way when you are struck and you take less. Show my golem what you have learned.',
  },
];
export const ACADEMY_POST: Line[] = [
  {
    who: 'Professor Alder',
    portrait: 'academy_master',
    text: 'Splendid. You will do. Weak creatures bind easily, so wear them down before you throw a Seal. And never be afraid to switch.',
  },
];
/** said once, right before the first battle with two on each side */
export const PAIR_LESSON: Line[] = [
  {
    who: 'Professor Alder',
    portrait: 'academy_master',
    text: 'A letter from Professor Alder: “You will meet pairs now, so send two of your own. Each of them gets an order every turn, and one can protect the other.”',
  },
  {
    who: 'Professor Alder',
    portrait: 'academy_master',
    text: '“Good hits fill the Resonance bar. When it is full, two partners who suit each other strike as one. A foe shows its next technique above its head, so you can prepare or switch.”',
  },
];
/** one each time the Professor is visited after the first lesson */
export const LESSONS: string[] = [
  'The pips below a creature are its stance. Techniques it is weak to take two away. At none it breaks: it loses its turn and everything hurts it more.',
  'Look above a foe before you give an order. It shows what comes next. A creature that resists that technique can take the place of one that does not.',
  'A combo needs two different affinities. Flame and Storm do not do the same as Tide and Stone, so try your partners in every pairing.',
  'Every family has a nature, and every creature a trait of its own. Open your Party and turn to Nature. A charm on top of that, and no two are alike.',
  'Hold Shift to sneak. A creature you reach from behind starts off balance. One that reaches you from behind has the first move, so look around.',
  'Glowing tracks belong to something with a name. Follow three of them and it is close. Your journal knows the stories, on the page of the hunts.',
  'Trust grows with every battle a creature stands through. A trusted one fills the Resonance bar faster, and at the deepest bond it outlasts one blow that should have felled it.',
  'A guardian changes when it is hurt. Read the plate below its name: it says what is different and what to do about it.',
];
export const RIVAL_INTRO: Line[] = [
  {
    who: 'Mara Vell',
    portrait: 'mara',
    text: 'Oh. You got a partner too. I got mine a week ago, so I’m miles ahead. Let’s find out how many.',
  },
];
export const SEAL: Record<string, Line[]> = {
  canopy: [
    { text: 'The Canopy Seal settles in your palm: a pressed leaf of light. The forest hums, relieved.' },
    { who: 'Briar Sentinel', portrait: undefined, text: 'The Fold is thinner in the Ashen Reach. Go there. Be gentle with what you find.' },
  ],
  ashen: [
    { text: 'The Ashen Seal is warm, like an ember kept alive on purpose.' },
    { who: 'Cinder Colossus', text: 'Water remembers what fire forgets. The Tidemirror Basin lies east. Ask it what it saw.' },
  ],
  basin: [
    { text: 'The Tide Seal ripples against your fingers and shows your own face, calm for once.' },
    {
      who: 'Tide Oracle',
      text: 'The Fold was not torn from outside. Something inside has been asking to be heard. The Stormspire will tell you more.',
    },
  ],
  spire: [
    { text: 'The Storm Seal hums with distant thunder. Four Realm Seals now answer to you.' },
    { who: 'Tempest Roc', text: 'The Quarry first cracked, and it remembers why. Go there, and listen to the Titan.' },
  ],
};
export const TITAN_WIN: Line[] = [
  {
    who: 'Obsidian Titan',
    text: 'Long ago the Keepers stitched the realms into one living Fold. They did it in grief, to save a dying world. Nobody asked what the Fold wanted.',
  },
  {
    who: 'Obsidian Titan',
    text: 'It has grown, and it has begun to feel. The Fracture is not a wound made by an enemy. It is a voice. Go through the Rift to the Heart, and hear it.',
  },
];
export const WEAVER_WIN: Line[] = [
  { who: 'Gloom Weaver', text: 'Do not cut the thread. Follow it. It ends in a heart that has never been spoken to.' },
  { text: 'The seam opens onto the Heart of the Fold.' },
];
export const RIVAL_END: Line[] = [
  { who: 'Mara Vell', portrait: 'mara', text: 'You beat me four times. I’m not even angry. Go. I’ll hold the road open behind you.' },
];
export const AVATAR_WIN: Line[] = [
  {
    who: 'Fracture Avatar',
    text: 'Only a crack that wanted to be a door. Thank you for stopping. Now: will you stay and finish what we started?',
  },
];
export const EPILOGUE: Line[] = [
  { text: 'Dawn arrives in every realm at once.' },
  { who: 'Elder Maro', portrait: 'elder_maro', text: 'The lanterns are calm. I have not seen them calm in years. Thank you, Keeper.' },
  {
    who: 'Elder Maro',
    portrait: 'elder_maro',
    text: 'The realms are yours to wander now. The echoes of the old guardians wait in their trials, and old friends want rematches. Take your time.',
  },
];
export const CREDITS: { head: string; lines: string[] }[] = [
  { head: 'Fracture Beasts', lines: ['A KYNTRAZE game'] },
  { head: 'Design & Code', lines: ['Original design, rules and game systems'] },
  { head: 'Art', lines: ['Original creature, character and realm illustration', 'Generated with image tools and curated by hand'] },
  { head: 'Audio', lines: ['Original synthesised music and effects'] },
  { head: 'Thank you', lines: ['For listening to the Fold.'] },
];
