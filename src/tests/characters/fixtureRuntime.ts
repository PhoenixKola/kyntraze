/** TEST-ONLY composition: installs a synthetic character through every PUBLIC Rush extension point (registry, kit, combat, form policy, companion style and familiar) so the real Simulation can run it. Nothing here is imported by production code. */
import { PRODUCTION } from '../../characters/catalog';
import { createRegistry } from '../../characters/registry';
import { provideRegistry } from '../../characters/resolve';
import type { CharacterDef } from '../../characters/model';
import { ascensionPolicy, registerFormPolicy } from '../../sim/FormSystem';
import { registerHeroKit, type HeroKitInfo } from '../../content/heroKits';
import { registerHeroCombat } from '../../sim/heroRegistry';
import { registerFamStyle, hasFamStyle } from '../../sim/Familiar';
import { registerFamiliar } from '../../content/familiars';
import { damageEnemy } from '../../sim/CombatSystem';
import { overdriveOf, registerOverdrive } from '../../sim/HeroOverdrive';
import { registerRenderProfile, renderProfileOf } from '../../assets/heroProfile';
import type { Enemy, GameState } from '../../sim/GameState';

export const FIXTURE_BASE = {
  hp: 191,
  speed: 301,
  attackDamage: 29,
  attackPeriod: 0.4,
  attackRange: 260,
  targets: 1,
  qDamage: 77,
  qRadius: 150,
  radius: 15,
} as const;
/* the ability bar names explicit icons (existing Sora art), so no icon path is ever built from the hero id */
const tile = (name: string, icon: string) => ({ name, text: 'Fixture ability.', icon });
const hud = (def: CharacterDef): NonNullable<HeroKitInfo['hud']> => ({
  forms: def.forms.map(() => ({
    auto: tile('Ping', 'sora_auto'),
    q: tile('Prism Burst', 'sora_q'),
    e: tile('Tether', 'sora_e'),
    r: tile('Collapse', 'sora_r'),
    v: tile('Fixture Signature', 'sora_cf_spear'),
    od: tile('Test Fusion', 'sora_cf_overdrive'),
    form: tile('Test transformation', 'sora_f'),
  })),
  stats: () => ({ q: [], e: [], r: [], f: [] }),
});
const kit = (def: CharacterDef): HeroKitInfo => ({
  hud: hud(def),
  base: FIXTURE_BASE,
  act: { q: 'Prism Burst', e: 'Tether', r: 'Collapse' },
  auto: 'Ping',
  form: def.forms[1]?.name ?? 'None',
  formShort: 'FX',
  quote: def.quote,
  roleLine: 'Synthetic test hero',
  blurbs: { auto: 'Hits the nearest foe.', q: 'Ring burst.', e: 'Single hit.', r: 'Big hit.', form: 'Test transformation.' },
  catNames: {},
});
const nearest = (s: GameState, range: number): Enemy | null => {
  let b: Enemy | null = null,
    bd = range;
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.hypot(e.x - s.player.x, e.y - s.player.y) - e.radius;
    if (d < bd) {
      bd = d;
      b = e;
    }
  }
  return b;
};
/** A combat kit unlike any shipped hero: the auto attack is a single hitscan ping, Q a ring burst, E/R single and double hits. */
const combat = {
  auto(s: GameState) {
    const p = s.player,
      t = nearest(s, p.attackRange);
    if (!t) {
      p.attackClock = 0;
      return;
    }
    damageEnemy(s, t, p.attackDamage * (1 + 0.25 * p.form));
    p.attackClock = p.attackPeriod;
  },
  q(s: GameState) {
    const p = s.player;
    if (p.qCooldown > 0) return false;
    for (const e of s.enemies) if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < p.qRadius + e.radius) damageEnemy(s, e, p.qDamage);
    p.qCooldown = 5;
    return true;
  },
  e(s: GameState) {
    const p = s.player,
      t = nearest(s, 500);
    if (!t) return false;
    damageEnemy(s, t, 90);
    p.beamCooldown = 7;
    return true;
  },
  r(s: GameState) {
    const p = s.player,
      t = nearest(s, 500);
    if (!t) return false;
    damageEnemy(s, t, 150);
    p.sphereCooldown = 12;
    return true;
  },
};

export interface Installed {
  restore(): void;
  hero: string;
}
/** Provide an isolated registry holding the shipped heroes plus `defs`, then register each def's Rush parts. Idempotent per process: the registries below are module-level, so tests install once. */
export function installFixtureHeroes(defs: readonly CharacterDef[], drain: number | number[] = [4, 5]): () => void {
  const restore = provideRegistry(createRegistry([...PRODUCTION, ...defs]) as never);
  if (!hasFamStyle('fixture-bolt'))
    registerFamStyle('fixture-bolt', {
      len: 0.2,
      approach: (f, p) => {
        f.x += (p.x - f.x) * 0.1;
        f.y += (p.y - f.y) * 0.1;
      },
      strike(s, f) {
        const t = nearest(s, 600);
        if (t) damageEnemy(s, t, 17);
        void f;
      },
    });
  for (const d of defs) {
    registerHeroKit(d.id, kit(d));
    registerHeroCombat(d.id, combat);
    registerFormPolicy(
      d.id,
      ascensionPolicy({ hero: d.id, forms: d.forms.length - 1, unlocked: s => s.heroFormUnlocked, drain, cooldown: 12 }),
    );
    /* a complete test-only fusion through the public Overdrive hook: the companion merges into the hero for 6 s, then reforms */
    /* drawn through the public render-profile hook on the art its forms declare (Sora's sheets), its hit spark from Sora's effect folder */
    if (!renderProfileOf(d.id))
      registerRenderProfile({
        hero: d.id,
        clips: ['Idle', 'Run', 'BasicPunch', 'Dash', 'Hurt', 'Death', 'Transform', 'Victory', 'Beam', 'Sphere'],
        required: ['Idle', 'Run', 'Dash', 'Hurt', 'Death', 'Transform'],
        acts: {},
        fx: ['sm_hit'],
        hitFx: 'sm_hit',
        fxRoot: 'sora',
      });
    if (!overdriveOf(d.id))
      registerOverdrive(d.id, {
        duration: 6,
        perHit: 4,
        perKill: 6,
        window: 1,
        windowHits: 6,
        dmgMul: 1.25,
        speedMul: 1.1,
        startEvent: 'fixture:od_start',
        endEvent: 'fixture:od_end',
      });
    registerFamiliar(
      d.id,
      { style: 'fixture-bolt', dist: 50, follow: 8, speed: 600, cd: 1.2, range: 500, mul: 0.5, windup: 0.1, recover: 0.2, hover: 20 },
      hasFamStyle,
    );
  }
  return restore;
}
