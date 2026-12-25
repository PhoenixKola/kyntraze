/** P06 VFX production contract: every shipped effect image belongs to exactly one logical group, and each group states its families, how it is
 *  drawn and who draws it. Pure data (no Phaser, React, DOM or mode import) so tools, tests and any mode can read it; drawing, timing and disposal
 *  stay in the listed renderers, and per-hero choices stay in the registered character data (presentation.accents, render profiles).
 *  The vfxCatalog unit test checks it against the files on disk and the consumers' source. */
import { PAINTED_HEROES } from '../characters/painted';

/** what an effect does on screen */
export type VfxFamily =
  'anticipation' | 'aura' | 'projectile' | 'contact' | 'aftermath' | 'travel' | 'transformation' | 'fusion' | 'companion' | 'ui';
/** blend the renderer uses: `mixed` = chosen per spawn by the consumer (fxPool / ashFx / bossRenderer options) */
export type VfxBlend = 'add' | 'normal' | 'mixed';
/** where the image is anchored: centre of the event, its foot on the floor (rings, pillars, cracks), along its travel direction, or on a body socket */
export type VfxPivot = 'centre' | 'ground' | 'path' | 'body';
/** how a spawn ends: tweened out, looped while its state lasts, or held on a final frame */
export type VfxEnd = 'fade' | 'loop' | 'hold';
/** border rule for the art: `soft` = nothing visible may run into the image edge (painted glows); `crisp` = trimmed pixel art whose hard pixels may
 *  touch its box. In a soft group a file is still treated as crisp when it is pixel art by measurement (see CRISP_RULE). */
export type VfxEdges = 'soft' | 'crisp';

export interface VfxGroup {
  id: string;
  /** public paths (relative to the site root) whose images this group owns; a file belongs to the group with the longest matching prefix */
  roots: readonly string[];
  families: readonly VfxFamily[];
  blend: VfxBlend;
  pivot: VfxPivot;
  end: VfxEnd;
  /** variants the images come in (forms, colourways, heroes); empty = one look */
  variants: readonly string[];
  /** who the art belongs to (hero id, `shared`, `enemies`, a mode) */
  owner: string;
  /** source files that load or draw these images; each must mention the group (its folder or URL builder) */
  consumers: readonly string[];
  edges: VfxEdges;
  /** file-name prefixes that are seamless segments meant to abut (beams), exempt from the border rule */
  tiles?: readonly string[];
  /** file-name prefixes that are overlapping parts of a layered spectral figure, cut where another layer covers them */
  layered?: readonly string[];
  /** file-name prefixes of geometric telegraphs (cones, rings) whose shape is meant to fill its box */
  shapes?: readonly string[];
}

/** measured pixel-art test shared by the checker and the fade tool: under 12% of the drawn pixels are partially transparent, or the image is under 60 px on a side */
export const CRISP_RULE = { partialShare: 0.12, minSide: 60 } as const;
/** a border "cut": at least `run` consecutive edge pixels whose drawn contribution (max channel x alpha) exceeds `level` */
export const CUT_RULE = { run: 6, level: 60 } as const;

const FORMS = ['base', 'form I', 'form II', 'form III'];
const HEROES = PAINTED_HEROES;

export const VFX_GROUPS: readonly VfxGroup[] = [
  {
    id: 'kai-abilities',
    roots: ['art/fx/kai-abilities/'],
    families: ['projectile', 'contact', 'aftermath'],
    blend: 'add',
    pivot: 'centre',
    end: 'fade',
    variants: [],
    owner: 'kai',
    consumers: ['src/game/render/abilityFx.ts'],
    edges: 'soft',
    tiles: ['beam_seg'],
  },
  {
    id: 'kai-abilities-vfx',
    roots: ['art/fx/kai-abilities/vfx/'],
    families: ['contact', 'aftermath', 'projectile'],
    blend: 'mixed',
    pivot: 'centre',
    end: 'fade',
    variants: ['cyan (_b)', 'solar (_s)'],
    owner: 'shared',
    consumers: ['src/game/render/fxPool.ts', 'src/game/render/vfxNames.ts'],
    edges: 'soft',
  },
  {
    id: 'kai-form',
    roots: ['art/fx/kai-form/'],
    families: ['transformation'],
    blend: 'add',
    pivot: 'body',
    end: 'fade',
    variants: [],
    owner: 'kai',
    consumers: ['src/game/render/formFx.ts'],
    edges: 'soft',
  },
  {
    id: 'kai-comet',
    roots: ['art/fx/kai-form2/'],
    families: ['aura', 'projectile', 'contact', 'transformation'],
    blend: 'add',
    pivot: 'centre',
    end: 'fade',
    variants: [],
    owner: 'kai',
    consumers: ['src/game/render/cometFx.ts'],
    edges: 'crisp',
    tiles: ['beam'],
  },
  {
    id: 'kai-stillfire',
    roots: ['art/fx/kai-form3/'],
    families: ['aura', 'travel', 'contact', 'aftermath'],
    blend: 'add',
    pivot: 'centre',
    end: 'fade',
    variants: [],
    owner: 'kai',
    consumers: ['src/game/render/stillfireFx.ts'],
    edges: 'soft',
    tiles: ['rift_beam_seg'],
  },
  {
    id: 'kai-overdrive',
    roots: ['art/fx/kai-o/'],
    families: ['aura', 'contact', 'transformation'],
    blend: 'add',
    pivot: 'body',
    end: 'fade',
    variants: ['comet', 'flare', 'still'],
    owner: 'kai',
    consumers: ['src/game/render/kaiCombatFx.ts'],
    edges: 'soft',
  },
  {
    id: 'kai-incarnation',
    roots: ['art/fx/kai-inc/'],
    families: ['fusion', 'transformation', 'contact'],
    blend: 'mixed',
    pivot: 'body',
    end: 'fade',
    variants: ['form III'],
    owner: 'kai',
    consumers: ['src/game/render/kai/apexIncarnation.ts'],
    edges: 'soft',
    tiles: ['stream'],
  },
  {
    id: 'kai-transcendence',
    roots: ['art/fx/kai-trans/'],
    families: ['fusion', 'contact'],
    blend: 'mixed',
    pivot: 'path',
    end: 'fade',
    variants: ['form III'],
    owner: 'kai',
    consumers: ['src/game/render/kai/transcendKai.ts'],
    edges: 'soft',
    tiles: ['stream', 'seam'],
  },
  {
    id: 'kai-presence',
    roots: ['art/fx/kai-p/'],
    families: ['aura', 'contact'],
    blend: 'add',
    pivot: 'ground',
    end: 'fade',
    variants: FORMS,
    owner: 'kai',
    consumers: ['src/game/render/kaiPresence.ts'],
    edges: 'soft',
  },
  {
    id: 'kai-strikes',
    roots: ['art/fx/b14/'],
    families: ['contact', 'projectile'],
    blend: 'add',
    pivot: 'path',
    end: 'fade',
    variants: [],
    owner: 'kai',
    consumers: ['src/game/render/b14fx.ts'],
    edges: 'crisp',
  },
  {
    id: 'state-aura',
    roots: ['art/fx/b21/aura/'],
    families: ['aura'],
    blend: 'add',
    pivot: 'body',
    end: 'loop',
    variants: ['ren', 'sora', 'flare', 'comet', 'still'],
    owner: 'shared',
    consumers: ['src/game/render/auraView.ts', 'src/game/render/b21Assets.ts'],
    edges: 'soft',
  },
  {
    id: 'enemy-damage',
    roots: ['art/fx/b21/dmg/'],
    families: ['aftermath'],
    blend: 'mixed',
    pivot: 'body',
    end: 'fade',
    variants: [],
    owner: 'enemies',
    consumers: ['src/game/render/b21Assets.ts', 'src/game/render/bossRenderer.ts'],
    edges: 'soft',
  },
  {
    id: 'ability-evolution',
    roots: ['art/fx/b21/evo/'],
    families: ['projectile', 'contact'],
    blend: 'add',
    pivot: 'centre',
    end: 'fade',
    variants: [],
    owner: 'shared',
    consumers: ['src/game/render/b21Assets.ts', 'src/game/render/evoFx.ts'],
    edges: 'soft',
  },
  {
    id: 'core-accents',
    roots: ['art/fx/p03/core-'],
    families: ['anticipation', 'contact', 'aftermath', 'aura'],
    blend: 'add',
    pivot: 'centre',
    end: 'fade',
    variants: HEROES,
    owner: 'shared',
    consumers: [
      'src/presentation/accents.ts',
      'src/game/render/coreFx.ts',
      'src/characters/assets.ts',
      'src/tactics/presentation/choreo.ts',
    ],
    edges: 'soft',
  },
  {
    id: 'flight-mastery',
    roots: HEROES.flatMap(h => [`art/fx/p03/${h}/`, `art/fx/p03/${h}-f1/`, `art/fx/p03/${h}-f2/`, `art/fx/p03/${h}-f3/`]),
    families: ['travel', 'anticipation', 'aftermath'],
    blend: 'add',
    pivot: 'ground',
    end: 'fade',
    variants: FORMS,
    owner: 'shared',
    consumers: ['src/game/render/flightFx.ts', 'src/game/render/masteryFx.ts'],
    edges: 'soft',
  },
  {
    id: 'ultimates',
    roots: ['art/fx/p03/ult-'],
    families: ['anticipation', 'projectile', 'contact', 'aftermath'],
    blend: 'add',
    pivot: 'ground',
    end: 'fade',
    variants: HEROES,
    owner: 'shared',
    consumers: ['src/game/render/ultFx.ts'],
    edges: 'soft',
  },
  {
    id: 'rival-accents',
    roots: ['art/fx/p03/rival-'],
    families: ['aura', 'contact'],
    blend: 'add',
    pivot: 'ground',
    end: 'fade',
    variants: ['draeven', 'ilyra', 'vaelor'],
    owner: 'rivals',
    consumers: ['src/game/render/rivalRenderer.ts'],
    edges: 'soft',
  },
  {
    id: 'orvath-spirit',
    roots: ['art/fx/p03/orvath/'],
    families: ['companion', 'aura'],
    blend: 'normal',
    pivot: 'body',
    end: 'loop',
    variants: [],
    owner: 'astra',
    consumers: ['src/game/render/orvathSpirit.ts'],
    edges: 'soft',
    layered: [''],
  },
  {
    id: 'hero-fx',
    roots: ['art/fx/ren/', 'art/fx/sora/', 'art/fx/vex/'],
    families: ['aura', 'projectile', 'contact', 'aftermath', 'transformation'],
    blend: 'add',
    pivot: 'centre',
    end: 'fade',
    variants: ['ren', 'sora', 'vex'],
    owner: 'shared',
    consumers: ['src/game/render/heroFxView.ts', 'src/game/scenes/BootScene.ts'],
    edges: 'soft',
    tiles: ['sl_beam'],
  },
  {
    id: 'ren-eclipse',
    roots: ['art/fx/ren-eclipse/'],
    families: ['aura', 'transformation'],
    blend: 'mixed',
    pivot: 'body',
    end: 'fade',
    variants: [],
    owner: 'ren',
    consumers: ['src/game/render/ashFx.ts'],
    edges: 'soft',
    layered: ['head'],
  },
  {
    id: 'ren-fox',
    roots: ['art/fx/ren-fox/'],
    families: ['transformation', 'aura', 'contact'],
    blend: 'add',
    pivot: 'body',
    end: 'fade',
    variants: [],
    owner: 'ren',
    consumers: ['src/game/render/renFox.ts'],
    edges: 'soft',
  },
  {
    id: 'sora-phoenix',
    roots: ['art/fx/sora-phoenix/'],
    families: ['transformation', 'aura', 'contact'],
    blend: 'add',
    pivot: 'body',
    end: 'fade',
    variants: [],
    owner: 'sora',
    consumers: ['src/game/render/soraPhoenix.ts'],
    edges: 'soft',
  },
  {
    id: 'vex-guardian',
    roots: ['art/fx/vex-guardian/'],
    families: ['transformation', 'aura', 'contact'],
    blend: 'add',
    pivot: 'body',
    end: 'fade',
    variants: ['riftbound', 'voidheart'],
    owner: 'vex',
    consumers: ['src/game/render/vexFx.ts'],
    edges: 'soft',
  },
  {
    id: 'ren-abilities',
    roots: ['art/fx/te-ren/'],
    families: ['anticipation', 'projectile', 'contact', 'aftermath', 'travel'],
    blend: 'mixed',
    pivot: 'centre',
    end: 'fade',
    variants: ['base', 'form I', 'form II'],
    owner: 'ren',
    consumers: ['src/game/render/te/teAssets.ts'],
    edges: 'soft',
  },
  {
    id: 'sora-abilities',
    roots: ['art/fx/te-sora/'],
    families: ['anticipation', 'projectile', 'contact', 'aftermath', 'travel'],
    blend: 'mixed',
    pivot: 'centre',
    end: 'fade',
    variants: ['base', 'form I', 'form II'],
    owner: 'sora',
    consumers: ['src/game/render/te/teAssets.ts', 'src/game/render/te/soraVfx.ts'],
    edges: 'soft',
  },
  {
    id: 'vex-abilities',
    roots: ['art/fx/te-vex/'],
    families: ['anticipation', 'projectile', 'contact', 'aftermath', 'travel'],
    blend: 'mixed',
    pivot: 'centre',
    end: 'fade',
    variants: ['base', 'form I', 'form II'],
    owner: 'vex',
    consumers: ['src/game/render/te/teAssets.ts', 'src/game/render/te/vexVfx.ts'],
    edges: 'soft',
  },
  {
    id: 'astra-abilities',
    roots: ['art/fx/te-astra/'],
    families: ['anticipation', 'projectile', 'contact', 'aftermath', 'travel'],
    blend: 'mixed',
    pivot: 'centre',
    end: 'fade',
    variants: ['base', 'form I', 'form II'],
    owner: 'astra',
    consumers: ['src/game/render/te/teAssets.ts', 'src/game/render/te/astraVfx.ts'],
    edges: 'soft',
  },
  {
    id: 'astra-gravity',
    roots: ['art/fx/astra/'],
    families: ['aura', 'projectile', 'contact', 'aftermath', 'transformation'],
    blend: 'add',
    pivot: 'centre',
    end: 'fade',
    variants: [],
    owner: 'astra',
    consumers: ['src/sim/astraRegister.ts', 'src/game/render/astraFx.ts', 'src/tactics/presentation/choreo.ts'],
    edges: 'soft',
    layered: ['odhead_', 'odfront_', 'odback_', 'od_back_'],
  },
  {
    id: 'xp-gems',
    roots: ['art/fx/xp/'],
    families: ['ui'],
    blend: 'normal',
    pivot: 'centre',
    end: 'fade',
    variants: [],
    owner: 'shared',
    consumers: ['src/game/scenes/BootScene.ts'],
    edges: 'crisp',
  },
  {
    id: 'companion-fusion',
    roots: ['art/fam/fuse_'],
    families: ['fusion', 'companion'],
    blend: 'add',
    pivot: 'body',
    end: 'fade',
    variants: ['dragon', 'fox', 'phoenix', 'guardian', 'orvath'],
    owner: 'shared',
    consumers: ['src/tactics/presentation/familiarView.ts', 'src/convergence/presentation/ConvScene.ts'],
    edges: 'soft',
  },
  {
    id: 'enemy-fx',
    roots: ['art/enemies/fx/'],
    families: ['anticipation', 'contact'],
    blend: 'mixed',
    pivot: 'centre',
    end: 'fade',
    variants: [],
    owner: 'enemies',
    consumers: ['src/game/render/enemyRenderer.ts', 'src/tactics/presentation/BattleScene.ts'],
    edges: 'soft',
  },
  {
    id: 'boss-fx',
    roots: ['art/bosses/fx/'],
    families: ['anticipation', 'contact', 'aftermath', 'ui'],
    blend: 'mixed',
    pivot: 'centre',
    end: 'fade',
    variants: ['warden', 'seraph'],
    owner: 'enemies',
    consumers: ['src/game/render/bossAssets.ts', 'src/app/ui/BossBar.tsx'],
    edges: 'soft',
    shapes: ['aura-ring', 'blink-sigil', 'cone-'],
  },
];

/** the group owning a public path (longest matching root), or null when the path is outside the catalogue */
export function vfxGroupOf(path: string): VfxGroup | null {
  let best: VfxGroup | null = null,
    len = -1;
  for (const g of VFX_GROUPS)
    for (const r of g.roots)
      if (path.startsWith(r) && r.length > len) {
        best = g;
        len = r.length;
      }
  return best;
}

/** is `name` (file name without folder) exempt from the border rule in its group (tile segment or layered part)? */
export function vfxEdgeExempt(g: VfxGroup, name: string): boolean {
  return g.edges === 'crisp' || [g.tiles, g.layered, g.shapes].some(l => !!l?.some(t => name.startsWith(t)));
}
