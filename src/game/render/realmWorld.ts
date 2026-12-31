/** B22 INTERIM ART: the two realm arenas, the six realm enemies and the seven new bosses are drawn procedurally here (Phaser Graphics) until ImageGen / Blender sprite sets ship. Everything is a pure read of the authoritative sim state; nothing here decides damage. The hazard drawing follows the exact hit shapes (circle / cone / lane / rect) so what is drawn is what hurts. */
import { RealmFoes } from './realm/RealmFoes';
import { RiftFx } from './realm/RiftFx';
import { isPainted } from '../../characters/painted';
import Phaser from 'phaser';
import type { FlashTrack } from './hitFlash';
import { drawSignature, signatureOf, type Signature } from '../../presentation/rush/advancedFx';
import { ARENAS } from '../../content/arenas';
import type { GameState, Hazard } from '../../sim/GameState';
import { ENEMIES, isBoss, isRealmKind, isRival, type BossKind, type MobKind } from '../../content/enemies';
import { finisherFor, formKey } from '../../presentation/rush/edgePalette';
import { slotPlayer } from '../../sim/CoopSystem';
import { grayKey } from './vexTint';
import { teleCircle, teleCone, teleLane, teleLayers } from './teleDraw';
import { TE_HEROES } from './te/stage';
const TE_B22: ReadonlySet<string> = new Set(['mark', 'seal_blast', 'sever', 'parry']);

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
  readonly foes = new RealmFoes(this);
  private readonly rift: RiftFx;
  private readonly haz: Phaser.GameObjects.Graphics;
  private readonly hazA: Phaser.GameObjects.Graphics;
  private readonly act: Phaser.GameObjects.Graphics;
  private readonly fxg: Phaser.GameObjects.Graphics;
  private finisherAt = -9;
  bursts: Burst[] = [];
  private evCur = 0;
  private enemyCur = 0;
  lastHp = new Map<number, number>();
  flashes = new Map<number, FlashTrack>();
  clock = 0;
  readonly scene: Phaser.Scene;
  readonly nul: Phaser.GameObjects.Graphics;
  readonly imgs = new Map<number, Phaser.GameObjects.Image>();
  used = new Set<number>();
  private shiftId = -1;
  private popCur = 0;
  private pops: { im: Phaser.GameObjects.Image; t: number; dur: number; size: number; rise: number; fixed?: boolean }[] = [];
  prevPos = new Map<number, { x: number; y: number }>();
  private ghosts: { dk?: string; im: Phaser.GameObjects.Image; t: number; dur: number }[] = [];
  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.rift = new RiftFx(scene);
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
      if (h.tag === 'mortar_fire' || drawnByClassic(s, h)) continue;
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
    const ownUlt = isPainted(s.hero); // P03-05: these ultimates are drawn by UltFx in their own art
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
          ? 'fx_ult0'
          : (POP_ICON[ev.kind] ?? (/dawn/.test(ev.kind) ? 'relic_1' : ev.kind === 'ult_start' ? 'ult_0' : null));
      if (ic && this.scene.textures.exists(`b22-${ic}`)) {
        const fxp = ic.startsWith('fx_'),
          big = ic.startsWith('ult');
        const im = this.scene.add
          .image(ev.x, ev.y - (fxp ? 0 : 36), `b22-${ic}`)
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
      this.foes.actor(ag, e);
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
    this.rift.update(s, dt, this.clock, reduced);
  }
  /** B23: a boss's real HP fraction and phase pick a damage decal (moderate / severe) drawn with the sprite's own transform; cosmetic only, never targetable. */
  dmgImgs = new Map<number, Phaser.GameObjects.Image>();
  destroy() {
    this.rift.destroy();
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
