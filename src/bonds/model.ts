/** B68 Celestial Bonds: the pure data of permanent companion growth. A bond is keyed by the companion's stable id (never by roster position). Growth is cosmetic (three stages of body) plus two optional, unranked Bond Arts; it never changes a stat by itself. Identity (names, palettes) stays in src/characters; policy lives here, saves in profile.ts. */
import { activeRegistry } from '../characters/resolve';

export type BondStage = 1 | 2 | 3;
export type TrialId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export const TRIAL_IDS: readonly TrialId[] = ['A', 'B', 'C', 'D', 'E', 'F'];

/** the exact launch conditions (tuned only after testing) */
export const BOND_RULES = {
  /** a Stage II / III needs this many distinct trials of its tier */ need: 2,
  tier2: ['A', 'B', 'C'] as readonly TrialId[],
  tier3: ['D', 'E', 'F'] as readonly TrialId[],
  /** B: legitimate familiar assist hits and survived seconds in one eligible run (or a victory) */ assistHits: 20,
  survive: 480,
  /** C: completed Overdrive merge + reform pairs (across runs) */ merges: 2,
  /** E: distinct Odyssey combat realms in which the familiar landed a real assist, in one journey */ realms: 2,
  /** F: distinct foes beyond the Warden and the Seraph defeated while standing, across eligible runs: a Nemesis rival (Rival Hunt at Standard or Veteran, or an Odyssey detour; never training) or another boss (Regent, Chronophage, Hollow Choir...) */ rivals: 2,
  /** retained run ids for deduplication */ ledger: 64,
  counterCap: 99,
} as const;

export interface TrialDef {
  id: TrialId;
  tier: 2 | 3;
  title: string;
  hint: string;
}
export const TRIALS: Record<TrialId, TrialDef> = {
  A: { id: 'A', tier: 2, title: 'Warden Slayer', hint: 'Defeat a Fracture Warden together.' },
  B: {
    id: 'B',
    tier: 2,
    title: 'Steadfast Partner',
    hint: `Land ${BOND_RULES.assistHits} assists and survive ${BOND_RULES.survive / 60} minutes in one run, or win.`,
  },
  C: { id: 'C', tier: 2, title: 'One Spirit', hint: `Complete ${BOND_RULES.merges} Overdrive merges and returns.` },
  D: { id: 'D', tier: 3, title: 'Seraph Breaker', hint: 'Defeat the Null Seraph together.' },
  E: { id: 'E', tier: 3, title: 'Realm Walker', hint: `Land an assist in ${BOND_RULES.realms} different Odyssey realms in one journey.` },
  F: {
    id: 'F',
    tier: 3,
    title: 'Rival Hunters',
    hint: `Defeat ${BOND_RULES.rivals} different rivals, or bosses beyond the Warden and the Seraph, while standing.`,
  },
};

/** how each mode treats a bond appearance and the Bond Arts (documented capability map, read by the sanctuary and the status report) */
export type BondModeId = 'rush' | 'tactics' | 'legends' | 'convergence' | 'beasts' | 'arena' | 'nexus';
export interface ModeCaps {
  growthPreview: boolean;
  cosmeticInPlay: boolean;
  fusionCosmetic: boolean;
  bondArts: boolean /** the look is read from this device only: it changes how you see the companion, never what another player sees */;
  viewerLocal: boolean /** where the chosen body is drawn in play */;
  where: string;
  note: string;
}
export const MODE_CAPS: Record<BondModeId, ModeCaps> = {
  nexus: {
    growthPreview: true,
    cosmeticInPlay: true,
    fusionCosmetic: true,
    bondArts: false,
    viewerLocal: true,
    where: 'Sanctuary shrine and the follower',
    note: 'The sanctuary and the follower use the chosen body.',
  },
  rush: {
    growthPreview: true,
    cosmeticInPlay: true,
    fusionCosmetic: true,
    bondArts: true,
    viewerLocal: false,
    where: 'The familiar beside you, its spirit armour while merged, and its return',
    note: 'Chosen body and spirit armour in play. Bond Arts are an opt-in, unranked run rule (solo, couch, and private online rooms, where each seat picks its own look and art and both players see them).',
  },
  tactics: {
    growthPreview: true,
    cosmeticInPlay: true,
    fusionCosmetic: false,
    bondArts: false,
    viewerLocal: true,
    where: "Each hero's battle familiar, its assist, merge flight and reform",
    note: 'The battle familiar wears the chosen body through assist, merge and reform; the fused overlay keeps its original art. Turns, damage and anchors are unchanged.',
  },
  legends: {
    growthPreview: true,
    cosmeticInPlay: true,
    fusionCosmetic: false,
    bondArts: false,
    viewerLocal: true,
    where: "The familiar card's hologram on the board",
    note: 'Seen on your screen only: the card, its id, text, cost, stats and awakening chain are unchanged, and your opponent sees their own choice.',
  },
  convergence: {
    growthPreview: true,
    cosmeticInPlay: true,
    fusionCosmetic: false,
    bondArts: false,
    viewerLocal: true,
    where: 'Familiar units on the bench and board',
    note: 'Seen on your screen only: the unit id, stars, traits, rank badge and size are unchanged.',
  },
  beasts: {
    growthPreview: true,
    cosmeticInPlay: true,
    fusionCosmetic: false,
    bondArts: false,
    viewerLocal: true,
    where: 'The mentor figure in a legendary echo trial',
    note: 'Your companion watches its echo trial in the chosen body. The echo species, its art, evolution chain, type, stats and capture rules stay separate.',
  },
  arena: {
    growthPreview: true,
    cosmeticInPlay: true,
    fusionCosmetic: false,
    bondArts: false,
    viewerLocal: true,
    where: "The familiar drawn along a signature's path",
    note: 'Seen on your screen only: no hitbox, physics, vision or rule reads it; the core, players and goals read as before.',
  },
};

/** per-stage authored text and combat scale; `scale` is the in-world size multiplier (deliberately small so a mature beast never hides a telegraph) */
export interface BondStageDef {
  title: string;
  blurb: string;
  scale: number;
}
export interface BondDef {
  companion: string;
  hero: string;
  stages: [BondStageDef, BondStageDef, BondStageDef] /** the two Bond Arts: Stage II, Stage III */;
  arts: [string, string];
  voice: { greet: string; happy: string; rest: string };
}
const DEFS: Record<string, Omit<BondDef, 'hero' | 'companion'>> = {
  dragon: {
    stages: [
      { title: 'Solar Wyrmling', blurb: 'Loyal and brave. It curls around Kai the moment the fight starts.', scale: 1 },
      {
        title: 'Radiant Wyrm',
        blurb: 'A long luminous body with swept horns and solar fins. Bites turn into sweeping spirals.',
        scale: 1.08,
      },
      {
        title: 'Crowned Solar Dragon',
        blurb: 'A regal serpent under a segmented crown of light, gliding with calm authority.',
        scale: 1.16,
      },
    ],
    arts: ['dragon_intercept', 'dragon_ring'],
    voice: {
      greet: 'It lifts its head and warms the air around you.',
      happy: 'It spirals once and puffs a ring of sparks.',
      rest: 'It coils into a drowsy knot, tail-flame glowing low.',
    },
  },
  fox: {
    stages: [
      { title: 'Ember Kit', blurb: 'Playful and quick. It pounces first and thinks second.', scale: 1 },
      { title: 'Cinder Vulpine', blurb: 'Longer limbs, a sharper face and three tails that each flare on their own beat.', scale: 1.08 },
      { title: 'Nine-Tail Sovereign', blurb: 'Feral and noble. Nine readable tails fan out behind an ember mane.', scale: 1.16 },
    ],
    arts: ['fox_pounce', 'fox_relay'],
    voice: {
      greet: 'It trots up and bumps your hand, tails swishing.',
      happy: 'It hops, all tails flaring at once.',
      rest: 'It tucks its nose under its tails and watches you with one eye.',
    },
  },
  phoenix: {
    stages: [
      { title: 'Dawn Fledgling', blurb: 'Observant and graceful. It watches before it acts.', scale: 1 },
      { title: 'Aurora Phoenix', blurb: 'Broad articulated wings and a long feather train that catches the light.', scale: 1.08 },
      { title: 'Celestial Dawn', blurb: 'A crowned phoenix with star-feather arcs. It hovers like a held breath.', scale: 1.16 },
    ],
    arts: ['phoenix_lance', 'phoenix_wing'],
    voice: {
      greet: 'It banks closer, wings folding in a slow bow.',
      happy: 'It fans its train and the stars in it flicker.',
      rest: 'It folds into a soft glow and breathes in time with you.',
    },
  },
  guardian: {
    stages: [
      { title: 'Abyssal Warden', blurb: "A quiet protector. It never leaves Vex's shadow.", scale: 1 },
      { title: 'Rift Sentinel', blurb: 'Articulated armour limbs inside an expanded spectral shell.', scale: 1.08 },
      { title: 'Abyssal Colossus', blurb: 'An ancient mask and a layered, lopsided armour of the old void.', scale: 1.16 },
    ],
    arts: ['guardian_guard', 'guardian_pulse'],
    voice: {
      greet: 'It turns its mask toward you and the cracks glow softly.',
      happy: 'Its shards chime once, a sound like a small bell.',
      rest: 'It settles its weight and the glow dims to a heartbeat.',
    },
  },
  orvath: {
    stages: [
      { title: 'Orvath', blurb: 'Curious and composed. A small gravity serpent that orbits Astra.', scale: 1 },
      { title: 'Orbit Leviathan', blurb: 'Fins, crescent armour and a long coil that loops through the air.', scale: 1.08 },
      { title: 'Horizon Leviathan', blurb: 'A ringed serpent under a fractured halo, coiled in a grand slow curve.', scale: 1.16 },
    ],
    arts: ['orvath_coil', 'orvath_sweep'],
    voice: {
      greet: 'It drifts around you once, shards ringing softly.',
      happy: 'It loops a gravity ring and lets it fall apart.',
      rest: 'It coils in a loose figure-eight and the shards slow to a stop.',
    },
  },
};
const extra = new Map<string, BondDef>();
/** a companion authored after B68 may opt into growth; one that does not stays Stage I with no Bond Arts (a safe, documented default) */
export function registerBond(def: BondDef) {
  const c = activeRegistry().published.find(h => h.companion.id === def.companion);
  if (!c || c.id !== def.hero) throw new Error(`Bond: companion "${def.companion}" does not belong to hero "${def.hero}"`);
  if (DEFS[def.companion] || extra.has(def.companion)) throw new Error(`Bond: "${def.companion}" is already registered`);
  extra.set(def.companion, def);
}
export const bondDefs = (): BondDef[] => {
  const out: BondDef[] = [];
  for (const c of activeRegistry().published) {
    const d = DEFS[c.companion.id];
    if (d) out.push({ ...d, companion: c.companion.id, hero: c.id });
    else if (extra.has(c.companion.id)) out.push(extra.get(c.companion.id)!);
  }
  return out;
};
export const bondOfCompanion = (id: string): BondDef | undefined => bondDefs().find(d => d.companion === id);
export const bondOfHero = (hero: string): BondDef | undefined => bondDefs().find(d => d.hero === hero);
/** every companion of the published roster (a companion without growth content is Stage I only) */
export const companionIds = (): string[] => activeRegistry().published.map(c => c.companion.id);
export const hasGrowth = (companion: string) => !!bondOfCompanion(companion);
export const isCompanionId = (v: unknown): v is string => typeof v === 'string' && companionIds().includes(v);
