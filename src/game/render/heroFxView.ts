/** B19, trimmed after Target Pass E: every Ren, Sora and Vex move is drawn by its own presenter (te/). This view keeps what is not a move: the Form I ground sigil,
 *  the transformation reveal (gathering motes, eruption column, camera punch-in) and the ascension break burst. Pure projection of sim state; it never decides anything. */
import { easeOut } from '../../core/Math';
import type { HeroArt } from '../../assets/heroAnimation';
import { grayKey } from './vexTint';
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import { ASCEND } from '../../content/heroKits';
import { ImpactDirector } from './impactDirector';
import { AuraTracker, type AuraSample } from './auraState';
import { AuraView } from './auraView';
import { evolution, tierGain } from './buildEvolution';

/** ImageGen VFX sprites (public/art/fx/<hero>/) still in use: the dash and hit art EffectsRenderer draws, and this view's reveal, aura and ascension burst. */
export const HERO_FX_NAMES: Record<HeroArt, readonly string[]> = {
  ren: [
    'rs_dashslash',
    'rs_dashlines',
    'rs_afterimage',
    'rs_impact',
    'rs_ring',
    'dust_puff',
    'ra_pillar',
    'ra_ground',
    'ra_back1',
    'ra_back2',
    'ra_veil',
    'ra_embersring',
  ],
  sora: [
    'sm_dashslash',
    'sm_dashlines',
    'sm_afterimage',
    'sm_hit',
    'sm_ring',
    'vfx_08',
    'vfx_16',
    'sm_ground',
    'sm_back1',
    'sm_back2',
    'sm_arcs',
    'sm_motes',
  ],
  get vex() {
    return this.ren;
  },
};
export const heroFxKey = (hero: string, n: string) => `hfx-${hero}-${n}`;
export const heroFxUrl = (hero: string, n: string) => `/art/fx/${hero}/${n}.png`;
const PAL = {
  ren: { core: 0xfff0d8, hot: 0xff7a3d, mid: 0xff2e2a, deep: 0x8a0f1c, dark: 0x2a0508, ember: 0xffb36b },
  sora: { core: 0xffffff, hot: 0xcfeeff, mid: 0x4db8ff, deep: 0x1c5fd6, dark: 0x081840, ember: 0x9fe8ff },
  sera: { core: 0xfff6e8, hot: 0xf8d6e6, mid: 0xb089c8, deep: 0x4a2f78, dark: 0x1c1030, ember: 0xffd2a8 },
  ash: { core: 0xf4ead8, hot: 0xff9a3c, mid: 0x7a665a, deep: 0x1a1210, dark: 0x0c0808, ember: 0xffb36b },
};
interface Flash {
  x: number;
  y: number;
  t: number;
  dur: number;
  r: number;
  kind: 'burst' | 'dust' | 'pillar';
  big: boolean;
}
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export class HeroFxView {
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly groundGlow: Phaser.GameObjects.Graphics;
  private flashes: Flash[] = [];
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private used = 0;
  /** Pooled additive image: the sprite layer of the aura and the big moments (hidden again every frame unless re-placed). */
  private put(
    name: string,
    x: number,
    y: number,
    scale: number,
    alpha: number,
    o: { rot?: number; sy?: number; ox?: number; oy?: number; depth?: number; flip?: boolean } = {},
  ): boolean {
    let key = heroFxKey(this.art, name);
    if (!this.scene.textures.exists(key)) return false;
    if (alpha <= 0.01) return true;
    if (this.gray) key = grayKey(this.scene, key);
    let im = this.imgs[this.used];
    if (!im) {
      if (this.imgs.length >= 110) return true;
      im = this.scene.add.image(0, 0, key).setBlendMode(Phaser.BlendModes.ADD);
      this.imgs.push(im);
    }
    this.used++;
    im.setTexture(key)
      .setVisible(true)
      .setPosition(Math.round(x), Math.round(y))
      .setScale(scale * (o.flip ? -1 : 1), scale * (o.sy ?? 1))
      .setAlpha(Math.min(1, alpha))
      .setRotation(o.rot ?? 0)
      .setOrigin(o.ox ?? 0.5, o.oy ?? 0.5)
      .setDepth(o.depth ?? 11.3);
    return true;
  }
  private gray = false;
  private lastEvent = 0;
  private readonly auraTrack = new AuraTracker();
  private readonly director = new ImpactDirector();
  private readonly auraView: AuraView;
  private zoom = 1;
  private shake = 0;
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly hero: 'ren' | 'sora',
    private readonly art: HeroArt = hero,
  ) {
    this.ground = scene.add.graphics().setDepth(3.6);
    this.groundGlow = scene.add.graphics().setDepth(3.61).setBlendMode(Phaser.BlendModes.ADD);
    this.g = scene.add.graphics().setDepth(11);
    this.glow = scene.add.graphics().setDepth(11.2).setBlendMode(Phaser.BlendModes.ADD);
    this.auraView = new AuraView(scene, hero);
  }
  /** Camera punch-in of the reveal (the scene multiplies it into its fit zoom). */
  cameraZoom() {
    return this.zoom;
  }
  destroy() {
    this.auraView.destroy();
    for (const i of this.imgs) i.destroy();
    this.ground.destroy();
    this.groundGlow.destroy();
    this.g.destroy();
    this.glow.destroy();
  }

  update(s: GameState, dt: number, reduced: boolean, crowded: boolean, wx: number, wy: number) {
    const p = s.player;
    this.gray = s.hero === 'vex' && p.form === 2;
    this.ground.clear();
    this.groundGlow.clear();
    this.g.clear();
    this.glow.clear();
    this.used = 0;
    this.director.tick(s.phase === 'running' ? dt : 0);
    for (const e of s.abilityEvents)
      if (e.id > this.lastEvent) {
        this.lastEvent = e.id;
        if (e.kind === 'ascend_break') this.ascend(e.x, e.y, reduced);
      }
    this.flashes = this.flashes.filter(f => (f.t += dt) < f.dur);
    const foot = { x: wx, y: wy },
      aura = p.form === 1 && !s.cinema,
      calmFx = reduced || crowded;

    // ---- transient flashes (strikes, impacts, dust)
    for (const f of this.flashes) this.flash(f);

    // ---- persistent aura and motion trails
    const smp = this.auraTrack.update(s, s.phase === 'running' ? dt : 0, Math.hypot(p.vx, p.vy) / Math.max(1, p.speed));
    const live = aura && s.phase === 'running' && p.hp > 0;
    this.auraView.violet = s.hero === 'vex';
    if (live && this.auraView.available) this.auraView.update(smp, dt, foot, p.vx, p.vy, reduced ? 0.55 : crowded ? 0.75 : 1, calmFx);
    else this.auraView.hide();
    if (live && !this.auraView.available)
      this.auraDraw(s, foot, calmFx, smp); // B21.3: persistent, activity-responsive aura (the B20 stroke stays as the silhouette rim)
    else if (s.cinema) this.auraDraw(s, foot, calmFx, { ...smp, k: 0.6 });

    // ---- reveal: expanding pulses, screen vignette is HTML-free; camera punch-in via cameraZoom
    const cin = s.cinema;
    this.zoom = 1;
    if (cin) this.reveal(cin, foot, calmFx, reduced);
    for (let i = this.used; i < this.imgs.length; i++) this.imgs[i].setVisible(false);
  }

  /** The ascension break: the reveal pillar, a burst and dust, with the finisher hit-stop and a short kick. */
  private ascend(x: number, y: number, reduced: boolean) {
    this.director.request('finisher', reduced);
    const add = (kind: Flash['kind'], dur: number, r: number, big = false) => {
      if (this.flashes.length < 40) this.flashes.push({ x, y, t: 0, dur, r, kind, big });
    };
    add('pillar', 0.9, 200, true);
    add('burst', 0.45, 105, true);
    add('dust', 0.7, 160);
    if (!reduced) this.shake = Math.max(this.shake, 0.006);
  }
  /** Camera shake the scene applies (0 = none), consumed once. */
  /** Hit-stop (ms) the scene turns into skipped sim ticks: heavy Ren/Sora moments only, budgeted by the ImpactDirector. */
  takeHitstop() {
    return this.director.take();
  }
  /** Camera shake the scene applies (0 = none), consumed once. */
  takeShake() {
    const v = this.shake;
    this.shake = 0;
    return v;
  }

  private flash(f: Flash) {
    const u = f.t / f.dur,
      a = 1 - u,
      ren = this.hero === 'ren';
    if (f.kind === 'burst')
      this.put(
        ren ? 'rs_impact' : 'sm_hit',
        f.x,
        f.y,
        ((f.r * 2.4) / (ren ? 396 : 325)) * (0.6 + 0.6 * easeOut(u * 1.5)),
        (ren || !f.big ? 0.95 : 0.55) * a,
        { rot: ren ? 0 : f.x, ...(f.big ? { depth: 9.5 } : {}) },
      );
    else if (f.kind === 'dust')
      this.put(ren ? 'dust_puff' : 'vfx_08', f.x, f.y + 8, ((f.r * 2.4) / 256) * (0.5 + 0.8 * easeOut(u)), 0.5 * a, {
        sy: 0.6,
        depth: 3.8,
      });
    else
      this.put(ren ? 'ra_pillar' : 'vfx_16', f.x, f.y + 4, (ren ? 0.8 : 0.85) * (0.8 + 0.3 * easeOut(u)), 0.5 * a, {
        oy: 0.95,
        sy: 1.35,
        depth: 5.95,
      }); // P03: the reveal pillar rises behind the body so the new figure stays visible
  }
  /** B21.3: the aura is ImageGen art in layers (halo + flame/lightning wings BEHIND the body, a thin veil in front, a ground sigil, rising motes). It leans away from travel, tightens while charging, flares on release and settles afterwards. */
  private auraDraw(s: GameState, foot: { x: number; y: number }, calm: boolean, a: AuraSample) {
    const t = s.time,
      br = 0.9 + 0.1 * Math.sin(t * 3.2),
      fl = 0.85 + 0.15 * Math.sin(t * 9.1 + 1.3),
      ev = evolution(s, this.hero === 'ren' ? 2 : 1);
    const k = a.k * (0.9 + 0.2 * ev.build),
      tight = 1 - 0.18 * a.gather,
      lx = a.leanX * 16 * a.lean,
      ly = a.leanY * 8 * a.lean,
      stretch = 1 + 0.12 * a.lean + 0.2 * a.pulse;
    const bx = foot.x,
      by = foot.y + 6;
    if (this.hero === 'ren') {
      this.put('ra_ground', bx, foot.y + 5, 0.16 * br * (1 + 0.25 * a.pulse), 0.8 * k, { sy: 0.9, depth: 3.7 });
      this.put('ra_back1', bx + lx, by + ly, 0.31 * tight * (1 + 0.03 * Math.sin(t * 5)), Math.min(1, 0.72 * k * fl), {
        oy: 0.93,
        sy: (0.95 + 0.1 * Math.sin(t * 6.3)) * stretch,
        depth: 9.4,
        rot: a.leanX * 0.12 * a.lean,
      });
      this.put('ra_back2', bx + lx * 1.6, foot.y - 8 + ly, 0.31 * br * tight, Math.min(1, 0.5 * k), {
        oy: 0.9,
        depth: 9.3,
        flip: Math.floor(t * 2) % 2 === 0,
      });
      this.put('ra_veil', bx, foot.y - 30, 0.17, Math.min(0.25, 0.14 * k * fl), { rot: Math.sin(t * 2) * 0.05, depth: 10.6 });
      if (!calm) this.put('ra_embersring', bx, foot.y - 36 - 10 * ((t * (0.5 + 0.8 * a.lean)) % 1), 0.2, 0.35 * k, { depth: 9.5 });
      if (a.pulse > 0.05 && !calm) this.put('rs_ring', bx, foot.y + 4, 0.2 * (1.3 - a.pulse), 0.6 * a.pulse, { sy: 0.5, depth: 3.75 });
    } else {
      this.put('sm_ground', bx, foot.y + 5, 0.2 * br * (1 + 0.25 * a.pulse), 0.8 * k, { sy: 0.95, depth: 3.7 });
      this.put('sm_back1', bx + lx, by + ly, 0.34 * tight * (1 + 0.03 * Math.sin(t * 5)), Math.min(1, 0.5 * k * fl), {
        oy: 0.9,
        sy: (0.95 + 0.1 * Math.sin(t * 6.3)) * stretch,
        depth: 9.4,
        rot: a.leanX * 0.1 * a.lean,
      });
      this.put('sm_back2', bx + lx * 1.5, foot.y - 38 + ly, 0.3 * br * tight, Math.min(1, 0.4 * k), { depth: 9.3 });
      this.put(
        'sm_arcs',
        bx,
        foot.y - 30,
        0.34 * tight,
        (calm ? 0.2 : 0.3) * k * (a.phase === 'charge' ? 1.4 : 1) * (Math.floor(t * 14) % 3 === 0 ? 0.3 : 1),
        { rot: Math.floor(t * 10) * 1.3, depth: 10.6 },
      );
      if (!calm)
        this.put('sm_motes', bx, foot.y - 34 - 8 * ((t * (0.6 + 0.8 * a.lean)) % 1), 0.4 * tierGain(ev.e), 0.55 * k, { depth: 9.5 });
      if (a.pulse > 0.05 && !calm) this.put('sm_ring', bx, foot.y + 4, 0.2 * (1.3 - a.pulse), 0.6 * a.pulse, { sy: 0.5, depth: 3.75 });
    }
  }
  private reveal(cin: NonNullable<GameState['cinema']>, foot: { x: number; y: number }, calm: boolean, reduced: boolean) {
    const pal = this.hero === 'ren' && cin.to === 2 ? PAL.ash : this.hero === 'sora' && cin.to === 2 ? PAL.sera : PAL[this.hero],
      t = cin.t,
      commit = Math.min(1, t / cin.commitAt);
    this.zoom = reduced
      ? 1
      : 1 +
        0.2 *
          Math.sin(Math.min(1, t / (cin.dur * 0.8)) * Math.PI * 0.5) *
          (t < cin.commitAt + 0.5 ? 1 : 1 - Math.min(1, (t - cin.commitAt - 0.5) / 0.6));
    // gathering: spiralling motes pulled into the body, an escalating pulse, then the eruption column and shockwave at the break
    const n = calm ? 10 : 24;
    for (let i = 0; i < n; i++) {
      const ph = (t * 1.1 + i / n) % 1,
        a = (i / n) * Math.PI * 2 + t * 4 * (1 + commit),
        r = (1 - ph) * (90 - 30 * commit);
      this.glow
        .fillStyle(i % 2 ? pal.hot : pal.mid, 0.85 * ph)
        .fillCircle(foot.x + Math.cos(a) * r, foot.y - 30 + Math.sin(a) * r * 0.75, 1.8 + 2 * ph);
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * (6 + 14 * commit));
    this.ground.fillStyle(pal.deep, 0.2 + 0.25 * commit).fillEllipse(foot.x, foot.y + 4, 70 + 50 * commit, 26 + 18 * commit);
    this.glow
      .lineStyle(3, pal.mid, 0.4 + 0.4 * pulse)
      .strokeEllipse(foot.x, foot.y + 4, 64 + 40 * commit * pulse, 24 + 14 * commit * pulse);
    for (let i = 0; i < (calm ? 8 : 16); i++) {
      const an = (i / 16) * Math.PI * 2 + t * 0.8,
        r0 = (150 - 70 * commit) * (0.8 + 0.2 * hash(i)),
        r1 = r0 * 0.55;
      this.glow
        .lineStyle(1.6, i % 2 ? pal.core : pal.hot, (0.15 + 0.5 * commit) * (0.5 + 0.5 * pulse))
        .lineBetween(
          foot.x + Math.cos(an) * r0,
          foot.y - 30 + Math.sin(an) * r0 * 0.7,
          foot.x + Math.cos(an) * r1,
          foot.y - 30 + Math.sin(an) * r1 * 0.7,
        );
    } // thin converging rays, no filled body halo
    if (t >= cin.breakAt) {
      const b = (t - cin.breakAt) / (cin.dur - cin.breakAt + 0.001),
        a = Math.max(0, 1 - b * 1.4);
      const w0 = 22 * (1 - b * 0.4),
        a2 = Math.max(0, 1 - b * 2.2); // P03: a tapered eruption column (wide at the feet, a thread at the top) that clears off the body fast, not two flat rectangles
      this.glow.fillStyle(pal.hot, 0.22 * a2).fillTriangle(foot.x - w0 * 2, foot.y + 4, foot.x + w0 * 2, foot.y + 4, foot.x, foot.y - 340);
      this.glow
        .fillStyle(pal.core, 0.32 * a2)
        .fillTriangle(foot.x - w0 * 0.8, foot.y + 4, foot.x + w0 * 0.8, foot.y + 4, foot.x, foot.y - 300);
      for (let k = 0; k < 2; k++) {
        const rr = ASCEND.knockRadius * 1.1 * easeOut(b - k * 0.12);
        if (rr > 0) this.ground.lineStyle(Math.max(2, 9 * a), pal.mid, 0.8 * a).strokeEllipse(foot.x, foot.y + 6, rr * 2, rr * 1.1);
      }
    }
  }
}
