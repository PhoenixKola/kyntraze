/** Astra's display kit (B65): names, copy, tooltips numbers, upgrade card overrides. Light (no simulation imports) so the hero select and the HUD can read it before a run loads; the simulation entry registers the same data through `registerAstraKit`. */
import { ASTRA } from './astraKit';
import {
  registerHeroKit,
  registerUpgradeOverrides,
  type HeroHud,
  type HeroHudTile,
  type HeroKitInfo,
  type UpgradeOverride,
} from './heroKits';
import type { UpgradeId } from './upgrades';

const N = ASTRA.names,
  K = ASTRA;

const T = (name: string, text: string, icon: string): HeroHudTile => ({ name, text, icon });
const ICON = ['astra', 'astra1', 'astra2'];
const FORM_TEXT = [
  {
    auto: 'Paired crescent blades launch into the nearest enemy and return; every few volleys a finisher bursts around the target.',
    q: 'Aim a compression field: ordinary enemies are drawn inward (bounded), then the field snaps.',
    e: 'Three blades circle you and cut whatever touches them, then expire in a ring burst.',
    r: 'Place a visible gravity well: it pulls ordinary enemies, absorbs a few ordinary projectiles, then collapses.',
    od: 'Orvath fuses with you: harder hits, a wider Crush, an extra orbit blade and stronger wells.',
  },
  {
    auto: 'Three blades strike up to two targets per volley, then converge on a finisher.',
    q: 'A travelling field: it collapses, then leaps twice to the nearest enemies outside it, pulling and snapping each time.',
    e: 'Five blades crown a spot near the enemies instead of you; the ring holds the area for its duration.',
    r: 'The Horizon follows you: it pulls enemies from the rim but leaves a safe core around you, then collapses.',
    od: 'Infinite Horizon: damage, Crush radius, blades and wells all grow while Orvath is fused.',
  },
  {
    auto: 'Four blades across two targets with a heavier convergence.',
    q: 'Weightless lift: enemies rise, three pressure pulses, then a slam that leaves a pulsing gravity zone.',
    e: 'An arsenal of seven blades circles you and fires at distant enemies in turn, then releases in a piercing line.',
    r: 'A monumental well that lifts enemies, absorbs more and collapses in a larger blast.',
    od: 'Infinite Horizon: the same fusion at Empress strength; the broken halo opens around you.',
  },
];
const V = [
  T(K.v.names[0], 'Transform to unlock. Draws every nearby ordinary enemy inward, then crushes them together.', 'astra_v'),
  T(K.v.names[1], 'Press V: enemies near you are pulled in a short, bounded distance, held, then crushed together.', 'astra1_v'),
  T(K.v.names[2], 'Press V: a wide decree that lifts and gathers nearby enemies, then crushes them in one heavy impact.', 'astra2_v'),
];
const ASTRA_HUD: HeroHud = {
  forms: [0, 1, 2].map(f => ({
    auto: T(N.auto[f], FORM_TEXT[f].auto, `${ICON[f]}_auto`),
    q: T(N.q[f], FORM_TEXT[f].q, `${ICON[f]}_q`),
    e: T(N.e[f], FORM_TEXT[f].e, `${ICON[f]}_e`),
    r: T(N.r[f], FORM_TEXT[f].r, `${ICON[f]}_r`),
    v: V[f],
    od: T(K.names.od, FORM_TEXT[f].od, `${ICON[f]}_od`),
    form: T(
      N.form[f === 2 ? 2 : 1],
      f === 0
        ? `Full Drive and F: ${N.form[1]}.`
        : f === 1
          ? `${N.form[2]} unlocks after a Null Seraph victory.`
          : `${N.form[2]} is active.`,
      `${ICON[f]}_f`,
    ),
  })),
  stats: s => {
    const f = Math.min(2, s.player.form),
      p = s.player,
      m = s.mods,
      n = (v: number, d = 0) => v.toFixed(d),
      cd = (v: number) => `${n(v, 1)}s`,
      pulses = K.q.pulses[f];
    return {
      q: [
        ['Pulse damage', pulses.map(([, mul]) => n(p.qDamage * mul)).join(' / ')],
        ['Field radius', `${n((K.q.radius[f] * p.qRadius) / K.base.qRadius)} px`],
        ['Cooldown', cd(K.q.cooldown)],
      ],
      e: [
        ['Blades', n(K.e.blades[f] + (s.hero === 'astra' && p.odT > 0 ? K.od.extraBlades : 0))],
        ['Damage / contact', n(p.qDamage * K.e.mul[f] * m.beamDamage * 0.3)],
        ['Orbit radius', `${n(K.e.radius[f] * m.beamWidth)} px`],
        ['Cooldown', cd(K.e.cooldown * m.beamCd)],
      ],
      r: [
        ['Collapse', n(p.qDamage * K.r.mul[f] * m.sphereDamage)],
        ['Well radius', `${n(K.r.radius[f] * m.sphereRadius)} px`],
        ['Projectiles absorbed', n(K.r.absorbCap[f])],
        ['Cooldown', cd(K.r.cooldown * m.sphereCd)],
      ],
      f: [
        ['Drive', `${Math.floor(p.drive)}%`],
        ['Cooldown', cd(K.drive.cooldown * m.formCd)],
      ],
    };
  },
};
const ASTRA_KIT: HeroKitInfo = {
  hud: ASTRA_HUD,
  base: K.base,
  act: { q: N.q[0], e: N.e[0], r: N.r[0] },
  auto: N.auto[0],
  form: N.form[1],
  form2: N.form[2],
  formShort: 'DOMINION',
  quote: 'Even the stars must answer to their weight.',
  roleLine: 'Gravity controller · mass, orbit and pressure',
  blurbs: {
    auto: 'Paired crescent blades launch into the nearest enemy and return. Later forms add blades, a second target and a converging finisher.',
    q: 'Aim a compression field: ordinary enemies are drawn inward (bounded), then the field snaps. Dominion layers two collapses; Empress lifts and slams.',
    e: 'Blades circle you for a few seconds and cut whatever touches them at a steady tempo. Dominion widens the orbit; Empress releases them in a line.',
    r: 'Place a visible gravity well: it pulls ordinary enemies, absorbs a few ordinary projectiles, then collapses. Not a portal, not a stun.',
    form: 'Full Drive and F: Astral Dominion (silver hair, floating armor) and later Singularity Empress (molten gold hair, monumental halo). G fuses Orvath into Infinite Horizon.',
  },
  catNames: {
    core: 'CORE',
    beam: 'ORBIT',
    sphere: 'HORIZON',
    survival: 'SURVIVAL',
    mobility: 'MOBILITY',
    pickup: 'SALVAGE',
    drive: 'ASCENSION',
  },
};
const U = (
  name: string,
  blurb: string,
  label: string,
  read?: UpgradeOverride['read'],
  extra: Partial<UpgradeOverride> = {},
): UpgradeOverride => ({ name, blurb, label, ...(read ? { read } : {}), ...extra });
const ASTRA_UPGRADES: Partial<Record<UpgradeId, UpgradeOverride>> = {
  impact: U('SHARD WEIGHT', 'Orbital Shards hit harder.', 'Shard damage'),
  tempo: U('QUICK ORBIT', 'Orbital Shards launch faster.', 'Volleys / sec'),
  reach: U('LONG TRAJECTORY', 'Orbital Shards reach further.', 'Shard range'),
  echo: U('TWIN PATH', 'Orbital Shards can strike one more enemy per volley.', 'Targets / volley'),
  pulse: U(
    'CRUSH ENGINE',
    'Gravity Crush hits harder and its field grows.',
    'Crush radius',
    s => K.q.radius[0] * (s.player.qRadius / K.base.qRadius),
    { unit: 'px', digits: 0 },
  ),
  widelance: U('WIDE ORBIT', 'Orbit Blades circle at a wider radius.', 'Orbit radius', s => K.e.radius[0] * s.mods.beamWidth, {
    unit: 'px',
    digits: 0,
  }),
  hardlight: U('MASS DRIVER', 'Orbit Blades cut harder.', 'Blade damage', s => 100 * s.mods.beamDamage, { unit: '%' }),
  lancecool: U('ORBIT COOLING', 'Orbit Blades recharge sooner.', 'Orbit cooldown', s => K.e.cooldown * s.mods.beamCd, {
    unit: 's',
    digits: 1,
  }),
  afterburn: U('LINGERING ORBIT', 'Orbit Blades circle for longer.', 'Orbit time', s => K.e.duration[0] + 0.6 * s.mods.beamLinger, {
    unit: 's',
    digits: 1,
  }),
  conductor: U('GRAVITY SIPHON', 'Every blade contact feeds your Drive.', 'Drive per contact'),
  bloombulk: U('DEEP HORIZON', 'Event Horizon grows wider and collapses harder.', 'Well radius', s => K.r.radius[0] * s.mods.sphereRadius, {
    unit: 'px',
    digits: 0,
  }),
  novacool: U('HORIZON COOLING', 'Event Horizon recharges sooner.', 'Horizon cooldown', s => K.r.cooldown * s.mods.sphereCd, {
    unit: 's',
    digits: 1,
  }),
  afterglow: U('AFTERPULL', 'The well collapses a second time at half strength.', 'Second collapse'),
  twinbloom: U('TWIN COLLAPSE', 'The second collapse lands at full strength.', 'Second collapse'),
  flareheart: U('SOVEREIGN HEART', 'Your ascension burns longer before it fades.', 'Ascension drain'),
  embercore: U('SINGULARITY CORE', 'Your ascension hits much harder and returns twice as fast.', 'Ascension power'),
};
let kitDone = false;
export function registerAstraKit() {
  if (kitDone) return;
  kitDone = true;
  registerHeroKit('astra', ASTRA_KIT);
  registerUpgradeOverrides('astra', ASTRA_UPGRADES);
}
