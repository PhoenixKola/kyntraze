/** Hero Select read-out: the real abilities of one runner's appearance, straight from the content tables the sim and HUD read (no invented numbers). Pure data, presentation only. */
import { counterTip } from '../content/counters';
import { HERO_KIT } from '../content/heroKits';
import { AUTO, SIG } from '../content/kaiCombat';
import { CRUCIBLE, ECHO, METEOR, RISE, SCATTER, SURGE } from '../content/kaiKit';
import { REVERSAL, RIFT } from '../content/stillfire';
import { REN_FORM_INFO } from '../content/renCombat';
import { ASH_FORM_INFO } from '../content/renEclipse';
import { SORA_FORM_INFO } from '../content/soraCombat';
import { SERA_FORM_INFO } from '../content/soraSeraph';
import { VEX_FORM_INFO } from '../content/vexCombat';
import type { HeroId } from '../content/heroes';

export interface KitAbility {
  key: string;
  name: string;
  text: string;
  icon: string;
}
export interface FormView {
  k: string;
  label: string;
  full: string;
  kitIcon: string;
  sheet: string;
  frame: [number, number];
  how: string;
}
const FLIGHT: KitAbility = {
  key: 'ALT',
  name: 'Skybreaker flight',
  text: 'Transformed only (Left Alt; Ctrl in co-op): press once to lift off, press again to land with a slam. Costs Drive while airborne.',
  icon: 'dash',
};
const OD = (hero: HeroId, form = 1): KitAbility => ({
  key: 'G',
  name: 'Primal Overdrive',
  text: 'Fight while transformed to fill the meter, then press G for 10 s of +25% damage and a spectral beast.',
  icon:
    hero === 'ren'
      ? form === 2
        ? 'ren2_od'
        : 'ren_cf_overdrive'
      : hero === 'sora'
        ? form === 2
          ? 'sora2_od'
          : 'sora_cf_overdrive'
        : hero === 'vex'
          ? 'vex_cf_oath'
          : 'overdrive',
});
const sheetOf = (dir: string, h: HeroId) => `art/${dir}/south/sheets/${h}_south_idle.png`;

/** Selector read-out of a hero authored after B64: its appearances (base first), ability list per appearance, copy lines and unlock rule. Validated against the registry; the four shipped heroes keep their authored ladders below. */
export interface HeroView {
  forms: FormView[];
  kit(form: number): KitAbility[];
  fantasy: string;
  style: string;
  unlocked?(save: unknown, form: FormView): boolean;
}
const VIEWS = new Map<string, HeroView>();
export function registerHeroView(hero: string, v: HeroView, formCount: number) {
  if (VIEWS.has(hero)) throw new Error(`hero view for "${hero}" is already registered`);
  if (v.forms.length !== formCount || v.forms[0]?.k !== 'base')
    throw new Error(`hero view "${hero}": ${v.forms.length} appearances for ${formCount} forms (the first must be base)`);
  VIEWS.set(hero, v);
  return () => {
    VIEWS.delete(hero);
  };
}
export const heroViewOf = (hero: string): HeroView | undefined => VIEWS.get(hero);
/** Appearances in order (base first), with idle sheets, frame sizes and the real unlock wording. */
export function formsFor(hero: HeroId): FormView[] {
  const reg = VIEWS.get(hero);
  if (reg) return reg.forms;
  if (hero === 'kai')
    return [
      {
        k: 'base',
        label: 'Base',
        full: 'Kai',
        kitIcon: 'crest-base',
        sheet: sheetOf('kai', 'kai'),
        frame: [152, 167],
        how: 'Always available',
      },
      {
        k: 'f1',
        label: 'Flarebound',
        full: 'Flarebound',
        kitIcon: 'crest-f1',
        sheet: sheetOf('kai-f1', 'kai'),
        frame: [152, 176],
        how: 'Build Drive to 65%, then press F',
      },
      {
        k: 'f2',
        label: 'Cometheart',
        full: 'Cometheart',
        kitIcon: 'crest-f2',
        sheet: sheetOf('kai-f2', 'kai'),
        frame: [158, 181],
        how: 'Defeat the Fracture Warden with Kai, then fill the Drive gauge',
      },
      {
        k: 'f3',
        label: 'Stillfire Apex',
        full: 'Stillfire Apex',
        kitIcon: 'crest-f3',
        sheet: sheetOf('kai-f3', 'kai'),
        frame: [158, 168],
        how: 'Win a run by defeating the Null Seraph with Kai',
      },
    ];
  if (hero === 'ren')
    return [
      { k: 'base', label: 'Base', full: 'Ren', kitIcon: 'base', sheet: sheetOf('ren', 'ren'), frame: [160, 170], how: 'Always available' },
      {
        k: 'f1',
        label: 'Ascendant',
        full: 'Crimson Ascendant',
        kitIcon: 'form',
        sheet: sheetOf('ren-f1', 'ren'),
        frame: [160, 179],
        how: 'Defeat the Fracture Warden with Ren',
      },
      {
        k: 'f2',
        label: 'Ashen Eclipse',
        full: 'Ashen Eclipse',
        kitIcon: 'form',
        sheet: sheetOf('ren-f2', 'ren'),
        frame: [160, 173],
        how: 'Win a run by defeating the Null Seraph with Ren',
      },
    ];
  if (hero === 'sora')
    return [
      {
        k: 'base',
        label: 'Base',
        full: 'Sora',
        kitIcon: 'base',
        sheet: sheetOf('sora', 'sora'),
        frame: [152, 167],
        how: 'Always available',
      },
      {
        k: 'f1',
        label: 'Sovereign',
        full: 'Azure Sovereign',
        kitIcon: 'form',
        sheet: sheetOf('sora-f1', 'sora'),
        frame: [152, 177],
        how: 'Defeat the Fracture Warden with Sora',
      },
      {
        k: 'f2',
        label: 'Eventide Seraph',
        full: 'Eventide Seraph',
        kitIcon: 'form',
        sheet: sheetOf('sora-f2', 'sora'),
        frame: [156, 180],
        how: 'Win a run by defeating the Null Seraph with Sora',
      },
    ];
  return [
    { k: 'base', label: 'Base', full: 'Vex', kitIcon: 'base', sheet: sheetOf('vex', 'vex'), frame: [166, 170], how: 'Always available' },
    {
      k: 'f1',
      label: 'Riftbound',
      full: 'Riftbound',
      kitIcon: 'form',
      sheet: sheetOf('vex-f1', 'vex'),
      frame: [166, 179],
      how: 'Defeat the Fracture Warden with Vex, or clear Trial of the Oathbroken chapter 2',
    },
    {
      k: 'f2',
      label: 'Voidheart',
      full: 'Voidheart Exile',
      kitIcon: 'form',
      sheet: sheetOf('vex-f2', 'vex'),
      frame: [166, 157],
      how: 'Clear Trial of the Oathbroken chapter 3',
    },
  ];
}

/** Abilities of one appearance (index into formsFor). */
export function kitFor(hero: HeroId, form: number): KitAbility[] {
  const reg = VIEWS.get(hero);
  if (reg) return reg.kit(Math.min(form, reg.forms.length - 1));
  const dash: KitAbility = {
    key: 'SHIFT',
    name: 'Dash',
    text: `A short burst with brief invulnerability: dash through an attack to dodge it.${counterTip(hero)}`,
    icon: 'dash',
  };
  if (hero === 'kai') {
    const f = Math.min(3, form);
    const q = [SURGE, SCATTER, METEOR, ECHO][f],
      qi = ['kai_surge', 'kai_scatter', 'kai_meteor', 'kai_echo'][f];
    const qt = [
      'Channel energy into your stance: faster movement and harder autos for a few seconds.',
      'Ten small ki blasts in rapid volleys across nearby enemies.',
      'Three fast advancing strikes along your aim; the last hits harder.',
      'Summon one silver clone that fights beside you.',
    ][f];
    const e = [
      ['Fracture Lance', 'A piercing blade of light that pulses along its path.', 'lance'],
      [RISE.name, 'Sweep your palm: a lane of fire pillars erupts in front of you.', 'kai_rise'],
      ['Dragonfang Rush', 'A comet-fist lunge that bites everything on its line.', 'dragon'],
      [RIFT.name, 'Hold to charge, release for a piercing silver beam that teleports you between hits.', 'rift'],
    ][f];
    const r = [
      ['Nova Bloom', 'Throw a golden sphere that detonates in a large burst.', 'nova'],
      [CRUCIBLE.name, 'Plant a solar crucible that draws foes in, pulses, then erupts.', 'kai_crucible'],
      ['Cometbreaker Cannon', 'A huge cannon blast down your aim line.', 'comet'],
      [REVERSAL.name, 'Strike every enemy in your radius again and again until none is left.', 'reversal'],
    ][f];
    const out: KitAbility[] = [
      { key: 'AUTO', name: AUTO[f as 0 | 1 | 2 | 3].name, text: 'Automatic four-beat combo on the nearest enemies.', icon: 'impact' },
      { key: 'Q', name: q.name, text: qt, icon: qi },
      { key: 'E', name: e[0], text: e[1], icon: e[2] },
      { key: 'R', name: r[0], text: r[1], icon: r[2] },
      dash,
    ];
    if (f > 0) {
      const s = [SIG.flare, SIG.comet, SIG.still][f - 1],
        st = [
          'Hold V to charge a rotating solar sphere, release to lunge and detonate it.',
          'Hold V to charge a lightning-wrapped star, release to lunge and break.',
          'Hold V to gather a silver singularity, release to blink in and implode.',
        ][f - 1];
      out.push({ key: 'V', name: s.name, text: st, icon: `sig_${f}` }, OD('kai'), FLIGHT);
    }
    return out;
  }
  const hk = HERO_KIT[hero];
  if (hk.hud) {
    const t = hk.hud.forms[Math.min(2, form)];
    return [
      { key: 'AUTO', name: t.auto.name, text: t.auto.text, icon: t.auto.icon },
      { key: 'Q', name: t.q.name, text: t.q.text, icon: t.q.icon },
      { key: 'E', name: t.e.name, text: t.e.text, icon: t.e.icon },
      { key: 'R', name: t.r.name, text: t.r.text, icon: t.r.icon },
      ...(form > 0
        ? [
            { key: 'V', name: t.v.name, text: t.v.text, icon: t.v.icon },
            { key: 'G', name: t.od.name, text: t.od.text, icon: t.od.icon },
            FLIGHT,
          ]
        : []),
      dash,
    ];
  }
  const baseIcon = (s: string) => `${hero}_${s}`;
  if (form === 0)
    return [
      { key: 'AUTO', name: hk.auto, text: hk.blurbs.auto, icon: baseIcon('auto') },
      { key: 'Q', name: hk.act.q, text: hk.blurbs.q, icon: baseIcon('q') },
      { key: 'E', name: hk.act.e, text: hk.blurbs.e, icon: baseIcon('e') },
      { key: 'R', name: hk.act.r, text: hk.blurbs.r, icon: baseIcon('r') },
      dash,
    ];
  const I =
    hero === 'ren'
      ? form === 2
        ? ASH_FORM_INFO
        : REN_FORM_INFO
      : hero === 'sora'
        ? form === 2
          ? SERA_FORM_INFO
          : SORA_FORM_INFO
        : VEX_FORM_INFO[form === 2 ? 2 : 1];
  const ic =
    hero === 'ren' && form === 2
      ? ['ren2_auto', 'ren2_q', 'ren2_e', 'ren2_r', 'ren2_v']
      : hero === 'ren'
        ? ['ren_auto', 'ren_cf_cyclone', 'ren_cf_rampage', 'ren_cf_catastrophe', 'ren_cf_nova_fist']
        : hero === 'sora' && form === 2
          ? ['sora2_auto', 'sora2_q', 'sora2_e', 'sora2_r', 'sora2_v']
          : hero === 'sora'
            ? ['sora_cf_blades', 'sora_cf_prison', 'sora_cf_spear', 'sora_cf_collapse', 'sora_cf_devastation']
            : form === 2
              ? ['vex_cf_judgment', 'vex_cf_legion', 'vex_cf_sever', 'vex_cf_domain', 'vex_cf_horizon']
              : ['vex_cf_auto1', 'vex_cf_mirror', 'vex_cf_execution', 'vex_cf_oath', 'vex_cf_fang'];
  return [
    { key: 'AUTO', name: I.auto.name, text: I.auto.text, icon: ic[0] },
    { key: 'Q', name: I.q.name, text: I.q.text, icon: ic[1] },
    { key: 'E', name: I.e.name, text: I.e.text, icon: ic[2] },
    { key: 'R', name: I.r.name, text: I.r.text, icon: ic[3] },
    { key: 'V', name: I.v.name, text: I.v.text, icon: ic[4] },
    { ...OD(hero, form), name: I.od.name, text: I.od.text },
    dash,
    FLIGHT,
  ];
}

/** Astra (B65): a registered hero's selector read-out; the unlock rule reads the earned stage the save keeps for her (Warden win -> 1, Null Seraph win -> 2). */
import { registerAstraKit } from '../content/astraHud';
const astraKit = (form: number): KitAbility[] => {
  const t = HERO_KIT.astra.hud!.forms[Math.min(2, form)];
  return [
    { key: 'AUTO', name: t.auto.name, text: t.auto.text, icon: t.auto.icon },
    { key: 'Q', name: t.q.name, text: t.q.text, icon: t.q.icon },
    { key: 'E', name: t.e.name, text: t.e.text, icon: t.e.icon },
    { key: 'R', name: t.r.name, text: t.r.text, icon: t.r.icon },
    ...(form > 0
      ? [
          { key: 'V', name: t.v.name, text: t.v.text, icon: t.v.icon },
          { key: 'G', name: t.od.name, text: t.od.text, icon: t.od.icon },
          FLIGHT,
        ]
      : []),
    {
      key: 'SHIFT',
      name: 'Dash',
      text: `A short burst of movement with brief invulnerability. A second dash with Dominion, a third with Empress.${counterTip('astra')}`,
      icon: 'dash',
    },
  ];
};
const registerAstraView = () =>
  registerHeroView(
    'astra',
    {
      forms: [
        {
          k: 'base',
          label: 'Base',
          full: 'Gravity Sovereign',
          kitIcon: 'astra_f',
          sheet: sheetOf('astra', 'astra' as HeroId),
          frame: [97, 154],
          how: 'Always available',
        },
        {
          k: 'f1',
          label: 'Dominion',
          full: 'Astral Dominion',
          kitIcon: 'astra1_f',
          sheet: sheetOf('astra-f1', 'astra' as HeroId),
          frame: [100, 158],
          how: 'Defeat the Fracture Warden with Astra',
        },
        {
          k: 'f2',
          label: 'Empress',
          full: 'Singularity Empress',
          kitIcon: 'astra2_f',
          sheet: sheetOf('astra-f2', 'astra' as HeroId),
          frame: [117, 155],
          how: 'Win a run by defeating the Null Seraph with Astra',
        },
      ],
      kit: astraKit,
      fantasy:
        'A gravity controller: crescent blades in orbit, compression fields and a weightless well. Her hair, halo and armor change with every ascension.',
      style: 'Controller · mass, orbit and pressure',
      unlocked: (save, f) => {
        const e = (save as { earned?: Record<string, number> }).earned?.astra ?? 0;
        return f.k === 'f1' ? e >= 1 : f.k === 'f2' ? e >= 2 : true;
      },
    },
    3,
  );

registerAstraKit();
if (!heroViewOf('astra')) registerAstraView();
