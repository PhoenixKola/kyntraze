/** How each quest is completed. 'collect' quests count field objects; 'owns' and 'bond' quests are handed in to the giver. Pure. */
import type { Journal } from '../core/progress';
export type QuestRule =
  | { kind: 'collect'; target: number; noun: string }
  | { kind: 'owns'; species: string[]; noun: string }
  | { kind: 'bond'; min: number; noun: string };
export const QUEST_RULES: Record<string, QuestRule> = {
  q_lost_bell: { kind: 'owns', species: ['duskbell', 'nocturne_bloom'], noun: 'a Duskbell' },
  q_first_bond: { kind: 'bond', min: 20, noun: 'a creature at Bond 20' },
  q_berry_patch: { kind: 'collect', target: 3, noun: 'berry patches' },
  q_glass_lantern: { kind: 'collect', target: 3, noun: 'beacons' },
  q_ember_trail: { kind: 'owns', species: ['ashsprite', 'pyreclaw'], noun: 'an Ashsprite' },
  q_mirror_pages: { kind: 'collect', target: 4, noun: 'journal pages' },
  q_still_water: { kind: 'owns', species: ['mistdrop', 'veilray'], noun: 'a Mistdrop' },
  q_roc_feather: { kind: 'collect', target: 3, noun: 'feather perches' },
  q_sky_post: { kind: 'collect', target: 3, noun: 'terrace posts' },
  q_quarry_hum: { kind: 'collect', target: 4, noun: 'resonance crystals' },
  q_seam_thread: { kind: 'collect', target: 3, noun: 'strands of dusk-silk' },
  q_keepers_oath: { kind: 'bond', min: 75, noun: 'a creature at Bond 75' },
};
export const progressKey = (q: string) => `qp_${q}`;
export function questProgress(j: Journal, q: string): { have: number; need: number; ready: boolean } {
  const r = QUEST_RULES[q];
  if (!r) return { have: 0, need: 1, ready: false };
  if (r.kind === 'collect') {
    const have = j.flags[progressKey(q)] ?? 0;
    return { have, need: r.target, ready: have >= r.target };
  }
  const all = [...j.team, ...j.storage];
  if (r.kind === 'owns') {
    const ok = all.some(c => r.species.includes(c.species));
    return { have: ok ? 1 : 0, need: 1, ready: ok };
  }
  const ok = all.some(c => c.bond >= r.min);
  return { have: ok ? 1 : 0, need: 1, ready: ok };
}
