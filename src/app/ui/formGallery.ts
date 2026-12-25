/** Transform picker presentation: per hero form the gallery art, the tonal environment and the move list. Move names are read from the
 *  same content tables the simulation and tooltips use (no second copy of the rules); costs restate the real gates of each hero's form policy. */
import { RULES } from '../../core/Rules';
import { CRUCIBLE, ECHO, METEOR, RISE, SCATTER } from '../../content/kaiKit';
import { SIG_NAME } from '../../content/kaiCombat';
import { REVERSAL, RIFT } from '../../content/stillfire';
import { REN_E, REN_Q, REN_R, REN_V } from '../../content/renCombat';
import { ASH_E, ASH_Q, ASH_R, ASH_V } from '../../content/renEclipse';
import { SORA_E, SORA_Q, SORA_R, SORA_V } from '../../content/soraCombat';
import { SERA_E, SERA_Q, SERA_R, SERA_V } from '../../content/soraSeraph';
import { VEX1_E, VEX1_Q, VEX1_R, VEX1_V, VEX2_E, VEX2_Q, VEX2_R, VEX2_V } from '../../content/vexCombat';
import { ASTRA } from '../../content/astraKit';

export interface GalleryMove {
  key: 'Q' | 'E' | 'R' | 'V' | 'P';
  name: string;
}
/** env: [deep, mid, edge] colours of the panel's environment; motif picks the CSS flow pattern */
export interface GalleryForm {
  name: string;
  line: string;
  cost: string;
  art: string | null;
  env: [string, string, string];
  motif: 'forge' | 'storm' | 'still' | 'blood' | 'ash' | 'azure' | 'star' | 'rift' | 'void' | 'astral' | 'sun';
  moves: GalleryMove[];
}

const M = (q: string, e: string, r: string, v?: string, p?: string): GalleryMove[] => [
  { key: 'Q', name: q },
  { key: 'E', name: e },
  { key: 'R', name: r },
  ...(v ? [{ key: 'V' as const, name: v }] : []),
  ...(p ? [{ key: 'P' as const, name: p }] : []),
];
const FULL = 'Full Drive';
const A = ASTRA.names;

const G: Record<string, GalleryForm> = {
  kai1: {
    name: 'Flarebound',
    line: 'Solar fire and rising pillars',
    cost: `${RULES.formCharge}% Drive`,
    art: 'kai-f1',
    env: ['#1d0a04', '#7a2c0c', '#ff9a4a'],
    motif: 'forge',
    moves: M(SCATTER.name, RISE.name, CRUCIBLE.name, SIG_NAME[1]),
  },
  kai2: {
    name: 'Cometheart',
    line: 'Gold lightning, comet strikes',
    cost: FULL,
    art: 'kai-f2',
    env: ['#0f0d08', '#4a3c12', '#ffe066'],
    motif: 'storm',
    moves: M(METEOR.name, 'Dragonfang Rush', 'Cometbreaker Cannon', SIG_NAME[2]),
  },
  kai3: {
    name: 'Stillfire Apex',
    line: 'Silent precision, silver hover',
    cost: FULL,
    art: 'kai-f3',
    env: ['#07081a', '#2a2850', '#dfe6ff'],
    motif: 'still',
    moves: M(ECHO.name, RIFT.name, REVERSAL.name, SIG_NAME[3], 'Perfect Evasion'),
  },
  ren1: {
    name: 'Crimson Ascendant',
    line: 'Crimson fury at close range',
    cost: FULL,
    art: 'ren-f1',
    env: ['#170405', '#6a0e12', '#ff5a44'],
    motif: 'blood',
    moves: M(REN_Q.name, REN_E.name, REN_R.name, REN_V.name),
  },
  ren2: {
    name: 'Ashen Eclipse',
    line: 'Ash Brands and eclipse ruptures',
    cost: FULL,
    art: 'ren-f2',
    env: ['#0e0a08', '#3d2a1e', '#ffb36b'],
    motif: 'ash',
    moves: M(ASH_Q.name, ASH_E.name, ASH_R.name, ASH_V.name),
  },
  sora1: {
    name: 'Azure Sovereign',
    line: 'Azure blades and crystal control',
    cost: FULL,
    art: 'sora-f1',
    env: ['#030b1c', '#0d3470', '#5cc4ff'],
    motif: 'azure',
    moves: M(SORA_Q.name, SORA_E.name, SORA_R.name, SORA_V.name),
  },
  sora2: {
    name: 'Eventide Seraph',
    line: 'Star Traces and a celestial phoenix',
    cost: FULL,
    art: 'sora-f2',
    env: ['#120a1c', '#4a2a5c', '#f4c2e0'],
    motif: 'star',
    moves: M(SERA_Q.name, SERA_E.name, SERA_R.name, SERA_V.name),
  },
  vex1: {
    name: 'Riftbound',
    line: 'Wider parry, faster cooldowns',
    cost: FULL,
    art: 'vex-f1',
    env: ['#0c0618', '#3b1a66', '#b77bff'],
    motif: 'rift',
    moves: M(VEX1_Q.name, VEX1_E.name, VEX1_R.name, VEX1_V.name),
  },
  vex2: {
    name: 'Voidheart Exile',
    line: 'Silver-black precision, marks spread',
    cost: FULL,
    art: 'vex-f2',
    env: ['#06070c', '#262a3a', '#d7dcff'],
    motif: 'void',
    moves: M(VEX2_Q.name, VEX2_E.name, VEX2_R.name, VEX2_V.name),
  },
  astra1: {
    name: A.form[1],
    line: 'Floating armour, doubled collapses',
    cost: FULL,
    art: 'astra-f1',
    env: ['#031414', '#11454a', '#7fe0d6'],
    motif: 'astral',
    moves: M(A.q[1], A.e[1], A.r[1], ASTRA.v.names[1]),
  },
  astra2: {
    name: A.form[2],
    line: 'A monumental halo, lifting gravity',
    cost: FULL,
    art: 'astra-f2',
    env: ['#150f03', '#5a3f0a', '#ffd25a'],
    motif: 'sun',
    moves: M(A.q[2], A.e[2], A.r[2], ASTRA.v.names[2]),
  },
};

/** the gallery entry of a hero's form; a registered hero without authored gallery art gets a neutral panel around its HUD portrait (never another hero's art) */
export function galleryForm(
  hero: string,
  form: number,
  fallback: { name: string; portrait: string; accent: string },
): GalleryForm & { portrait?: string } {
  const g = G[`${hero}${form}`];
  if (g) return g;
  return {
    name: fallback.name,
    line: '',
    cost: FULL,
    art: null,
    portrait: fallback.portrait,
    env: ['#080c12', '#1c2a36', fallback.accent],
    motif: 'still',
    moves: [],
  };
}
const warmed = new Set<string>();
/** warm the running hero's gallery art once per hero (a few small webp), so the picker opens with its art in place */
export function prefetchGallery(hero: string, base: string) {
  if (warmed.has(hero) || typeof Image === 'undefined') return;
  warmed.add(hero);
  for (const k in G)
    if (k.startsWith(hero) && /\d$/.test(k) && k.slice(0, -1) === hero && G[k].art) {
      const im = new Image();
      im.decoding = 'async';
      im.src = `${base}ui/gallery/${G[k].art}.webp`;
    }
}
