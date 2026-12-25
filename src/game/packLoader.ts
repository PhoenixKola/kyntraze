import Phaser from 'phaser';
import { ASSET_BASE } from '../app/assetBase';
import { packPath, parsePackIndex, type PackSlice } from '../assets/packIndex';

type Slice = { key: string; url: string; s: PackSlice; sheet?: Phaser.Types.Textures.SpriteSheetConfig };
type Loose = {
  image: (key: string, url: string) => void;
  sheet: (key: string, url: string, cfg: Phaser.Types.Textures.SpriteSheetConfig) => void;
};

/** One pack page: fetched once, decoded once, every requested rectangle cut onto its own canvas and registered
 *  under the loose file's texture key (same size, same frames), so readers cannot tell it apart from the loose file.
 *  If the page cannot be fetched or decoded, the loose files are queued instead; a rectangle that does not fit the decoded
 *  page or cannot be registered loads its own loose file. Nothing is registered or reported once the loader has shut down. */
class PackPageFile extends Phaser.Loader.File {
  readonly slices: Slice[] = [];
  private readonly queuedLoose = new Set<string>();
  constructor(
    loader: Phaser.Loader.LoaderPlugin,
    page: string,
    private readonly loose: Loose,
  ) {
    super(loader, { type: 'p06pack', key: page, url: `${ASSET_BASE}${page}`, responseType: 'blob', cache: false });
  }
  /** the scene that asked for this page has gone (shutdown or destroy): its late decode must not touch anything */
  private stale() {
    const st = this.loader?.state;
    return !this.loader || st === Phaser.Loader.LOADER_SHUTDOWN || st === Phaser.Loader.LOADER_DESTROYED;
  }
  private looseOne(sl: Slice) {
    if (this.queuedLoose.has(sl.key) || this.stale() || this.loader.textureManager.exists(sl.key)) return;
    this.queuedLoose.add(sl.key);
    if (sl.sheet) this.loose.sheet(sl.key, sl.url, sl.sheet);
    else this.loose.image(sl.key, sl.url);
  }
  private fallback() {
    for (const sl of this.slices) this.looseOne(sl);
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
    const blob = this.xhrLoader?.response as Blob | undefined;
    if (!blob) {
      this.fallback();
      this.onProcessComplete();
      return;
    }
    createImageBitmap(blob)
      .then(page => {
        try {
          if (this.stale()) return;
          const tm = this.loader.textureManager;
          // Canvas, not ImageBitmap: Phaser uploads with UNPACK_FLIP_Y, which WebGL ignores for ImageBitmap sources.
          for (const sl of this.slices) {
            const r = sl.s;
            if (tm.exists(sl.key)) continue;
            if (r.x + r.w > page.width || r.y + r.h > page.height) {
              this.looseOne(sl);
              continue;
            }
            try {
              const c = document.createElement('canvas');
              c.width = r.w;
              c.height = r.h;
              c.getContext('2d')!.drawImage(page, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
              const tex = sl.sheet
                ? tm.addSpriteSheet(sl.key, c as unknown as HTMLImageElement, sl.sheet)
                : tm.addImage(sl.key, c as unknown as HTMLImageElement);
              if (!tex) this.looseOne(sl);
            } catch {
              this.looseOne(sl);
            }
          }
        } finally {
          page.close();
        }
      })
      .then(
        () => {
          if (!this.stale()) this.onProcessComplete();
        },
        err => {
          if (this.stale()) return;
          console.error(`[packs] ${this.key}: ${String(err)}`);
          this.fallback();
          this.onProcessComplete();
        },
      );
  }
  addToCache() {}
}

const WRAPPED = Symbol('p06-packs');

/** Routes this scene's `load.image` / `load.spritesheet` calls for packed files to their pack page. Files outside the
 *  index, keys already present and calls with non-string arguments go through the normal loader unchanged. A page whose
 *  load run has already finished is not reopened: later requests for it load the loose file. */
export function attachPacks(scene: Phaser.Scene, rawIndex: unknown): { packed: () => number } {
  const lookup = parsePackIndex(rawIndex),
    load = scene.load as Phaser.Loader.LoaderPlugin & { [WRAPPED]?: { packed: () => number } };
  if (load[WRAPPED]) return load[WRAPPED]; // one wrapper per loader, however often the scene is created
  const image = load.image.bind(load),
    sheet = load.spritesheet.bind(load);
  const loose: Loose = {
    image: (k, u) => {
      image(k, u);
    },
    sheet: (k, u, c) => {
      sheet(k, u, c);
    },
  };
  const open = new Map<string, PackPageFile>();
  let packed = 0;
  const route = (key: unknown, url: unknown, cfg?: Phaser.Types.Textures.SpriteSheetConfig): boolean => {
    if (typeof key !== 'string' || typeof url !== 'string' || scene.textures.exists(key)) return false;
    const s = lookup(packPath(url, ASSET_BASE));
    if (!s) return false;
    let f = open.get(s.page);
    if (f && f.state !== Phaser.Loader.FILE_PENDING) return false;
    if (!f) {
      f = new PackPageFile(load, s.page, loose);
      open.set(s.page, f);
      load.addFile(f);
    }
    if (f.slices.some(sl => sl.key === key)) return true;
    f.slices.push({ key, url, s, sheet: cfg });
    packed++;
    return true;
  };
  const own = load as unknown as { image: unknown; spritesheet: unknown };
  own.image = (key: unknown, url?: unknown, xhr?: unknown) =>
    route(key, url) ? load : image(key as string, url as string, xhr as Phaser.Types.Loader.XHRSettingsObject);
  own.spritesheet = (key: unknown, url?: unknown, cfg?: Phaser.Types.Textures.SpriteSheetConfig, xhr?: unknown) =>
    cfg && route(key, url, cfg) ? load : sheet(key as string, url as string, cfg, xhr as Phaser.Types.Loader.XHRSettingsObject);
  const api = { packed: () => packed };
  load[WRAPPED] = api;
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    delete (own as { image?: unknown }).image;
    delete (own as { spritesheet?: unknown }).spritesheet;
    delete load[WRAPPED];
    open.clear();
  }); // the prototype methods again
  return api;
}
