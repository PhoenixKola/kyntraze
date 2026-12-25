import Phaser from 'phaser';
import { makeGame } from './phaserGame';
import { BootScene } from './scenes/BootScene';
import { ArenaScene } from './scenes/ArenaScene';
import type { GameBridge } from '../bridge/GameBridge';
import type { ArenaId } from '../content/arenas';
import { isHeroId, type HeroId } from '../content/heroes';
import { lookOf } from '../bonds/runtime';
import type { BondStage } from '../bonds/model';
/** The runner this game shows: the saved choice, or (dev server with ?qa=1 only) the ?hero= override. */
function resolveHero(bridge: GameBridge): HeroId {
  try {
    const q = new URLSearchParams(globalThis.location?.search ?? ''),
      h = q.get('hero');
    if (import.meta.env.DEV && q.get('qa') === '1' && isHeroId(h)) return h;
  } catch {
    /* no location */
  }
  const net = bridge.getNet()?.room;
  if (net && net.players[net.you]) return net.players[net.you].hero;
  return bridge.getRunConfig().hero ?? 'kai';
}
/** Heroes fighting beside the runner: the local co-op partner, or the other players of an online room. */
function resolveMates(bridge: GameBridge): HeroId[] {
  const partner = bridge.getPartner(),
    room = bridge.getNet()?.room;
  return [...(partner ? [partner] : []), ...(room ? room.players.map(p => p.hero) : [])];
}
/** P02: the companion growth looks this run draws: each online seat's own choice from the room, otherwise the local profile's look for every local fighter. Only these stages' bodies are loaded. */
function resolveLooks(bridge: GameBridge, fighters: readonly HeroId[]): { hero: HeroId; look: BondStage }[] {
  const room = bridge.getNet()?.room;
  if (room) return room.players.map(p => ({ hero: p.hero, look: p.bond?.look ?? 1 }));
  return [...new Set(fighters)].map(h => ({ hero: h, look: lookOf(h) }));
}
/** Dev QA only (`?qa=1&texlog=1` on the dev server): records every texture key the game looks up, so a browser test can check the Rush asset plan against what a run really draws. Production builds never take this branch. */
function texlog() {
  if (!import.meta.env.DEV) return;
  let q: URLSearchParams;
  try {
    q = new URLSearchParams(globalThis.location?.search ?? '');
  } catch {
    return;
  }
  if (q.get('qa') !== '1' || q.get('texlog') !== '1') return;
  const w = window as unknown as { __KYNT_TEX__?: Set<string>; __KYNT_TEXMISS__?: Set<string> };
  if (w.__KYNT_TEX__) return;
  const used = (w.__KYNT_TEX__ = new Set<string>()),
    miss = (w.__KYNT_TEXMISS__ = new Set<string>()),
    P = Phaser.Textures.TextureManager.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
  for (const m of ['get', 'getFrame']) {
    const orig = P[m];
    P[m] = function (this: { exists(k: string): boolean }, ...a: unknown[]) {
      if (typeof a[0] === 'string') {
        used.add(a[0]);
        if (!this.exists(a[0])) miss.add(a[0]);
      }
      return orig.apply(this, a);
    };
  }
}
export function createGame(parent: HTMLElement, bridge: GameBridge, seed: number, arena: ArenaId = 'gloam') {
  texlog();
  return makeGame({
    type: Phaser.AUTO,
    parent,
    width: 960,
    height: 540,
    backgroundColor: '#101a29',
    pixelArt: true,
    roundPixels: true,
    // RESIZE: the canvas fills the window (no letterbox bars); ArenaScene zooms so at least 960x540 world px stay visible
    scale: { mode: Phaser.Scale.RESIZE, width: 960, height: 540 },
    scene: [
      new BootScene(arena, resolveHero(bridge), resolveMates(bridge), resolveLooks(bridge, [resolveHero(bridge), ...resolveMates(bridge)])),
      new ArenaScene(bridge, seed, arena),
    ],
  });
}
