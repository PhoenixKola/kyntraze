/** Rush asset plan: which hero-exclusive effect libraries a run loads. A library is listed here only when its one renderer draws for its owner hero alone
 * (checked in code and by the texture-use trace, e2e/p01c-dev-texuse.spec.ts); everything else BootScene loads stays shared, see SHARED_RUSH_ASSETS.
 * Fighters are known before boot (runner, local partner, online room), and none can change hero during a run. */
export type HeroFxGroup = 'kaiForms' | 'kaiKit' | 'kaiCombat' | 'kaiPresence' | 'kaiMeteor' | 'renEclipse' | 'renFox' | 'soraSeraph' | 'soraPhoenix' | 'vexGuardian' | 'renVfx' | 'soraVfx' | 'vexVfx' | 'astraVfx';
export const HERO_FX_GROUPS: Readonly<Record<HeroFxGroup, { owner: string; consumer: string }>> = {
  kaiForms: { owner: 'kai', consumer: 'EntityRenderer: Kai Form I / II / III body sheets (kaif1-, kaif2-, kaif3-)' },
  kaiKit: { owner: 'kai', consumer: 'KaiKitFx: Scatter, Flare, Crucible, Meteor, Surge, clone and Apex rift events, emitted only by KaiKit / ApexSystem (kk-)' },
  kaiCombat: { owner: 'kai', consumer: 'KaiCombatFx: kai_* events and the transformed-Kai layer (ko-)' },
  kaiPresence: { owner: 'kai', consumer: 'KaiPresence: transformed-Kai rings and wraps (kp-, except kp-blank which every renderer creates)' },
  kaiMeteor: { owner: 'kai', consumer: 'B32Fx: every draw path checks hero === kai (b32-)' },
  renEclipse: { owner: 'ren', consumer: 'AshFx, created only for Ren (b33-)' },
  renFox: { owner: 'ren', consumer: 'RenFox, created only for Ren (rf-)' },
  soraSeraph: { owner: 'sora', consumer: 'SeraFx, created only for Sora (b34-, b35 mf_)' },
  soraPhoenix: { owner: 'sora', consumer: 'SoraPhoenix, created only for Sora (sp-, b36 ev)' },
  vexGuardian: { owner: 'vex', consumer: 'VexFx, created only for Vex (vx-)' },
  renVfx: { owner: 'ren', consumer: 'RenVfx / RenUlt (Target Pass E), created only for Ren (te-ren-)' },
  soraVfx: { owner: 'sora', consumer: 'SoraVfx / SoraUlt (Target Pass E), created only for Sora (te-sora-)' },
  vexVfx: { owner: 'vex', consumer: 'VexVfx / VexUlt (Target Pass E), created only for Vex (te-vex-)' },
  astraVfx: { owner: 'astra', consumer: 'AstraVfx (Target Pass E), created only inside AstraFxView (te-astra-)' },
};
/** Loaded for every run, with the consumers that need them whatever the heroes are. */
export const SHARED_RUSH_ASSETS: Readonly<Record<string, string>> = {
  'Kai manifests': 'EntityRenderer requires the Kai manifests for every fighter; the Kai base sheets load only when Kai or a hero without its own body art (the dev placeholder) fights',
  'kai-form2 / kai-form / kai-abilities / stillfire / b14 effect sets': 'CometFx, FormFx, AbilityFx, StillfireFx and the presence layer are built for every fighter and drive part of these sets for all heroes (beam, core, halo, glow, rings); b14 is also used by EnemyRenderer and EffectsRenderer',
  'vfx pool, xp gems, b21 groups, b22 realm art, Living Fractures atlas': 'EffectsRenderer, pickups, aura/damage/evolution layers and realm/world art, used in every run',
  'enemy and boss sheets': 'any run can meet any enemy or boss (director, encounters, rivals, Odyssey)',
  'arena art': 'the selected arena only',
  'hero sheets, hfx, familiars, render profiles': 'already per fighter (BootScene arts / fighters loops)',
};
export function rushAssetPlan(fighters: readonly string[]): ReadonlySet<HeroFxGroup> {
  const on = new Set(fighters);
  return new Set((Object.keys(HERO_FX_GROUPS) as HeroFxGroup[]).filter(g => on.has(HERO_FX_GROUPS[g].owner)));
}
