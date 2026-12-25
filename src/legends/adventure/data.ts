/** B50 The Fractured Paths: authored content. Chapters, encounters, the nine bosses with their public rules, relics, bargains, origins. Data only. */
import type { Tier } from '../ai/brain';
import type { HeroId, PveArrive, PvePhase, PveSetup, PveUnit } from '../core/types';

/** the round a boss enters on */
const ARRIVE = 3;

export type FightKind = 'duel' | 'elite' | 'boss';
export type NodeKind = FightKind | 'shrine' | 'merchant' | 'rest' | 'reward';
export const NODE_NAME: Record<NodeKind, string> = {
  duel: 'Duel',
  elite: 'Elite',
  boss: 'Boss',
  shrine: 'Shrine',
  merchant: 'Merchant',
  rest: 'Rest',
  reward: 'Cache',
};
export const NODE_HINT: Record<NodeKind, string> = {
  duel: 'A duel against an echo of the Nexus. Win a card, and Glints.',
  elite: 'A legend of the realm, optional and dangerous. Wins a relic and a better card.',
  boss: 'The guardian of this realm. Beat it to move on.',
  shrine: 'A bargain: pay something real for something stronger. You may walk away.',
  merchant: 'Spend Glints on cards, relics, healing or trimming your deck.',
  rest: 'Heal your Core, or temper one card into an upgraded copy.',
  reward: 'An unguarded cache. Pick one of three cards.',
};

/** a deck list written as `id*copies` */
const d = (...parts: string[]): string[] =>
  parts.flatMap(p => {
    const [id, n] = p.split('*');
    return Array<string>(n ? Number(n) : 1).fill(id);
  });

export interface Encounter {
  id: string;
  chapter: number;
  kind: FightKind;
  name: string;
  blurb: string;
  boss?: string;
  deck: string[];
  core: number;
  tier: Tier;
  glints: number;
  passive?: string;
  start: PveUnit[];
  arrive?: PveArrive;
  energy?: number;
  phases: PvePhase[];
}

export interface BossDef {
  id: string;
  name: string;
  title: string;
  chapter: number;
  optional: boolean;
  card: string;
  art: string;
  finisher: 'shatter' | 'unravel' | 'fade' | 'collapse' | 'ascend' | 'break' | 'rewind' | 'devour' | 'void';
  reveal: string;
  rule: string;
}
export const BOSSES: readonly BossDef[] = [
  {
    id: 'warden',
    name: 'Fracture Warden',
    title: 'Keeper of the Gloam Gate',
    chapter: 1,
    optional: false,
    card: 'ren_warden',
    art: 'ad_boss_warden',
    finisher: 'shatter',
    reveal: 'It does not charge. It waits, and every round the wall it hides behind gets thicker.',
    rule: 'Every round begins with Guard on all its units; it falls back and cracks at half Core.',
  },
  {
    id: 'hollow_choir',
    name: 'Hollow Choir',
    title: 'The Song Between Towers',
    chapter: 1,
    optional: true,
    card: 'sora_choir',
    art: 'ad_boss_choir',
    finisher: 'fade',
    reveal: 'A thousand empty voices sing one note. Every wound you give it is sung shut.',
    rule: 'It heals each round and, after half Core, draws an extra card every round.',
  },
  {
    id: 'oathkeeper',
    name: 'The Oathkeeper',
    title: 'Judge of the Ashen Reliquary',
    chapter: 2,
    optional: false,
    card: 'vex_keeper',
    art: 'ad_boss_oathkeeper',
    finisher: 'break',
    reveal: 'It reads the oath of every echo that ever lost here. Then it reads yours.',
    rule: 'Every round it lays an Oath on all your units; after half Core it punishes your strongest unit.',
  },
  {
    id: 'castellan',
    name: 'Crownless Castellan',
    title: 'Lord of Rising Walls',
    chapter: 2,
    optional: true,
    card: 'kai_castellan',
    art: 'ad_boss_castellan',
    finisher: 'collapse',
    reveal: 'No crown, only walls. Every hour its fortress grows by one stone.',
    rule: 'Its units permanently gain health every round; after half Core a last gate adds Guard.',
  },
  {
    id: 'seraph',
    name: 'The Null Seraph',
    title: 'Silence over Aetherfall',
    chapter: 3,
    optional: false,
    card: 'kai_seraph',
    art: 'ad_boss_seraph',
    finisher: 'ascend',
    reveal: 'It has no voice. Where it looks, your strongest answer simply stops.',
    rule: 'Every round your strongest unit starts exhausted; after half Core it also strikes all your units.',
  },
  {
    id: 'mirror_tyrant',
    name: 'The Mirror Tyrant',
    title: 'Court of a Hundred Reflections',
    chapter: 3,
    optional: true,
    card: 'vex_tyrant',
    art: 'ad_boss_tyrant',
    finisher: 'unravel',
    reveal: 'Every pane shows a hero of yours that never lost. None of them is you.',
    rule: 'Its units are Warded each round, so single-target Techniques fizzle; after half Core, Oath on all your units.',
  },
  {
    id: 'regent',
    name: 'Paradox Regent',
    title: 'Who Rules the Expanse',
    chapter: 4,
    optional: false,
    card: 'sora_regent',
    art: 'ad_boss_regent',
    finisher: 'rewind',
    reveal: 'Its hands turn backward. It always seems to have one more hour than it should.',
    rule: 'Every round it banks 2 reserve energy; after half Core it also exhausts your strongest unit.',
  },
  {
    id: 'chronophage',
    name: 'The Chronophage',
    title: 'Eater of Hours',
    chapter: 4,
    optional: true,
    card: 'n_chrono',
    art: 'ad_boss_chrono',
    finisher: 'devour',
    reveal: 'It does not need to win. It only needs the clock to keep running.',
    rule: 'Every round ends with 1 damage to your Core; after half Core it draws extra cards.',
  },
  {
    id: 'sovereign',
    name: 'Sovereign of the Void',
    title: 'The Seam’s Last Throne',
    chapter: 5,
    optional: false,
    card: 'n_sovereign',
    art: 'ad_boss_sovereign',
    finisher: 'void',
    reveal: 'Everything the Nexus forgot sits on this throne. It wants the Far Side to stay shut.',
    rule: 'Two phases: the Void Throne burns all your units each round; the Crown of Fragments exhausts your best and wounds your Core.',
  },
];
export const bossById = (id: string) => BOSSES.find(b => b.id === id)!;

const wall = (card: string, slot: number): PveUnit => ({ card, slot });

const NORMAL: Encounter[] = [
  {
    id: 'n1_sentries',
    chapter: 1,
    kind: 'duel',
    name: 'Relay Sentries',
    blurb: 'Shield-bearers marching in lockstep along a lit relay road.',
    deck: d(
      'n_walker*3',
      'n_aegis*2',
      'n_scribe*2',
      'n_mend*2',
      'kai_lancer*3',
      'kai_bulwark',
      'kai_comet*2',
      'kai_lance*2',
      'kai_guard*2',
      'kai_step',
      'n_ward*2',
      'n_plate',
    ),
    core: 8,
    tier: 'initiate',
    glints: 18,
    start: [],
    phases: [],
  },
  {
    id: 'n1_drifters',
    chapter: 1,
    kind: 'duel',
    name: 'Scrap Drifters',
    blurb: 'Fast, scrappy echoes that hit first and ask questions never.',
    deck: d(
      'ren_hammer*3',
      'ren_stalker*2',
      'ren_break*2',
      'ren_impact*2',
      'n_walker*2',
      'n_spark*2',
      'n_channeler*2',
      'n_lens',
      'n_mimic',
      'ren_knuckles',
      'n_plate*2',
      'ren_chain',
      'n_recall',
    ),
    core: 10,
    tier: 'initiate',
    glints: 18,
    start: [],
    phases: [],
  },
  {
    id: 'n1_relay',
    chapter: 1,
    kind: 'duel',
    name: 'Relay Cascade',
    blurb: 'A tower that keeps passing its hand to the next.',
    deck: d(
      'sora_harrier*3',
      'sora_voice*2',
      'sora_volley*2',
      'n_cantor',
      'n_scribe*3',
      'n_insight*2',
      'n_null*2',
      'sora_lance*2',
      'n_walker*2',
      'n_ward*2',
      'sora_prison',
      'n_aegis*2',
    ),
    core: 6,
    tier: 'initiate',
    glints: 20,
    start: [],
    phases: [],
  },
  {
    id: 'n2_ashwalkers',
    chapter: 2,
    kind: 'duel',
    name: 'Ashwalkers',
    blurb: 'Pilgrims of the reliquary stairs, burning as they climb.',
    deck: d(
      'ren_stalker*3',
      'ren_hammer*2',
      'ren_break*2',
      'ren_finisher*2',
      'ren_meteor',
      'n_walker*2',
      'n_aegis*2',
      'n_spark*2',
      'n_channeler*2',
      'ren_impact*2',
      'n_plate*2',
      'n_ward',
    ),
    core: 6,
    tier: 'initiate',
    glints: 22,
    start: [],
    phases: [],
  },
  {
    id: 'n2_oathbound',
    chapter: 2,
    kind: 'duel',
    name: 'Oathbound Husks',
    blurb: 'Empty armour that keeps its promises: every one of them is a counter-attack.',
    deck: d(
      'vex_husk*3',
      'vex_anchor*2',
      'vex_halo*2',
      'vex_reversal*2',
      'vex_mirror*2',
      'vex_execution*2',
      'vex_fang*2',
      'n_aegis*2',
      'n_ward*2',
      'n_plate*2',
      'n_walker*2',
      'n_sanctuary',
    ),
    core: 10,
    tier: 'adept',
    glints: 22,
    start: [],
    phases: [],
  },
  {
    id: 'n2_wardens',
    chapter: 2,
    kind: 'duel',
    name: 'Reliquary Guard',
    blurb: 'Stone sentinels. They are slow, and they do not stop.',
    deck: d(
      'kai_bulwark*2',
      'vex_anchor*2',
      'n_aegis*3',
      'n_plate*2',
      'n_mend*2',
      'vex_halo*2',
      'kai_guard*2',
      'n_walker*3',
      'n_scribe*2',
      'vex_reversal*2',
      'n_ward*2',
    ),
    core: 12,
    tier: 'adept',
    glints: 22,
    start: [],
    phases: [],
  },
  {
    id: 'n3_windchasers',
    chapter: 3,
    kind: 'duel',
    name: 'Windchasers',
    blurb: 'Archers riding the updrafts between sky islands.',
    deck: d(
      'sora_harrier*3',
      'sora_volley*3',
      'sora_lance*2',
      'sora_pierce*2',
      'n_cantor*2',
      'n_insight*2',
      'n_scribe*2',
      'n_null*2',
      'sora_prison*2',
      'n_walker*2',
      'n_ward',
    ),
    core: 12,
    tier: 'adept',
    glints: 24,
    start: [],
    phases: [],
  },
  {
    id: 'n3_skyguard',
    chapter: 3,
    kind: 'duel',
    name: 'Citadel Skyguard',
    blurb: 'White-armoured lancers who fight in formation.',
    deck: d(
      'kai_lancer*3',
      'kai_comet*2',
      'kai_lance*2',
      'kai_vortex*2',
      'kai_fang*2',
      'kai_bloom',
      'n_aegis*3',
      'n_walker*2',
      'kai_guard*2',
      'kai_step*2',
      'n_mend',
      'n_ward',
    ),
    core: 18,
    tier: 'adept',
    glints: 24,
    start: [],
    phases: [],
  },
  {
    id: 'n3_choristers',
    chapter: 3,
    kind: 'duel',
    name: 'Aether Choristers',
    blurb: 'Singers who mend each other faster than you can break them.',
    deck: d(
      'sora_voice*3',
      'sora_harrier*2',
      'sora_horizon',
      'n_cantor*2',
      'n_mend*3',
      'n_scribe*2',
      'sora_rebirth',
      'sora_descent*2',
      'sora_prison*2',
      'n_aegis*2',
      'n_walker*2',
      'sora_judgment',
    ),
    core: 14,
    tier: 'adept',
    glints: 24,
    start: [],
    phases: [],
  },
  {
    id: 'n4_echoes',
    chapter: 4,
    kind: 'duel',
    name: 'Echoes of the Lost',
    blurb: 'Reflections of duels that never ended.',
    deck: d(
      'vex_husk*2',
      'vex_edge',
      'vex_fang*2',
      'vex_execution*2',
      'vex_severance',
      'n_mimic*2',
      'n_recall*2',
      'n_lens*2',
      'n_spark*2',
      'n_walker*2',
      'n_ward*2',
      'n_plate*2',
      'n_aegis*2',
    ),
    core: 16,
    tier: 'adept',
    glints: 26,
    start: [],
    phases: [],
  },
  {
    id: 'n4_clockwork',
    chapter: 4,
    kind: 'duel',
    name: 'Clockwork Archivists',
    blurb: 'Engines that already know what you are going to draw.',
    deck: d(
      'n_scribe*2',
      'n_cantor*2',
      'n_insight',
      'n_mimic*2',
      'n_lens',
      'sora_volley*2',
      'sora_prison*2',
      'kai_circuit',
      'n_walker*3',
      'n_aegis*3',
      'n_null*2',
      'n_plate*2',
      'n_channeler*2',
    ),
    core: 8,
    tier: 'ascendant',
    glints: 26,
    start: [],
    phases: [],
  },
  {
    id: 'n4_glass',
    chapter: 4,
    kind: 'duel',
    name: 'Glass Court',
    blurb: 'Shattered knights, sharp and impossible to hold.',
    deck: d(
      'ren_cyclone',
      'ren_rampage',
      'ren_meteor*2',
      'ren_break*2',
      'ren_hammer*2',
      'ren_stalker*2',
      'vex_reversal*2',
      'vex_mirror*2',
      'vex_halo*2',
      'n_aegis*2',
      'n_walker*2',
      'n_storm',
      'n_ember*2',
      'n_ward',
    ),
    core: 16,
    tier: 'adept',
    glints: 26,
    start: [],
    phases: [],
  },
  {
    id: 'n5_fragments',
    chapter: 5,
    kind: 'duel',
    name: 'Fragment Pack',
    blurb: 'Pieces of every realm, stitched into something hungry.',
    deck: d(
      'kai_lance*2',
      'ren_break*2',
      'sora_volley*2',
      'vex_reversal*2',
      'n_walker*3',
      'n_aegis*2',
      'n_plate*2',
      'n_storm',
      'n_channeler*2',
      'n_mimic*2',
      'n_ward*2',
      'n_vial',
      'n_edge',
      'ren_finisher',
    ),
    core: 22,
    tier: 'ascendant',
    glints: 28,
    start: [],
    phases: [],
  },
  {
    id: 'n5_voidborn',
    chapter: 5,
    kind: 'duel',
    name: 'Voidborn',
    blurb: 'Things the Nexus forgot to delete. They hit like it.',
    deck: d(
      'ren_finisher*2',
      'ren_meteor*2',
      'vex_execution*2',
      'vex_ruin',
      'kai_cannon',
      'kai_fang*2',
      'sora_pierce*2',
      'n_ember*2',
      'n_spark*2',
      'n_walker*3',
      'n_aegis*2',
      'n_plate*2',
      'n_ward',
    ),
    core: 24,
    tier: 'ascendant',
    glints: 28,
    passive: 'rule_ember_elite',
    start: [],
    phases: [],
  },
  {
    id: 'n5_throne',
    chapter: 5,
    kind: 'duel',
    name: 'Throne Guard',
    blurb: 'The last wall before the seam. Nothing gets through them cheaply.',
    deck: d(
      'kai_bulwark*2',
      'vex_anchor*2',
      'n_aegis*3',
      'n_plate*2',
      'vex_halo*2',
      'kai_guard*2',
      'n_mend*2',
      'ren_hammer*2',
      'ren_stalker*2',
      'n_walker*3',
      'n_ward*2',
    ),
    core: 10,
    tier: 'ascendant',
    glints: 28,
    start: [],
    phases: [],
  },
];

/** Boss data: one card on the board from the start, its own deck, two public rule cards and a phase. */
const BOSS_RULES: Record<
  string,
  {
    core: number;
    tier: Tier;
    deck: string[];
    passive: [string, string];
    energy?: number;
    phase: Omit<PvePhase, 'passive'>;
    start?: PveUnit[];
    glints: number;
    wound?: number;
  }
> = {
  warden: {
    core: 5,
    tier: 'initiate',
    glints: 60,
    passive: ['rule_warden_1', 'rule_warden_2'],
    phase: {
      at: 2,
      name: 'CRACKED BULWARK',
      text: 'The Warden’s wall splits. It falls back, restoring 1 Core, and a shield-bearer steps up.',
      restore: 1,
      units: [wall('n_aegis', 1)],
    },
    deck: d(
      'ren_hammer*3',
      'ren_stalker*2',
      'kai_bulwark*2',
      'n_aegis*3',
      'n_plate*2',
      'n_walker*3',
      'ren_break*2',
      'ren_impact',
      'kai_guard*2',
      'n_ward*2',
      'n_mend*2',
      'kai_comet',
      'ren_knuckles',
    ),
    wound: 3,
  },
  hollow_choir: {
    core: 7,
    tier: 'adept',
    glints: 45,
    passive: ['rule_choir_1', 'rule_choir_2'],
    phase: {
      at: 3,
      name: 'CRESCENDO',
      text: 'The Choir rises a key. Its song now draws a card every round, and a cantor joins.',
      units: [wall('n_cantor', 1)],
    },
    deck: d(
      'sora_voice*3',
      'sora_harrier*3',
      'n_mend*3',
      'n_cantor*2',
      'sora_rebirth',
      'n_scribe*2',
      'sora_volley*2',
      'sora_prison*2',
      'n_aegis*2',
      'n_walker*2',
      'sora_descent',
    ),
  },
  oathkeeper: {
    core: 12,
    tier: 'adept',
    glints: 70,
    passive: ['rule_oath_1', 'rule_oath_2'],
    phase: {
      at: 6,
      name: 'SWORN VERDICT',
      text: 'The Oathkeeper passes judgement. Every round now ends with a verdict on your strongest unit.',
      units: [wall('n_aegis', 3)],
    },
    deck: d(
      'vex_husk*3',
      'vex_anchor*2',
      'vex_halo*2',
      'vex_reversal*2',
      'vex_mirror*2',
      'vex_execution*2',
      'vex_fang*2',
      'vex_ruin',
      'n_aegis*2',
      'n_ward*2',
      'n_walker*2',
      'n_plate*2',
    ),
    wound: 3,
  },
  castellan: {
    core: 6,
    tier: 'adept',
    glints: 55,
    passive: ['rule_castellan_1', 'rule_castellan_2'],
    phase: {
      at: 3,
      name: 'THE LAST GATE',
      text: 'The last gate closes: Guard joins the rising walls, and the Castellan gains an energy.',
      energy: 1,
    },
    deck: d(
      'kai_bulwark*3',
      'n_aegis*3',
      'n_plate*2',
      'kai_lancer*2',
      'kai_guard*2',
      'kai_step',
      'n_walker*3',
      'kai_comet*2',
      'kai_lance*2',
      'n_mend*2',
      'kai_bloom',
      'kai_vortex',
      'n_ward',
    ),
    wound: 3,
  },
  seraph: {
    core: 6,
    tier: 'ascendant',
    glints: 80,
    passive: ['rule_seraph_1', 'rule_seraph_2'],
    phase: {
      at: 3,
      name: 'RINGS OF SILENCE',
      text: 'The Seraph’s rings close in. Every round your units are struck as well as silenced.',
      units: [wall('n_channeler', 1)],
    },
    deck: d(
      'sora_harrier*2',
      'sora_volley*3',
      'sora_lance*2',
      'sora_pierce*2',
      'sora_spear',
      'sora_prison*2',
      'kai_lancer*2',
      'kai_lance*2',
      'n_cantor',
      'n_null*3',
      'n_insight*2',
      'n_aegis*2',
      'n_ward',
    ),
    wound: 4,
  },
  mirror_tyrant: {
    core: 8,
    tier: 'ascendant',
    glints: 60,
    passive: ['rule_tyrant_1', 'rule_tyrant_2'],
    phase: {
      at: 4,
      name: 'EVERY REFLECTION',
      text: 'The glass multiplies. Oath on all your units, and a rift mimic steps through.',
      units: [wall('n_mimic', 3)],
    },
    deck: d(
      'vex_mirror*3',
      'vex_reversal*3',
      'vex_husk*2',
      'vex_halo*2',
      'vex_execution*2',
      'vex_oathbind',
      'n_mimic*3',
      'n_lens*2',
      'n_walker*2',
      'n_aegis*2',
      'n_ward',
    ),
    wound: 3,
  },
  regent: {
    core: 10,
    tier: 'ascendant',
    glints: 90,
    passive: ['rule_regent_1', 'rule_regent_2'],
    phase: {
      at: 5,
      name: 'STUTTERING TIME',
      text: 'Time stutters: your strongest unit loses the round, the Regent gains 2 energy.',
      energy: 2,
      units: [wall('n_scribe', 1)],
    },
    deck: d(
      'sora_volley*2',
      'sora_prison*3',
      'sora_descent*2',
      'sora_pierce*2',
      'sora_judgment',
      'n_scribe*3',
      'n_cantor*2',
      'n_insight*2',
      'n_cache',
      'n_relay',
      'n_walker*2',
      'n_aegis*2',
      'n_null*2',
    ),
    wound: 4,
  },
  chronophage: {
    core: 8,
    tier: 'ascendant',
    glints: 65,
    passive: ['rule_chrono_1', 'rule_chrono_2'],
    phase: {
      at: 4,
      name: 'DEVOURED TIME',
      text: 'Hunger grows. It draws a card every round and a clock-rat scurries in.',
      units: [wall('n_walker', 1), wall('n_walker', 3)],
    },
    deck: d(
      'n_scribe*3',
      'n_cache*2',
      'n_relay*2',
      'n_recall*2',
      'n_insight*2',
      'n_walker*3',
      'n_aegis*3',
      'n_mend*2',
      'kai_circuit',
      'ren_impact*2',
      'n_spark*2',
      'n_channeler',
    ),
    wound: 3,
  },
  sovereign: {
    core: 10,
    tier: 'adept',
    glints: 150,
    passive: ['rule_sovereign_1', 'rule_sovereign_2'],
    phase: {
      at: 7,
      name: 'CROWN OF FRAGMENTS',
      text: 'The throne breaks into a crown. Your units burn and your strongest is held; the Core feels it each round.',
      restore: 3,
      units: [wall('n_channeler', 1), wall('n_channeler', 3)],
    },
    deck: d(
      'kai_lance*2',
      'kai_fang',
      'ren_break*2',
      'ren_meteor*2',
      'ren_finisher*2',
      'sora_volley*2',
      'sora_pierce*2',
      'vex_execution*2',
      'vex_reversal*2',
      'n_walker*3',
      'n_aegis*2',
      'n_plate',
      'n_storm',
      'n_ember*2',
      'n_ward',
    ),
    wound: 4,
  },
};
/** The Sovereign has a second step: its last stand adds energy and a final pulse */
const SOVEREIGN_LAST: PvePhase = {
  at: 4,
  name: 'THE SEAM BREAKS',
  text: 'The seam splits wide. The Sovereign gains 1 energy and a pulse of void strikes all your units.',
  passive: 'rule_sovereign_2',
  energy: 1,
  effects: [{ op: 'damage', who: 'enemies', amount: 1 }],
  units: [{ card: 'n_aegis', slot: 2 }],
};

function bossEncounter(b: BossDef): Encounter {
  const r = BOSS_RULES[b.id];
  const phases: PvePhase[] = [{ ...r.phase, passive: r.passive[1] }];
  if (b.id === 'sovereign') phases.push(SOVEREIGN_LAST);
  return {
    id: `b_${b.id}`,
    chapter: b.chapter,
    kind: b.optional ? 'elite' : 'boss',
    name: b.name,
    blurb: b.title,
    boss: b.id,
    deck: r.deck,
    core: r.core,
    tier: r.tier,
    glints: r.glints,
    passive: r.passive[0],
    start: [],
    arrive: { round: ARRIVE, unit: { card: b.card, slot: 2, ...(r.wound ? { damage: r.wound } : {}) } },
    energy: 0,
    phases,
  };
}
export const ENCOUNTERS: readonly Encounter[] = [...NORMAL, ...BOSSES.map(bossEncounter)];
export const encounterById = (id: string) => ENCOUNTERS.find(e => e.id === id)!;
export const poolOf = (chapter: number) => NORMAL.filter(e => e.chapter === chapter);

export interface Chapter {
  n: number;
  id: string;
  name: string;
  realm: string;
  map: string;
  scene: string;
  boss: string;
  optional: string | null;
  blurb: string;
}
export const CHAPTERS: readonly Chapter[] = [
  {
    n: 1,
    id: 'gloam',
    name: 'The Gloam Circuit',
    realm: 'Gloam Circuit',
    map: 'ad_map_1',
    scene: 'ad_story_1',
    boss: 'warden',
    optional: 'hollow_choir',
    blurb: 'Relay towers, endless roads and echoes that march in step.',
  },
  {
    n: 2,
    id: 'ashen',
    name: 'The Ashen Reliquary',
    realm: 'Ashen Reliquary',
    map: 'ad_map_2',
    scene: 'ad_story_2',
    boss: 'oathkeeper',
    optional: 'castellan',
    blurb: 'A burnt cloister where every oath is still being kept.',
  },
  {
    n: 3,
    id: 'aetherfall',
    name: 'The Aetherfall Citadel',
    realm: 'Aetherfall Citadel',
    map: 'ad_map_3',
    scene: 'ad_story_3',
    boss: 'seraph',
    optional: 'mirror_tyrant',
    blurb: 'White bridges over nothing, and a throne that has never spoken.',
  },
  {
    n: 4,
    id: 'paradox',
    name: 'The Paradox Expanse',
    realm: 'Paradox Expanse',
    map: 'ad_map_4',
    scene: 'ad_story_4',
    boss: 'regent',
    optional: 'chronophage',
    blurb: 'Stairs that go both ways, clocks that run backward.',
  },
  {
    n: 5,
    id: 'seam',
    name: 'The Seam',
    realm: 'The Seam',
    map: 'ad_map_5',
    scene: 'ad_story_5',
    boss: 'sovereign',
    optional: null,
    blurb: 'The crack in the Nexus, and everything that was dropped into it.',
  },
];

export interface Relic {
  id: string;
  name: string;
  text: string;
  glyph: string;
}
export const RELICS: readonly Relic[] = [
  { id: 'spark_coil', name: 'Spark Coil', text: 'Every duel starts with 1 energy already banked.', glyph: '⚡' },
  { id: 'glint_purse', name: 'Glint Purse', text: '+10 Glints after every won duel.', glyph: '◆' },
  { id: 'campfire_kit', name: 'Campfire Kit', text: 'Resting heals 3 more Core.', glyph: '♨' },
  { id: 'seal_ledger', name: 'Seal Ledger', text: 'Merchants charge 20% less.', glyph: '⚖' },
  { id: 'scout_lens', name: 'Scout Lens', text: 'Card rewards offer 4 cards instead of 3.', glyph: '◎' },
  { id: 'steady_ward', name: 'Steady Ward', text: 'Heal 2 Core after every won duel.', glyph: '❈' },
  { id: 'ember_heart', name: 'Ember Heart', text: 'Heal 6 Core now. Elite wins pay 50% more Glints.', glyph: '♥' },
  { id: 'bounty_mark', name: 'Bounty Mark', text: 'Elite and boss wins pay 50% more Glints.', glyph: '★' },
];
export const RELIC_MAX = 4;
export const relicById = (id: string) => RELICS.find(r => r.id === id);

export interface Bargain {
  id: string;
  name: string;
  text: string;
  cost: string;
  gain: string;
}
export const BARGAINS: readonly Bargain[] = [
  { id: 'lantern', name: 'Blood Lantern', text: 'A lantern that burns on whatever you can spare.', cost: 'Lose 5 Core', gain: 'A relic' },
  {
    id: 'pawn',
    name: 'Echo Pawnbroker',
    text: 'Buys a little of your future and temper a card with it.',
    cost: 'Pay 40 Glints',
    gain: 'Upgrade a card',
  },
  { id: 'idol', name: 'Hungry Idol', text: 'It eats names and gives back room in your deck.', cost: 'Lose 4 Core', gain: 'Remove a card' },
  {
    id: 'gambler',
    name: 'Seam Gambler',
    text: 'Everything has a price, and today the house is feeling kind.',
    cost: 'Lose 4 Core',
    gain: '55 Glints',
  },
  { id: 'pool', name: 'Mirror Pool', text: 'A calm surface that shows you rested.', cost: 'Pay 30 Glints', gain: 'Heal 10 Core' },
];

export interface Origin {
  hero: HeroId;
  name: string;
  line: string;
  relic: string;
  art: string;
  realm: string;
}
export const ORIGINS: readonly Origin[] = [
  {
    hero: 'kai',
    name: 'Kai, Kinetic Vanguard',
    line: 'Born on a Gloam relay tower, Kai walks the circuit to find where the Nexus lost its way.',
    relic: 'spark_coil',
    art: 'ad_origin_kai',
    realm: 'Gloam Circuit',
  },
  {
    hero: 'ren',
    name: 'Ren, Ashen Breaker',
    line: 'Ren came out of the Reliquary fire with a scar and a promise to break what keeps echoes in line.',
    relic: 'steady_ward',
    art: 'ad_origin_ren',
    realm: 'Ashen Reliquary',
  },
  {
    hero: 'sora',
    name: 'Sora, Starlit Archer',
    line: 'From above the Aetherfall, Sora saw the seam first, and knew the quiet came from there.',
    relic: 'scout_lens',
    art: 'ad_origin_sora',
    realm: 'Aetherfall Citadel',
  },
  {
    hero: 'vex',
    name: 'Vex, the Exile',
    line: 'Cast out of the Paradox Expanse, Vex answers every blow and remembers every one.',
    relic: 'campfire_kit',
    art: 'ad_origin_vex',
    realm: 'Paradox Expanse',
  },
  {
    hero: 'astra',
    name: 'Astra, Gravity Sovereign',
    line: 'Astra drew the Aetherfall down once already, and now weighs every echo against the sky it fell from.',
    relic: 'seal_ledger',
    art: 'ad_origin_astra',
    realm: 'Aetherfall Citadel',
  },
];
export const originOf = (h: HeroId) => ORIGINS.find(o => o.hero === h)!;

export const RUN = {
  core: 25,
  heal: 8,
  deckMin: 25,
  deckMax: 40,
  copies: 3,
  startGlints: 30,
  chapters: 5,
  offer: 3,
  maxAscension: 3,
  removeBase: 40,
  removeStep: 20,
  upgradePrice: 45,
  healPrice: 40,
  chapterHeal: 6,
  skipGlints: 8,
  afterglow: 5,
  afterglowElite: 3,
} as const;
export const GLINT_PRICE = { common: 25, rare: 45, epic: 75, champion: 100 } as const;
export const RELIC_PRICE = 70;

/** The engine setup for an encounter, from the run's carried state. */
export function setupOf(e: Encounter, carried: { core: number; reserve: number; ascension: number }): PveSetup {
  const b = e.boss ? bossById(e.boss) : null,
    plus = carried.ascension * 2;
  return {
    version: 1,
    boss: e.boss ?? e.id,
    name: b?.name ?? e.name,
    core: [Math.max(1, carried.core), e.core + plus],
    reserve: carried.reserve,
    energy: e.energy || undefined,
    passive: e.passive,
    start: e.start,
    arrive: e.arrive,
    phases: e.phases.map(p => ({ ...p, at: p.at + Math.floor(plus / 2) })),
    free: true,
  };
}

/** The same encounter with another Core; phase thresholds keep their share of it. */
export const withCore = (e: Encounter, core: number): Encounter => ({
  ...e,
  core,
  phases: e.phases.map(p => ({ ...p, at: Math.max(1, Math.round((p.at * core) / e.core)) })),
});
