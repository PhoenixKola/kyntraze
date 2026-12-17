import Phaser from 'phaser';
import { ASSET_BASE } from '../app/assetBase';
import { packPath, parsePackIndex, type PackSlice } from '../assets/packIndex';

type Slice = { key: string; url: string; s: PackSlice; sheet?: Phaser.Types.Textures.SpriteSheetConfig };
type Loose = { image: (key: string, url: string) => void; sheet: (key: string, url: string, cfg: Phaser.Types.Textures.SpriteSheetConfig) => void };

/** One pack page: fetched once, decoded once, every requested rectangle cut onto its own canvas and registered
 *  under the loose file's texture key (same size, same frames), so readers cannot tell it apart from the loose file.
 *  If the page cannot be fetched or decoded, the loose files are queued instead. */
class PackPageFile extends Phaser.Loader.File {
  readonly slices: Slice[] = [];
  private fellBack = false;
  constructor(loader: Phaser.Loader.LoaderPlugin, page: string, private readonly loose: Loose) {
    super(loader, { type: 'p06pack', key: page, url: `${ASSET_BASE}${page}`, responseType: 'blob', cache: false });
  }
  private fallback() {
    if (this.fellBack) return; this.fellBack = true;
    for (const sl of this.slices) if (!this.loader.textureManager.exists(sl.key)) { if (sl.sheet) this.loose.sheet(sl.key, sl.url, sl.sheet); else this.loose.image(sl.key, sl.url); }
  }
  onLoad(xhr: XMLHttpRequest, event: ProgressEvent) {
    if (xhr.status >= 400) this.fallback();
    super.onLoad(xhr, event);
  }
  onError(xhr: XMLHttpRequest, event: ProgressEvent) {
    if (this.retryAttempts <= 0) this.fallback();
    super.onError(xhr, event);
  }
  onProcess() {
    this.state = Phaser.Loader.FILE_PROCESSING;
    const tm = this.loader.textureManager, blob = this.xhrLoader?.response as Blob | undefined;
    if (!blob) { this.fallback(); this.onProcessComplete(); return; }
    createImageBitmap(blob).then(page => {
      try {
        // Canvas, not ImageBitmap: WebGL ignores UNPACK_FLIP_Y for ImageBitmap on some GPUs/drivers, which Phaser relies on.
        for (const sl of this.slices) {
          if (tm.exists(sl.key)) continue;
          const c = document.createElement('canvas');
          c.width = sl.s.w; c.height = sl.s.h;
          c.getContext('2d')!.drawImage(page, sl.s.x, sl.s.y, sl.s.w, sl.s.h, 0, 0, sl.s.w, sl.s.h);
          if (sl.sheet) tm.addSpriteSheet(sl.key, c as unknown as HTMLImageElement, sl.sheet); else tm.addImage(sl.key, c as unknown as HTMLImageElement);
        }
      } finally { page.close(); }
    }).then(() => this.onProcessComplete(), err => { console.error(`[packs] ${this.key}: ${String(err)}`); this.fallback(); this.onProcessComplete(); });
  }
  addToCache() {}
}

/** Routes this scene's `load.image` / `load.spritesheet` calls for packed files to their pack page. Files outside the
 *  index, keys already present and calls with non-string arguments go through the normal loader unchanged. A page whose
 *  load run has already finished is not reopened: later requests for it load the loose file. */
export function usePacks(scene: Phaser.Scene, rawIndex: unknown): { packed: () => number } {
  const lookup = parsePackIndex(rawIndex), load = scene.load;
  const image = load.image.bind(load), sheet = load.spritesheet.bind(load);
  const loose: Loose = { image: (k, u) => { image(k, u); }, sheet: (k, u, c) => { sheet(k, u, c); } };
  const open = new Map<string, PackPageFile>();
  let packed = 0;
  const route = (key: unknown, url: unknown, cfg?: Phaser.Types.Textures.SpriteSheetConfig): boolean => {
    if (typeof key !== 'string' || typeof url !== 'string' || scene.textures.exists(key)) return false;
    const s = lookup(packPath(url, ASSET_BASE)); if (!s) return false;
    let f = open.get(s.page);
    if (f && f.state !== Phaser.Loader.FILE_PENDING) return false;
    if (!f) { f = new PackPageFile(load, s.page, loose); open.set(s.page, f); load.addFile(f); }
    if (f.slices.some(sl => sl.key === key)) return true;
    f.slices.push({ key, url, s, sheet: cfg }); packed++;
    return true;
  };
  (load as { image: unknown }).image = (key: unknown, url?: unknown, xhr?: unknown) => route(key, url) ? load : image(key as string, url as string, xhr as Phaser.Types.Loader.XHRSettingsObject);
  (load as { spritesheet: unknown }).spritesheet = (key: unknown, url?: unknown, cfg?: Phaser.Types.Textures.SpriteSheetConfig, xhr?: unknown) => cfg && route(key, url, cfg) ? load : sheet(key as string, url as string, cfg, xhr as Phaser.Types.Loader.XHRSettingsObject);
  return { packed: () => packed };
}
