/** Kai combat identity, presentation: form-specific auto-attack contacts, the charge / lunge / contact / detonation visuals of the signature techniques, Primal Overdrive's spectral dragon (mantle, claws, jaws, ground sigil, trails) and Form Shift bursts. Reads sim state + events only; the art is the ImageGen set in public/art/fx/kai-o. */
import Phaser from 'phaser';
import type { AbilityEvent, GameState } from '../../sim/GameState';
import { OverdriveDragon } from './kaiDragon';
import { p03FxKey } from './flightFx';
import { coreFxFolder } from './coreFx';
import { SignatureFx } from './kai/signatureFx';

export const KO_FORM = ['', 'flare', 'comet', 'still'] as const;
export const KO_NAMES = (['flare', 'comet', 'still'] as const).flatMap(f => (['dragon', 'claw', 'orb', 'burst', 'head', 'sigil', 'jet', 'shift', 'limb', 'tail'] as const).flatMap(k => [0, 1, 2, 3].map(i => `${f}_${k}${i}`)));
export const koKey = (n: string) => `ko-${n}`; export const koUrl = (n: string) => `/art/fx/kai-o/${n}.png`;
const COL = [0, 0xffa83a, 0xffd93a, 0xdfeaff] as const;
interface Pop { im: Phaser.GameObjects.Image; t: number; dur: number; frames: string[]; w: number; w1: number; a: number; vx: number; vy: number; flat: boolean; spin: number }
export interface CombatFxInput { dt: number; state: GameState; hero: Phaser.GameObjects.Sprite; hand: { m: { x: number; y: number } } | null; scale: number; reduced: boolean; running: boolean; dead: boolean; crowded: boolean; /** the hero sprite's facing, so the dragon looks the same way Kai does */ facing?: string }

export class KaiCombatFx {
  private pops: Pop[] = []; private g: Phaser.GameObjects.Graphics; private readonly dragon: OverdriveDragon; private readonly sig: SignatureFx; private sigil: Phaser.GameObjects.Image;
  private last = 0; private clock = 0; private dragonA = 0; private lx = 0; private ly = 0; private side = 1; private trailClock = 0; private fresh = true; private dashWas = false; private px = 0; private py = 0;
  constructor(private readonly scene: Phaser.Scene) {
    const blank = 'kp-blank'; if (!scene.textures.exists(blank)) scene.textures.createCanvas(blank, 2, 2)!.refresh();
    this.g = scene.add.graphics().setDepth(11.6).setBlendMode(Phaser.BlendModes.ADD);
    this.dragon = new OverdriveDragon(scene);
    this.sig = new SignatureFx(scene);
    this.sigil = scene.add.image(0, 0, blank).setBlendMode(Phaser.BlendModes.ADD).setDepth(3.7).setVisible(false);
  }
  private has(n: string) { return this.scene.textures.exists(koKey(n)); }
  private pop(frames: string[], x: number, y: number, w: number, w1: number, dur: number, o: { a?: number; rot?: number; depth?: number; flat?: boolean; vx?: number; vy?: number; ox?: number; oy?: number; spin?: number } = {}) {
    if (this.pops.length >= 36 || !frames.length || !this.has(frames[0])) return;
    const im = this.scene.add.image(x, y, koKey(frames[0])).setBlendMode(Phaser.BlendModes.ADD).setDepth(o.depth ?? 11.5).setRotation(o.rot ?? 0).setOrigin(o.ox ?? 0.5, o.oy ?? 0.5).setAlpha(0);
    this.pops.push({ im, t: 0, dur, frames, w, w1, a: o.a ?? 1, vx: o.vx ?? 0, vy: o.vy ?? 0, flat: !!o.flat, spin: o.spin ?? 0 });
  }
  private fr = (f: number, kind: string, from = 0, to = 3) => { const out: string[] = []; for (let i = from; i <= to; i++) out.push(`${KO_FORM[f]}_${kind}${i}`); return out; };
  private shake(ms: number, k: number, reduced: boolean) { if (!reduced) this.scene.cameras.main.shake(ms, k); }

  private readonly ci: Phaser.GameObjects.Image[] = []; private cu = 0;
  private cfx: { f: string; n: string; t: number; dur: number; x: number; y: number; s0: number; s1: number; a: number; depth: number; ox: number; rot: number; spin: number }[] = [];
  /** P03 core painting one-shot for the signature (core-kai-f1 gold for Forms I and II, core-kai-f3 silver for Form III) */
  private one(ff: number, n: string, x: number, y: number, s0: number, s1: number, dur: number, a: number, depth: number, rot = 0, ox = 0.5, spin = 0) { if (this.cfx.length < 16) this.cfx.push({ f: coreFxFolder('kai', ff), n, t: 0, dur, x, y, s0, s1, a, depth, ox, rot, spin }); }
  private coreDraw(dt: number) {
    this.cu = 0;
    for (let i = this.cfx.length - 1; i >= 0; i--) {
      const q = this.cfx[i]; q.t += dt; const u = q.t / q.dur; if (u >= 1) { this.cfx.splice(i, 1); continue; }
      const key = p03FxKey(q.f, q.n); if (!this.scene.textures.exists(key)) continue;
      let im = this.ci[this.cu]; if (!im) { if (this.ci.length >= 16) break; im = this.scene.add.image(0, 0, key).setBlendMode(Phaser.BlendModes.ADD); this.ci.push(im); }
      this.cu++; const k = q.s0 + (q.s1 - q.s0) * (1 - (1 - u) ** 3); q.rot += q.spin * dt;
      im.setTexture(key).setOrigin(q.ox, 0.5).setVisible(true).setDepth(q.depth).setPosition(Math.round(q.x), Math.round(q.y)).setScale(k).setAlpha(Math.min(1, q.a * (u < 0.1 ? u / 0.1 : 1 - ((u - 0.1) / 0.9) ** 1.4))).setRotation(q.rot);
    }
    for (let i = this.cu; i < this.ci.length; i++) this.ci[i].setVisible(false);
  }
  private onEvent(e: AbilityEvent, o: CombatFxInput) {
    const sc = o.scale / 0.5, red = o.reduced, p = o.state.player, f = Math.max(1, p.form), od = p.odT > 0;
    const n = e.n ?? 0;
    switch (e.kind) {
      case 'kai_auto': {
        if (e.tx !== undefined && (n & 16) === 0) { const ff = p.form, tx = e.tx, ty = e.ty ?? e.y, a = Math.atan2(ty - e.y, tx - e.x), fin = (n & 32) !== 0; this.one(ff, 'head', tx, ty - 14 * sc, 0.07, fin ? 0.2 : 0.13, fin ? 0.26 : 0.18, 0.9, 10.95, a, 0.93); if (!red) this.one(ff, 'spark', tx, ty - 14 * sc, 0.08, 0.14, 0.14, 0.9, 11.0, a + (Math.random() - 0.5) * 1.2, 0.05); if (fin) this.one(ff, 'nova', tx, ty + 4, 0.06, 0.24, 0.32, 0.75, 3.85); }
        if (od) this.dragon.strike(e.tx ?? e.x, e.ty ?? e.y, (n & 32) !== 0 ? 1.4 : 0.8);
        const form = (n >> 2) & 3, tx = e.tx ?? e.x, ty = e.ty ?? e.y, fin = (n & 32) !== 0, ranged = (n & 16) !== 0, chain = (n & 128) !== 0, ff = form || 0;
        if (chain) { this.bolt(e.x, e.y, tx, ty, COL[2]); this.pop(this.fr(2, 'burst', 0, 1), tx, ty, 50 * sc, 80 * sc, 0.2); break; }
        if (ff === 0) { if (!ranged) this.ring(tx, ty, 0xbfeaff, (fin ? 90 : 50) * sc, 0.25); break; }   // base keeps the bare-knuckle read: a clean contact ring
        const big = fin ? 1.9 : 1;
        if (ranged) { if (ff === 3) this.ring(tx, ty, COL[3], 80 * sc, 0.35, true); else this.pop(this.fr(ff, 'burst', 0, 1), tx, ty, 40 * sc, 70 * sc, 0.22, { a: 0.8 }); break; }
        this.pop(this.fr(ff, 'burst', 0, 2), tx, ty - 6 * sc, 46 * sc * big, 92 * sc * big, fin ? 0.34 : 0.24, { rot: Math.random() * 6.28, a: 0.9 });
        if (fin && !red) { const a = Math.atan2(ty - e.y, tx - e.x); this.pop(this.fr(ff, 'claw', 0, 3), tx, ty, 80 * sc * (od ? 1.5 : 1), 130 * sc * (od ? 1.5 : 1), 0.3, { rot: a + 0.2, a: od ? 0.5 : 0.7 }); }
        if (ff === 2 && !red) this.ring(tx, ty, COL[2], 95 * sc, 0.28);
        if (ff === 3) this.pop(this.fr(3, 'shift', 1, 2), tx, ty, 50 * sc, 100 * sc, 0.28, { a: 0.7 });
        if (fin) this.shake(60, 0.0014, red);
        if (od && !red) { const a = Math.atan2(ty - e.y, tx - e.x); this.pop(this.fr(ff, 'claw', 0, 3), tx, ty, 80 * sc, 130 * sc, 0.3, { rot: a, a: 0.4 }); }
        break;
      }
      case 'sig_release': if (od) this.dragon.strike(e.tx ?? e.x, e.ty ?? e.y, 1.4); break;
      case 'sig_hit': if (od && !red) { const ff = (n >> 3) & 3 || f; this.pop(this.fr(ff, 'claw', 0, 3), e.x, e.y, 136 * sc, 204 * sc, 0.4, { rot: -0.6, a: 0.8 }); } break;
      case 'od_start': {
        this.pop(this.fr(f, 'sigil', 0, 3), e.x, e.y + 8, 80 * sc, 520 * sc, 1.0, { flat: true, depth: 3.8, a: 1 });
        this.pop(this.fr(f, 'shift', 0, 3), e.x, e.y - 40 * sc, 90 * sc, 260 * sc, 0.45, { a: 0.8, depth: 9.6 });   // P03: the merge climax frames Kai instead of covering the field
        this.ring(e.x, e.y, COL[f], 560 * sc, 0.7); this.shake(320, 0.006, red); this.dragonA = Math.max(this.dragonA, 0.05); this.dragon.strike(e.x + 40 * sc, e.y - 40 * sc, 1.2); break;
      }
      // P03: flight launch, wake and landing are drawn by the shared FlightFx layer (flightFx.ts)
      case 'od_end': this.ring(e.x, e.y, COL[f], 220 * sc, 0.4); break;
      case 'form_shift': this.pop(this.fr(Math.max(1, n), 'shift', 0, 3), e.x, e.y - 36 * sc, 80 * sc, 340 * sc, 0.55, { a: 1 }); this.ring(e.x, e.y, COL[Math.max(1, n)], 280 * sc, 0.45); this.shake(160, 0.003, red); break;
      case 'beam_fire': case 'comet_fire': case 'rift_fire': case 'dragon_launch': {
        if (!od) break; const c = o.state.cast, a = c ? Math.atan2(c.dirY, c.dirX) : 0, h = o.hand?.m ?? e;
        this.pop(this.fr(f, 'head', 0, 3), h.x, h.y, 150 * sc, 260 * sc, 0.5, { rot: a, ox: 0.15, a: 0.95 }); break;
      }
      case 'sphere_burst': case 'meteor_beat': case 'flare_pillar': case 'crucible_final': case 'form3_dash': if (od && !red) this.pop(this.fr(f, 'claw', 0, 3), e.x, e.y, 120 * sc, 220 * sc, 0.4, { rot: -0.5, a: 0.9 }); break;
      default: break;
    }
  }
  private ring(x: number, y: number, tint: number, size: number, dur: number, flat = true) {
    const f = tint === COL[3] ? 3 : tint === COL[2] ? 2 : 1; const fr = this.fr(f, 'sigil', 0, 3);
    if (!this.has(fr[0])) return; this.pop([fr[Math.floor(Math.random() * 4)]], x, y + 8, size * 0.35, size, dur, { flat, depth: 3.8, a: 0.75 });
  }
  private bolt(x0: number, y0: number, x1: number, y1: number, col: number) {
    let px = x0, py = y0; const nx = -(y1 - y0), ny = x1 - x0, nl = Math.hypot(nx, ny) || 1;
    for (let i = 1; i <= 5; i++) { const u = i / 5, off = i === 5 ? 0 : (Math.random() - 0.5) * 14, qx = x0 + (x1 - x0) * u + nx / nl * off, qy = y0 + (y1 - y0) * u + ny / nl * off; this.pend.push([px, py, qx, qy, col]); px = qx; py = qy; }
  }
  private pend: [number, number, number, number, number][] = []; private pendT = 0;

  update(o: CombatFxInput) {
    const dt = o.running ? o.dt : 0, s = o.state, p = s.player, f = Math.max(1, p.form), sc = o.scale / 0.5, h = o.hero; this.clock += dt;
    this.g.clear();
    for (const e of s.abilityEvents) if (e.id > this.last) { this.last = e.id; if (!o.dead) { this.onEvent(e, o); if (e.kind.startsWith('sig_')) this.sig.onEvent(e, s, sc, o.reduced); } }
    // transient pops (flipbooks)
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const q = this.pops[i]; q.t += dt; const u = q.t / q.dur; if (u >= 1) { q.im.destroy(); this.pops.splice(i, 1); continue; }
      const key = koKey(q.frames[Math.min(q.frames.length - 1, Math.floor(u * q.frames.length))]); if (q.im.texture.key !== key && this.scene.textures.exists(key)) q.im.setTexture(key);
      const w = q.w + (q.w1 - q.w) * (1 - (1 - u) ** 2), k = w / q.im.width; q.im.setScale(k, q.flat ? k : k).setAlpha(q.a * (u < 0.1 ? u / 0.1 : 1 - ((u - 0.1) / 0.9) ** 1.5)); if (q.spin) q.im.rotation += q.spin * dt; q.im.x += q.vx * dt; q.im.y += q.vy * dt;
    }
    this.pendT -= dt; if (this.pend.length) { for (const l of this.pend) { this.g.lineStyle(7, l[4], 0.3).lineBetween(l[0], l[1], l[2], l[3]); this.g.lineStyle(2.5, 0xffffff, 0.95).lineBetween(l[0], l[1], l[2], l[3]); } if (this.pendT <= 0) { this.pend = []; this.pendT = 0.08; } }
    const active = !o.dead && p.form > 0 && s.hero === 'kai';
    // ---- Skybreaker: propulsion plume under the lifted body
    /* P03: the flight jet moved to FlightFx (it was placed from the old p.air lift and duplicated the shared wake) */
    const c = s.cast;
    this.sig.update(dt, s, o.hand?.m ?? null, h.x, h.y, sc, o.reduced, active);
    // ---- Primal Overdrive: the spectral dragon coils around Kai, follows with lag, leans into movement
    const od = active && p.odT > 0, want = od ? (p.odT < 1.2 ? 0.9 * (p.odT / 1.2) : 0.9) : 0; this.dragonA += (want - this.dragonA) * Math.min(1, dt * 5);
    if (this.fresh) { this.lx = h.x; this.ly = h.y; this.px = h.x; this.py = h.y; this.fresh = false; }
    const vx = dt > 0 ? (h.x - this.px) / dt : 0, vy = dt > 0 ? (h.y - this.py) / dt : 0, sp = Math.hypot(vx, vy); this.px = h.x; this.py = h.y;
    this.lx += (h.x - this.lx) * Math.min(1, dt * 11); this.ly += (h.y - this.ly) * Math.min(1, dt * 11);
    if (Math.abs(vx) > 40) this.side += ((vx > 0 ? 1 : -1) - this.side) * Math.min(1, dt * 7); else if (c?.kind === 'signature' || s.hx.strike) this.side += ((s.aim.x >= 0 ? 1 : -1) - this.side) * Math.min(1, dt * 3);
    const dm = o.facing === 'east' ? { x: 1, y: 0 } : o.facing === 'west' ? { x: -1, y: 0 } : o.facing === 'north' ? { x: 0, y: -1 } : o.facing === 'south' ? { x: 0, y: 1 } : (s.aim.x || s.aim.y) ? s.aim : { x: 1, y: 0 };
    this.dragon.update({ dt, clock: this.clock, x: h.x, y: h.y, sc, form: f as 1 | 2 | 3, amount: this.dragonA / 0.9, vx, vy, aimX: dm.x, aimY: dm.y, fly: p.flyT > 0, dash: p.dashRemaining > 0, reduced: o.reduced, crowded: o.crowded });
    if (this.dragonA > 0.02) {
      // sigil under the feet, pulsing
      const sk = `${KO_FORM[f]}_sigil${Math.floor(this.clock * 5) % 4}`; if (this.has(sk)) this.sigil.setTexture(koKey(sk)).setVisible(true).setPosition(Math.round(h.x), Math.round(h.y + 2)).setScale((120 * sc * (1 + 0.06 * Math.sin(this.clock * 4))) / this.sigil.width).setAlpha(this.dragonA * 0.32);
      // movement: claw-mark streaks behind Kai
      this.trailClock -= dt; if (sp > 120 && this.trailClock <= 0 && !o.reduced) { this.trailClock = 0.11; const a = Math.atan2(vy, vx); this.pop(this.fr(f, 'claw', 0, 3), h.x - Math.cos(a) * 24, h.y - 30 * sc - Math.sin(a) * 24, 70 * sc, 120 * sc, 0.3, { rot: a + 0.15, a: 0.3, ox: 1, oy: 0.5, depth: 9.0 }); }
      if (p.dashRemaining > 0 && !this.dashWas && !o.reduced) this.pop(this.fr(f, 'head', 0, 3), h.x, h.y - 30 * sc, 120 * sc, 220 * sc, 0.35, { rot: Math.atan2(p.dashDy, p.dashDx), ox: 0.2, a: 0.8 });
    } else { this.sigil.setVisible(false); }
    this.dashWas = p.dashRemaining > 0; this.coreDraw(dt);
  }
  destroy() { for (const im of this.ci) im.destroy(); for (const q of this.pops) q.im.destroy(); this.g.destroy(); this.dragon.destroy(); this.sig.destroy(); this.sigil.destroy(); }
}
