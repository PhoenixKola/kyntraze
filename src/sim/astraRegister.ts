/** Registers Astra's Rush parts (kit text and stats, combat, form policy, Overdrive, companion, upgrades). Idempotent and import-order independent: the simulation entry (sim/Simulation.ts) calls it at load, so the browser, Electron and the authoritative server all see the same hero before any lookup. */
import { FLY_CLIPS } from '../assets/flyClipNames';
import { ACT, ASTRA, EV } from '../content/astraKit';
import { registerAstraKit } from '../content/astraHud';
import { registerFamiliar } from '../content/familiars';
import { ascensionPolicy, registerFormPolicy } from './FormSystem';
import { FAM_HELPERS, hasFamStyle, registerFamStyle } from './Familiar';
import { registerHeroCombat } from './heroRegistry';
import { push } from './heroCast';
import { registerOverdrive } from './HeroOverdrive';
import { astraCombat, astraUltimate } from './AstraCombat';
import { registerUltimateTimeline } from './UltimateSystem';
import { damageEnemy } from './damage';
import { emit as emitFx, fixed } from './soraShared';
import { activeRegistry } from '../characters/resolve';
import { registerRenderProfile } from '../assets/heroProfile';
import type { Enemy, GameState } from './GameState';

const K = ASTRA;

/** Orvath's Leviathan Coil: it circles the target, then compresses; Dominion and Empress widen the coil and add neighbours (bounded) */
function coilStrike(s: GameState, f: GameState['fam'] & object) {
  const T = s.time,
    form = Math.min(2, s.player.form),
    C = K.coil,
    tgt = s.enemies.find(e => e.id === f.tid && e.hp > 0) ?? null;
  const cx = tgt?.x ?? f.tx,
    cy = tgt?.y ?? f.ty,
    base = FAM_HELPERS.baseDamage(s) * C.mul[form];
  let n = 0;
  const list: Enemy[] = s.enemies
    .filter(e => e.hp > 0 && !e.part && Math.hypot(e.x - cx, e.y - cy) <= C.radius[form] + e.radius)
    .sort((a, b) => (a.x - cx) ** 2 + (a.y - cy) ** 2 - ((b.x - cx) ** 2 + (b.y - cy) ** 2) || a.id - b.id);
  for (const e of list) {
    if (n > C.neighbours) break;
    damageEnemy(s, e, e === tgt ? base : base * C.neighbourMul, FAM_HELPERS.HIT);
    if (!fixed(e) && e !== tgt) push(s, e, cx - e.x, cy - e.y, 6, 0.2);
    FAM_HELPERS.addFx(f, T, e.x, e.y, 0);
    n++;
  }
  FAM_HELPERS.addFx(f, T, cx, cy, 4);
  emitFx(s, EV.coil_pulse, cx, cy, n | (form << 8));
}
let done = false;
export function registerAstra() {
  if (done) return;
  done = true;
  if (!activeRegistry().get('astra')) return; // a registry without Astra (an isolated test composition): nothing to register
  registerAstraKit();
  registerHeroCombat('astra', astraCombat);
  registerFormPolicy(
    'astra',
    ascensionPolicy({
      hero: 'astra',
      forms: 2,
      drain: K.drive.drain,
      cooldown: K.drive.cooldown,
      revealKey: f => `astra${f}`,
      unlocked: (s, f) => (f === 1 ? s.heroFormUnlocked : s.heroFormUnlocked && s.earnedStage >= 2),
      timing: (_f, first) => (first ? K.drive.cinemaFirst : K.drive.cinemaRepeat),
      events: () => ({ start: 'ascend_start', break: 'ascend_break', commit: 'ascend_commit', end: 'ascend_end' }),
    }),
  );
  registerRenderProfile({
    hero: 'astra',
    hitFx: 'impact',
    /* grounded, barely lifted, weightless; afterimages in the colour of her hair (obsidian with an ivory edge, silver-teal, molten gold) */
    stages: { hover: [0, 5, 13], bob: [0, 1.2, 2.6], silhouette: [0x9a8cc4, 0xcdf7f1, 0xffc94a] },
    flyLift: K.fly.lift,
    clips: [
      'Idle',
      'Run',
      'Strike',
      'CastQ',
      'CastE',
      'CastR',
      'Ult',
      'Dash',
      'Hurt',
      'Death',
      'Victory',
      'Transform',
      'Fuse',
      'RunStrike',
      'Fly',
      ...FLY_CLIPS,
    ],
    required: ['Idle', 'Run', 'Strike', 'CastQ', 'CastE', 'CastR', 'Ult', 'Dash', 'Hurt', 'Death', 'Victory', 'Transform', 'Fuse'],
    fuseClip: 'Fuse',
    acts: {
      [ACT.crush]: { clip: 'CastQ', releaseAt: f => K.q.pullFrom[f], holdTo: f => K.q.pulses[f][K.q.pulses[f].length - 1][0] },
      [ACT.orbit]: { clip: 'CastE', releaseAt: () => 0.12 },
      [ACT.horizon]: { clip: 'CastR', releaseAt: () => 0.4 },
      [ACT.worldbreaker]: { clip: 'Ult', releaseAt: () => K.ult.liftAt, holdTo: f => K.ult.slamAt[f] },
      [ACT.verdict]: { clip: 'Ult', releaseAt: f => K.v.windup[f], holdTo: f => K.v.snapAt[f] },
    },
    fx: [
      'aura',
      'orbit_blade',
      'shard',
      'well_core',
      'well_ring',
      'lens',
      'crush_ring',
      'impact',
      'halo',
      'spark',
      'odback_f00',
      'odback_f01',
      'odback_f02',
      'odback_f03',
      'odback_f10',
      'odback_f11',
      'odback_f12',
      'odback_f13',
      'odback_f20',
      'odback_f21',
      'odback_f22',
      'odback_f23',
      'odhead_f00',
      'odhead_f01',
      'odhead_f02',
      'odhead_f03',
      'odhead_f10',
      'odhead_f11',
      'odhead_f12',
      'odhead_f13',
      'odhead_f20',
      'odhead_f21',
      'odhead_f22',
      'odhead_f23',
      'odfront_f00',
      'odfront_f01',
      'odfront_f02',
      'odfront_f03',
      'odfront_f10',
      'odfront_f11',
      'odfront_f12',
      'odfront_f13',
      'odfront_f20',
      'odfront_f21',
      'odfront_f22',
      'odfront_f23',
      'shard_0',
      'shard_1',
      'shard_2',
      'shard_3',
      'x_pillar',
      'x_shockwave',
      'x_swirl',
      'x_rays',
      'x_halo_burst',
      'x_shards',
    ],
  });
  registerUltimateTimeline('astra', astraUltimate);
  registerOverdrive('astra', { ...K.od, startEvent: EV.od_start, endEvent: EV.od_end });
  if (!hasFamStyle('coil'))
    registerFamStyle('coil', {
      len: 0.3,
      approach: (f, p, ux, uy, _d, dt) => FAM_HELPERS.chase(f, p.x + ux * 56 - uy * 20, p.y + uy * 56 + ux * 20, 9, 800, dt),
      strike(s, f) {
        coilStrike(s, f);
      },
    });
  registerFamiliar(
    'astra',
    {
      style: 'coil',
      dist: K.coil.dist,
      follow: K.coil.follow,
      speed: K.coil.speed,
      cd: K.coil.cd,
      range: K.coil.range,
      mul: 0.75,
      windup: K.coil.windup,
      recover: K.coil.recover,
      hover: K.coil.hover,
    },
    hasFamStyle,
  );
}
