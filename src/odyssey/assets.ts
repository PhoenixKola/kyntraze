/** B55 Odyssey art manifest: one place that names every ImageGen asset under public/art/odyssey/ so the loader, the renderer, the UI and the tests agree. */
const ODY_BASE = 'art/odyssey';
export const ODY_PROP_INDEX: Record<string, number> = {
  'seam-arch': 0,
  'convergence-pylon': 1,
  'star-obelisk': 2,
  'fallen-plinth': 3,
  'shard-cluster': 4,
  'seam-brazier': 5,
  'crystal-shelf': 0,
  'star-ring': 1,
  'reading-desk': 2,
  'toppled-shelf': 3,
  'cold-lantern': 4,
  'book-pedestal': 5,
};
const ODY_LANDMARKS = ['relay_off', 'relay_on', 'escort', 'shrine', 'exit', 'fragment'] as const;
export type OdyLandmark = (typeof ODY_LANDMARKS)[number];
export const odyTex = {
  landmark: (n: OdyLandmark) => `ody-lm-${n}`,
  prop: (arena: string, i: number) => `ody-prop_${arena}_${i}`,
  portal: 'ody-portal',
  shafts: 'ody-shafts',
  clouds: 'ody-clouds',
  floor: (arena: string) => `b22-floor_${arena}`,
};
/** [texture key, url] pairs for everything the playable Odyssey worlds need beyond the entry arena. */
export function odysseyAssetList(): [string, string][] {
  const out: [string, string][] = [];
  for (const a of ['seam', 'archive']) {
    out.push([odyTex.floor(a), `${ODY_BASE}/floor_${a}.png`]);
    for (let i = 0; i < 6; i++) out.push([odyTex.prop(a, i), `${ODY_BASE}/props/${a}_${i}.png`]);
  }
  for (const n of ODY_LANDMARKS) out.push([odyTex.landmark(n), `${ODY_BASE}/lm/${n}.png`]);
  out.push(
    [odyTex.portal, `${ODY_BASE}/portal.webp`],
    [odyTex.shafts, `${ODY_BASE}/shafts.webp`],
    [odyTex.clouds, `${ODY_BASE}/clouds.webp`],
  );
  return out;
}
/** Menu / overlay art by id (URLs relative to the asset base). */
export const odyArt = {
  key: `${ODY_BASE}/key.webp`,
  map: `${ODY_BASE}/map.webp`,
  seams: `${ODY_BASE}/seams.webp`,
  sanctuary: `${ODY_BASE}/sanctuary.webp`,
  dest: (id: string) => `${ODY_BASE}/dest-${id === 'aetherfall' ? 'aether' : id}.webp`,
  icon: (n: string) => `${ODY_BASE}/ico/${n}.webp`,
};
