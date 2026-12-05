/** Fracture Beasts techniques: 63 typed moves (8 neutral, 37 common across the six affinities, 17 signatures, 1 more common in B66 plus Orvath's coil). Costs: basics 0, common 5-28, signatures 35-50. Effects are data; the battle engine owns the handlers. */
import type { Effect, MoveAffinity, MoveDef, StatusId } from '../core/types';
type Cat = MoveDef['cat'];
const ef = {
  inf: (status: StatusId, chance: number, dur: number, to: 'foe' | 'self' = 'foe'): Effect => ({ k: 'inflict', status, chance, dur, to }),
  heal: (pct: number): Effect => ({ k: 'heal', pct }), cleanse: { k: 'cleanse' } as Effect, guard: (pct: number): Effect => ({ k: 'guard', pct }),
  energy: (amount: number, to: 'foe' | 'self'): Effect => ({ k: 'energy', amount, to }), drain: (pct: number): Effect => ({ k: 'drain', pct }), recoil: (pct: number): Effect => ({ k: 'recoil', pct }),
  ward: (pct: number, dur = 3): Effect => ({ k: 'ward', pct, dur }), pursuit: { k: 'pursuit' } as Effect, fin: (below: number): Effect => ({ k: 'finisher', below }),
};
const m = (id: string, name: string, aff: MoveAffinity, cat: Cat, power: number, acc: number, cost: number, text: string, effects: Effect[] = [], extra: Partial<MoveDef> = {}): MoveDef =>
  ({ id, name, aff, cat, power, acc, cost, prio: 0, effects, text, ...extra });

export const MOVES: MoveDef[] = [
  // neutral
  m('strike', 'Rush Strike', 'neutral', 'phys', 30, 100, 0, 'A plain charge. Always affordable.'),
  m('pulse', 'Echo Pulse', 'neutral', 'spirit', 30, 100, 0, 'A ripple of resonance. Always affordable.'),
  m('quick', 'Quick Step', 'neutral', 'phys', 24, 100, 8, 'Strikes first.', [], { prio: 1 }),
  m('heavy', 'Heavy Slam', 'neutral', 'phys', 56, 90, 20, 'A crushing blow that can miss.'),
  m('chase', 'Chase Down', 'neutral', 'phys', 30, 100, 14, 'Hits much harder if the foe is replaced this turn.', [ef.pursuit]),
  m('breath', 'Mending Breath', 'neutral', 'status', 0, 100, 18, 'Restores 30% of max health.', [ef.heal(30)]),
  m('clear', 'Clear Mind', 'neutral', 'status', 0, 100, 14, 'Removes harmful states and raises a small ward.', [ef.cleanse, ef.ward(10, 2)]),
  m('bolster', 'Bolster', 'neutral', 'status', 0, 100, 10, 'Recovers 30 energy.', [ef.energy(30, 'self')]),
  // flame
  m('ember_dart', 'Ember Dart', 'flame', 'spirit', 35, 100, 10, 'A spark that may leave Scorch.', [ef.inf('scorch', 30, 3)]),
  m('flare_rush', 'Flare Rush', 'flame', 'phys', 46, 100, 14, 'A burning dash.'),
  m('cinder_bite', 'Cinder Bite', 'flame', 'phys', 40, 100, 14, 'A hot bite that may Scorch.', [ef.inf('scorch', 25, 3)]),
  m('flame_wheel', 'Flame Wheel', 'flame', 'phys', 18, 95, 20, 'Three spinning strikes.', [], { hits: 3 }),
  m('smolder', 'Smolder', 'flame', 'status', 0, 90, 14, 'Sets the foe smouldering: Scorch for three turns.', [ef.inf('scorch', 100, 3)]),
  m('searing_wave', 'Searing Wave', 'flame', 'spirit', 56, 95, 24, 'A wide wave of heat.'),
  // tide
  m('bubble_jet', 'Bubble Jet', 'tide', 'spirit', 35, 100, 8, 'A quick stream of water.'),
  m('tide_crash', 'Tide Crash', 'tide', 'phys', 56, 95, 20, 'A heavy wave.'),
  m('rill_barrier', 'Rill Barrier', 'tide', 'status', 0, 100, 16, 'Raises a ward worth 18% of max health.', [ef.ward(18, 3)]),
  m('dew_mend', 'Dew Mend', 'tide', 'status', 0, 100, 16, 'Heals a little each turn for three turns.', [ef.inf('mend', 100, 3, 'self')]),
  m('undertow', 'Undertow', 'tide', 'phys', 40, 100, 14, 'May leave the foe Snared.', [ef.inf('snare', 40, 3)]),
  m('mirror_surge', 'Mirror Surge', 'tide', 'spirit', 50, 100, 22, 'May leave the foe Exposed.', [ef.inf('exposed', 35, 3)]),
  // verdant
  m('thorn_lash', 'Thorn Lash', 'verdant', 'phys', 38, 100, 10, 'A whipping thorn.'),
  m('leaf_blades', 'Leaf Blades', 'verdant', 'spirit', 17, 95, 18, 'Three cutting leaves.', [], { hits: 3 }),
  m('bramble_snare', 'Bramble Snare', 'verdant', 'status', 0, 95, 14, 'Roots slow the foe: Snare for three turns.', [ef.inf('snare', 100, 3)]),
  m('sap_drain', 'Sap Drain', 'verdant', 'spirit', 40, 100, 18, 'Heals you for half of the damage dealt.', [ef.drain(50)]),
  m('regrowth', 'Regrowth', 'verdant', 'status', 0, 100, 20, 'Heals 15% now and Mend for three turns.', [ef.heal(15), ef.inf('mend', 100, 3, 'self')]),
  m('vine_slam', 'Vine Slam', 'verdant', 'phys', 55, 95, 22, 'A heavy swing of vines.'),
  // stone
  m('pebble_shot', 'Pebble Shot', 'stone', 'phys', 32, 100, 5, 'A cheap, reliable stone.'),
  m('crag_slam', 'Crag Slam', 'stone', 'phys', 56, 90, 20, 'A boulder blow that can miss.'),
  m('bulwark_shell', 'Bulwark Shell', 'stone', 'status', 0, 100, 16, 'Halves damage this turn and raises a ward.', [ef.guard(50), ef.ward(12, 2)]),
  m('tremor', 'Tremor', 'stone', 'phys', 44, 100, 20, 'May Daze the foe.', [ef.inf('daze', 20, 1)]),
  m('shard_barrage', 'Shard Barrage', 'stone', 'phys', 12, 95, 18, 'Four glancing shards.', [], { hits: 4 }),
  m('anchor_stance', 'Anchor Stance', 'stone', 'status', 0, 100, 20, 'Raises a ward worth 25% of max health.', [ef.ward(25, 3)]),
  // storm
  m('gust_cut', 'Gust Cut', 'storm', 'phys', 30, 100, 10, 'Strikes first.', [], { prio: 1 }),
  m('static_arc', 'Static Arc', 'storm', 'spirit', 40, 100, 14, 'May leave the foe Snared.', [ef.inf('snare', 30, 3)]),
  m('chain_bolt', 'Chain Bolt', 'storm', 'spirit', 26, 95, 20, 'Two bolts in a row.', [], { hits: 2 }),
  m('thunder_clap', 'Thunder Clap', 'storm', 'spirit', 60, 90, 25, 'A loud, heavy strike that can miss.'),
  m('tailwind', 'Tailwind', 'storm', 'status', 0, 100, 5, 'Recovers 30 energy.', [ef.energy(30, 'self')]),
  m('squall_veil', 'Squall Veil', 'storm', 'status', 0, 85, 20, 'Silences the foe for two turns.', [ef.inf('silence', 100, 2)]),
  // umbral
  m('shade_claw', 'Shade Claw', 'umbral', 'phys', 40, 100, 12, 'May leave the foe Exposed.', [ef.inf('exposed', 25, 3)]),
  m('dread_whisper', 'Dread Whisper', 'umbral', 'status', 0, 100, 14, 'Leaves the foe Exposed: its next hit taken hurts more.', [ef.inf('exposed', 100, 3)]),
  m('hollow_pulse', 'Hollow Pulse', 'umbral', 'spirit', 50, 100, 20, 'Drains 15 of the foe energy.', [ef.energy(-15, 'foe')]),
  m('umbra_snare', 'Umbra Snare', 'umbral', 'status', 0, 85, 20, 'Dazes the foe: its next action comes last.', [ef.inf('daze', 100, 1)]),
  m('gloom_drain', 'Gloom Drain', 'umbral', 'spirit', 45, 100, 22, 'Heals you for 40% of the damage dealt.', [ef.drain(40)]),
  m('nightfall', 'Nightfall', 'umbral', 'spirit', 60, 95, 28, 'May Silence the foe.', [ef.inf('silence', 30, 2)]),
  // signatures (one per fully evolved family and per echo)
  m('dawnfall_lance', 'Dawnfall Lance', 'flame', 'phys', 92, 95, 45, 'Charges for a turn, then strikes. Scorches.', [ef.inf('scorch', 60, 3)], { charge: true, signature: true }),
  m('tidal_bulwark', 'Tidal Bulwark', 'tide', 'spirit', 50, 100, 40, 'Strikes while raising a 25% ward and halving damage this turn.', [ef.ward(25, 3), ef.guard(50)], { signature: true }),
  m('crown_of_briars', 'Crown of Briars', 'verdant', 'phys', 68, 100, 45, 'Snares the foe and surrounds you with Mend.', [ef.inf('snare', 70, 3), ef.inf('mend', 100, 3, 'self')], { signature: true }),
  m('fault_line', 'Fault Line', 'stone', 'phys', 74, 95, 40, 'Splits the ground: may Daze.', [ef.inf('daze', 40, 1)], { signature: true }),
  m('basalt_ram', 'Basalt Ram', 'stone', 'phys', 92, 95, 45, 'A massive charge. You take 15% of the damage back.', [ef.recoil(15)], { signature: true }),
  m('gale_edge', 'Gale Edge', 'storm', 'phys', 30, 100, 35, 'Two edged gusts that strike first.', [], { hits: 2, prio: 2, signature: true }),
  m('static_storm', 'Static Storm', 'storm', 'spirit', 26, 95, 45, 'Three crackling hits that may Snare.', [ef.inf('snare', 30, 3)], { hits: 3, signature: true }),
  m('veilmist', 'Veilmist', 'tide', 'status', 0, 100, 40, 'Heals 35%, removes harmful states and gives Mend.', [ef.heal(35), ef.cleanse, ef.inf('mend', 100, 3, 'self')], { signature: true }),
  m('thorn_web', 'Thorn Web', 'verdant', 'spirit', 45, 95, 40, 'Snares the foe and may leave it Exposed.', [ef.inf('snare', 100, 3), ef.inf('exposed', 60, 3)], { signature: true }),
  m('ashen_talons', 'Ashen Talon Storm', 'flame', 'phys', 22, 95, 45, 'Four raking talons that may Scorch.', [ef.inf('scorch', 50, 3)], { hits: 4, signature: true }),
  m('null_fold', 'Null Fold', 'umbral', 'spirit', 60, 95, 45, 'Silences the foe and drains 25 of its energy.', [ef.inf('silence', 100, 2), ef.energy(-25, 'foe')], { signature: true }),
  m('nocturne_lull', 'Nocturne Lull', 'umbral', 'status', 0, 90, 40, 'Dazes the foe and leaves it Exposed.', [ef.inf('daze', 100, 1), ef.inf('exposed', 100, 3)], { signature: true }),
  m('helion_burst', 'Helion Burst', 'flame', 'spirit', 90, 95, 50, 'A precise solar burst, far stronger against a weakened foe.', [ef.fin(40)], { signature: true }),
  m('nine_tail_mirage', 'Nine-Tail Mirage', 'flame', 'spirit', 52, 100, 45, 'Strikes now and again at the end of next turn, guarding in between.', [ef.guard(40)], { delay: 1, signature: true }),
  m('dawnsong', 'Dawnsong', 'storm', 'spirit', 56, 100, 45, 'A radiant strike that heals you for 25% and gives Mend.', [ef.heal(25), ef.inf('mend', 100, 3, 'self')], { signature: true }),
  m('wardens_anchor', 'Warden’s Anchor', 'umbral', 'spirit', 40, 100, 40, 'Halves damage this turn, raises a 30% ward and may Daze.', [ef.guard(60), ef.ward(30, 3), ef.inf('daze', 50, 1)], { signature: true }),
  // B66: Orvath, Celestial Leviathan Echo (stone): pressure, a bounded anchor, and one costly break
  m('leviathan_coil', 'Leviathan Coil', 'stone', 'spirit', 42, 95, 40, 'Coils the foe: may Snare it, and raises a 15% ward on the coiling echo.', [ef.inf('snare', 70, 2), ef.ward(15, 3)], { signature: true }),
  m('gravitic_anchor', 'Gravitic Anchor', 'stone', 'status', 0, 100, 22, 'Takes 40% less damage this turn and may Snare the foe.', [ef.guard(40), ef.inf('snare', 80, 2)]),
  m('horizon_break', 'Horizon Break', 'stone', 'phys', 98, 85, 45, 'A crushing two-turn blow; the echo takes 20% of the damage back.', [ef.recoil(20)], { charge: true }),
];
export const MOVE: Record<string, MoveDef> = Object.fromEntries(MOVES.map(x => [x.id, x]));
export const SIGNATURES = MOVES.filter(x => x.signature);
