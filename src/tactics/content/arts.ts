/** The earned arts: one Ultimate per hero (its own gauge) and the team techniques of the shared Link gauge, six pairs after Rush's Fracture Alliance and two trios. In a link every strike names the hero whose strength it uses. */
import type { AbilityDef, Element, HitDef } from '../core/types';
import { A, H } from './lib';

const at = (on: 'primary' | 'adjacent', hits: HitDef[]): HitDef[] => hits.map(h => ({ ...h, on }));
export const ult = (
  owner: string,
  id: string,
  name: string,
  o: Partial<AbilityDef> & Pick<AbilityDef, 'text' | 'target' | 'hits'>,
): AbilityDef => A({ id, name, kind: 'ultimate', owner, delay: 1.6, breakPower: 40, icon: id, gain: {}, tags: ['ultimate'], ...o });
export const ULTIMATES: Record<string, string> = { kai: 'ult_kai', ren: 'ult_ren', sora: 'ult_sora', vex: 'ult_vex', astra: 'ult_astra' };
export const ULTIMATE_ABILITIES: AbilityDef[] = [
  ult('kai', 'ult_kai', 'Heaven-Splitting Nova', {
    text: 'The dragon carries a sun above the field and brings it down on every foe.',
    target: 'all',
    hits: H(0.4, 0.4, 0.4, 1.9),
    stat: 'pow',
    element: 'solar',
    breakPower: 46,
  }),
  ult('ren', 'ult_ren', 'Ninefold Ruin', {
    text: 'Nine blows on one foe, each with a tail of fire behind it; the neighbours are caught in the last.',
    target: 'adjacent',
    hits: [...at('primary', H(0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 2.2)), ...at('adjacent', H(1.2))],
    element: 'physical',
    breakPower: 56,
    tags: ['ultimate', 'melee'],
  }),
  ult('sora', 'ult_sora', 'Zenith Phoenix', {
    text: 'The phoenix rises over the field: it scours every foe and restores 20% HP to every standing hero.',
    target: 'all',
    hits: H(0.5, 0.5, 1.2),
    stat: 'pow',
    element: 'astral',
    restore: { party: 0.2 },
  }),
  ult('vex', 'ult_vex', 'Last Oath: Null Horizon', {
    text: 'One cut along the horizon. The target takes the whole of it, its neighbours the edge; ordinary foes left under a quarter HP are finished.',
    target: 'adjacent',
    hits: [...at('primary', H(0.9, 0.9, 2.6)), ...at('adjacent', H(1.5))],
    element: 'void',
    execute: 0.25,
    status: [{ id: 'oath', to: 'primary' }],
    tags: ['ultimate', 'melee'],
  }),
  ult('astra', 'ult_astra', 'Worldbreaker', {
    text: 'Astra lifts the sky and lets it fall: every foe takes the crush, and each Gravity Weight it carries is spent on a final blow.',
    target: 'all',
    hits: H(0.5, 0.5, 0.7, 1.7),
    stat: 'pow',
    element: 'void',
    consume: { id: 'weight', coef: 0.5, splash: 0 },
    breakPower: 50,
  }),
];

/** one strike of a team technique, by the named hero's own ATK or POW and element */
const by = (hero: string, stat: 'atk' | 'pow', element: Element, ...coefs: number[]): HitDef[] =>
  coefs.map(coef => ({ coef, by: hero, stat, element }));
/** a full Link gauge is the team's whole relay, so its strikes are scaled to land as the heaviest thing the party owns outside an Ultimate */
const LINK_MUL = { pair: 1.85, trio: 1.6 };
const link = (
  id: string,
  name: string,
  heroes: string[],
  o: Partial<AbilityDef> & Pick<AbilityDef, 'text' | 'target' | 'hits'>,
): AbilityDef => {
  const mul = heroes.length > 2 ? LINK_MUL.trio : LINK_MUL.pair;
  return A({
    id,
    name,
    kind: 'link',
    owner: 'link',
    delay: heroes.length > 2 ? 1.6 : 1.2,
    partnerDelay: heroes.length > 2 ? 1.35 : 1,
    heroes,
    icon: id,
    breakPower: 30,
    gain: {},
    tags: ['link'],
    ...o,
    hits: o.hits.map(h => ({ ...h, coef: Math.round(h.coef * mul * 100) / 100 })),
  });
};
export const LINK_ABILITIES: AbilityDef[] = [
  link('link_kai_ren', 'Crimson Dragonfall', ['kai', 'ren'], {
    text: 'Kai marks the target with a dragon strike; Ren’s heavy blow erupts through it and its neighbours.',
    target: 'adjacent',
    hits: [
      ...at('primary', by('kai', 'atk', 'solar', 0.6, 0.7)),
      ...at('primary', by('ren', 'atk', 'physical', 2.0)),
      ...at('adjacent', by('ren', 'atk', 'physical', 0.9)),
    ],
    breakPower: 50,
    tags: ['link', 'melee'],
  }),
  link('link_kai_sora', 'Fracture Convergence', ['kai', 'sora'], {
    text: 'Two lances cross: gold and blue pass through every foe at once.',
    target: 'all',
    hits: [...by('kai', 'pow', 'solar', 0.5, 0.5), ...by('sora', 'pow', 'astral', 0.5, 0.5)],
    breakPower: 28,
  }),
  link('link_ren_sora', 'Scarlet Singularity', ['ren', 'sora'], {
    text: 'Sora’s orbitals close on Ren’s strike, dragging every foe inward and slowing them.',
    target: 'all',
    hits: [...by('ren', 'atk', 'physical', 0.9), ...by('sora', 'pow', 'astral', 0.4, 0.5)],
    status: [{ id: 'singularity', to: 'all' }],
    breakPower: 24,
  }),
  link('link_kai_vex', 'Oath of Fracture', ['kai', 'vex'], {
    text: 'Vex breaks the oath that guards one foe; Kai strikes exactly through the opening. Crushes guard gauges.',
    target: 'single',
    hits: [...by('vex', 'atk', 'void', 0.5, 0.6), ...by('kai', 'atk', 'solar', 2.0)],
    breakPower: 110,
    tags: ['link', 'melee'],
  }),
  link('link_ren_vex', 'Ruinbreaker', ['ren', 'vex'], {
    text: 'A reversal sets up the blow: one crushing red follow-through, harder against a foe aiming at its user.',
    target: 'single',
    hits: [...by('vex', 'atk', 'void', 0.8), ...by('ren', 'atk', 'physical', 0.6, 2.2)],
    bonus: { when: 'aimedAtMe', mul: 1.25 },
    breakPower: 54,
    tags: ['link', 'melee'],
  }),
  link('link_sora_vex', 'Eclipse Horizon', ['sora', 'vex'], {
    text: 'Vex seals every foe and Sora anchors starlight to each seal: all are marked.',
    target: 'all',
    hits: [...by('vex', 'atk', 'void', 0.6), ...by('sora', 'pow', 'astral', 0.35, 0.45)],
    status: [
      { id: 'oath', to: 'all' },
      { id: 'trace', to: 'all' },
    ],
    breakPower: 22,
  }),
  link('link_kai_astra', 'Comet Orbit', ['kai', 'astra'], {
    text: 'Astra’s orbit carries Kai’s lance around the whole field: every foe is struck twice and left with Gravity Weight.',
    target: 'all',
    hits: [...by('astra', 'pow', 'astral', 0.5, 0.5), ...by('kai', 'pow', 'solar', 0.55, 0.7)],
    status: [{ id: 'weight', to: 'all' }],
    breakPower: 28,
  }),
  link('link_ren_astra', 'Falling Crater', ['ren', 'astra'], {
    text: 'Astra pins the target under the sky and Ren drives it into the ground. Harder against a foe holding Gravity Weight.',
    target: 'single',
    hits: [...by('astra', 'pow', 'void', 0.8), ...by('ren', 'atk', 'physical', 0.6, 2.3)],
    bonus: { when: 'marked', mul: 1.25 },
    status: [{ id: 'weight', to: 'primary', stacks: 2 }],
    breakPower: 56,
    tags: ['link', 'melee'],
  }),
  link('link_sora_astra', 'Star Ring', ['sora', 'astra'], {
    text: 'Sora’s stars close into Astra’s orbit around every foe: all are slowed and collapse a turn later.',
    target: 'all',
    hits: [...by('sora', 'pow', 'astral', 0.4, 0.5), ...by('astra', 'pow', 'void', 0.4, 0.5)],
    status: [{ id: 'well', to: 'all' }],
    breakPower: 22,
  }),
  link('link_vex_astra', 'Horizon Sentence', ['vex', 'astra'], {
    text: 'Vex seals the target on the horizon and Astra passes sentence: one foe takes the whole of it.',
    target: 'single',
    hits: [...by('vex', 'atk', 'void', 0.6, 0.6), ...by('astra', 'pow', 'void', 2.1)],
    status: [{ id: 'oath', to: 'primary' }],
    breakPower: 60,
    tags: ['link', 'ranged'],
  }),
  link('trio_kai_ren_sora', 'Triune Dawnbreak', ['kai', 'ren', 'sora'], {
    text: 'Dragon, fox and phoenix rise together and fall as one dawn on every foe.',
    target: 'all',
    hits: [...by('kai', 'pow', 'solar', 0.5, 0.7), ...by('ren', 'atk', 'physical', 1.2), ...by('sora', 'pow', 'astral', 0.5, 0.7)],
    breakPower: 44,
    tags: ['link', 'trio'],
  }),
  link('trio_ren_sora_vex', 'Eclipsed Covenant', ['ren', 'sora', 'vex'], {
    text: 'Starlight pins the target, the exile’s blade opens it and the fox closes: one foe takes everything, its neighbours the aftershock.',
    target: 'adjacent',
    hits: [
      ...at('primary', by('sora', 'pow', 'astral', 0.6, 0.6)),
      ...at('primary', by('vex', 'atk', 'void', 1.4)),
      ...at('primary', by('ren', 'atk', 'physical', 0.8, 1.8)),
      ...at('adjacent', by('ren', 'atk', 'physical', 1.2)),
    ],
    breakPower: 80,
    tags: ['link', 'trio'],
  }),
];
