/** B22 INTERIM ART: the two realm arenas, the six realm enemies and the seven new bosses are drawn procedurally here (Phaser Graphics) until ImageGen / Blender sprite sets ship. Everything is a pure read of the authoritative sim state; nothing here decides damage. The hazard drawing follows the exact hit shapes (circle / cone / lane / rect) so what is drawn is what hurts. */
import { ULT_FX_HEROES } from './ultFx';
import Phaser from 'phaser';
import { applyFlash, armFlash, flashLevel, tickFlash, type FlashTrack } from './hitFlash';
import { drawSignature, signatureOf, type Signature } from '../../presentation/rush/advancedFx';
import { ARENAS, PROP_FOOTPRINTS, type ArenaId } from '../../content/arenas';
import { RULES } from '../../core/Rules';
import type { Enemy, GameState, Hazard } from '../../sim/GameState';
import { BOSSES } from '../../content/bosses';
import { ENEMIES, isBoss, isRealmKind, isRival, type BossKind, type MobKind } from '../../content/enemies';
import { finisherFor, formKey } from '../../presentation/rush/edgePalette';
import { bossDamageLevel } from './bodyReaction';
import { slotPlayer } from '../../sim/CoopSystem';
import { grayKey } from './vexTint';
import { DANGER, hotOf, teleCircle, teleCone, teleLane, teleLayers } from './teleDraw';
import { ODY_PROP_INDEX, odyTex } from '../../odyssey/assets';
import { TE_HEROES } from './te/stage';
const TE_B22: ReadonlySet<string> = new Set(['mark', 'seal_blast', 'sever', 'parry']);

const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const col = (hex: string) => Phaser.Display.Color.HexStringToColor(hex).color;
const FLOOR_KEY = 'arena-floor-baked';

/** Baked floor + rim + abyss for a procedural arena. */
export function createRealmFloor(scene: Phaser.Scene, id: ArenaId) {
  const a = ARENAS[id],
    p = a.palette!,
    W = RULES.worldWidth,
    H = RULES.worldHeight;
  if (scene.textures.exists(FLOOR_KEY)) scene.textures.remove(FLOOR_KEY);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  // sky / void beyond the playable edge
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, p.sky);
  sky.addColorStop(1, '#000');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) {
    const x = hash(i, 3) * W,
      y = hash(i, 9) * H;
    g.fillStyle = id === 'aetherfall' ? `rgba(255,236,190,${0.15 + hash(i, 5) * 0.4})` : `rgba(140,230,230,${0.1 + hash(i, 5) * 0.4})`;
    g.fillRect(x, y, 2, 2);
  }
  const inset = a.inset - 22,
    S = id === 'aetherfall' ? 96 : 110;
  g.save();
  g.beginPath();
  g.rect(inset, inset, W - inset * 2, H - inset * 2);
  g.clip();
  const tk = `b22-floor_${id}`,
    art = scene.textures.exists(tk) ? (scene.textures.get(tk).getSourceImage() as CanvasImageSource) : null;
  if (art) {
    const T = 256;
    for (let ty = 0; ty * T < H; ty++) for (let tx = 0; tx * T < W; tx++) g.drawImage(art, tx * T, ty * T, T, T);
    g.fillStyle = 'rgba(0,0,0,.18)';
    g.fillRect(0, 0, W, H);
  } else
    for (let ty = 0; ty * S < H; ty++)
      for (let tx = 0; tx * S < W; tx++) {
        const v = hash(tx, ty),
          x = tx * S,
          y = ty * S;
        g.fillStyle = v > 0.5 ? p.floorA : p.floorB;
        g.fillRect(x, y, S, S);
        if (id === 'paradox') {
          const sh = g.createLinearGradient(x, y, x + S, y + S);
          sh.addColorStop(0, 'rgba(111,227,225,0)');
          sh.addColorStop(0.5, `rgba(111,227,225,${0.05 + v * 0.07})`);
          sh.addColorStop(1, 'rgba(111,227,225,0)');
          g.fillStyle = sh;
          g.fillRect(x, y, S, S);
        }
        g.strokeStyle = p.seam;
        g.globalAlpha = 0.65;
        g.lineWidth = 2;
        g.strokeRect(x + 1, y + 1, S - 2, S - 2);
        g.globalAlpha = 1;
        if (v > 0.86) {
          g.strokeStyle = 'rgba(0,0,0,.35)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(x + v * 60, y);
          g.lineTo(x + S * 0.5, y + S * 0.45);
          g.lineTo(x + S * (v - 0.4), y + S);
          g.stroke();
        }
      }
  // inlay: a ring and a cross through the centre landmark, in the accent colour
  g.strokeStyle = p.accent;
  g.globalAlpha = 0.35;
  g.lineWidth = 3;
  for (const r of [180, 300]) {
    g.beginPath();
    g.arc(W / 2, H / 2, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(W / 2 - 360, H / 2);
  g.lineTo(W / 2 + 360, H / 2);
  g.moveTo(W / 2, H / 2 - 360);
  g.lineTo(W / 2, H / 2 + 360);
  g.stroke();
  g.globalAlpha = 1;
  if (id === 'aetherfall')
    for (const c of a.hazard.cells ?? []) {
      g.strokeStyle = 'rgba(120,100,50,.35)';
      g.setLineDash([10, 8]);
      g.lineWidth = 2;
      g.strokeRect(c.x - c.w / 2 + 6, c.y - c.h / 2 + 6, c.w - 12, c.h - 12);
      g.setLineDash([]);
    }
  if (id === 'paradox')
    for (const f of a.hazard.folds ?? []) {
      g.strokeStyle = p.accent;
      g.globalAlpha = 0.3;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(f.x, f.y, f.r * 0.5, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
  g.restore();
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.hypot(W, H) * 0.52);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, `rgba(0,0,0,${a.shade.vignette * 0.8})`);
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  // rim: a stone / glass lip with a drop shadow into the abyss
  g.strokeStyle = p.rim;
  g.lineWidth = 26;
  g.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  g.strokeStyle = p.accent;
  g.globalAlpha = 0.5;
  g.lineWidth = 2;
  g.strokeRect(inset + 14, inset + 14, W - (inset + 14) * 2, H - (inset + 14) * 2);
  g.globalAlpha = 1;
  scene.textures.addCanvas(FLOOR_KEY, cv);
  return scene.add.image(0, 0, FLOOR_KEY).setOrigin(0, 0).setDepth(-20);
}

/** Solid props drawn to the exact footprint rect used by collision (so art and collision cannot disagree). */
export class RealmProps {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  constructor(scene: Phaser.Scene, id: ArenaId) {
    const a = ARENAS[id],
      p = a.palette!,
      g = (this.g = scene.add.graphics().setDepth(5));
    for (const s of a.solids) {
      const f = PROP_FOOTPRINTS[s.prop],
        x = s.x,
        y = s.y,
        w = f.w,
        h = f.h,
        tall = Math.min(110, 30 + w * 0.6);
      const base = id === 'aetherfall' ? col('#b9ae8a') : col('#2a2358'),
        top = id === 'aetherfall' ? col('#e3d6a6') : col('#4a3f98'),
        edge = col(p.accent);
      g.fillStyle(0x000000, 0.35);
      g.fillEllipse(x + w / 2, y + h, w * 1.15, h * 0.6);
      const pk =
        id === 'seam' || id === 'archive'
          ? odyTex.prop(id, ODY_PROP_INDEX[s.prop] ?? 0)
          : `b22-prop_${id === 'aetherfall' ? (/plinth|monolith|obelisk/.test(s.prop) ? 1 : 0) : /spire|shard|obelisk/.test(s.prop) ? 2 : 3}`;
      if (scene.textures.exists(pk)) {
        const im = scene.add
          .image(x + w / 2, y + h, pk)
          .setOrigin(0.5, 1)
          .setDepth(5.01 + y * 1e-5);
        im.setDisplaySize(Math.max(w * 1.25, 60), (Math.max(w * 1.25, 60) * im.height) / im.width);
        this.imgs.push(im);
        continue;
      }
      g.fillStyle(base, 1);
      g.fillRect(x, y - tall * 0.35, w, h + tall * 0.35);
      g.fillStyle(top, 1);
      g.fillRect(x, y - tall * 0.35, w, Math.max(8, tall * 0.28));
      if (s.prop.includes('shard') || s.prop.includes('spire') || s.prop.includes('prism')) {
        g.fillStyle(top, 0.9);
        g.fillTriangle(x + 4, y, x + w / 2, y - tall * 1.4, x + w - 4, y);
      }
      g.lineStyle(2, edge, 0.7);
      g.strokeRect(x, y - tall * 0.35, w, h + tall * 0.35);
    }
  }
  destroy() {
    this.g.destroy();
    this.imgs.forEach(i => i.destroy());
  }
}

const POP_ICON: Record<string, string> = {
  prism: 'relic_0',
  prism_fan: 'relic_0',
  sigil: 'relic_2',
  sigil_strike: 'relic_2',
  feather: 'relic_3',
  hourglass: 'relic_4',
  echo_warn: 'relic_5',
  rift: 'relic_6',
  bearing: 'relic_7',
};
const ACCENT: Record<string, string> = {
  sky_lancer: '#f2d27a',
  halo_scribe: '#ffe9a8',
  citadel_bulwark: '#e6c98a',
  rift_mimic: '#9fe6e0',
  phase_harrier: '#b18cff',
  singularity_husk: '#6a5cff',
  halo_sigil: '#ffe08a',
};
const isClassicHazardOwner = (s: GameState, h: Hazard) => {
  const o = s.enemies.find(e => e.id === h.owner);
  return !!o && (o.kind === 'warden' || o.kind === 'seraph');
};
/** Hazards the classic renderers already draw (their own boss hazards and classic arena surges / pylons). */
export const drawnByClassic = (s: GameState, h: Hazard) =>
  h.shape !== 'lane' && ((h.owner === 0 && !ARENAS[s.arenaId].procedural) || isClassicHazardOwner(s, h));

interface Burst {
  x: number;
  y: number;
  t: number;
  dur: number;
  r: number;
  c: number;
  x2?: number;
  y2?: number;
  sig?: Signature;
  ang?: number;
  seed?: number;
}
/** The dynamic B22 layer: hazards of every new shape, realm actors, parts, marks, zones, scheduled effects and branch / relic / ultimate event flashes. Created for every arena. */
/** B31B Living Fractures hazard tints (telegraph colour per event hazard) */
const LF_HAZ: Record<string, number> = {
  lf_ember: 0xff8a3a,
  lf_trap: 0xff6a6a,
  lf_lane: 0x8fd0ff,
  lf_oath: 0xb18cff,
  lf_pounce: 0x5fe8ff,
  lf_blast: 0xff7a3a,
  lf_ward: 0xc08cff,
  lf_ambush: 0xffd86a,
};
export class B22Overlay {
  private readonly haz: Phaser.GameObjects.Graphics;
  private readonly hazA: Phaser.GameObjects.Graphics;
  private readonly act: Phaser.GameObjects.Graphics;
  private readonly fxg: Phaser.GameObjects.Graphics;
  private finisherAt = -9;
  private bursts: Burst[] = [];
  private evCur = 0;
  private enemyCur = 0;
  private lastHp = new Map<number, number>();
  private flashes = new Map<number, FlashTrack>();
  private clock = 0;
  private readonly scene: Phaser.Scene;
  private readonly nul: Phaser.GameObjects.Graphics;
  private readonly imgs = new Map<number, Phaser.GameObjects.Image>();
  private used = new Set<number>();
  private shiftId = -1;
  private popCur = 0;
  private pops: { im: Phaser.GameObjects.Image; t: number; dur: number; size: number; rise: number; fixed?: boolean }[] = [];
  private phaseOf = new Map<number, number>();
  private surge = new Map<number, number>();
  private prevPos = new Map<number, { x: number; y: number }>();
  private ghosts: { dk?: string; im: Phaser.GameObjects.Image; t: number; dur: number }[] = [];
  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.nul = scene.add.graphics().setVisible(false);
    this.haz = scene.add.graphics().setDepth(5.55);
    this.hazA = scene.add.graphics().setDepth(5.56).setBlendMode(Phaser.BlendModes.ADD);
    this.act = scene.add.graphics().setDepth(6.5);
    this.fxg = scene.add.graphics().setDepth(10.6).setBlendMode(Phaser.BlendModes.ADD);
  }
  private hazardColor(h: Hazard) {
    return h.tag.startsWith('lf_')
      ? (LF_HAZ[h.tag] ?? 0xffd86a)
      : h.echo
        ? 0x7fe0e8
        : h.tag.startsWith('well')
          ? 0xffcf6a
          : h.tag === 'shatter'
            ? 0xf4d78a
            : h.tag === 'fold'
              ? 0xb18cff
              : h.tag === 'lance' || h.tag === 'lance_land'
                ? 0xf2d27a
                : h.tag === 'arrival'
                  ? 0xb18cff
                  : h.tag.startsWith('husk')
                    ? 0x6a5cff
                    : h.tag === 'collapse'
                      ? 0xe9c8ff
                      : 0xff5a6a;
  }
  update(s: GameState, dt: number, reduced: boolean) {
    this.clock += dt;
    const hg = this.haz,
      hag = this.hazA,
      ag = this.act,
      fg = this.fxg;
    hg.clear();
    hag.clear();
    ag.clear();
    fg.clear();
    // ---- hazards (every shape the sim can resolve)
    const T = teleLayers(this.scene);
    for (const h of s.hazards) {
      if (drawnByClassic(s, h)) continue;
      const prog = Math.max(0, Math.min(1, 1 - h.delay / Math.max(0.01, h.total))),
        c = this.hazardColor(h),
        live = h.fired && (h.activeLeft ?? 0) > 0,
        flash = h.fired ? Math.max(0, live ? 1 : h.ttl / 0.45) : 0;
      const dmgless = h.damage <= 0 && !h.tag.startsWith('well') && !h.tag.startsWith('husk');
      if (h.fired && !live && flash <= 0) continue;
      const look = { c, prog, fired: h.fired, flash, clock: this.clock, reduced, left: h.delay, harmless: dmgless };
      if (h.shape === 'circle' || h.shape === 'sigil') {
        const r = h.r;
        teleCircle(T, h.x, h.y, r, look);
        if (h.echo && !h.fired) {
          hag.lineStyle(2, c, 0.85);
          for (let k = 0; k < 16; k += 2)
            hag
              .beginPath()
              .arc(h.x, h.y, r + 5, (k * Math.PI) / 8, ((k + 1) * Math.PI) / 8)
              .strokePath();
        }
        if (h.shape === 'sigil' || dmgless) {
          hag.lineStyle(2, c, 0.9);
          hag.strokeCircle(h.x, h.y, r * 0.6);
          hag
            .beginPath()
            .moveTo(h.x - r * 0.6, h.y)
            .lineTo(h.x + r * 0.6, h.y)
            .moveTo(h.x, h.y - r * 0.6)
            .lineTo(h.x, h.y + r * 0.6)
            .strokePath();
        }
        if (h.tag.startsWith('well')) {
          hag.lineStyle(2, c, 0.7);
          for (let k = 0; k < 3; k++)
            hag
              .beginPath()
              .arc(
                h.x,
                h.y,
                r * (0.35 + 0.2 * k),
                this.clock * (h.tag === 'well_fast' ? 4 : -1.5) + k,
                this.clock * (h.tag === 'well_fast' ? 4 : -1.5) + k + 2.2,
              )
              .strokePath();
        }
      } else if (h.shape === 'cone') teleCone(T, h.x, h.y, h.ang, h.arc, h.r, look);
      else if (h.shape === 'lane') teleLane(T, h.x, h.y, h.ang, h.r, h.w ?? 40, look);
      else if (h.shape === 'rect') teleLane(T, h.x - (h.w ?? 0) / 2, h.y, 0, h.w ?? 0, h.h ?? 0, look, false);
    }
    // ---- zones, scheduled effects, marks (authoritative state; drawn for every arena)
    const gz = s.hero === 'vex' && s.player.form === 2,
      gray = (c: number) => (gz ? (c === 0xa070ff ? 0x9aa2ad : c === 0xc58bff ? 0xd5dae2 : c) : c); // Voidheart Exile: every violet effect colour reads as the form's dark gray
    for (const z of s.b22.zones) {
      const life = 1 - z.t / z.dur,
        c = gray(
          z.src === 'rift_key'
            ? 0xc58bff
            : z.src.includes('vex')
              ? 0xa070ff
              : z.src.includes('burning') || z.src.includes('crater') || z.src.includes('rupture') || z.src.includes('crucible')
                ? 0xff7a3d
                : 0xffd36a,
        );
      fg.lineStyle(3, c, 0.7 * life);
      fg.fillStyle(c, 0.16 * life);
      if (z.kind === 'line') {
        const dx = z.x2 - z.x,
          dy = z.y2 - z.y,
          L = Math.hypot(dx, dy) || 1,
          nx = (-dy / L) * z.r,
          ny = (dx / L) * z.r;
        fg.fillPoints(
          [
            new Phaser.Math.Vector2(z.x + nx, z.y + ny),
            new Phaser.Math.Vector2(z.x2 + nx, z.y2 + ny),
            new Phaser.Math.Vector2(z.x2 - nx, z.y2 - ny),
            new Phaser.Math.Vector2(z.x - nx, z.y - ny),
          ],
          true,
        );
      } else {
        fg.fillCircle(z.x, z.y, z.r);
        fg.strokeCircle(z.x, z.y, z.r);
      }
    }
    for (const f of s.b22.fx)
      if (f.kind === 'area' || f.kind === 'nova' || f.kind === 'strike') {
        const t = Math.max(0, f.at - s.time);
        fg.lineStyle(2, 0xffe08a, 0.6);
        fg.strokeCircle(f.x, f.y, f.r * (0.4 + 0.6 * (1 - Math.min(1, t / 0.8))));
      }
    for (const m of s.b22.marks) {
      const e = s.enemies.find(x => x.id === m.enemy);
      if (!e) continue;
      if (m.src === 'seal' && TE_HEROES.has(s.hero)) continue; // Target Pass E: that hero's presenter draws its own seal marks
      if (m.src === 'seal') {
        // P03: an Oathbreaker Seal is a ground sigil under the sealed foe (three rotating rune arcs) and a head glyph whose pulse quickens as the fuse runs down
        const c = gray(0xa070ff),
          hot = gray(0xe8d8ff),
          urg = Math.max(0, Math.min(1, 1 - m.t / 1.6)),
          gy = e.y + e.radius * 0.7,
          rx = e.radius + 14,
          ry = rx * 0.42,
          rot = this.clock * (1.4 + urg * 4) + m.id;
        fg.fillStyle(c, 0.1 + 0.12 * urg).fillEllipse(e.x, gy, rx * 2, ry * 2);
        fg.lineStyle(1.5, c, 0.55).strokeEllipse(e.x, gy, rx * 2, ry * 2);
        for (let k = 0; k < 3; k++) {
          const a0 = rot + (k / 3) * Math.PI * 2;
          fg.lineStyle(2.5, hot, 0.75 + 0.2 * urg);
          fg.beginPath();
          for (let q = 0; q <= 5; q++) {
            const a = a0 + (q / 5) * 1.2,
              px = e.x + Math.cos(a) * rx * 0.78,
              py = gy + Math.sin(a) * ry * 0.78;
            if (q === 0) fg.moveTo(px, py);
            else fg.lineTo(px, py);
          }
          fg.strokePath();
        }
        const hy = e.y - e.radius - 14,
          beat = 0.5 + 0.5 * Math.sin(this.clock * (5 + urg * 18)),
          d = 5 + 2 * beat;
        fg.fillStyle(hot, 0.55 + 0.4 * beat)
          .fillTriangle(e.x, hy - d, e.x + d * 0.7, hy, e.x - d * 0.7, hy)
          .fillTriangle(e.x, hy + d, e.x + d * 0.7, hy, e.x - d * 0.7, hy);
        continue;
      }
      const c = 0xff9aa0,
        r = e.radius + 10 + 3 * Math.sin(this.clock * 6);
      fg.lineStyle(2, c, 0.95);
      fg.strokeCircle(e.x, e.y, r);
      fg.beginPath()
        .moveTo(e.x - r - 4, e.y)
        .lineTo(e.x - r + 6, e.y)
        .moveTo(e.x + r + 4, e.y)
        .lineTo(e.x + r - 6, e.y)
        .moveTo(e.x, e.y - r - 4)
        .lineTo(e.x, e.y - r + 6)
        .moveTo(e.x, e.y + r + 4)
        .lineTo(e.x, e.y + r - 6)
        .strokePath();
    }
    // ---- one-shot flashes from sim events (branches, relics, legendaries, ultimates, parries)
    const KAI_OWN_REVEAL = /^reveal_(flare|comet|still)$/; // Pass B: Kai's form reveals are drawn by his form layers (revealFx / cometFx / stillfireFx), not as stroked aliased circles
    const ownUlt = (ULT_FX_HEROES as readonly string[]).includes(s.hero); // P03-05: these ultimates are drawn by UltFx in their own art
    const teOwn = TE_HEROES.has(s.hero); // Target Pass E: that hero's presenter draws its seals, severance, parries and ultimate marks
    for (const ev of s.b22.ev) {
      if (ev.id <= this.evCur) continue;
      this.evCur = ev.id;
      if (ownUlt && (ev.kind.startsWith('ult_') || ev.kind.startsWith('trans_'))) continue;
      if (teOwn && TE_B22.has(ev.kind)) continue;
      if (KAI_OWN_REVEAL.test(ev.kind)) continue;
      const sg = signatureOf(ev.kind === 'ult_release' || ev.kind === 'ult_judge' || ev.kind === 'ult_strike' ? `ult_${s.hero}` : ev.kind);
      if (sg) {
        const ang = ev.x2 !== undefined ? Math.atan2((ev.y2 ?? ev.y) - ev.y, ev.x2 - ev.x) : 0;
        this.bursts.push({
          x: ev.x,
          y: ev.y,
          t: 0,
          dur: reduced ? Math.min(0.35, sg.dur) : sg.dur,
          r: Math.max(30, Math.min(300, ev.n ?? 80)),
          c: gray(sg.color),
          x2: ev.x2,
          y2: ev.y2,
          sig: sg,
          ang,
          seed: ev.id,
        });
        continue;
      }
      const warm = /dawn|sigil|prism|feather|hourglass|bearing/.test(ev.kind)
        ? 0xffe08a
        : /rift|parry|mark|seal|waltz|judge|vex/.test(ev.kind)
          ? 0xa070ff
          : /ult|collapse|nova|crater|crucible|cone|area|line|chain|relay|arc|fan/.test(ev.kind)
            ? 0xffb347
            : 0x9fe6e0;
      this.bursts.push({
        x: ev.x,
        y: ev.y,
        t: 0,
        dur: ev.x2 !== undefined ? 0.25 : 0.4,
        r: Math.max(24, Math.min(260, ev.n ?? 70)),
        c: gray(warm),
        x2: ev.x2,
        y2: ev.y2,
      });
    }
    for (const ev of s.b22.ev) {
      if (ev.id <= this.popCur) continue;
      this.popCur = ev.id;
      if (ownUlt && (ev.kind.startsWith('ult_') || ev.kind.startsWith('trans_'))) continue;
      const ic =
        ev.kind === 'ult_strike' || ev.kind === 'ult_release'
          ? `fx_ult${Math.max(0, ['kai', 'ren', 'sora', 'vex'].indexOf(s.hero))}`
          : (POP_ICON[ev.kind] ??
            (/dawn/.test(ev.kind)
              ? 'relic_1'
              : ev.kind === 'ult_start'
                ? `ult_${Math.max(0, ['kai', 'ren', 'sora', 'vex'].indexOf(s.hero))}`
                : null));
      if (ic && this.scene.textures.exists(`b22-${ic}`)) {
        const fxp = ic.startsWith('fx_'),
          big = ic.startsWith('ult');
        const gk = gz && (ic === 'fx_ult3' || ic === 'ult_3'),
          im = this.scene.add
            .image(ev.x, ev.y - (fxp ? 0 : 36), gk ? grayKey(this.scene, `b22-${ic}`) : `b22-${ic}`)
            .setDepth(fxp ? 5.6 : 10.7)
            .setBlendMode(Phaser.BlendModes.ADD);
        this.pops.push({ im, t: 0, dur: fxp ? 0.7 : big ? 1.1 : 0.7, size: fxp ? 340 : big ? 150 : 54, rise: fxp ? 0 : 26 });
      }
    }
    const hc = s.hero === 'vex' && !teOwn ? s.hx.act : null; // Vex Rift Reversal: entry tear, a violet blink streak and an exit burst (the shift itself is instant in the sim)
    if (hc && hc.act === 'rift_reversal' && hc.sx !== undefined && hc.id !== this.shiftId && this.scene.textures.exists('b22-fx_vexe0')) {
      this.shiftId = hc.id;
      const sx = hc.sx,
        sy = hc.sy ?? 0,
        tx = hc.tx ?? sx,
        ty = hc.ty ?? sy,
        len = Math.hypot(tx - sx, ty - sy);
      const mk = (k: string, x: number, y: number, size: number, dur: number, depth: number) => {
        const g2 = s.player.form === 2,
          im = this.scene.add
            .image(x, y, g2 ? grayKey(this.scene, `b22-${k}`) : `b22-${k}`)
            .setDepth(depth)
            .setBlendMode(Phaser.BlendModes.ADD);
        this.pops.push({ im, t: 0, dur, size, rise: 0 });
        return im;
      };
      mk('fx_vexe0', sx, sy + 8, 110, 0.5, 5.6);
      mk('fx_vexe2', tx, ty + 8, 150, 0.6, 5.6);
      if (len > 8) {
        const st = this.scene.add
          .image(sx, sy - 10, s.player.form === 2 ? grayKey(this.scene, 'b22-fx_vexe1') : 'b22-fx_vexe1')
          .setOrigin(0, 0.5)
          .setDepth(10.5)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setRotation(Math.atan2(ty - sy, tx - sx));
        st.setDisplaySize(len + 40, 52);
        this.pops.push({ im: st, t: 0, dur: 0.5, size: 0, rise: 0, fixed: true });
      }
    }
    for (let k = this.pops.length - 1; k >= 0; k--) {
      const q = this.pops[k];
      q.t += dt;
      const u = q.t / q.dur;
      if (u >= 1) {
        q.im.destroy();
        this.pops.splice(k, 1);
        continue;
      }
      if (q.fixed) {
        q.im.setAlpha(1 - u);
        continue;
      }
      const sc = (q.size * (0.6 + 0.6 * Math.min(1, u * 2.5))) / q.im.height;
      q.im.setScale(sc).setAlpha(u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8).y -= q.rise * dt;
    }
    for (const ev of s.enemyEvents) {
      if (ev.id <= this.enemyCur) continue;
      this.enemyCur = ev.id;
      if (
        ev.kind === 'enemy_death' &&
        this.clock - this.finisherAt > 0.6 &&
        (ev.tag === 'boss' || ENEMIES[ev.enemy as MobKind]?.elite) &&
        !(ev.tag === 'boss' && s.abilityEvents.some(k => k.kind === 'kai_finish' && k.x === ev.x && k.y === ev.y))
      ) {
        // Pass D4: Kai's own finisher director owns his boss kills
        const fk = formKey(s.hero, s.player.form),
          fid = fk ? finisherFor(fk) : null,
          fs = fid ? signatureOf(fid) : null;
        if (fs) {
          this.finisherAt = this.clock;
          this.bursts.push({
            x: ev.x,
            y: ev.y,
            t: 0,
            dur: reduced ? 0.4 : fs.dur,
            r: ev.tag === 'boss' ? 170 : 100,
            c: fs.color,
            sig: fs,
            seed: ev.id,
          });
        }
      }
      if (ev.kind === 'enemy_death' && (isRealmKind(ev.enemy) || isBoss(ev.enemy as BossKind)))
        this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: ev.tag === 'boss' ? 1.2 : 0.4, r: ev.tag === 'boss' ? 180 : 50, c: 0xffe9a8 });
    }
    const keep: Burst[] = [];
    for (const b of this.bursts) {
      b.t += dt;
      if (b.t >= b.dur) continue;
      keep.push(b);
      const u = b.t / b.dur;
      if (b.sig) {
        drawSignature(fg, b.sig, b.x, b.y, b.r, u, { reduced, ang: b.ang, x2: b.x2, y2: b.y2, seed: b.seed });
        continue;
      }
      fg.lineStyle(4 * (1 - u) + 1, b.c, 1 - u);
      if (b.x2 !== undefined) fg.beginPath().moveTo(b.x, b.y).lineTo(b.x2, b.y2!).strokePath();
      else {
        fg.strokeCircle(b.x, b.y, b.r * (0.25 + 0.75 * u));
        if (!reduced) {
          fg.fillStyle(b.c, 0.25 * (1 - u));
          fg.fillCircle(b.x, b.y, b.r * u * 0.7);
        }
      }
    }
    this.bursts = keep.slice(-40);
    // ---- B22.6 co-op: revive progress (both fighters are real hero renderers now)
    if (s.party) {
      for (let i = 0; i < 2; i++) {
        const q = slotPlayer(s, i),
          d = s.party.slots[i].down;
        const x = q.x,
          y = q.y + 24;
        if (d.downed) {
          ag.lineStyle(4, 0x7fffd4, 0.9);
          ag.beginPath()
            .arc(x, y - 28, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, d.hold / 2.2))
            .strokePath();
        }
      }
    }
    // ---- online client: the partner arrives in the snapshot (no local party object)
    const np = (
      s as unknown as {
        partner?: {
          player: { x: number; y: number; aimX: number; aimY: number; form: number };
          hero: string;
          down: { downed: boolean; hold: number };
        };
      }
    ).partner;
    if (!s.party && np) {
      const q = np.player,
        x = q.x,
        y = q.y + 24,
        dn = np.down.downed; // the body itself is the real hero renderer (ArenaScene); only the revive ring is drawn here
      if (dn) {
        ag.lineStyle(4, 0x7fffd4, 0.9);
        ag.beginPath()
          .arc(x, y - 28, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, np.down.hold / 2.2))
          .strokePath();
      }
    }
    // ---- actors
    const seen = new Set<number>();
    this.used.clear();
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      if (!isRealmKind(e.kind) && !(isBoss(e.kind) && e.kind !== 'warden' && e.kind !== 'seraph' && !isRival(e.kind))) continue;
      seen.add(e.id);
      this.actor(ag, e);
    }
    for (const id of this.lastHp.keys())
      if (!seen.has(id)) {
        this.lastHp.delete(id);
        this.flashes.delete(id);
      }
    for (const [id, d] of this.dmgImgs)
      if (!this.used.has(id)) {
        d.destroy();
        this.dmgImgs.delete(id);
      }
    for (const [id, im] of this.imgs)
      if (!this.used.has(id)) {
        const dk = `b22-${im.getData('k')}_f7`;
        if (this.scene.textures.exists(dk)) im.setTexture(dk).clearTint();
        else im.setTint(0xffffff);
        if (this.scene.textures.exists(dk)) im.tintMode = Phaser.TintModes.MULTIPLY;
        else im.tintMode = Phaser.TintModes.FILL;
        const base = im.getData('k') as string,
          strip = this.scene.textures.exists(`b22-${base}_d0`);
        if (strip) {
          im.setTexture(`b22-${base}_d0`).clearTint();
          im.tintMode = Phaser.TintModes.MULTIPLY;
        } // B23: authored six-frame death strip for the realm mobs
        this.ghosts.push({ im, t: 0, dur: strip ? 0.7 : im.displayHeight > 200 ? 1.1 : 0.4, dk: strip ? base : undefined });
        this.imgs.delete(id);
        this.prevPos.delete(id);
      }
    for (let k = this.ghosts.length - 1; k >= 0; k--) {
      const g = this.ghosts[k];
      g.t += dt;
      const u = Math.min(1, g.t / g.dur);
      if (g.dk) {
        g.im.setTexture(`b22-${g.dk}_d${Math.min(5, Math.floor(u * 6))}`).setAlpha(u < 0.8 ? 1 : 1 - (u - 0.8) / 0.2);
      } else g.im.setAlpha(1 - u).setScale(g.im.scaleX * (1 + 0.5 * dt), g.im.scaleY * (1 - 0.35 * dt));
      if (u >= 1) {
        g.im.destroy();
        this.ghosts.splice(k, 1);
      }
    }
    this.nul.clear();
  }
  /** Production art: realm enemies and bosses draw an ImageGen sprite when its texture is loaded; the procedural body below stays as the fallback and the gameplay read-outs (shield arcs, reflect rings, hands) are always drawn on top. */
  private artKey(e: Enemy): string | null {
    const role = e.part?.role,
      k =
        role === 'line'
          ? 'choir_0'
          : role === 'cone'
            ? 'choir_1'
            : role === 'ring'
              ? 'choir_2'
              : role === 'anchor'
                ? 'sovpart_0'
                : role === 'arm'
                  ? 'sovpart_1'
                  : role === 'head'
                    ? 'sovpart_2'
                    : role === 'decoy'
                      ? 'regent'
                      : e.kind;
    const key = `b22-${k}`;
    return this.scene.textures.exists(key) ? key : null;
  }
  private sprite(e: Enemy, flash: boolean): boolean {
    let key = this.artKey(e);
    if (!key) return false;
    const base = key.slice(4),
      cyc = this.scene.textures.exists(`b22-${base}_f0`); // frame-by-frame cycle: idle/move x4, windup, strike, hurt, death
    if (cyc) {
      const pp = this.prevPos.get(e.id),
        mvg = !!pp && Math.hypot(e.x - pp.x, e.y - pp.y) > 0.4,
        fr = flash
          ? 6
          : e.mode === 'windup' || e.mode === 'phase'
            ? 4
            : e.mode === 'strike'
              ? 5
              : mvg || e.part
                ? Math.floor(this.clock * (e.part ? 6 : 8) + e.id) % 4
                : 0;
      key = `b22-${base}_f${fr}`;
      if (!this.scene.textures.exists(key)) key = `b22-${base}`;
    }
    if (cyc) {
      const fr = flash
        ? 6
        : e.mode === 'windup' || e.mode === 'phase'
          ? 4
          : e.mode === 'strike'
            ? 5
            : this.prevPos.get(e.id) && Math.hypot(e.x - this.prevPos.get(e.id)!.x, e.y - this.prevPos.get(e.id)!.y) > 0.4
              ? Math.floor(this.clock * 8) % 4
              : 0;
      key = `b22-${e.kind}_f${fr}`;
      if (!this.scene.textures.exists(key)) key = `b22-${e.kind}`;
    }
    let im = this.imgs.get(e.id);
    if (!im) {
      im = this.scene.add.image(e.x, e.y, key).setOrigin(0.5, 0.72);
      this.imgs.set(e.id, im);
    }
    im.setData('k', base);
    this.used.add(e.id);
    const boss = isBoss(e.kind as BossKind),
      h = e.radius * (e.part ? 3.2 : boss ? 3.9 : 4.5),
      w = (im.width * h) / im.height,
      t = this.clock + e.id * 1.7,
      pp = this.prevPos.get(e.id),
      mv = !!pp && Math.hypot(e.x - pp.x, e.y - pp.y) > 0.4;
    this.prevPos.set(e.id, { x: e.x, y: e.y });
    // procedural animation on the single-pose sprite: breathing, hop while moving, windup squash, strike stretch, recovery droop, lean into the aim
    let sx = 1 + 0.025 * Math.sin(t * 3),
      sy = 1 - 0.025 * Math.sin(t * 3),
      oy = mv ? -Math.abs(Math.sin(t * 9)) * (boss ? 3 : 4) : Math.sin(t * 2) * (boss ? 1.5 : 2.5),
      rot = Math.max(-0.12, Math.min(0.12, e.aimX * (mv ? 0.06 : 0.02)));
    if (e.mode === 'windup' || e.mode === 'phase') {
      const u = Math.min(1, e.modeT / 0.8);
      sy = 1 - 0.1 * u;
      sx = 1 + 0.07 * u;
      rot = -e.aimX * 0.1 * u;
    } else if (e.mode === 'strike') {
      sy = 1.12;
      sx = 0.94;
      rot = e.aimX * 0.14;
    } else if (e.mode === 'recover') {
      sy = 0.95;
      sx = 1.04;
      oy += 2;
    }
    if (boss && !e.part) {
      const ph = e.ai?.phase ?? 1,
        was = this.phaseOf.get(e.id);
      this.phaseOf.set(e.id, ph);
      if (was !== undefined && ph !== was) {
        this.surge.set(e.id, 0.9);
        this.bursts.push({ x: e.x, y: e.y, t: 0, dur: 0.9, r: e.radius * 3.2, c: 0xffe9a8 });
      }
      const sg = this.surge.get(e.id) ?? 0;
      if (sg > 0) {
        this.surge.set(e.id, Math.max(0, sg - 1 / 60));
        const k = Math.sin((1 - sg / 0.9) * Math.PI);
        sx += 0.16 * k;
        sy += 0.16 * k;
        oy -= 6 * k;
      }
    }
    const f = e.stagger > 0 ? Math.sin(this.clock * 60) * 2 : 0;
    im.setTexture(key)
      .setPosition(e.x + f, e.y + oy)
      .setDisplaySize(w * sx, h * sy)
      .setRotation(rot)
      .setFlipX(e.aimX < 0)
      .setDepth(6.4 + e.y * 1e-5)
      .setAlpha(e.mode === 'blink' ? 0.5 : e.part?.role === 'decoy' ? 0.7 : 1);
    let ft = this.flashes.get(e.id);
    if (!ft) {
      ft = { flash: 0, flashGap: 0, flashK: 0 };
      this.flashes.set(e.id, ft);
    }
    if (flash) armFlash(ft, e.stagger > 0);
    tickFlash(ft, 1 / 60);
    applyFlash(im, cyc ? 0 : flashLevel(ft));
    this.damage(e, im, boss && !e.part);
    return true;
  }
  /** B23: a boss's real HP fraction and phase pick a damage decal (moderate / severe) drawn with the sprite's own transform; cosmetic only, never targetable. */
  private dmgImgs = new Map<number, Phaser.GameObjects.Image>();
  private damage(e: Enemy, im: Phaser.GameObjects.Image, eligible: boolean) {
    const lvl = eligible ? bossDamageLevel(Math.max(0, e.hp / e.maxHp), Math.min(2, e.ai?.phase ?? 1) as 1 | 2) : 0,
      key = lvl >= 3 ? `b22-dmg_${e.kind}_l3` : lvl === 2 ? `b22-dmg_${e.kind}_l2` : null;
    let d = this.dmgImgs.get(e.id);
    if (!key || !this.scene.textures.exists(key)) {
      d?.setVisible(false);
      return;
    }
    if (!d) {
      d = this.scene.add.image(0, 0, key);
      this.dmgImgs.set(e.id, d);
    }
    d.setTexture(key)
      .setVisible(true)
      .setOrigin(im.originX, im.originY)
      .setPosition(im.x, im.y)
      .setDisplaySize(im.displayWidth, im.displayHeight)
      .setRotation(im.rotation)
      .setFlipX(im.flipX)
      .setDepth(im.depth + 0.01)
      .setAlpha(im.alpha * 0.92);
  }
  private extras(g: Phaser.GameObjects.Graphics, e: Enemy) {
    const r = e.radius,
      x = e.x,
      y = e.y,
      X = e.ex ?? {},
      ph2 = e.ai?.phase === 2;
    if (e.ai?.exposed) {
      g.lineStyle(3, 0xffffff, 0.5 + 0.4 * Math.sin(this.clock * 14));
      g.strokeCircle(x, y - r * 0.3, r * 1.1);
    }
    if (e.kind === 'citadel_bulwark' && (e.ex?.crack ?? 4) > 0) {
      g.lineStyle(5, 0xfff0c0, e.mode === 'recover' ? 0.25 : 0.95);
      const f = e.aimX >= 0 ? 1 : -1;
      g.beginPath()
        .arc(x, y - r * 0.3, r * 1.5, f > 0 ? -1.2 : Math.PI - 1.2, f > 0 ? 1.2 : Math.PI + 1.2)
        .strokePath();
    }
    if (e.kind === 'oathkeeper' && X.reflect) {
      g.lineStyle(3, 0xffffff, 0.8);
      g.strokeCircle(x, y - r * 0.4, r * 1.6);
    }
    if (e.kind === 'mirror_tyrant') {
      const nn = X.nn ?? 3,
        arc = X.arc ?? 1.7,
        f0 = X.face ?? 0;
      for (let i = 0; i < nn; i++) {
        const a = f0 - arc / 2 + ((i + 0.5) * arc) / nn,
          alive = (X[`n${i}`] ?? 0) > 0;
        g.lineStyle(alive ? 6 : 2, alive ? 0xdff6ff : 0x44566a, alive ? 1 : 0.5);
        g.beginPath()
          .arc(x, y - r * 0.3, r * 2, a - arc / nn / 2 + 0.05, a + arc / nn / 2 - 0.05)
          .strokePath();
      }
    }
    if (e.kind === 'chronophage') {
      const w = this.clock * (ph2 ? 3 : 1.5);
      g.lineStyle(4, 0xfff0b0, 0.9);
      g.beginPath()
        .moveTo(x, y - r * 0.3)
        .lineTo(x + Math.cos(w) * r, y - r * 0.3 + Math.sin(w) * r)
        .strokePath();
    }
    if (e.kind === 'sovereign' && X.shield) {
      g.lineStyle(5, 0x9fe6ff, 0.8);
      g.strokeCircle(x, y - r * 0.3, r * 1.5);
    }
    if (e.part) {
      const w = r * 2.2,
        f = Math.max(0, e.hp / e.maxHp);
      g.fillStyle(0x000000, 0.75);
      g.fillRect(x - w / 2, y - r * 2.1, w, 5);
      g.fillStyle(0xe9c8ff, 1);
      g.fillRect(x - w / 2, y - r * 2.1, w * f, 5);
    }
  }
  private actor(g0: Phaser.GameObjects.Graphics, e: Enemy) {
    const prev = this.lastHp.get(e.id) ?? e.hp,
      hurt = e.hp < prev - 0.01;
    this.lastHp.set(e.id, e.hp);
    const k = e.kind,
      def = isBoss(k as BossKind) ? BOSSES[k as BossKind] : null,
      ac = col(def?.accent ?? ACCENT[k] ?? '#ffffff'),
      r = e.radius,
      fy = e.y,
      face = Math.atan2(e.aimY, e.aimX),
      flash = hurt || (e.stagger > 0 && e.stagger < 0.1);
    const body = (c: number) => (flash ? 0xffffff : c),
      tele = e.mode === 'windup' || e.mode === 'phase' || e.mode === 'blink';
    g0.fillStyle(0x000000, 0.4);
    g0.fillEllipse(e.x, fy + r * 0.6, r * 2.1, r * 0.8);
    const art = this.sprite(e, flash),
      g = art ? this.nul : g0;
    if (e.part) {
      this.part(g, e, ac, flash);
      if (art) this.extras(g0, e);
      return;
    }
    if (e.part) return this.part(g, e, ac, flash);
    g.lineStyle(3, 0x0a0a14, 1);
    switch (k) {
      case 'sky_lancer':
        g.fillStyle(body(0xf2d27a));
        g.fillTriangle(e.x, fy - r * 1.5, e.x + r, fy + r * 0.4, e.x - r, fy + r * 0.4);
        g.lineStyle(3, 0xfff2b8, 1);
        g.beginPath()
          .moveTo(e.x, fy - r * 0.4)
          .lineTo(e.x + Math.cos(face) * r * 3.2, fy - r * 0.4 + Math.sin(face) * r * 3.2)
          .strokePath();
        break;
      case 'halo_scribe':
        g.fillStyle(body(0xe9d9a0));
        g.fillTriangle(e.x, fy - r * 1.1, e.x + r * 1.1, fy + r * 0.7, e.x - r * 1.1, fy + r * 0.7);
        g.lineStyle(3, 0xffe9a8, 1);
        g.strokeEllipse(e.x, fy - r * 1.6, r * 1.4, r * 0.5);
        break;
      case 'citadel_bulwark':
        g.fillStyle(body(0xcdb88a));
        g.fillRect(e.x - r, fy - r * 1.2, r * 2, r * 1.9);
        g.fillStyle(0xe6c98a);
        g.fillRect(e.x - r, fy - r * 1.2, r * 2, r * 0.45);
        if ((e.ex?.crack ?? 4) > 0) {
          g.lineStyle(5, 0xfff0c0, e.mode === 'recover' ? 0.25 : 0.95);
          const f = e.aimX >= 0 ? 1 : -1;
          g.beginPath()
            .arc(e.x, fy - r * 0.3, r * 1.5, f > 0 ? -1.2 : Math.PI - 1.2, f > 0 ? 1.2 : Math.PI + 1.2)
            .strokePath();
        }
        break;
      case 'rift_mimic':
        g.fillStyle(0x9fe6e0, 0.35);
        g.fillCircle(e.x + 8, fy - r * 0.3 + 5, r);
        g.fillStyle(body(0x9fe6e0));
        g.fillCircle(e.x, fy - r * 0.3, r);
        g.fillStyle(0x0b2a30);
        g.fillCircle(e.x - r * 0.35, fy - r * 0.4, 3);
        g.fillCircle(e.x + r * 0.35, fy - r * 0.4, 3);
        break;
      case 'phase_harrier':
        g.fillStyle(0xb18cff, 0.3);
        g.fillTriangle(e.x - Math.cos(face) * r * 3, fy - Math.sin(face) * r * 3, e.x - r, fy, e.x + r, fy);
        g.fillStyle(body(0xb18cff));
        g.fillTriangle(e.x, fy - r * 1.3, e.x + r, fy + r * 0.5, e.x - r, fy + r * 0.5);
        break;
      case 'singularity_husk':
        g.fillStyle(body(0x1a1440));
        g.fillCircle(e.x, fy - r * 0.3, r * 1.1);
        g.lineStyle(3, 0x8f80ff, 0.9);
        for (let i = 0; i < 3; i++)
          g.beginPath()
            .arc(e.x, fy - r * 0.3, r * (1.3 + i * 0.35), this.clock * (2 - i) + i * 2, this.clock * (2 - i) + i * 2 + 2.4)
            .strokePath();
        break;
      case 'halo_sigil': {
        const life = (e.ex?.life ?? 7) / 7;
        g.lineStyle(3, 0xffe08a, 0.5 + 0.5 * life);
        g.strokeCircle(e.x, fy, r);
        g.beginPath()
          .moveTo(e.x - r, fy)
          .lineTo(e.x + r, fy)
          .moveTo(e.x, fy - r)
          .lineTo(e.x, fy + r)
          .strokePath();
        g.fillStyle(body(0xffe08a), 0.5);
        g.fillCircle(e.x, fy, r * 0.55);
        break;
      }
      default:
        this.boss(g, e, ac, flash);
    }
    if (tele) {
      g0.lineStyle(2.5, hotOf(DANGER), 0.6 + 0.3 * Math.sin(this.clock * 18));
      g0.strokeCircle(e.x, fy - r * 0.3, r * 1.5);
    }
    if (k !== 'halo_sigil' && !def) {
      const w = r * 2,
        f = Math.max(0, e.hp / e.maxHp);
      g0.fillStyle(0x000000, 0.7);
      g0.fillRect(e.x - w / 2, fy - r * 2.2, w, 4);
      g0.fillStyle(ac, 1);
      g0.fillRect(e.x - w / 2, fy - r * 2.2, w * f, 4);
    }
    if (art) this.extras(g0, e);
  }
  private boss(g: Phaser.GameObjects.Graphics, e: Enemy, ac: number, flash: boolean) {
    const r = e.radius,
      x = e.x,
      y = e.y,
      c = (v: number) => (flash ? 0xffffff : v),
      exposed = !!e.ai?.exposed,
      X = e.ex ?? {},
      face = Math.atan2(e.aimY, e.aimX);
    const core = (rr: number) => {
      g.fillStyle(exposed ? 0xffffff : ac, exposed ? 1 : 0.75);
      g.fillCircle(x, y - r * 0.3, rr);
      g.lineStyle(2, 0xffffff, 0.8);
      g.strokeCircle(x, y - r * 0.3, rr + 3);
    };
    switch (e.kind) {
      case 'castellan':
        g.fillStyle(c(0x8a8266));
        g.fillRect(x - r * 0.9, y - r * 1.6, r * 1.8, r * 2.1);
        g.fillStyle(c(0xb9ae8a));
        g.fillRect(x - r * 1.35, y - r * 1.5, r * 0.55, r * 0.9);
        g.fillRect(x + r * 0.8, y - r * 1.5, r * 0.55, r * 0.9);
        g.fillStyle(c(0xe3d6a6));
        g.fillTriangle(x - r * 0.5, y - r * 1.6, x - r * 0.2, y - r * 2.3, x + r * 0.1, y - r * 1.6);
        g.fillTriangle(x + r * 0.1, y - r * 1.6, x + r * 0.4, y - r * 2.2, x + r * 0.7, y - r * 1.6);
        core(r * 0.32);
        if (e.ai?.phase === 2) {
          g.lineStyle(3, 0xffe9a8, 0.8);
          g.beginPath()
            .moveTo(x - r, y - r)
            .lineTo(x - r * 1.4, y - r * 1.8)
            .strokePath();
        }
        break;
      case 'regent':
        g.fillStyle(c(X.decoy ? 0x3a3a70 : 0x4a3f98));
        g.fillTriangle(x, y - r * 1.8, x + r * 1.2, y, x, y + r * 0.7);
        g.fillTriangle(x, y - r * 1.8, x - r * 1.2, y, x, y + r * 0.7);
        g.lineStyle(2, 0x7fe0e8, 0.9);
        g.strokeTriangle(x, y - r * 1.8, x + r * 1.2, y, x, y + r * 0.7);
        g.strokeTriangle(x, y - r * 1.8, x - r * 1.2, y, x, y + r * 0.7);
        if (!X.decoy) core(r * 0.3);
        else {
          g.fillStyle(0x7fe0e8, 0.18);
          g.fillCircle(x, y - r * 0.3, r * 0.8);
        }
        break;
      case 'oathkeeper':
        g.fillStyle(c(0x2a1f4a));
        g.fillRect(x - r * 0.8, y - r * 1.7, r * 1.6, r * 2.2);
        g.fillStyle(c(0x6c4cc8));
        g.fillRect(x - r * 0.8, y - r * 1.7, r * 1.6, r * 0.5);
        g.lineStyle(4, X.reflect ? 0xffffff : 0xc7a8ff, 1);
        g.beginPath()
          .moveTo(x, y - r * 0.4)
          .lineTo(x + Math.cos(face) * r * 2.6, y - r * 0.4 + Math.sin(face) * r * 2.6)
          .strokePath();
        if (X.reflect) {
          g.lineStyle(3, 0xffffff, 0.8);
          g.strokeCircle(x, y - r * 0.4, r * 1.6);
        }
        break;
      case 'mirror_tyrant': {
        g.fillStyle(c(0x6a8fb0));
        g.fillTriangle(x, y - r * 1.9, x + r * 1.1, y - r * 0.2, x - r * 1.1, y - r * 0.2);
        g.fillTriangle(x + r * 1.1, y - r * 0.2, x - r * 1.1, y - r * 0.2, x, y + r * 0.7);
        core(r * 0.28);
        const nn = X.nn ?? 3,
          arc = X.arc ?? 1.7,
          f0 = X.face ?? 0;
        for (let i = 0; i < nn; i++) {
          const a = f0 - arc / 2 + ((i + 0.5) * arc) / nn,
            alive = (X[`n${i}`] ?? 0) > 0;
          g.lineStyle(alive ? 6 : 2, alive ? 0xdff6ff : 0x44566a, alive ? 1 : 0.5);
          g.beginPath()
            .arc(x, y - r * 0.3, r * 2, a - arc / nn / 2 + 0.05, a + arc / nn / 2 - 0.05)
            .strokePath();
        }
        break;
      }
      case 'chronophage':
        g.fillStyle(c(0x6b5a2a));
        g.fillCircle(x, y - r * 0.3, r * 1.3);
        g.lineStyle(4, 0xffcf6a, 1);
        g.strokeCircle(x, y - r * 0.3, r * 1.3);
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          g.beginPath()
            .moveTo(x + Math.cos(a) * r * 1.15, y - r * 0.3 + Math.sin(a) * r * 1.15)
            .lineTo(x + Math.cos(a) * r * 1.3, y - r * 0.3 + Math.sin(a) * r * 1.3)
            .strokePath();
        }
        g.lineStyle(4, 0xfff0b0, 1);
        g.beginPath()
          .moveTo(x, y - r * 0.3)
          .lineTo(
            x + Math.cos(this.clock * (e.ai?.phase === 2 ? 3 : 1.5)) * r,
            y - r * 0.3 + Math.sin(this.clock * (e.ai?.phase === 2 ? 3 : 1.5)) * r,
          )
          .strokePath();
        core(r * 0.2);
        break;
      case 'hollow_choir':
        g.fillStyle(c(0x1a1530));
        g.fillCircle(x, y - r * 0.3, r * 1.4);
        g.lineStyle(3, 0xd6c2ff, 0.9);
        g.strokeCircle(x, y - r * 0.3, r * 1.4);
        core(r * 0.5);
        break;
      case 'sovereign':
        g.fillStyle(c(0x2b1d4a));
        g.fillCircle(x, y - r * 0.3, r * 1.15);
        g.lineStyle(4, 0xe9c8ff, 0.9);
        for (let i = 0; i < 3; i++) g.strokeCircle(x, y - r * 0.3, r * (1.2 + i * 0.22) + 3 * Math.sin(this.clock * 2 + i));
        core(r * 0.5);
        if (X.shield) {
          g.lineStyle(5, 0x9fe6ff, 0.8);
          g.strokeCircle(x, y - r * 0.3, r * 1.5);
        }
        break;
      default:
        g.fillStyle(ac);
        g.fillCircle(x, y - r * 0.3, r);
    }
  }
  private part(g: Phaser.GameObjects.Graphics, e: Enemy, ac: number, flash: boolean) {
    const r = e.radius,
      x = e.x,
      y = e.y,
      role = e.part!.role,
      c = (v: number) => (flash ? 0xffffff : v),
      f = Math.max(0, e.hp / e.maxHp);
    g.lineStyle(3, 0x0a0a14, 1);
    if (role === 'decoy') return this.boss(g, e, ac, flash);
    if (role === 'anchor') {
      g.fillStyle(c(0x6a4fa8));
      g.fillTriangle(x, y - r * 1.8, x + r, y + r * 0.3, x - r, y + r * 0.3);
      g.lineStyle(2, 0xe9c8ff, 1);
      g.strokeTriangle(x, y - r * 1.8, x + r, y + r * 0.3, x - r, y + r * 0.3);
    } else if (role === 'arm') {
      g.fillStyle(c(0x3b2a66));
      g.fillRoundedRect(x - r, y - r * 1.4, r * 2, r * 2.4, 10);
      g.lineStyle(3, 0xe9c8ff, 0.9);
      g.strokeRoundedRect(x - r, y - r * 1.4, r * 2, r * 2.4, 10);
    } else if (role === 'head') {
      g.fillStyle(c(0xe9c8ff));
      g.fillTriangle(x - r, y - r * 0.6, x + r, y - r * 0.6, x, y + r * 0.9);
      g.lineStyle(2, 0xffffff, 1);
      g.strokeTriangle(x - r, y - r * 0.6, x + r, y - r * 0.6, x, y + r * 0.9);
    } else if (role === 'line') {
      g.fillStyle(c(0xd6c2ff));
      g.fillRect(x - r * 0.35, y - r * 2, r * 0.7, r * 2.6);
      g.fillTriangle(x - r * 0.7, y - r * 2, x + r * 0.7, y - r * 2, x, y - r * 2.7);
    } else if (role === 'cone') {
      g.fillStyle(c(0xb89cff));
      g.fillTriangle(x - r * 1.2, y + r * 0.5, x + r * 1.2, y + r * 0.5, x, y - r * 1.8);
    } else {
      g.lineStyle(5, c(0xe6d8ff), 1);
      g.strokeCircle(x, y - r * 0.4, r);
      g.strokeCircle(x, y - r * 0.4, r * 0.55);
    }
    const w = r * 2.2;
    g.fillStyle(0x000000, 0.75);
    g.fillRect(x - w / 2, y - r * 2.1, w, 5);
    g.fillStyle(0xe9c8ff, 1);
    g.fillRect(x - w / 2, y - r * 2.1, w * f, 5);
  }
  destroy() {
    this.pops.forEach(p => p.im.destroy());
    for (const im of this.imgs.values()) im.destroy();
    for (const d of this.dmgImgs.values()) d.destroy();
    this.ghosts.forEach(g => g.im.destroy());
    this.nul.destroy();
    this.haz.destroy();
    this.hazA.destroy();
    this.act.destroy();
    this.fxg.destroy();
  }
}
