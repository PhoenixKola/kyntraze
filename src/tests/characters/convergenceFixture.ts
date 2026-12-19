/** TEST-ONLY Convergence bundle: a hero whose signature is a ground Zone (no shipped hero uses one), a companion unit, three forms and an Overdrive. */
import type { ConvergenceBundle } from '../../convergence/content/register';
import type { Ability, UnitDef } from '../../convergence/content/units';
import type { FormDef } from '../../convergence/content/forms';

const H = 'fixture-hero';
const ab = (id: string, name: string, family: Ability['family'], power: number, windup: number, recover: number, p: Ability['p'] = {}): Ability => ({ id, name, family, power, windup, recover, p });
const form = (stage: number, id: string, name: string, art: string, need: number, hpMul: number, atkMul: number, ability: Ability): FormDef => ({ id, name, hero: H, stage, need, hpMul, atkMul, armor: 0, resist: 0, ability, art, blurb: 'Fixture form.', counter: 'Fixture counter.' });
export const convergenceFixture = (): ConvergenceBundle => ({
  hero: H,
  unit: {
    id: H,
    icon: 'sora',
    name: 'Fixture',
    tier: 2,
    origin: 'Paradox',
    role: 'Arcanist',
    hero: H,
    hp: 540,
    atk: 58,
    type: 'arcane',
    armor: 25,
    resist: 25,
    range: 3,
    windup: 8,
    recover: 14,
    move: 10,
    energy: 30,
    h: 1.05,
    target: 'nearest',
    ability: ab('prism_field', 'Prism Field', 'zone', 80, 9, 10, { radius: 1, pulses: 3, gap: 10 }),
    blurb: 'Fixture hero.',
    counter: 'Fixture counter.',
  } as UnitDef,
  familiar: {
    id: 'fixture-sprite',
    icon: 'fledgling',
    name: 'Test Sprite',
    tier: 3,
    origin: 'Ashen',
    role: 'Weaver',
    familiar: 'fixture-pet',
    foe: 'fam-phoenix',
    hp: 500,
    atk: 36,
    type: 'arcane',
    armor: 20,
    resist: 35,
    range: 3,
    windup: 8,
    recover: 14,
    move: 9,
    energy: 30,
    h: 1.1,
    target: 'nearest',
    ability: ab('sprite_mend', 'Sprite Mend', 'heal', 16, 9, 9, { mode: 'area', radius: 2 }),
    blurb: 'Fixture companion.',
    counter: 'Fixture counter.',
  } as UnitDef,
  forms: [
    form(0, 'fx_base', 'Fixture Base', 'sora', 0, 1, 1, ab('prism_field', 'Prism Field', 'zone', 80, 9, 10, { radius: 1, pulses: 3, gap: 10 })),
    form(1, 'fx_ascent', 'Fixture Ascent', 'sora-f1', 45, 1.12, 1.12, ab('prism_bolt', 'Prism Bolt', 'bolt', 260, 9, 10, { pierce: 0.5 })),
    form(2, 'fx_zenith', 'Fixture Zenith', 'sora-f2', 90, 1.25, 1.28, ab('prism_rain', 'Prism Rain', 'volley', 190, 9, 10, { n: 4 })),
  ],
  overdrive: {
    hero: H,
    fam: 'fixture-pet',
    name: 'Fixture Overdrive',
    ability: ab('prism_nova', 'Prism Nova', 'burst', 300, 9, 8, { radius: 2, center: 'target', splash: 0.7 }),
    blurb: 'Fixture fusion.',
  },
});
