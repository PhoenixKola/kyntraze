/** Talents: three paths of four steps for every hero. A hero earns one point every second level and may take them all back for free; at the cap there are ten points for twelve steps, so no two builds are finished. Pure data. */
import type { Bonus, PerkId } from './items';

export interface TalentNode {
  id: string;
  name: string;
  bonus?: Bonus;
  perk?: PerkId;
}
export interface TalentPath {
  id: string;
  name: string;
  text: string;
  icon: string;
  nodes: [TalentNode, TalentNode, TalentNode, TalentNode];
}
export const POINT_EVERY = 2;
export const pointsAt = (level: number) => Math.floor(level / POINT_EVERY);

type Step = [name: string, gives: Bonus | PerkId];
const path = (hero: string, id: string, name: string, icon: string, text: string, steps: [Step, Step, Step, Step]): TalentPath => ({
  id: `${hero}_${id}`,
  name,
  text,
  icon,
  nodes: steps.map(([n, g], i) => ({
    id: `${hero}_${id}_${i + 1}`,
    name: n,
    ...(typeof g === 'string' ? { perk: g } : { bonus: g }),
  })) as TalentPath['nodes'],
});
export const TALENTS: Record<string, TalentPath[]> = {
  kai: [
    path('kai', 'fist', 'Rising Fist', 'kai_rise', 'Blow after blow, each harder than the last.', [
      ['Set Shoulders', { atk: 0.06 }],
      ['Momentum', 'momentum'],
      ['Clean Line', { atk: 0.05, crit: 0.04 }],
      ['Last Word', 'executioner'],
    ]),
    path('kai', 'flame', 'Living Flame', 'form2', 'Awaken early and stay awake.', [
      ['Warm Blood', { hp: 0.06 }],
      ['Swift Awakening', 'awaken'],
      ['Even Breath', { spd: 0.03 }],
      ['Long Flame', 'enduring'],
    ]),
    path('kai', 'guard', 'Open Hand', 'tx_guard', 'Stand in front and give the blow back.', [
      ['Rooted Feet', { def: 0.1 }],
      ['Answering Fist', 'counterstrike'],
      ['Broad Back', { hp: 0.08 }],
      ['Get Up Again', 'unyielding'],
    ]),
  ],
  ren: [
    path('ren', 'fury', 'Crimson Hunger', 'ren_cf_fury', 'Wounds dealt are wounds closed.', [
      ['Bared Claws', { atk: 0.06 }],
      ['Red Harvest', 'vampiric'],
      ['Raw Strength', { atk: 0.06 }],
      ['Last Word', 'executioner'],
    ]),
    path('ren', 'crack', 'Guard Crusher', 'impact', 'Break them, then feast on the opening.', [
      ['Heavy Hands', { atk: 0.05 }],
      ['Shatterpoint', 'afterglow'],
      ['Sure Aim', { crit: 0.05 }],
      ['First Blood', 'opener'],
    ]),
    path('ren', 'rage', 'Unbowed', 'ren_cf_rampage', 'Too angry to fall.', [
      ['Thick Hide', { hp: 0.09 }],
      ['Get Up Again', 'unyielding'],
      ['Scar Tissue', { def: 0.1 }],
      ['Endless Rampage', 'overflow'],
    ]),
  ],
  sora: [
    path('sora', 'aim', 'Star Reader', 'sora_cf_spear', 'Find the weakness, press exactly there.', [
      ['Clear Sight', { pow: 0.06 }],
      ['Resonance', 'resonance'],
      ['Bright Edge', { crit: 0.05 }],
      ['On the Beat', 'precision'],
    ]),
    path('sora', 'tide', 'Quiet Tide', 'sora_cf_prison', 'Hold the party together.', [
      ['Calm Heart', { hp: 0.06 }],
      ['Rallying Call', 'rally'],
      ['Soft Step', { spd: 0.03 }],
      ['Safe Harbour', 'bastion'],
    ]),
    path('sora', 'dusk', 'Eventide', 'sora2_form', 'Everything builds toward one great song.', [
      ['Deep Voice', { pow: 0.05 }],
      ['Wide Awake', 'alert'],
      ['Full Breath', { pow: 0.06 }],
      ['Grand Finale', 'finisher'],
    ]),
  ],
  vex: [
    path('vex', 'mark', 'Oath of the Hunt', 'vex_cf_oath', 'Curse it first. Then collect.', [
      ['Cold Focus', { atk: 0.05, pow: 0.03 }],
      ['Hexbreaker', 'markmaster'],
      ['Quiet Knife', { crit: 0.05 }],
      ['Last Word', 'executioner'],
    ]),
    path('vex', 'mirror', 'Black Mirror', 'vex_cf_mirror', 'Let them strike, and regret it.', [
      ['Steel Collar', { def: 0.1 }],
      ['Answering Blade', 'counterstrike'],
      ['Long Patience', { hp: 0.07 }],
      ['Safe Harbour', 'bastion'],
    ]),
    path('vex', 'judge', 'Judgment', 'vex_cf_judgment', 'One sentence, carried out at once.', [
      ['Fast Hands', { spd: 0.03 }],
      ['First Blood', 'opener'],
      ['Iron Will', { atk: 0.06 }],
      ['Grand Finale', 'finisher'],
    ]),
  ],
  astra: [
    path('astra', 'star', 'Burning Star', 'astra_q', 'More power with every beat kept.', [
      ['Stellar Core', { pow: 0.06 }],
      ['On the Beat', 'precision'],
      ['Bright Edge', { pow: 0.05 }],
      ['Momentum', 'momentum'],
    ]),
    path('astra', 'crown', 'Sovereign’s Seat', 'astra2_f', 'Take the crown early and keep it.', [
      ['Royal Bearing', { hp: 0.06 }],
      ['Swift Awakening', 'awaken'],
      ['Far Orbit', { spd: 0.03 }],
      ['Second Dawn', 'overflow'],
    ]),
    path('astra', 'weigh', 'Weight of Stars', 'astra_r', 'Pull the guard down and drink from the break.', [
      ['Dense Light', { pow: 0.05 }],
      ['Shatterpoint', 'afterglow'],
      ['Steady Glow', { def: 0.1 }],
      ['Resonance', 'resonance'],
    ]),
  ],
};
export const NODE: Record<string, TalentNode & { hero: string; path: TalentPath; step: number }> = Object.fromEntries(
  Object.entries(TALENTS).flatMap(([hero, paths]) => paths.flatMap(p => p.nodes.map((n, step) => [n.id, { ...n, hero, path: p, step }]))),
);
/** Keeps only what these points can really hold: known steps of this hero, in order along each path. */
export function validTalents(hero: string, raw: unknown, level: number): string[] {
  const want = new Set(Array.isArray(raw) ? raw : []),
    kept: string[] = [];
  for (const p of TALENTS[hero] ?? [])
    for (const n of p.nodes) {
      if (!want.has(n.id) || kept.length >= pointsAt(level)) break;
      kept.push(n.id);
    }
  return kept;
}
