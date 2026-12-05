/** Registers Astra's Rush parts (kit text and stats, combat, form policy, Overdrive, companion, upgrades). Idempotent and import-order independent: the simulation entry (sim/Simulation.ts) calls it at load, so the browser, Electron and the authoritative server all see the same hero before any lookup. */
import { ACT, ASTRA, ASTRA_UNLOCK, EV } from '../content/astraKit';
import { registerHeroKit, registerUpgradeOverrides, type HeroKitInfo, type UpgradeOverride } from '../content/heroKits';
import { registerFamiliar } from '../content/familiars';
import { ascensionPolicy, registerFormPolicy } from './FormSystem';
import { FAM_HELPERS, hasFamStyle, registerFamStyle } from './Familiar';
import { registerHeroCombat, push } from './HeroSystem';
import { registerOverdrive } from './HeroOverdrive';
import { astraCombat, astraUltimate } from './AstraCombat';
import { registerUltimateTimeline } from './UltimateSystem';
import { damageEnemy } from './CombatSystem';
import { emit as emitFx, fixed } from './SoraCombat';
import { isBoss } from '../content/enemies';
import { activeRegistry } from '../characters/resolve';
import { registerRenderProfile } from '../assets/heroProfile';
import type { Enemy, GameState } from './GameState';
import type { UpgradeId } from '../content/upgrades';

const N = ASTRA.names, K = ASTRA;
export const ASTRA_KIT: HeroKitInfo = {
  base: K.base, act: { q: N.q[0], e: N.e[0], r: N.r[0] }, auto: N.auto[0], form: N.form[1], form2: N.form[2], formShort: 'DOMINION',
  quote: 'Even the stars must answer to their weight.', roleLine: 'Gravity controller · mass, orbit and pressure',
  blurbs: {
    auto: 'Paired crescent blades launch into the nearest enemy and return. Later forms add blades, a second target and a converging finisher.',
    q: 'Aim a compression field: ordinary enemies are drawn inward (bounded), then the field snaps. Dominion layers two collapses; Empress lifts and slams.',
    e: 'Blades circle you for a few seconds and cut whatever touches them at a steady tempo. Dominion widens the orbit; Empress releases them in a line.',
    r: 'Place a visible gravity well: it pulls ordinary enemies, absorbs a few ordinary projectiles, then collapses. Not a portal, not a stun.',
    form: 'Full Drive and F: Astral Dominion (silver hair, floating armor) and later Singularity Empress (molten gold hair, monumental halo). G fuses Orvath into Infinite Horizon.',
  },
  catNames: { core: 'CORE', beam: 'ORBIT', sphere: 'HORIZON', survival: 'SURVIVAL', mobility: 'MOBILITY', pickup: 'SALVAGE', drive: 'ASCENSION' },
};
const U = (name: string, blurb: string, label: string, read?: UpgradeOverride['read'], extra: Partial<UpgradeOverride> = {}): UpgradeOverride => ({ name, blurb, label, ...(read ? { read } : {}), ...extra });
export const ASTRA_UPGRADES: Partial<Record<UpgradeId, UpgradeOverride>> = {
  impact: U('SHARD WEIGHT', 'Orbital Shards hit harder.', 'Shard damage'), tempo: U('QUICK ORBIT', 'Orbital Shards launch faster.', 'Volleys / sec'),
  reach: U('LONG TRAJECTORY', 'Orbital Shards reach further.', 'Shard range'), echo: U('TWIN PATH', 'Orbital Shards can strike one more enemy per volley.', 'Targets / volley'),
  pulse: U('CRUSH ENGINE', 'Gravity Crush hits harder and its field grows.', 'Crush radius', s => K.q.radius[0] * (s.player.qRadius / K.base.qRadius), { unit: 'px', digits: 0 }),
  widelance: U('WIDE ORBIT', 'Orbit Blades circle at a wider radius.', 'Orbit radius', s => K.e.radius[0] * s.mods.beamWidth, { unit: 'px', digits: 0 }),
  hardlight: U('MASS DRIVER', 'Orbit Blades cut harder.', 'Blade damage', s => 100 * s.mods.beamDamage, { unit: '%' }),
  lancecool: U('ORBIT COOLING', 'Orbit Blades recharge sooner.', 'Orbit cooldown', s => K.e.cooldown * s.mods.beamCd, { unit: 's', digits: 1 }),
  afterburn: U('LINGERING ORBIT', 'Orbit Blades circle for longer.', 'Orbit time', s => K.e.duration[0] + 0.6 * s.mods.beamLinger, { unit: 's', digits: 1 }),
  conductor: U('GRAVITY SIPHON', 'Every blade contact feeds your Drive.', 'Drive per contact'),
  bloombulk: U('DEEP HORIZON', 'Event Horizon grows wider and collapses harder.', 'Well radius', s => K.r.radius[0] * s.mods.sphereRadius, { unit: 'px', digits: 0 }),
  novacool: U('HORIZON COOLING', 'Event Horizon recharges sooner.', 'Horizon cooldown', s => K.r.cooldown * s.mods.sphereCd, { unit: 's', digits: 1 }),
  afterglow: U('AFTERPULL', 'The well collapses a second time at half strength.', 'Second collapse'), twinbloom: U('TWIN COLLAPSE', 'The second collapse lands at full strength.', 'Second collapse'),
  flareheart: U('SOVEREIGN HEART', 'Your ascension burns longer before it fades.', 'Ascension drain'), embercore: U('SINGULARITY CORE', 'Your ascension hits much harder and returns twice as fast.', 'Ascension power'),
};

/** Orvath's Leviathan Coil: it circles the target, then compresses; Dominion and Empress widen the coil and add neighbours (bounded) */
function coilStrike(s: GameState, f: GameState['fam'] & object) {
  const T = s.time, form = Math.min(2, s.player.form), C = K.coil, tgt = s.enemies.find(e => e.id === f.tid && e.hp > 0) ?? null;
  const cx = tgt?.x ?? f.tx, cy = tgt?.y ?? f.ty, base = FAM_HELPERS.baseDamage(s) * C.mul[form];
  let n = 0; const list: Enemy[] = s.enemies.filter(e => e.hp > 0 && !e.part && Math.hypot(e.x - cx, e.y - cy) <= C.radius[form] + e.radius).sort((a, b) => (a.x - cx) ** 2 + (a.y - cy) ** 2 - ((b.x - cx) ** 2 + (b.y - cy) ** 2) || a.id - b.id);
  for (const e of list) { if (n > C.neighbours) break; damageEnemy(s, e, e === tgt ? base : base * C.neighbourMul, FAM_HELPERS.HIT); if (!fixed(e) && e !== tgt) push(s, e, cx - e.x, cy - e.y, 6, 0.2); FAM_HELPERS.addFx(f, T, e.x, e.y, 0); n++; }
  FAM_HELPERS.addFx(f, T, cx, cy, 4); emitFx(s, EV.coil_pulse, cx, cy, n | (form << 8));
  void isBoss;
}
let done = false;
export function registerAstra() {
  if (done) return; done = true;
  if (!activeRegistry().get('astra')) return;   // a registry without Astra (an isolated test composition): nothing to register
  registerHeroKit('astra', ASTRA_KIT); registerHeroCombat('astra', astraCombat); registerUpgradeOverrides('astra', ASTRA_UPGRADES);
  registerFormPolicy('astra', ascensionPolicy({
    hero: 'astra', forms: 2, drain: K.drive.drain, cooldown: K.drive.cooldown, revealKey: f => `astra${f}`,
    unlocked: (s, f) => (f === 1 ? s.heroFormUnlocked : s.heroFormUnlocked && s.earnedStage >= 2),
    timing: (_f, first) => (first ? K.drive.cinemaFirst : K.drive.cinemaRepeat),
    events: () => ({ start: 'ascend_start', break: 'ascend_break', commit: 'ascend_commit', end: 'ascend_end' }),
  }));
  registerRenderProfile({
    hero: 'astra', clips: ['Idle', 'Run', 'Strike', 'CastQ', 'CastE', 'CastR', 'Ult', 'Dash', 'Hurt', 'Death', 'Victory', 'Transform', 'Fuse'], required: ['Idle', 'Run', 'Strike', 'CastQ', 'CastE', 'CastR', 'Ult', 'Dash', 'Hurt', 'Death', 'Victory', 'Transform', 'Fuse'], fuseClip: 'Fuse',
    acts: { [ACT.crush]: { clip: 'CastQ', releaseAt: f => K.q.pullFrom[f], holdTo: f => K.q.pulses[f][K.q.pulses[f].length - 1][0] }, [ACT.orbit]: { clip: 'CastE', releaseAt: () => 0.12 }, [ACT.horizon]: { clip: 'CastR', releaseAt: () => 0.4 }, [ACT.worldbreaker]: { clip: 'Ult', releaseAt: () => K.ult.liftAt, holdTo: f => K.ult.slamAt[f] } },
    fx: ['aura', 'orbit_blade', 'shard', 'well_core', 'well_ring', 'lens', 'crush_ring', 'impact', 'halo', 'spark'],
  });
  registerUltimateTimeline('astra', astraUltimate);
  registerOverdrive('astra', { ...K.od, startEvent: EV.od_start, endEvent: EV.od_end });
  if (!hasFamStyle('coil')) registerFamStyle('coil', { len: 0.3, approach: (f, p, ux, uy, _d, dt) => FAM_HELPERS.chase(f, p.x + ux * 56 - uy * 20, p.y + uy * 56 + ux * 20, 9, 800, dt), strike(s, f) { coilStrike(s, f); } });
  registerFamiliar('astra', { style: 'coil', dist: K.coil.dist, follow: K.coil.follow, speed: K.coil.speed, cd: K.coil.cd, range: K.coil.range, mul: 0.75, windup: K.coil.windup, recover: K.coil.recover, hover: K.coil.hover }, hasFamStyle);
}
export { ASTRA_UNLOCK };
