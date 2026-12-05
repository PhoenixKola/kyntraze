/** The four mono-allegiance starter decks, four mixed sample decks and the deck rules. */
import { RULES, type HeroId } from '../core/types';
import { CARD, isStandard } from './cards';

export interface Deck { id: string; heroes: HeroId[]; name: string; champion: string; blurb: string; list: [card: string, copies: number][] }
export const DECKS: readonly Deck[] = [
  { id: 'kai', heroes: ['kai'], name: 'Kindled Vanguard', champion: 'kai_champion', blurb: 'Chain Techniques, build Kai’s momentum and finish with the dragon. Rewards sequencing.',
    list: [['kai_champion', 1], ['kai_beast', 1], ['kai_lancer', 2], ['kai_bulwark', 2], ['kai_comet', 2], ['kai_lance', 2], ['kai_guard', 2], ['kai_step', 1], ['kai_bloom', 1], ['kai_vortex', 1], ['kai_fang', 2], ['kai_cannon', 1], ['kai_echo', 1], ['kai_rift', 1], ['kai_gauntlet', 1], ['kai_circuit', 1], ['n_walker', 2], ['n_aegis', 2], ['n_scribe', 2], ['n_mend', 2]] },
  { id: 'ren', heroes: ['ren'], name: 'Ashen Onslaught', champion: 'ren_champion', blurb: 'Brand, break through and finish. Hits first and punishes every weakness.',
    list: [['ren_champion', 1], ['ren_beast', 1], ['ren_hammer', 2], ['ren_stalker', 2], ['ren_break', 2], ['ren_meteor', 2], ['ren_finisher', 2], ['ren_chain', 1], ['ren_cyclone', 1], ['ren_rampage', 1], ['ren_maul', 1], ['ren_rupture', 1], ['ren_cataclysm', 1], ['ren_impact', 2], ['ren_knuckles', 1], ['ren_ring', 1], ['n_channeler', 1], ['n_spark', 1], ['n_mimic', 1], ['n_lens', 1], ['n_recall', 1], ['n_ward', 2], ['n_plate', 1]] },
  { id: 'sora', heroes: ['sora'], name: 'Starlit Precision', champion: 'sora_champion', blurb: 'Trace your targets, lock them down and keep your allies standing. Alternate attack and support.',
    list: [['sora_champion', 1], ['sora_beast', 1], ['sora_harrier', 2], ['sora_voice', 2], ['sora_volley', 2], ['sora_lance', 2], ['sora_horizon', 1], ['sora_prison', 2], ['sora_spear', 1], ['sora_collapse', 1], ['sora_pierce', 2], ['sora_descent', 2], ['sora_judgment', 1], ['sora_rebirth', 1], ['sora_compass', 1], ['sora_observatory', 1], ['n_cantor', 1], ['n_scribe', 2], ['n_null', 2], ['n_insight', 1], ['n_ward', 1]] },
  { id: 'vex', heroes: ['vex'], name: 'Exile’s Oath', champion: 'vex_champion', blurb: 'Block, prevent and answer. Mark the attackers, then make them pay.',
    list: [['vex_champion', 1], ['vex_beast', 1], ['vex_husk', 2], ['vex_anchor', 2], ['vex_halo', 2], ['vex_reversal', 2], ['vex_mirror', 2], ['vex_execution', 2], ['vex_ruin', 1], ['vex_fang', 2], ['vex_legion', 1], ['vex_severance', 1], ['vex_domain', 1], ['vex_horizon', 1], ['vex_edge', 1], ['vex_threshold', 1], ['n_aegis', 2], ['n_ward', 2], ['n_storm', 1], ['n_plate', 1], ['n_sanctuary', 1]] },
  { id: 'astra', heroes: ['astra'], name: 'Gravity Court', champion: 'astra_champion', blurb: 'Weigh the board, then collapse it. Put Gravity Weight on their units, then spend it on Collapse, Crush and Worldbreaker.',
    list: [['astra_champion', 1], ['astra_beast', 1], ['astra_squire', 1], ['astra_sentinel', 1], ['astra_surveyor', 1], ['astra_keeper', 1], ['astra_duelist', 1], ['astra_adept', 1], ['astra_knight', 1], ['astra_harbinger', 1], ['astra_colossus', 1], ['astra_shards', 2], ['astra_crush', 2], ['astra_blades', 1], ['astra_collapse', 1], ['astra_horizon', 1], ['astra_crown', 1], ['astra_astral', 1], ['astra_imperial', 1], ['astra_worldbreaker', 1], ['astra_sigil', 1], ['astra_halo', 1], ['astra_compass', 1], ['astra_engine', 1], ['n_walker', 1], ['n_aegis', 1], ['n_mend', 1], ['n_scribe', 1]] },
];
/** Two allegiances each, with both champions, so pair Techniques can link. */
export const MIXED: readonly Deck[] = [
  { id: 'solar_ash', heroes: ['kai', 'ren'], name: 'Solar Ash', champion: 'kai_champion', blurb: 'Kai and Ren. Heavy bodies, area fire and Crimson Dragonfall.',
    list: [['kai_champion', 1], ['kai_beast', 1], ['ren_champion', 1], ['ren_beast', 1], ['kai_sigil', 1], ['kai_castellan', 1], ['kai_seraph', 1], ['kai_dragonfall', 1], ['kai_fracture_oath', 1], ['kai_core', 1], ['kai_mantle', 1], ['kai_beacon', 1], ['ren_warden', 1], ['ren_hand', 1], ['ren_cone', 1], ['ren_singularity', 1], ['ren_catastrophe', 1], ['ren_iron', 1], ['ren_pelt', 1], ['ren_gate', 1], ['n_chrono', 1], ['n_vial', 1], ['n_edge', 1], ['n_relay', 1], ['kai_comet', 1], ['kai_guard', 1], ['ren_break', 1], ['ren_chain', 1], ['n_walker', 1], ['n_aegis', 1]] },
  { id: 'star_oath', heroes: ['sora', 'vex'], name: 'Star and Oath', champion: 'sora_champion', blurb: 'Sora and Vex. Lock down, weaken and outlast with great creatures.',
    list: [['sora_champion', 1], ['sora_beast', 1], ['vex_champion', 1], ['vex_beast', 1], ['sora_regent', 1], ['sora_ring', 1], ['sora_choir', 1], ['sora_convergence', 1], ['sora_horizon_link', 1], ['sora_feather', 1], ['sora_bow', 1], ['sora_skygate', 1], ['vex_keeper', 1], ['vex_tyrant', 1], ['vex_crown', 1], ['vex_ruinbreaker', 1], ['vex_oathbind', 1], ['vex_cloak', 1], ['vex_wager', 1], ['vex_shrine', 1], ['n_sovereign', 1], ['n_ember', 1], ['n_crest', 1], ['n_cache', 1], ['sora_descent', 1], ['sora_prison', 1], ['vex_halo', 1], ['vex_mirror', 1], ['n_scribe', 1], ['n_walker', 1]] },
  { id: 'dawn_pursuit', heroes: ['kai', 'sora'], name: 'Dawn Pursuit', champion: 'kai_champion', blurb: 'Kai and Sora. Cheap Techniques, steady cards and Fracture Convergence.',
    list: [['kai_champion', 1], ['kai_beast', 1], ['sora_champion', 1], ['sora_beast', 1], ['kai_lancer', 2], ['kai_comet', 2], ['kai_lance', 2], ['kai_fang', 1], ['sora_harrier', 2], ['sora_volley', 2], ['sora_prison', 2], ['sora_convergence', 2], ['sora_descent', 2], ['kai_step', 1], ['kai_circuit', 1], ['n_walker', 2], ['n_scribe', 2], ['n_insight', 1], ['kai_core', 1], ['n_mend', 1]] },
  { id: 'ruinbreakers', heroes: ['ren', 'vex'], name: 'Ruinbreakers', champion: 'ren_champion', blurb: 'Ren and Vex. Win the exchanges, then finish the marked.',
    list: [['ren_champion', 1], ['ren_beast', 1], ['vex_champion', 1], ['vex_beast', 1], ['ren_hammer', 2], ['ren_stalker', 2], ['ren_break', 2], ['ren_finisher', 2], ['ren_maul', 1], ['vex_husk', 2], ['vex_reversal', 2], ['vex_execution', 2], ['vex_ruin', 1], ['vex_ruinbreaker', 2], ['vex_oathbind', 1], ['ren_iron', 1], ['n_walker', 2], ['n_aegis', 2], ['n_ward', 2]] },
  { id: 'orbital_dawn', heroes: ['kai', 'astra'], name: 'Orbital Dawn', champion: 'astra_champion', blurb: 'Astra and Kai. Weigh the board with Astra, then let Kai’s momentum finish it.',
    list: [['astra_champion', 1], ['astra_beast', 1], ['kai_champion', 1], ['kai_beast', 1], ['astra_squire', 2], ['astra_duelist', 2], ['astra_shards', 2], ['astra_crush', 2], ['astra_collapse', 2], ['astra_crown', 1], ['astra_imperial', 1], ['kai_lancer', 2], ['kai_comet', 2], ['kai_lance', 2], ['kai_guard', 1], ['kai_bloom', 1], ['n_vial', 2], ['n_spark', 2], ['n_aegis', 1], ['n_plate', 1]] },
];
export const ALL_DECKS: readonly Deck[] = [...DECKS, ...MIXED];
export const deckById = (id: string) => ALL_DECKS.find(d => d.id === id)!;
export const deckCards = (d: Deck): string[] => d.list.flatMap(([id, n]) => Array<string>(n).fill(id));
/** Why a list cannot be played, or null. */
export function deckProblem(cards: string[]): string | null {
  if (cards.length !== RULES.deck) return `A deck has exactly ${RULES.deck} cards (this one has ${cards.length}).`;
  const count = new Map<string, number>(); for (const id of cards) { if (!isStandard(id)) return `Unknown card: ${id}`; count.set(id, (count.get(id) ?? 0) + 1); }
  for (const [id, n] of count) { const max = CARD[id].kind === 'champion' || CARD[id].kind === 'familiar' ? 1 : RULES.copies; if (n > max) return `${CARD[id].name}: at most ${max}.`; }
  const sides = new Set(cards.map(id => CARD[id].allegiance).filter(a => a !== 'neutral'));
  if (sides.size > 2) return 'A deck holds at most two allegiances.';
  if (!cards.some(id => CARD[id].kind === 'champion')) return 'A deck needs a champion.';
  return null;
}
