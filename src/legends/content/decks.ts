/** The four mono-allegiance starter decks and the deck rules. */
import { RULES, type HeroId } from '../core/types';
import { CARD } from './cards';

export interface Deck { id: HeroId; name: string; champion: string; blurb: string; list: [card: string, copies: number][] }
export const DECKS: readonly Deck[] = [
  { id: 'kai', name: 'Kindled Vanguard', champion: 'kai_champion', blurb: 'Chain Techniques, build Kai’s momentum and finish with the dragon. Rewards sequencing.',
    list: [['kai_champion', 1], ['kai_beast', 1], ['kai_lancer', 2], ['kai_bulwark', 2], ['kai_comet', 2], ['kai_lance', 2], ['kai_guard', 2], ['kai_step', 1], ['kai_bloom', 1], ['kai_vortex', 1], ['kai_fang', 2], ['kai_cannon', 1], ['kai_echo', 1], ['kai_rift', 1], ['kai_gauntlet', 1], ['kai_circuit', 1], ['n_walker', 2], ['n_aegis', 2], ['n_scribe', 2], ['n_mend', 2]] },
  { id: 'ren', name: 'Ashen Onslaught', champion: 'ren_champion', blurb: 'Brand, break through and finish. Hits first and punishes every weakness.',
    list: [['ren_champion', 1], ['ren_beast', 1], ['ren_hammer', 2], ['ren_stalker', 2], ['ren_break', 2], ['ren_meteor', 2], ['ren_finisher', 2], ['ren_chain', 1], ['ren_cyclone', 1], ['ren_rampage', 1], ['ren_maul', 1], ['ren_rupture', 1], ['ren_cataclysm', 1], ['ren_impact', 2], ['ren_knuckles', 1], ['ren_ring', 1], ['n_channeler', 1], ['n_spark', 1], ['n_mimic', 1], ['n_lens', 1], ['n_recall', 1], ['n_ward', 2], ['n_plate', 1]] },
  { id: 'sora', name: 'Starlit Precision', champion: 'sora_champion', blurb: 'Trace your targets, lock them down and keep your allies standing. Alternate attack and support.',
    list: [['sora_champion', 1], ['sora_beast', 1], ['sora_harrier', 2], ['sora_voice', 2], ['sora_volley', 2], ['sora_lance', 2], ['sora_horizon', 1], ['sora_prison', 2], ['sora_spear', 1], ['sora_collapse', 1], ['sora_pierce', 2], ['sora_descent', 2], ['sora_judgment', 1], ['sora_rebirth', 1], ['sora_compass', 1], ['sora_observatory', 1], ['n_cantor', 1], ['n_scribe', 2], ['n_null', 2], ['n_insight', 1], ['n_ward', 1]] },
  { id: 'vex', name: 'Exile’s Oath', champion: 'vex_champion', blurb: 'Block, prevent and answer. Mark the attackers, then make them pay.',
    list: [['vex_champion', 1], ['vex_beast', 1], ['vex_husk', 2], ['vex_anchor', 2], ['vex_halo', 2], ['vex_reversal', 2], ['vex_mirror', 2], ['vex_execution', 2], ['vex_ruin', 1], ['vex_fang', 2], ['vex_legion', 1], ['vex_severance', 1], ['vex_domain', 1], ['vex_horizon', 1], ['vex_edge', 1], ['vex_threshold', 1], ['n_aegis', 2], ['n_ward', 2], ['n_storm', 1], ['n_plate', 1], ['n_sanctuary', 1]] },
];
export const deckById = (id: HeroId) => DECKS.find(d => d.id === id)!;
export const deckCards = (d: Deck): string[] => d.list.flatMap(([id, n]) => Array<string>(n).fill(id));
/** Why a list cannot be played, or null. */
export function deckProblem(cards: string[]): string | null {
  if (cards.length !== RULES.deck) return `A deck has exactly ${RULES.deck} cards (this one has ${cards.length}).`;
  const count = new Map<string, number>(); for (const id of cards) { const c = CARD[id]; if (!c || c.kind === 'form' || c.kind === 'overdrive') return `Unknown card: ${id}`; count.set(id, (count.get(id) ?? 0) + 1); }
  for (const [id, n] of count) { const max = CARD[id].kind === 'champion' || CARD[id].kind === 'familiar' ? 1 : RULES.copies; if (n > max) return `${CARD[id].name}: at most ${max}.`; }
  const sides = new Set(cards.map(id => CARD[id].allegiance).filter(a => a !== 'neutral'));
  if (sides.size > 2) return 'A deck holds at most two allegiances.';
  if (!cards.some(id => CARD[id].kind === 'champion')) return 'A deck needs a champion.';
  return null;
}
