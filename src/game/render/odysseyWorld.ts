/** B55: loads the art an Odyssey stage needs at the moment the journey swaps worlds. The entry realm is loaded by the BootScene as usual; every later realm is loaded here, behind the (frozen) transfer screen, and the sim waits for the ready handshake. */
import Phaser from 'phaser';
import { ARENAS, type ArenaId } from '../../content/arenas';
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
  isFloorBaked,
  parsePropManifest,
  propKey,
} from './arenaWorld';
import { odysseyAssetList } from '../../odyssey/assets';

const run = (scene: Phaser.Scene) =>
  new Promise<void>(res => {
    const l = scene.load;
    if (!l.list.size) {
      res();
      return;
    }
    l.once(Phaser.Loader.Events.COMPLETE, () => res());
    if (!l.isLoading()) l.start();
  });
let sharedDone = false;
/** Landmarks, portal, atmosphere layers and the seam / archive floors and props (idempotent). */
export async function loadOdysseyShared(scene: Phaser.Scene): Promise<void> {
  if (sharedDone && odysseyAssetList().every(([k]) => scene.textures.exists(k))) return;
  for (const [k, u] of odysseyAssetList()) if (!scene.textures.exists(k)) scene.load.image(k, u);
  await run(scene);
  sharedDone = true;
}
/** The ImageGen tile set of a classic arena (gloam / ashen). Old textures under the shared keys are replaced, never mixed. */
export async function loadClassicSet(scene: Phaser.Scene, id: ArenaId, current: ArenaId | null): Promise<void> {
  if (ARENAS[id].procedural) return;
  if (current === id && scene.textures.exists(arenaFxKey('rim'))) return;
  const del = (k: string) => {
    if (scene.textures.exists(k)) scene.textures.remove(k);
  };
  if (!isFloorBaked(id)) {
    for (let i = 0; i < FLOOR_TILE_COUNT; i++) {
      del(floorTileKey(i));
      scene.load.image(floorTileKey(i), floorTileUrl(id, i));
    }
  }
  scene.cache.json.remove(PROPS_KEY(id));
  scene.load.json(PROPS_KEY(id), arenaAssetUrl(id, 'props.json'));
  await run(scene);
  const man = parsePropManifest(scene.cache.json.get(PROPS_KEY(id)));
  for (const n of arenaPropNames(id)) {
    const e = man[n];
    if (e) {
      del(propKey(n));
      scene.load.image(propKey(n), arenaAssetUrl(id, e.file));
    }
  }
  for (const k of ['rim', 'corner']) {
    del(arenaFxKey(k));
    scene.load.image(arenaFxKey(k), arenaAssetUrl(id, `${k}.png`));
  }
  if (ARENAS[id].rimMode === 'strips')
    for (const k of ['rim-bottom', 'rim-side']) {
      del(arenaFxKey(k));
      scene.load.image(arenaFxKey(k), arenaAssetUrl(id, `${k}.png`));
    }
  for (const n of [...ARENA_FX, ...HAZARD_FX[id]]) {
    del(arenaFxKey(n));
    scene.load.image(arenaFxKey(n), arenaAssetUrl(id, `fx/${n}.png`));
  }
  await run(scene);
}
