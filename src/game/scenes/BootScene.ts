import { P03_DEFERRED, P03_FX, P03_FX_FORMS, p03FxKey, p03FxUrl } from '../render/flightFx';
import { coreFxFiles } from '../render/coreFx';
import { ULT_FX, ULT_FX_HEROES, ultFxFolder } from '../render/ultFx';
import { ORVATH_SEG } from '../render/orvathSpirit';
import { animFolder } from '../../characters/resolve';
import { FLY_CLIPS } from '../../assets/flightClips';
import { KAI_AIR_CLIPS } from '../../assets/flyClipNames';
import Phaser from 'phaser';
import {
  PROFILE_REGISTRY_KEY,
  parseProfileManifest,
  profileFxUrl,
  profileManifestUrl,
  profileSheetUrl,
  profileTextureKey,
  renderProfileOf,
  stageCount,
  type ProfileSet,
} from '../../assets/heroProfile';
import { STARTER_TEXTURES } from '../../assets/atlasRegistry';
import { ABILITY_FX_NAMES, abilityFxKey, abilityFxUrl } from '../render/abilityFx';
import { KK_FX, kkKey, kkUrl } from '../render/kaiKitFx';
import { B32_FX, b32Key, b32Url } from '../render/b32Fx';
import { ASH_FX, ashKey, ashUrl, ECL_NAMES, eclKey, eclUrl } from '../render/ashFx';
import { SERA_FX, seraKey, seraUrl } from '../render/seraFx';
import { VFX_NAMES, vfxKey, vfxUrl } from '../render/fxPool';
import {
  ARENA_FX,
  FLOOR_TILE_COUNT,
  HAZARD_FX,
  PROPS_KEY,
  arenaAssetUrl,
  arenaFxKey,
  arenaPropNames,
  floorTileKey,
  floorTileUrl,
  parsePropManifest,
  propKey,
} from '../render/arenaWorld';
import { B22_ART } from '../render/realmArt';
import { LF_ATLAS, LF_MARKS, lfMarkKey } from '../render/livingFractures';
import { ASSET_BASE } from '../../app/assetBase';
import { PACK_INDEX_KEY, PACK_INDEX_URL } from '../../assets/packIndex';
import { usePacks } from '../packLoader';
import { ARENAS, type ArenaId } from '../../content/arenas';
import {
  enemyDeathKey,
  enemyDeathUrl,
  ENEMY_FX_NAMES,
  enemyFxKey,
  enemyFxUrl,
  enemyManifestKey,
  enemyManifestUrl,
  enemySheetKey,
  enemySheetUrl,
  type EnemyManifest,
  MOTION_KINDS,
  enemyMotionKey,
  enemyMotionUrl,
  enemyMotionManifestKey,
  enemyMotionManifestUrl,
  type EnemyMotionManifest,
  enemyDeathManifestKey,
  enemyDeathManifestUrl,
  type EnemyDeathManifest,
} from '../render/enemyRenderer';
import {
  BOSS_FX_NAMES,
  BOSS_KINDS,
  bossFxKey,
  bossFxUrl,
  bossManifestKey,
  bossManifestUrl,
  bossSheetKey,
  bossSheetUrl,
  bossAtlasUrl,
  BOSS_VIEWS,
} from '../render/bossRenderer';
import { ENEMY_KINDS } from '../../content/enemies';
import type { HeroId } from '../../content/heroes';
import { pieceKey, pieceUrl, piecesOf } from '../render/formRegalia';
import { markKey, markUrl } from '../render/formPower';
import { formsOf } from '../../presentation/forms/forms';
import { PIECES } from '../../presentation/forms/pieces';
import { HERO_FX_NAMES, heroFxKey, heroFxUrl } from '../render/heroFxView';
import { HAIR_ANCHORS_KEY } from '../render/hairRig';
import { accKey, accUrl, hasAccessory, type AccView } from '../render/outfitLayer';
import { equippedOutfit } from '../../assets/skin';
import { VEX_CLIPS } from '../../assets/kaiAnimation';
import {
  HERO_SHEETS,
  HERO_ANCHORS_KEY,
  HERO_REGISTRY_KEY,
  heroAnchorsUrl,
  heroForms,
  heroManifestUrl,
  heroSheetUrl,
  heroTextureKey,
  isHeroArt,
  type HeroArt,
} from '../../assets/heroAnimation';
import { KP_NAMES, kpKey, kpUrl } from '../render/kaiPresence';
import { KO_NAMES, koKey, koUrl } from '../render/kaiCombatFx';
import { APEX_SOCKETS_KEY, APEX_SOCKETS_URL, INC_META_KEY, INC_META_URL, INC_NAMES, incKey, incUrl } from '../render/kai/apexIncarnation';
import { DRAGON_NAMES, dragonKey, dragonUrl } from '../render/kai/incDragon';
import { TRANS_NAMES, transKey, transUrl } from '../render/kai/transcendKai';
import { TE_NAMES } from '../render/te/teAssets';
import { teKey, teUrl } from '../render/te/stage';
import { RF_NAMES, rfKey, rfUrl } from '../render/renFox';
import { EV_NAMES, evUrl, SP_NAMES, spKey, spUrl } from '../render/soraPhoenix';
import { VX_NAMES, vxKey, vxUrl } from '../render/vexFx';
import { rushAssetPlan, type HeroFxGroup } from '../assetPlan';
import { bodyKey, bodyManifest, bodyUrl } from '../../bonds/assets';
import { lookOf } from '../../bonds/runtime';
import type { BondStage } from '../../bonds/model';
import {
  FAM_FORMS,
  FAM_HERO_ID,
  FAM_FUSE_KINDS,
  FAM_KINDS,
  FAM_MANIFEST_KEY,
  FAM_MANIFEST_URL,
  famBodyKey,
  famFuseKey,
  famFxKey,
} from '../render/familiarFx';
import { companionBody, companionFxPath, fusionArtPath } from '../../characters/resolve';
import { FORM_FX_NAMES, formFxKey, formFxUrl } from '../render/formFx';
import { COMET_FX_NAMES, cometFxKey, cometFxUrl } from '../render/cometFx';
import { B14_FX_NAMES, b14Key, b14Url } from '../render/b14fx';
import { B21_GROUPS, b21Key, b21ManifestKey, b21ManifestUrl, b21Names, b21Url } from '../render/b21Assets';
import { F3_FX_MANIFEST_KEY, F3_FX_MANIFEST_URL, F3_FX_USED, f3fxKey, f3fxUrl } from '../render/stillfireFx';
import {
  KAI_F3_REGISTRY_KEY,
  KAI_F2_REGISTRY_KEY,
  KAI_ANCHORS_KEY,
  KAI_ANCHORS_URL,
  KAI_CLIPS,
  KAI_KIT_CLIPS,
  REN_F1_CLIPS,
  SORA_F1_CLIPS,
  VEX_F1_CLIPS,
  VEX_F2_CLIPS,
  KAI_DIRS,
  KAI_F1_CLIPS,
  KAI_F1_REGISTRY_KEY,
  KAI_REGISTRY_KEY,
  kaiManifestUrl,
  kaiSheetUrl,
  kaiTextureKey,
  parseKaiManifest,
  type KaiClipInfo,
  type KaiManifests,
} from '../../assets/kaiAnimation';
export class BootScene extends Phaser.Scene {
  /** Every hero that fights this run (the runner plus co-op partners): each gets its own explicitly keyed sheet set. Kai's sheets are always loaded. */
  private readonly arts: HeroArt[];
  private readonly hero0: HeroId;
  private readonly fighters: HeroId[];
  private readonly plan: ReadonlySet<HeroFxGroup>;
  constructor(
    private readonly arena: ArenaId = 'gloam',
    hero: HeroId = 'kai',
    mates: readonly HeroId[] = [],
    private readonly looks: readonly { hero: HeroId; look: BondStage }[] = [],
  ) {
    super({ key: 'BootScene' });
    this.hero0 = hero;
    this.fighters = [...new Set<HeroId>([hero, ...mates])];
    this.arts = [...new Set([hero, ...mates])].filter(isHeroArt);
    this.plan = rushAssetPlan(this.fighters);
  }
  /** The growth stages drawn for hero h: every seat's look (two same-hero online seats may differ), else the local profile's. */
  private stagesOf(h: HeroId): BondStage[] {
    const st = this.looks.filter(l => l.hero === h).map(l => l.look);
    return [...new Set(st.length ? st : [lookOf(h)])];
  }
  /** Two load phases (starter assets, then the ~100 Kai sheets whose frame sizes come from the manifests): report one combined 0..1 to the loading screen. */
  private report(phase: 0 | 1, v: number) {
    window.dispatchEvent(new CustomEvent('kyntraze-load', { detail: phase === 0 ? v * 0.2 : 0.2 + v * 0.8 }));
  }
  /** P06: the load-pack index first (production builds, or `?packs` in dev; dev otherwise reads the loose files so an art edit shows at once), then the starter assets and manifests, then the sheets they size. */
  preload() {
    if (import.meta.env.PROD || new URLSearchParams(location.search).has('packs'))
      this.load.json(PACK_INDEX_KEY, `${ASSET_BASE}${PACK_INDEX_URL}`);
  }
  create() {
    usePacks(this, this.cache.json.get(PACK_INDEX_KEY));
    this.starterAssets();
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.sheets());
    this.load.start();
  }
  private starterAssets() {
    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => this.report(0, v));
    STARTER_TEXTURES.forEach(tex => this.load.image(tex.key, tex.path));
    this.load.atlas(LF_ATLAS, `${ASSET_BASE}art/fractures/lf.webp`, `${ASSET_BASE}art/fractures/lf.json`); // B31B Living Fractures world art (one atlas)
    LF_MARKS.forEach(m => this.load.image(lfMarkKey(m), `${ASSET_BASE}art/fractures/ui/mark_${m}.webp`));
    KAI_DIRS.forEach(dir => this.load.json(`kai-manifest-${dir}`, kaiManifestUrl(dir)));
    KAI_DIRS.forEach(dir => this.load.json(`kai-f1-manifest-${dir}`, kaiManifestUrl(dir, 'f1')));
    KAI_DIRS.forEach(dir => this.load.json(`kai-f2-manifest-${dir}`, kaiManifestUrl(dir, 'f2')));
    KAI_DIRS.forEach(dir => this.load.json(`kai-f3-manifest-${dir}`, kaiManifestUrl(dir, 'f3'))); // B13: optional - without them Form III falls back to the Form II art
    for (const h of this.arts) {
      // B19: Ren / Sora / Vex sheets (same contract as Kai's); a hero without art falls back to the dev placeholder body
      if (HERO_SHEETS[h].base) {
        for (const form of heroForms(h))
          KAI_DIRS.forEach(dir => this.load.json(`hero-${h}-${form}-manifest-${dir}`, heroManifestUrl(h, dir, form)));
        if (HERO_SHEETS[h].anchors) this.load.json(HERO_ANCHORS_KEY(h), heroAnchorsUrl(h));
      }
      HERO_FX_NAMES[h].forEach((n: string) => this.load.image(heroFxKey(h, n), heroFxUrl(h, n)));
    }
    for (const h of this.fighters) {
      const prof = renderProfileOf(h);
      if (!prof) continue;
      for (let st = 0; st < stageCount(h); st++)
        KAI_DIRS.forEach(dir => this.load.json(`rh-${h}-s${st}-manifest-${dir}`, profileManifestUrl(h, dir, st)));
      prof.fx.forEach(n => this.load.image(heroFxKey(h, n), profileFxUrl(prof, n)));
    } // B65: heroes registered after B64 load one manifest set per stage through the shared resolver
    {
      const oid = equippedOutfit();
      if (hasAccessory(oid, this.hero0))
        for (const v of ['front', 'side', 'back'] as AccView[]) this.load.image(accKey(oid, v), accUrl(oid, v));
    } // B23: the equipped outfit's head accessory (3 views)
    this.load.json(HAIR_ANCHORS_KEY, '/art/hair-anchors.json'); // B23: per-frame head anchors for the hair rig (optional: without it the hair simply stays pinned)
    this.load.json(F3_FX_MANIFEST_KEY, F3_FX_MANIFEST_URL);
    this.load.json(FAM_MANIFEST_KEY, FAM_MANIFEST_URL); // Celestial Familiars: pose-sheet frame sizes
    for (const h of this.fighters)
      for (let f = 0; f < FAM_FORMS[h]; f++)
        for (const kind of FAM_KINDS) this.load.image(famFxKey(FAM_HERO_ID[h], f, kind), `/${companionFxPath(h, f, kind)}`);
    for (const h of this.fighters)
      for (const kind of FAM_FUSE_KINDS) this.load.image(famFuseKey(FAM_HERO_ID[h], kind), `/${fusionArtPath(h, kind)}`);
    B21_GROUPS.forEach(g => this.load.json(b21ManifestKey(g), b21ManifestUrl(g))); // B21: optional art groups, a missing manifest is ignored
    B22_ART.forEach(n => this.load.image(`b22-${n}`, `art/b22/${n}.png`));
    COMET_FX_NAMES.forEach(n => this.load.image(cometFxKey(n), cometFxUrl(n)));
    B14_FX_NAMES.forEach(n => this.load.image(b14Key(n), b14Url(n)));
    FORM_FX_NAMES.forEach(n => this.load.image(formFxKey(n), formFxUrl(n)));
    VFX_NAMES.forEach(n => {
      this.load.image(vfxKey(n, false), vfxUrl(n, false));
      this.load.image(vfxKey(n, true), vfxUrl(n, true));
    });
    if (!ARENAS[this.arena].procedural) {
      for (let i = 0; i < FLOOR_TILE_COUNT; i++) this.load.image(floorTileKey(i), floorTileUrl(this.arena, i));
      this.load.json(PROPS_KEY(this.arena), arenaAssetUrl(this.arena, 'props.json'));
    } // B22 realms are drawn procedurally
    ENEMY_KINDS.forEach(k => this.load.json(enemyManifestKey(k), enemyManifestUrl(k)));
    MOTION_KINDS.forEach(k => {
      this.load.json(enemyMotionManifestKey(k), enemyMotionManifestUrl(k));
      this.load.json(enemyDeathManifestKey(k), enemyDeathManifestUrl(k));
    });
    ENEMY_FX_NAMES.forEach(n => this.load.image(enemyFxKey(n), enemyFxUrl(n)));
    BOSS_KINDS.forEach(k => this.load.json(bossManifestKey(k), bossManifestUrl(k)));
    BOSS_FX_NAMES.forEach(n => this.load.image(bossFxKey(n), bossFxUrl(n)));
    this.load.json(KAI_ANCHORS_KEY, KAI_ANCHORS_URL);
    ABILITY_FX_NAMES.forEach(n => this.load.image(abilityFxKey(n), abilityFxUrl(n)));
    if (this.plan.has('kaiKit')) KK_FX.forEach(n => this.load.image(kkKey(n), kkUrl(n)));
    if (this.plan.has('kaiMeteor')) B32_FX.forEach(n => this.load.image(b32Key(n), b32Url(n)));
    if (this.plan.has('soraSeraph')) SERA_FX.forEach(n => this.load.image(seraKey(n), seraUrl(n))); // B34 Eventide Seraph sprites (ImageGen)
    if (this.plan.has('renEclipse')) ASH_FX.forEach(n => this.load.image(ashKey(n), ashUrl(n))); // B33 Ashen Eclipse sprites (ImageGen)   // B32 ability identity sprites (ImageGen)
    if (this.plan.has('renEclipse')) ECL_NAMES.forEach(n => this.load.image(eclKey(n), eclUrl(n))); // P04 Eclipse fox aura (Overdrive), Form I's construction in the Eclipse palette
    if (this.plan.has('kaiPresence')) KP_NAMES.forEach(n => this.load.image(kpKey(n), kpUrl(n)));
    if (this.plan.has('vexGuardian')) VX_NAMES.forEach(n => this.load.image(vxKey(n), vxUrl(n))); // B28 Abyssal Guardian (two looks) + Vex FX (ImageGen)
    if (this.plan.has('soraPhoenix')) EV_NAMES.forEach(n => this.load.image(spKey(n), evUrl(n))); // B36 Eventide Phoenix: the Sovereign rig in the Seraph palette
    if (this.plan.has('soraPhoenix')) SP_NAMES.forEach(n => this.load.image(spKey(n), spUrl(n))); // B27 Astral Phoenix + Sora form FX (ImageGen)
    if (this.plan.has('renFox')) RF_NAMES.forEach(n => this.load.image(rfKey(n), rfUrl(n)));
    if (this.plan.has('astraVfx')) TE_NAMES.astra.forEach(n => this.load.image(teKey('astra', n), teUrl('astra', n))); // Target Pass E: Astra's ability plates (te-astra)
    if (this.plan.has('vexVfx')) TE_NAMES.vex.forEach(n => this.load.image(teKey('vex', n), teUrl('vex', n))); // Target Pass E: Vex's ability plates (te-vex)
    if (this.plan.has('soraVfx')) TE_NAMES.sora.forEach(n => this.load.image(teKey('sora', n), teUrl('sora', n))); // Target Pass E: Sora's ability plates (te-sora)
    if (this.plan.has('renVfx')) TE_NAMES.ren.forEach(n => this.load.image(teKey('ren', n), teUrl('ren', n))); // Target Pass E: Ren's ability plates (te-ren)   // B26 Crimson Nine-Tailed Fox + Ren form FX (ImageGen); a missing file leaves that layer off
    if (this.plan.has('kaiCombat')) INC_NAMES.forEach(n => this.load.image(incKey(n), incUrl(n))); // Target C6 Stillfire Dragon Incarnation parts + their measured roots, and the Apex body sockets
    if (this.plan.has('kaiCombat')) DRAGON_NAMES.forEach(n => this.load.image(dragonKey(n), dragonUrl(n)));
    if (this.plan.has('kaiCombat')) TRANS_NAMES.forEach(n => this.load.image(transKey(n), transUrl(n))); // Pass D3: Transcendence material plates   // Stillfire incarnation, dragon look: painted wing and hood
    if (this.plan.has('kaiCombat')) {
      this.load.json(INC_META_KEY, INC_META_URL);
      this.load.json(APEX_SOCKETS_KEY, APEX_SOCKETS_URL);
    }
    if (this.plan.has('kaiCombat')) KO_NAMES.forEach(n => this.load.image(koKey(n), koUrl(n))); // Primal Overdrive / signature / flight / form-shift art (ImageGen)   // Kai transformation presence (ImageGen); a missing file just leaves that layer off
    for (let i = 0; i < 4; i++) this.load.image(`xpgem${i}`, `/art/fx/xp/gem${i}.png`);
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) =>
      console.error(`[boot] failed to load ${file.key} (${file.url})`),
    );
  }
  private sheets() {
    // Frame sizes, origins, fps and loop flags come from each direction's own manifest: the canvases differ per direction.
    const manifests = {} as KaiManifests;
    for (const dir of KAI_DIRS) manifests[dir] = parseKaiManifest(this.cache.json.get(`kai-manifest-${dir}`), dir);
    this.registry.set(KAI_REGISTRY_KEY, manifests);
    this.registry.set(KAI_ANCHORS_KEY, this.cache.json.get(KAI_ANCHORS_KEY));
    this.registry.set(HAIR_ANCHORS_KEY, this.cache.json.get(HAIR_ANCHORS_KEY));
    const f1 = {} as KaiManifests;
    for (const dir of KAI_DIRS) f1[dir] = parseKaiManifest(this.cache.json.get(`kai-f1-manifest-${dir}`), dir, 'f1');
    this.registry.set(KAI_F1_REGISTRY_KEY, f1);
    const f2 = {} as KaiManifests;
    for (const dir of KAI_DIRS) f2[dir] = parseKaiManifest(this.cache.json.get(`kai-f2-manifest-${dir}`), dir, 'f2');
    this.registry.set(KAI_F2_REGISTRY_KEY, f2);
    const f3Raw = KAI_DIRS.map(dir => this.cache.json.get(`kai-f3-manifest-${dir}`));
    const f3Ok = f3Raw.every(r => r && typeof r === 'object' && (r as { direction?: string }).direction);
    if (f3Ok) {
      const f3 = {} as KaiManifests;
      KAI_DIRS.forEach((dir, i) => {
        f3[dir] = parseKaiManifest(f3Raw[i], dir, 'f3');
      });
      this.registry.set(KAI_F3_REGISTRY_KEY, f3);
      if (this.plan.has('kaiForms'))
        for (const dir of KAI_DIRS)
          for (const clip of [...KAI_F1_CLIPS, ...KAI_KIT_CLIPS, ...FLY_CLIPS, ...KAI_AIR_CLIPS, 'IdleSpecial'] as const) {
            const m = f3[dir],
              a = m.animations[clip as keyof typeof m.animations] as KaiClipInfo | undefined;
            if (!a) continue;
            this.load.spritesheet(kaiTextureKey(dir, clip, 'f3'), kaiSheetUrl(dir, a, 'f3'), {
              frameWidth: a.frame_width ?? m.frame_width,
              frameHeight: a.frame_height ?? m.frame_height,
              endFrame: a.frames - 1,
            });
          }
    }
    for (const h of this.arts) {
      if (!HERO_SHEETS[h].base) continue;
      for (const form of heroForms(h)) {
        const raw = KAI_DIRS.map(dir => this.cache.json.get(`hero-${h}-${form}-manifest-${dir}`));
        if (!raw.every(r => r && typeof r === 'object' && (r as { direction?: string }).direction)) continue;
        const set = {} as KaiManifests;
        KAI_DIRS.forEach((dir, i) => {
          set[dir] = parseKaiManifest(raw[i], dir, form === 'base' ? 'base' : 'f1');
        });
        this.registry.set(HERO_REGISTRY_KEY(h, form), set);
        for (const dir of KAI_DIRS)
          for (const clip of [
            ...(form === 'base' ? KAI_CLIPS : KAI_F1_CLIPS),
            ...(h === 'vex' ? VEX_CLIPS : []),
            ...(h === 'ren' && (form === 'f1' || form === 'f2') ? REN_F1_CLIPS : []),
            ...(h === 'sora' && (form === 'f1' || form === 'f2') ? SORA_F1_CLIPS : []),
            ...(h === 'vex' && form === 'f1' ? VEX_F1_CLIPS : []),
            ...(h === 'vex' && form === 'f2' ? VEX_F2_CLIPS : []),
            ...(form !== 'base' ? FLY_CLIPS : []),
          ]) {
            const m = set[dir],
              a = m.animations[clip as keyof typeof m.animations] as KaiClipInfo | undefined;
            if (!a) continue;
            this.load.spritesheet(heroTextureKey(h, dir, clip, form), heroSheetUrl(h, dir, a, form), {
              frameWidth: a.frame_width ?? m.frame_width,
              frameHeight: a.frame_height ?? m.frame_height,
              endFrame: a.frames - 1,
            });
          }
      }
      this.registry.set(HERO_ANCHORS_KEY(h), this.cache.json.get(HERO_ANCHORS_KEY(h)));
    }
    for (const h of this.fighters) {
      // what each transformation wears and burns into the floor
      const ids = formsOf(h);
      for (const n of piecesOf(ids)) this.load.spritesheet(pieceKey(n), pieceUrl(n), { frameWidth: PIECES[n].w, frameHeight: PIECES[n].h });
      for (const id of ids) this.load.image(markKey(id), markUrl(id));
    }
    const later: [string, string][] = []; // P03: only the base-form set is needed before the HUD; transformed-form sets, the earned ultimate and Orvath's segments load in the arena (every renderer skips a texture that has not arrived)
    for (const h of this.fighters)
      for (let st = 0; st < stageCount(h); st++) {
        let folder = '';
        try {
          folder = animFolder(h, st, 'rush');
        } catch {
          continue;
        }
        if (P03_FX_FORMS.has(folder))
          for (const n of P03_FX) {
            const e: [string, string] = [p03FxKey(folder, n), p03FxUrl(folder, n)];
            if (st === 0) this.load.image(...e);
            else later.push(e);
          }
      }
    for (const h of this.fighters)
      if ((ULT_FX_HEROES as readonly string[]).includes(h))
        for (const n of ULT_FX) later.push([p03FxKey(ultFxFolder(h), n), p03FxUrl(ultFxFolder(h), n)]);
    if (this.fighters.includes('astra')) for (const n of ORVATH_SEG) later.push([p03FxKey('orvath', n), p03FxUrl('orvath', n)]);
    for (const h of this.fighters) for (const [f, n] of coreFxFiles(h)) later.push([p03FxKey(f, n), p03FxUrl(f, n)]);
    this.registry.set(P03_DEFERRED, later);
    for (const h of this.fighters) {
      // B65: a missing or malformed manifest of a registered hero stops the load with the hero, stage, direction and clip named (no silent substitute art)
      const prof = renderProfileOf(h);
      if (!prof) continue;
      for (let st = 0; st < stageCount(h); st++) {
        const set = {} as ProfileSet;
        for (const dir of KAI_DIRS) set[dir] = parseProfileManifest(this.cache.json.get(`rh-${h}-s${st}-manifest-${dir}`), dir, prof, st);
        this.registry.set(PROFILE_REGISTRY_KEY(h, st), set);
        for (const dir of KAI_DIRS)
          for (const clip of prof.clips) {
            const m = set[dir],
              a = m.animations[clip];
            if (!a) continue;
            this.load.spritesheet(profileTextureKey(h, st, dir, clip), profileSheetUrl(h, dir, a, st), {
              frameWidth: a.frame_width ?? m.frame_width,
              frameHeight: a.frame_height ?? m.frame_height,
              endFrame: a.frames - 1,
            });
          }
      }
    }
    {
      const fm = this.cache.json.get(FAM_MANIFEST_KEY) as Record<string, { fw: number; fh: number }> | undefined;
      if (fm)
        for (const h of this.fighters) {
          const id = FAM_HERO_ID[h];
          for (let f = 0; f < FAM_FORMS[h]; f++) {
            const b = companionBody(h, f),
              g = fm[b.manifest];
            if (g) this.load.spritesheet(famBodyKey(id, f), `/${b.url}`, { frameWidth: g.fw, frameHeight: g.fh, endFrame: 11 });
          }
          for (const st of this.stagesOf(h)) {
            const g = fm[bodyManifest(id, st)];
            if (st >= 2 && g)
              for (let f = 0; f < FAM_FORMS[h]; f++)
                this.load.spritesheet(bodyKey(id, st, f), bodyUrl(id, st, f), { frameWidth: g.fw, frameHeight: g.fh, endFrame: 15 });
          }
        }
    }
    for (const g of B21_GROUPS)
      for (const n of b21Names(this.cache.json.get(b21ManifestKey(g)))) this.load.image(b21Key(g, n), b21Url(g, n));
    const fx3 = this.cache.json.get(F3_FX_MANIFEST_KEY) as Record<string, unknown> | undefined;
    if (fx3 && typeof fx3 === 'object')
      for (const n of Object.keys((fx3 as { sprites?: Record<string, unknown> }).sprites ?? fx3))
        if (/^[a-z0-9_]+$/.test(n) && F3_FX_USED.has(n)) this.load.image(f3fxKey(n), f3fxUrl(n));
    if (this.plan.has('kaiForms'))
      for (const dir of KAI_DIRS)
        for (const clip of [...KAI_F1_CLIPS, ...KAI_KIT_CLIPS, ...FLY_CLIPS, ...KAI_AIR_CLIPS] as const) {
          const m = f2[dir],
            a = m.animations[clip as keyof typeof m.animations] as KaiClipInfo | undefined;
          if (!a) continue;
          this.load.spritesheet(kaiTextureKey(dir, clip, 'f2'), kaiSheetUrl(dir, a, 'f2'), {
            frameWidth: a.frame_width ?? m.frame_width,
            frameHeight: a.frame_height ?? m.frame_height,
            endFrame: a.frames - 1,
          });
        }
    for (const k of MOTION_KINDS) {
      const mm = this.cache.json.get(enemyMotionManifestKey(k)) as EnemyMotionManifest | undefined;
      if (mm?.frame_width)
        this.load.spritesheet(enemyMotionKey(k), enemyMotionUrl(k), {
          frameWidth: mm.frame_width,
          frameHeight: mm.frame_height,
          endFrame: mm.views.length * mm.frames_per_view - 1,
        });
    }
    for (const k of MOTION_KINDS) {
      const dm = this.cache.json.get(enemyDeathManifestKey(k)) as EnemyDeathManifest | undefined;
      if (dm?.frame_width)
        this.load.spritesheet(enemyDeathKey(k), enemyDeathUrl(k), {
          frameWidth: dm.frame_width,
          frameHeight: dm.frame_height,
          endFrame: dm.views.length * dm.frames_per_view - 1,
        });
    }
    for (const k of ENEMY_KINDS) {
      const m = this.cache.json.get(enemyManifestKey(k)) as EnemyManifest;
      this.load.spritesheet(enemySheetKey(k), enemySheetUrl(k), {
        frameWidth: m.frame_width,
        frameHeight: m.frame_height,
        endFrame: m.frames - 1,
      });
    }
    if (!ARENAS[this.arena].procedural) {
      // arena art (selected arena only): props/decor named by the arena data, rim, corner, ambience and hazard fx
      const man = parsePropManifest(this.cache.json.get(PROPS_KEY(this.arena)));
      for (const n of arenaPropNames(this.arena)) {
        const e = man[n];
        if (e) this.load.image(propKey(n), arenaAssetUrl(this.arena, e.file));
      }
      this.load.image(arenaFxKey('rim'), arenaAssetUrl(this.arena, 'rim.png'));
      this.load.image(arenaFxKey('corner'), arenaAssetUrl(this.arena, 'corner.png'));
      if (ARENAS[this.arena].rimMode === 'strips') {
        this.load.image(arenaFxKey('rim-bottom'), arenaAssetUrl(this.arena, 'rim-bottom.png'));
        this.load.image(arenaFxKey('rim-side'), arenaAssetUrl(this.arena, 'rim-side.png'));
      }
      for (const n of [...ARENA_FX, ...HAZARD_FX[this.arena]]) this.load.image(arenaFxKey(n), arenaAssetUrl(this.arena, `fx/${n}.png`));
    }
    for (const k of BOSS_KINDS) for (const v of BOSS_VIEWS) this.load.atlas(bossSheetKey(k, v), bossSheetUrl(k, v), bossAtlasUrl(k, v));
    if (this.plan.has('kaiForms'))
      for (const dir of KAI_DIRS)
        for (const clip of [...KAI_F1_CLIPS, ...KAI_KIT_CLIPS, ...FLY_CLIPS, ...KAI_AIR_CLIPS] as const) {
          const m = f1[dir],
            a = m.animations[clip as keyof typeof m.animations] as KaiClipInfo | undefined;
          if (!a) continue;
          this.load.spritesheet(kaiTextureKey(dir, clip, 'f1'), kaiSheetUrl(dir, a, 'f1'), {
            frameWidth: a.frame_width ?? m.frame_width,
            frameHeight: a.frame_height ?? m.frame_height,
            endFrame: a.frames - 1,
          });
        }
    if (this.fighters.some(h => h === 'kai' || !((isHeroArt(h) && HERO_SHEETS[h].base) || renderProfileOf(h))))
      for (const dir of KAI_DIRS)
        for (const clip of [...KAI_CLIPS, ...KAI_KIT_CLIPS] as const) {
          // P06 (D06): Kai's base body only for Kai or a placeholder body
          const m = manifests[dir],
            a = m.animations[clip as keyof typeof m.animations] as KaiClipInfo | undefined;
          if (!a) continue;
          this.load.spritesheet(kaiTextureKey(dir, clip), kaiSheetUrl(dir, a), {
            frameWidth: a.frame_width ?? m.frame_width,
            frameHeight: a.frame_height ?? m.frame_height,
            endFrame: a.frames - 1,
          });
        }
    this.load.off(Phaser.Loader.Events.PROGRESS);
    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => this.report(1, v));
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.scene.start('ArenaScene'));
    this.load.start();
  }
}
