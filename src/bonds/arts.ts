/** B68 Bond Arts: ten optional, unranked companion techniques (one per Stage II / III per companion). Pure tuning data; the behaviour is registered as
 * companion styles in src/sim/BondArts.ts. An art REPLACES that cycle's ordinary assist (never an extra attack), is chosen before the run, snapshotted
 * per fighter and immutable for the run. Budgets sit near the ordinary assist (90-110% against the packs it is meant for). */
export interface BondArtDef {
  id: string; companion: string; stage: 2 | 3; name: string; blurb: string; /** icon cell in art/fam/b68/icons.png (row-major, 5 columns) */ icon: number;
  /** registered companion style id */ style: string;
  /** seconds between assists and damage per hit as a fraction of the hero's auto-attack damage (replaces the companion's own) */ cd: number; mul: number;
  /** hard caps: targets or hits per cycle, effect radius / reach (px), displacement (px), and the style's own extra numbers */ cap: number; radius: number; push: number; extra: number; windup: number; recover: number;
}
const A = (a: BondArtDef) => a;
export const BOND_ARTS: readonly BondArtDef[] = [
  A({ id: 'dragon_intercept', companion: 'dragon', stage: 2, name: 'Solar Intercept', blurb: 'Rushes the nearest foe in a straight telegraphed line for one stronger, focused strike. Fewer targets than the bite.', icon: 0, style: 'art_intercept', cd: 3.4, mul: 1.15, cap: 2, radius: 54, push: 0, extra: 0.3, windup: 0.3, recover: 0.34 }),
  A({ id: 'dragon_ring', companion: 'dragon', stage: 3, name: 'Wyrm Ring', blurb: 'Releases a wide bounded pulse of flame around itself. Lower power per target, slower to return.', icon: 5, style: 'art_ring', cd: 4.4, mul: 0.5, cap: 6, radius: 122, push: 0, extra: 0, windup: 0.34, recover: 0.38 }),
  A({ id: 'fox_pounce', companion: 'fox', stage: 2, name: 'Ember Pounce', blurb: 'Hunts the most wounded foe and lands one committed burst, then needs a visible moment to recover.', icon: 1, style: 'art_pounce', cd: 3.4, mul: 1.5, cap: 1, radius: 0, push: 0, extra: 0, windup: 0.22, recover: 0.42 }),
  A({ id: 'fox_relay', companion: 'fox', stage: 3, name: 'Tail Relay', blurb: 'Three sequential darts hop between different foes. The total is capped; it never multiplies other effects.', icon: 6, style: 'art_relay', cd: 3.0, mul: 0.3, cap: 3, radius: 0, push: 0, extra: 0, windup: 0.18, recover: 0.26 }),
  A({ id: 'phoenix_lance', companion: 'phoenix', stage: 2, name: 'Dawn Lance', blurb: 'A line of light aimed at the farthest foe in reach, hitting what stands in the lane. Keep the lane clear.', icon: 2, style: 'art_lance', cd: 3.2, mul: 0.55, cap: 4, radius: 38, push: 0, extra: 0, windup: 0.26, recover: 0.3 }),
  A({ id: 'phoenix_wing', companion: 'phoenix', stage: 3, name: 'Star Wing', blurb: 'Two flares on distinct arcs, each at a different foe. The same budget, spread out.', icon: 7, style: 'art_wing', cd: 3.1, mul: 0.3, cap: 2, radius: 0, push: 0, extra: 0, windup: 0.26, recover: 0.3 }),
  A({ id: 'guardian_guard', companion: 'guardian', stage: 2, name: 'Rift Guard', blurb: 'Instead of attacking, raises a brief ward that softens the next hit on its owner. The saving is capped and it never stacks with invulnerability.', icon: 3, style: 'art_guard', cd: 6.5, mul: 0, cap: 1, radius: 0, push: 0, extra: 0.12, windup: 0.42, recover: 0.4 }),
  A({ id: 'guardian_pulse', companion: 'guardian', stage: 3, name: 'Warden Pulse', blurb: 'A controlled pulse that staggers and nudges ordinary foes. Bosses are never moved.', icon: 8, style: 'art_pulse', cd: 4.4, mul: 0.35, cap: 6, radius: 118, push: 46, extra: 0.28, windup: 0.42, recover: 0.4 }),
  A({ id: 'orvath_coil', companion: 'orvath', stage: 2, name: 'Gravity Coil', blurb: 'Draws a small cluster inward, then lands one delayed strike. Nothing passes through walls and no boss is pulled.', icon: 4, style: 'art_coil', cd: 3.6, mul: 0.7, cap: 5, radius: 96, push: 34, extra: 0.55, windup: 0.3, recover: 0.34 }),
  A({ id: 'orvath_sweep', companion: 'orvath', stage: 3, name: 'Horizon Sweep', blurb: 'Two orbit arcs sweep the target area, one hit per foe each, then a bounded delayed pulse. No lingering well.', icon: 9, style: 'art_sweep', cd: 4.2, mul: 0.4, cap: 6, radius: 110, push: 0, extra: 0.8, windup: 0.3, recover: 0.36 }),
];
export const artOf = (id: string | null | undefined): BondArtDef | undefined => (id ? BOND_ARTS.find(a => a.id === id) : undefined);
export const artsOfCompanion = (companion: string) => BOND_ARTS.filter(a => a.companion === companion);
/** the rule id carried by a run that opted into Bond Arts; a separate seed contract and record set, never ranked */
export const BOND_RULES_ID = 'bond1';
