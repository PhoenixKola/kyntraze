/** Cosmetic-only progression: 16 milestones, 5 cosmetic categories (4 each, the first of each free). Nothing here changes physics, stats or fairness. */
export type CosmeticKind = 'core' | 'trail' | 'banner' | 'emblem' | 'celebration';
export interface Cosmetic {
  id: string;
  kind: CosmeticKind;
  index: number;
  name: string;
  blurb: string;
}
const mk = (kind: CosmeticKind, names: [string, string][]): Cosmetic[] =>
  names.map(([name, blurb], index) => ({ id: `${kind}${index}`, kind, index, name, blurb }));
export const COSMETICS: Cosmetic[] = [
  ...mk('core', [
    ['Sun Core', 'The classic golden core.'],
    ['Ember Core', 'A smouldering crimson core.'],
    ['Crystal Core', 'A faceted azure crystal.'],
    ['Void Core', 'A swirling violet void.'],
  ]),
  ...mk('trail', [
    ['Gilded Sparks', 'A thin trail of golden sparks.'],
    ['Flame Ribbon', 'A ribbon of ember flame.'],
    ['Tide Streak', 'A cool teal wave streak.'],
    ['Stardust', 'Violet stardust.'],
  ]),
  ...mk('banner', [
    ['Gilded Chevron', 'Gold chevrons on cream.'],
    ['Crimson Flame', 'Flames on red.'],
    ['Teal Wave', 'Rolling waves.'],
    ['Violet Star', 'A single bright star.'],
  ]),
  ...mk('emblem', [
    ['Dawnrise', 'A rising sun.'],
    ['Winged Shield', 'A shield with wings.'],
    ['Ember Crown', 'A crown of flames.'],
    ['Night Crescent', 'A crescent among stars.'],
  ]),
  ...mk('celebration', [
    ['Dragon Arc', 'A golden dragon swirl.'],
    ['Fox Trails', 'Crimson fox flames.'],
    ['Phoenix Ribbons', 'Azure phoenix feathers.'],
    ['Guardian Portal', 'Violet portal rings.'],
  ]),
];
export const COSMETIC_BY_ID: Record<string, Cosmetic> = Object.fromEntries(COSMETICS.map(c => [c.id, c]));
export const FREE_COSMETICS = COSMETICS.filter(c => c.index === 0).map(c => c.id);
export interface Milestone {
  id: string;
  name: string;
  text: string;
  reward: string | null;
  target?: number;
}
export const MILESTONES: Milestone[] = [
  { id: 'first_goal', name: 'First Strike', text: 'Score a goal in a real match.', reward: 'trail1' },
  { id: 'first_assist', name: 'Playmaker', text: 'Assist a goal.', reward: 'emblem1' },
  { id: 'first_save', name: 'Last Line', text: 'Make a save.', reward: 'banner1' },
  { id: 'first_win', name: 'Opening Whistle', text: 'Win a match.', reward: 'core1' },
  { id: 'comeback', name: 'Comeback', text: 'Win after trailing by two goals.', reward: 'celebration1' },
  { id: 'hat_trick', name: 'Hat Trick', text: 'Score three goals in one match.', reward: 'core2' },
  { id: 'clean_sheet', name: 'Clean Sheet', text: 'Win without conceding.', reward: 'emblem2' },
  { id: 'all_heroes', name: 'Full Roster', text: 'Play a real match as every hero on the roster.', reward: 'banner2', target: 4 },
  { id: 'awakened', name: 'Awakened', text: 'Awaken a form in a real match.', reward: 'trail2' },
  { id: 'final_form', name: 'Overdrive', text: 'Reach a hero’s final form.', reward: 'celebration2' },
  { id: 'cup_finish', name: 'Cup Run', text: 'Complete the Fracture Cup.', reward: 'banner3' },
  { id: 'cup_win', name: 'Cup Champion', text: 'Win the Fracture Cup.', reward: 'core3' },
  { id: 'drill_graduate', name: 'Academy Graduate', text: 'Complete all eight drills.', reward: 'trail3', target: 8 },
  { id: 'drill_gold', name: 'Gold Standard', text: 'Earn gold medals on four drills.', reward: 'emblem3', target: 4 },
  { id: 'overtime_win', name: 'Sudden Death', text: 'Win in overtime or a shoot-out.', reward: 'celebration3' },
  { id: 'veteran', name: 'Veteran', text: 'Play ten real matches.', reward: null, target: 10 },
];
export const MILESTONE_BY_ID: Record<string, Milestone> = Object.fromEntries(MILESTONES.map(m => [m.id, m]));
export const CLUBS = [
  { name: 'Aether Lions', short: 'AET' },
  { name: 'Ember Comets', short: 'EMB' },
  { name: 'Tidal Surge', short: 'TID' },
  { name: 'Veil Moths', short: 'VEI' },
  { name: 'Azure Herons', short: 'AZU' },
  { name: 'Verdant Stags', short: 'VER' },
  { name: 'Dawn Owls', short: 'DWN' },
  { name: 'Night Wolves', short: 'NGT' },
];
export const ARENAS = [
  { id: 'aetherfall', name: 'Aetherfall Stadium', blurb: 'Gold celestial marble under drifting banners.', accent: '#f5c76a' },
  { id: 'gloam', name: 'Gloam Circuit Arena', blurb: 'A cool industrial ring of moving lights.', accent: '#4fe0ff' },
  { id: 'ashen', name: 'Ashen Coliseum', blurb: 'Ember-lit stone, dust and sparks.', accent: '#ff7a3a' },
  { id: 'paradox', name: 'Paradox Pavilion', blurb: 'Violet fragments floating in mirrored glass.', accent: '#b78aff' },
] as const;
export type ArenaId = (typeof ARENAS)[number]['id'];
export const isArena = (v: unknown): v is ArenaId => ARENAS.some(a => a.id === v);
