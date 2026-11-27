/** The Fracture Tactics battle scene. It never decides anything: it plays the ordered events the engine produced, group by group, with the real hero sheets (moves.ts), procedural enemy motion (named poses for the Warden) and Rush effect sprites. Damage numbers, HP, Energy and statuses reach the display model only as each hit lands. */
import Phaser from 'phaser';
import { registerContourFilter } from '../../game/render/contourFilter';
import { ASSET_BASE } from '../../app/assetBase';
import { ABILITIES, ENEMIES, HEROES, STATUSES } from '../content';
import type { AbilityDef, BattleEvent } from '../core/types';
import type { BattleController } from './BattleController';
import { txPlay } from './audio';
import { CHOREO, EXTRA_FX, SPEAR_FALL, STATUS_FX, fxFiles, fxKeysFor, isPainted, isSequence } from './choreo';
import { centroid, heroMove, retreat, type Ctx, type DodgeEv, type HitEv } from './moves';
import { CLIPS_USED, ENEMY_ART, EnemyView, HERO_ART, HeroView, SH, SW, clipSheet, enemyKey, heroSheetKey, heroUrl, parseClips, type ClipSet } from './views';

const ENEMY_FX = ['aimline', 'bolt-hit', 'bolt', 'chevron', 'circle-slam', 'circle-warn', 'death-burst', 'hit-spark'];
/** Heroes front to back. A lone hero stands centre stage; a party stays above the HUD cards. */
const SLOTS = { h1: [{ x: 300, y: 512 }], h2: [{ x: 348, y: 486 }, { x: 196, y: 448 }], h3: [{ x: 392, y: 484 }, { x: 262, y: 436 }, { x: 130, y: 482 }], foe1: [{ x: 900, y: 540 }], foe2: [{ x: 840, y: 518 }, { x: 990, y: 556 }], foe3: [{ x: 775, y: 492 }, { x: 935, y: 556 }, { x: 1090, y: 498 }], foe4: [{ x: 742, y: 486 }, { x: 872, y: 556 }, { x: 1012, y: 488 }, { x: 1142, y: 556 }] };
/** how each foe move is staged */
const FOE_FX: Record<string, string> = { claw_rake: 'e_melee', rending_lunge: 'e_lunge', crystal_bolt: 'e_bolt', shard_volley: 'e_volley', guard_smash: 'w_smash', shard_spear: 'w_spear', fracture_quake: 'w_quake', crushing_charge: 'w_charge' };
const GOLD = 0xffd98a, TEAL = 0x5fe3d6, RED = 0xff5a4a;
const FONT = 'Bahnschrift, Segoe UI, Arial, sans-serif';
type Box = { x0: number; x1: number; y0: number; y1: number };
const END_OF_GROUP = new Set(['turn_start', 'action', 'reaction_prompt', 'end', 'battle_start', 'intent']);
/** hits that follow an action (shown after its own strikes) */
const extra = (h: HitEv) => !!(h.counter || h.dot || h.det || h.consume || h.echo || h.pulse || h.execute);

export class BattleScene extends Phaser.Scene {
  readonly heroes = new Map<string, HeroView>(); readonly foes = new Map<string, EnemyView>(); private clips = new Map<string, ClipSet[]>();
  private busy = false; private dead = false; private sp = 1; private ringG!: Phaser.GameObjects.Graphics; private uiG!: Phaser.GameObjects.Graphics;
  private overhead = new Map<string, { name: Phaser.GameObjects.Text; plate: Phaser.GameObjects.Text; icon: Phaser.GameObjects.Image; stat: Phaser.GameObjects.Text }>();
  private foeProps = new Map<string, Map<string, Phaser.GameObjects.Sprite>>();
  private light!: Phaser.GameObjects.Image; private cam!: Phaser.Cameras.Scene2D.Camera; private focusP = { z: 1, x: SW / 2, y: SH / 2 }; private actingId: string | null = null; private marker!: Phaser.GameObjects.Ellipse;
  private carry: { ab: AbilityDef; actor: string; targets: string[] } | null = null; private ready = false; private clock = 0;
  constructor(private readonly ctl: BattleController) { super({ key: 'TacticsBattle' }); }

  /* ------------------------------------------------------------------ loading */
  private party() { return this.ctl.state.actors.filter(a => a.side === 'hero'); }
  private foeActors() { return this.ctl.state.actors.filter(a => a.side === 'enemy'); }
  private kitIds() { return this.party().flatMap(a => HEROES[a.defId].forms.flatMap(f => f.abilities)); }
  private fxKeys() { return fxKeysFor(this.party().map(a => a.defId), this.kitIds()); }
  preload() {
    const L = this.load, B = ASSET_BASE; L.setPath('');
    L.image('tx-bg', `${B}art/tactics/gloam_bg.webp`); L.image('tx-light', `${B}art/tactics/light_overlay.webp`);
    for (const k of this.fxKeys()) for (const [key, path] of fxFiles(k)) L.image(key, `${B}${path}`);
    for (const n of ENEMY_FX) L.image(`ef-${n}`, `${B}art/enemies/fx/${n}.png`);
    const foeAbilities = this.foeActors().flatMap(a => ENEMIES[a.defId].abilities);
    for (const n of new Set([...this.kitIds(), ...foeAbilities].map(id => ABILITIES[id].icon))) L.image(`ic-${n}`, `${B}ui/icons/${n}.png`);
    for (const a of this.party()) HERO_ART[a.defId].forEach((f, i) => L.json(`tx-m-${a.defId}${i}`, `${B}art/${f}/east/manifest.json`));
    for (const id of new Set(this.foeActors().map(a => ENEMIES[a.defId].art))) L.json(`tx-json-${id}`, `${B}${ENEMY_ART[id].json}`);
    L.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (f: Phaser.Loader.File) => console.error(`[tactics] failed to load ${f.key} (${f.url})`));
  }
  create() {
    for (const a of this.party()) {
      const sets = HERO_ART[a.defId].map((_, i) => parseClips(this.cache.json.get(`tx-m-${a.defId}${i}`))); this.clips.set(a.defId, sets);
      sets.forEach((set, form) => { for (const clip of CLIPS_USED) { const c = set[clip]; if (c) this.load.spritesheet(heroSheetKey(a.defId, form, clip), heroUrl(a.defId, form, clipSheet(c)), { frameWidth: c.fw, frameHeight: c.fh, endFrame: c.frames - 1 }); } });
    }
    for (const id of new Set(this.foeActors().map(a => ENEMIES[a.defId].art))) { const j = this.cache.json.get(`tx-json-${id}`) as { frame_width: number; frame_height: number; frames: number }; this.load.spritesheet(enemyKey(id), `${ASSET_BASE}${ENEMY_ART[id].sheet}`, { frameWidth: j.frame_width, frameHeight: j.frame_height, endFrame: j.frames - 1 }); }
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.build()); this.load.start();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.dead = true; });
  }
  private build() {
    if (this.dead) return;
    this.cam = this.cameras.main; this.cam.setBackgroundColor('#070d12'); registerContourFilter(this.game);
    for (const k of this.fxKeys()) if (isSequence(k) && !this.anims.exists(`${k}-seq`)) this.anims.create({ key: `${k}-seq`, frames: fxFiles(k).filter(([key]) => this.textures.exists(key)).map(([key]) => ({ key })), frameRate: 12, repeat: -1 });
    this.add.image(SW / 2, SH / 2 + 4, 'tx-bg').setDisplaySize(SW * 1.1, SH * 1.1).setScrollFactor(0.9).setDepth(0).setTint(0xd8e4e4);
    const heroes = this.party(), foes = this.foeActors();
    const hs = heroes.length === 1 ? SLOTS.h1 : heroes.length === 2 ? SLOTS.h2 : SLOTS.h3;
    heroes.forEach((a, i) => { const p = hs[i]; this.heroes.set(a.id, new HeroView(this, a.id, a.defId, this.clips.get(a.defId)!, p.x, p.y, 'ab/dome', () => this.sp, a.form)); });
    const fs = foes.length === 1 ? SLOTS.foe1 : foes.length === 2 ? SLOTS.foe2 : foes.length === 3 ? SLOTS.foe3 : SLOTS.foe4;
    foes.forEach((a, i) => { const art = ENEMIES[a.defId].art, cfg = ENEMY_ART[art], j = this.cache.json.get(`tx-json-${art}`) as { frames: number; fps: number }, p = fs[i]; this.foes.set(a.id, new EnemyView(this, a.id, art, cfg, p.x, p.y, a.hp, j.frames, j.fps, () => this.sp)); this.makeOverhead(a.id, a.name); });
    this.light = this.add.image(0, 0, 'tx-light').setOrigin(0, 0).setDisplaySize(SW * 0.64 * 1.04, SH * 0.74 * 1.04).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(30).setScrollFactor(1.08);
    this.uiG = this.add.graphics().setDepth(40); this.ringG = this.add.graphics().setDepth(45);
    this.marker = this.add.ellipse(0, 0, 150, 34).setStrokeStyle(3, GOLD, 0.9).setFillStyle(GOLD, 0.08).setDepth(3).setVisible(false);
    this.motes(); this.ready = true; this.syncAll(); this.ctl.ready();
  }
  private motes() { if (this.ctl.settings.reduced) return; for (let i = 0; i < 22; i++) { const m = this.add.image(Phaser.Math.Between(0, SW), Phaser.Math.Between(120, SH - 40), 'ab/flash').setBlendMode(Phaser.BlendModes.ADD).setScale(0.05 + Math.random() * 0.06).setAlpha(0).setDepth(31); this.tweens.add({ targets: m, y: m.y - 80 - Math.random() * 90, x: m.x + 30 - Math.random() * 60, alpha: { from: 0, to: 0.55 }, duration: 3600 + Math.random() * 3200, delay: Math.random() * 4000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); } }

  /* ------------------------------------------------------------------ small tools (shared with moves.ts) */
  T(ms: number) { return ms * this.sp; }
  wait(ms: number): Promise<void> { return new Promise(res => { if (this.dead) { res(); return; } this.time.delayedCall(this.T(ms), res); }); }
  tw(targets: object | object[], props: Record<string, unknown>, ms: number, ease = 'Sine.easeOut'): Promise<void> { return new Promise(res => { if (this.dead) { res(); return; } this.tweens.add({ targets, ...props, duration: this.T(ms), ease, onComplete: () => res() }); }); }
  hero(id: string) { return this.heroes.get(id)!; } foe(id: string) { return this.foes.get(id)!; }
  viewPos(id: string): { x: number; y: number } { const h = this.heroes.get(id); if (h) return h.chest; const f = this.foes.get(id)!; return f.center; }
  /** One effect sprite by key; four-frame effects animate. */
  img(key: string, x: number, y: number, o: { w?: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number; add?: boolean } = {}): Phaser.GameObjects.Sprite {
    const seq = isSequence(key), im = this.add.sprite(x, y, seq ? `${key}#0` : key); if (seq && this.anims.exists(`${key}-seq`)) im.play(`${key}-seq`);
    im.setOrigin(o.ox ?? 0.5, o.oy ?? 0.5).setAlpha(o.a ?? 1).setRotation(o.rot ?? 0).setDepth(o.depth ?? 35); if (o.add !== false && !isPainted(key)) im.setBlendMode(Phaser.BlendModes.ADD); if (o.tint) im.setTint(o.tint); if (o.w) im.setScale(o.w / this.fxWidth(key, im)); return im;
  }
  /** the widest frame of an effect, so an animated one never swells past the size asked for */
  private fxWidth(key: string, im: Phaser.GameObjects.Sprite) { return Math.max(1, ...(isSequence(key) ? fxFiles(key).filter(([k]) => this.textures.exists(k)).map(([k]) => this.textures.get(k).getSourceImage().width) : [im.width])); }
  /** a short flash sprite that fades out and removes itself */
  blip(key: string, x: number, y: number, o: { w?: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number } = {}, ms = 260) { const im = this.img(key, x, y, o); this.tweens.add({ targets: im, alpha: 0, duration: this.T(ms), onComplete: () => im.destroy() }); return im; }
  /** an effect sprite that grows from w0 to w1 while fading out */
  async pulse(key: string, x: number, y: number, o: { w0: number; w1: number; ms: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number; ease?: string }) {
    const im = this.img(key, x, y, { w: o.w0, a: o.a ?? 1, tint: o.tint, rot: o.rot, ox: o.ox, oy: o.oy, depth: o.depth }); const k = o.w1 / o.w0;
    await this.tw(im, { scaleX: im.scaleX * k, scaleY: im.scaleY * k, alpha: 0 }, o.ms, o.ease ?? 'Quad.easeIn'); im.destroy();
  }
  async fly(key: string, from: { x: number; y: number }, to: { x: number; y: number }, ms: number, o: { w?: number; tint?: number; arc?: number; rotate?: boolean } = {}) {
    const im = this.img(key, from.x, from.y, { w: o.w ?? 40, tint: o.tint, rot: o.rotate === false ? 0 : Math.atan2(to.y - from.y, to.x - from.x) }); const arc = o.arc ?? 0, p = { t: 0 };
    await new Promise<void>(res => { if (this.dead) { res(); return; } this.tweens.add({ targets: p, t: 1, duration: this.T(ms), ease: 'Sine.easeIn', onUpdate: () => im.setPosition(from.x + (to.x - from.x) * p.t, from.y + (to.y - from.y) * p.t - Math.sin(p.t * Math.PI) * arc), onComplete: () => res() }); }); im.destroy();
  }
  line(a: { x: number; y: number }, b: { x: number; y: number }, color: number, w: number, ms: number) {
    const g = this.add.graphics().setDepth(36).setBlendMode(Phaser.BlendModes.ADD); g.lineStyle(w * 2.4, color, 0.25).lineBetween(a.x, a.y, b.x, b.y); g.lineStyle(w, 0xffffff, 0.95).lineBetween(a.x, a.y, b.x, b.y);
    this.tweens.add({ targets: g, alpha: 0, duration: this.T(ms), onComplete: () => g.destroy() });
  }
  /** a tinted copy of the hero's current frame (afterimages and summons) */
  copyOf(h: HeroView, x: number, y: number, tint: number, alpha: number): Phaser.GameObjects.Sprite { const f = h.frameNow(); return this.add.sprite(x, y, f.key, f.frame).setOrigin(f.ox, f.oy).setTint(tint).setAlpha(alpha).setDepth(9 + y / 1000); }
  ghost(h: HeroView, ms: number, tint: number) { if (this.ctl.settings.reduced) return; const g = this.copyOf(h, h.x, h.y, tint, 0.55); this.tweens.add({ targets: g, alpha: 0, duration: this.T(ms), onComplete: () => g.destroy() }); }
  /** a one-frame colour flash (Phaser 4: FILL tint mode, then back to multiply) */
  flash(spr: Phaser.GameObjects.Sprite, color: number, ms = 70) { spr.setTint(color); spr.tintMode = Phaser.TintModes.FILL; this.time.delayedCall(ms, () => { spr.clearTint(); spr.tintMode = Phaser.TintModes.MULTIPLY; }); }
  camFlash(ms: number, r: number, g: number, b: number) { if (!this.ctl.settings.reduced) this.cam.flash(this.T(ms), r, g, b); }
  shake(ms: number, k: number) { if (!this.ctl.settings.reduced) this.cam.shake(this.T(ms), k); }
  /** the stage falls into shadow behind a spotlit hero; returns the release */
  dim(alpha: number, ms: number): () => void {
    const r = this.add.rectangle(SW / 2, SH / 2, SW * 1.4, SH * 1.4, 0x03060c, 0).setDepth(20).setScrollFactor(0); this.tweens.add({ targets: r, fillAlpha: alpha, duration: this.T(ms) });
    return () => { this.tweens.add({ targets: r, fillAlpha: 0, duration: this.T(420), onComplete: () => r.destroy() }); };
  }
  edgePreview(h: HeroView, form: number | null) { h.igniting = form; }
  get reducedEffects() { return this.ctl.settings.reduced; }
  /** Zoom toward a point, but never past the edge of the backdrop: the centre is clamped so no black ever shows. */
  focus(x: number, y: number, z: number, ms: number) { const cx = Phaser.Math.Clamp(x, SW / 2 / z, SW - SW / 2 / z), cy = Phaser.Math.Clamp(y, SH / 2 / z, SH - SH / 2 / z); return new Promise<void>(res => { if (this.dead) { res(); return; } this.tweens.add({ targets: this.focusP, z, x: cx, y: cy, duration: this.T(ms), ease: 'Sine.easeInOut', onUpdate: () => { this.cam.setZoom(this.focusP.z); this.cam.centerOn(this.focusP.x, this.focusP.y); }, onComplete: () => res() }); }); }
  private unfocus() { return this.focus(SW / 2, SH / 2, 1, 260); }
  float(x: number, y: number, text: string, o: { color?: string; size?: number; stroke?: string; ms?: number } = {}) {
    const t = this.add.text(x, y, text, { fontFamily: FONT, fontStyle: '700', fontSize: `${o.size ?? 26}px`, color: o.color ?? '#ffffff', stroke: o.stroke ?? '#10151c', strokeThickness: 5 }).setOrigin(0.5).setDepth(60);
    this.tweens.add({ targets: t, y: y - 52, alpha: { from: 1, to: 0 }, duration: this.T(o.ms ?? 900), ease: 'Cubic.easeOut', onComplete: () => t.destroy() }); return t;
  }
  banner(text: string, color = '#ffd98a', sub = '', size = 46) {
    const t = this.add.text(SW / 2, 196, text, { fontFamily: FONT, fontStyle: '700', fontSize: `${size}px`, color, stroke: '#0a0f14', strokeThickness: 8 }).setOrigin(0.5).setDepth(70).setScrollFactor(0).setAlpha(0).setScale(1.25);
    const u = sub ? this.add.text(SW / 2, 238, sub, { fontFamily: FONT, fontSize: '20px', color: '#cfe7ee', stroke: '#0a0f14', strokeThickness: 5 }).setOrigin(0.5).setDepth(70).setScrollFactor(0).setAlpha(0) : null;
    this.tweens.add({ targets: [t, ...(u ? [u] : [])], alpha: 1, scale: 1, duration: this.T(260), ease: 'Back.easeOut' }); this.time.delayedCall(this.T(1300), () => this.tweens.add({ targets: [t, ...(u ? [u] : [])], alpha: 0, duration: 380, onComplete: () => { t.destroy(); u?.destroy(); } }));
  }

  /* ------------------------------------------------------------------ overhead UI for foes */
  private makeOverhead(id: string, name: string) {
    const f = { fontFamily: FONT, fontStyle: '700' };
    this.overhead.set(id, { name: this.add.text(0, 0, name.toUpperCase(), { ...f, fontSize: '15px', color: '#e8f1f4', stroke: '#0a0f14', strokeThickness: 4 }).setOrigin(0.5).setDepth(41), plate: this.add.text(0, 0, '', { ...f, fontSize: '15px', color: '#ffe9b0', stroke: '#0a0f14', strokeThickness: 4 }).setOrigin(0, 0.5).setDepth(43), icon: this.add.image(0, 0, 'ic-tx_claw').setDisplaySize(30, 30).setDepth(43).setVisible(false), stat: this.add.text(0, 0, '', { ...f, fontSize: '12px', color: '#9fe8ff', stroke: '#0a0f14', strokeThickness: 3, align: 'center', wordWrap: { width: 150 } }).setOrigin(0.5, 0).setDepth(41) });
  }
  private drawOverhead(dt: number) {
    const g = this.uiG; g.clear(); const disp = this.ctl.display.actors, hover = this.ctl.hoverTargets, tt = this.time.now / 1000;
    // space already taken by every living foe's name and bars: intent plates stack above whatever they would cover
    const taken: Box[] = [...this.foes.values()].filter(v => !v.ko).map(v => { const y = v.y - v.cfg.hpTop - 6, w = Math.max(v.cfg.w + 28, this.overhead.get(v.id)!.name.width); return { x0: v.x - w / 2, x1: v.x + w / 2, y0: y - 24, y1: y + 16 }; });
    for (const [id, v] of this.foes) {
      const a = disp[id], o = this.overhead.get(id)!, show = !v.ko && !!a; for (const x of [o.name, o.plate, o.icon, o.stat]) x.setVisible(show && (x !== o.icon || !!a?.intent));
      if (!show) continue;
      const w = v.cfg.w * 1.0 + 20, x = v.x, y = v.y - v.cfg.hpTop - 6; v.shownHp += (a.hp - v.shownHp) * Math.min(1, dt * 0.014); v.shownBrk += ((a.brk ? a.brk.cur / a.brk.max : 0) - v.shownBrk) * Math.min(1, dt * 0.014);
      g.fillStyle(0x05080c, 0.78).fillRoundedRect(x - w / 2 - 3, y - 3, w + 6, 17, 4); g.fillStyle(0x3a1018, 1).fillRect(x - w / 2, y, w, 8); g.fillStyle(a.hp / a.maxHp < 0.34 ? 0xff7a4a : 0xe0463e, 1).fillRect(x - w / 2, y, w * Math.max(0, v.shownHp / a.maxHp), 8); g.fillStyle(0xffffff, 0.18).fillRect(x - w / 2, y, w * Math.max(0, v.shownHp / a.maxHp), 3);
      if (a.brk) { const exp = a.brk.exposed; g.fillStyle(0x0c1820, 1).fillRect(x - w / 2, y + 10, w, 4); g.fillStyle(exp ? 0xffffff : 0x56d8ff, exp ? 0.6 + 0.4 * Math.sin(tt * 18) : 1).fillRect(x - w / 2, y + 10, w * (exp ? 1 : Math.max(0, v.shownBrk)), 4); }
      o.name.setPosition(x, y - 14); o.stat.setPosition(x, y + 16).setText([a.brk?.exposed ? 'EXPOSED' : '', ...a.statuses.map(s => { const d = STATUSES[s.id]; return d.kind === 'mark' ? `${d.name.toUpperCase()} ×${s.stacks}` : `${d.name.toUpperCase()} ${s.turns}`; })].filter(Boolean).join('  '));
      const it = a.intent, ab = it ? ABILITIES[it.ability] : null;
      if (ab && it) { const tgt = it.targets.length > 1 ? 'ALL' : it.targets[0] ? this.ctl.state.actors.find(q => q.id === it.targets[0])?.name.toUpperCase() ?? '' : ''; o.plate.setText(`${ab.name}${tgt ? `  → ${tgt}` : ''}`); const tw0 = o.plate.width + 44; let py = y - 43; const clash = () => taken.some(b => x - tw0 / 2 < b.x1 + 2 && x + tw0 / 2 > b.x0 - 2 && py - 18 < b.y1 && py + 18 > b.y0); for (let n = 0; n < 12 && clash(); n++) py -= 14; taken.push({ x0: x - tw0 / 2, x1: x + tw0 / 2, y0: py - 18, y1: py + 18 }); g.fillStyle(0x090d13, 0.88).fillRoundedRect(x - tw0 / 2, py - 17, tw0, 34, 7); g.lineStyle(1.5, ab.tags.includes('heavy') ? RED : GOLD, 0.9).strokeRoundedRect(x - tw0 / 2, py - 17, tw0, 34, 7); o.icon.setTexture(`ic-${ab.icon}`).setPosition(x - tw0 / 2 + 20, py).setDisplaySize(26, 26).setVisible(true); o.plate.setPosition(x - tw0 / 2 + 38, py); }
      else { o.plate.setText(''); o.icon.setVisible(false); }
      if (hover.includes(id)) { const c = v.center, s = v.cfg.w * 0.9, y2 = c.y; g.lineStyle(3, GOLD, 0.95); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.moveTo(c.x + sx * s, y2 + sy * s * 0.62 - sy * 12); g.lineTo(c.x + sx * s, y2 + sy * s * 0.62); g.lineTo(c.x + sx * (s - 14), y2 + sy * s * 0.62); g.strokePath(); } }
    }
    for (const [id, h] of this.heroes) if (hover.includes(id)) { g.lineStyle(3, GOLD, 0.95).strokeEllipse(h.x, h.y + 6, 130, 32); g.fillStyle(GOLD, 0.9).fillTriangle(h.x - 12, h.y - 178, h.x + 12, h.y - 178, h.x, h.y - 158); }
    const act = this.actingId ?? (this.ctl.mode === 'command' || this.ctl.mode === 'timing' ? this.ctl.display.activeId : null);
    const av = act ? this.heroes.get(act) ?? this.foes.get(act) : null; if (av && !av.ko) this.marker.setVisible(true).setPosition(av.x, av.y + 8).setAlpha(0.7 + 0.3 * Math.sin(tt * 6)).setScale(this.heroes.has(act!) ? 1 : (this.foes.get(act!)!.cfg.w / 100 + 0.4)); else this.marker.setVisible(false);
  }

  /* ------------------------------------------------------------------ lingering statuses */
  /** Adds and removes the props that stand for an actor's statuses (from the display model). */
  private syncProps(id: string) {
    const a = this.ctl.display.actors[id]; if (!a) return; const want = a.ko ? [] : a.statuses.map(s => s.id).filter(s => STATUS_FX[s]);
    const h = this.heroes.get(id);
    if (h) {
      for (const [k, list] of h.props) if (!want.includes(k)) { list.forEach(o => o.destroy()); h.props.delete(k); }
      for (const k of want) {
        if (h.props.has(k)) continue; const d = STATUS_FX[k];
        if (d.at === 'copy') h.props.set(k, Array.from({ length: k === 'legion' ? 3 : 1 }, () => this.copyOf(h, h.x, h.y, k === 'legion' ? 0xa070ff : 0xdfe8ff, 0)));
        else h.props.set(k, [this.img(d.fx, h.x, h.y, { w: d.size, a: 0, depth: d.at === 'ground' ? 4 : 11 })]);
      }
      return;
    }
    const m = this.foeProps.get(id) ?? new Map<string, Phaser.GameObjects.Sprite>(); this.foeProps.set(id, m);
    for (const [k, o] of m) if (!want.includes(k)) { o.destroy(); m.delete(k); }
    for (const k of want) if (!m.has(k)) { const d = STATUS_FX[k]; if (d.size) m.set(k, this.img(d.fx, 0, 0, { w: d.size, a: 0, depth: d.at === 'ground' ? 4 : 37 })); }
  }
  private drawProps() {
    const t = this.clock / 1000;
    for (const h of this.heroes.values()) {
      const f = h.frameNow();
      for (const [k, list] of h.props) list.forEach((o, i) => {
        const s = o as Phaser.GameObjects.Sprite, d = STATUS_FX[k];
        if (d.at === 'copy') { const off = k === 'legion' ? [[-62, -18], [-104, 6], [60, -26]][i] : k === 'shift' ? [-26, -2] : k === 'echo' ? [-60, -12] : [56, -6]; s.setTexture(f.key, f.frame).setOrigin(f.ox, f.oy).setPosition(h.x + off[0], h.y + off[1] + Math.sin(t * 3 + i) * 3).setAlpha((k === 'legion' ? 0.34 : 0.42) + 0.08 * Math.sin(t * 5 + i)).setDepth(9 + (h.y + off[1]) / 1000); }
        else s.setPosition(h.x + (d.at === 'body' ? 40 : 0), d.at === 'ground' ? h.y + 2 : h.y - 74).setAlpha(0.42 + 0.16 * Math.sin(t * 4));
      });
    }
    for (const [id, m] of this.foeProps) {
      const v = this.foes.get(id)!, marks = [...m.keys()].filter(k => STATUS_FX[k].at === 'head'); let head = 0;
      for (const [k, o] of m) { const d = STATUS_FX[k]; if (v.ko) { o.setAlpha(0); continue; } if (d.at === 'head') { o.setPosition(v.x + (head - (marks.length - 1) / 2) * 44, v.y - v.cfg.hpTop * 0.72 + Math.sin(t * 3 + head) * 4).setAlpha(0.85); head++; } else o.setPosition(v.x, d.at === 'ground' ? v.y + 4 : v.y - v.cfg.hpTop * 0.42).setAlpha(d.at === 'body' ? 0.5 + 0.12 * Math.sin(t * 4) : 0.7); }
    }
  }
  private drawRings() {
    const g = this.ringG; g.clear(); const p = this.ctl.prompt; if (!p || !p.live) return;
    const t = p.elapsed / p.total, center = p.kind === 'reaction' ? 0.5 : 1, active = this.ctl.state.active ? this.heroes.get(this.ctl.state.active) : null;
    const pts = p.kind === 'reaction' ? p.targets.map(id => this.heroes.get(id)).filter((h): h is HeroView => !!h).map(h => h.chest) : active ? [active.chest] : [];
    const k = Math.min(1.1, t / center), r = 120 - 84 * Math.min(1, k), perfect = Math.abs(t - center) < (p.kind === 'reaction' ? 80 / 600 : 90 / 520);
    for (const c of pts) { g.lineStyle(4, 0xffffff, 0.25 + 0.5 * (1 - Math.min(1, k))).strokeCircle(c.x, c.y, r); g.lineStyle(perfect ? 7 : 3, perfect ? GOLD : TEAL, perfect ? 1 : 0.85).strokeCircle(c.x, c.y, 36); }
  }

  /* ------------------------------------------------------------------ frame loop */
  update(_t: number, dt: number) {
    if (!this.ready || this.dead) return;
    this.sp = this.ctl.settings.quick ? 0.62 : 1; this.clock += dt; this.ctl.tick(dt);
    this.light.setAlpha(0.42 + 0.1 * Math.sin(this.clock / 1400)); this.light.x = Math.sin(this.clock / 5200) * 10;
    for (const h of this.heroes.values()) { h.shadow.setPosition(h.spr.x, (h.airY ?? h.spr.y) + 4); h.spr.setDepth(h.spotlight ? 26 : 10 + (h.airY ?? h.spr.y) / 1000); h.surging = !!this.ctl.display.actors[h.id]?.statuses.some(x => x.id === 'surge'); h.updateEdge(dt, this.ctl.settings.reduced); h.shield?.setPosition(h.spr.x + 14, h.spr.y - 84); }
    this.drawOverhead(dt); this.drawRings(); this.drawProps();
    if (!this.busy && this.ctl.mode === 'presenting') {
      const evs = this.ctl.pull();
      if (evs.length) { this.busy = true; this.play(evs).catch(e => console.error('[tactics] playback', e)).finally(() => { this.busy = false; if (this.dead) return; this.syncAll(); this.ctl.presented(); }); }
      else { this.syncAll(); this.ctl.presented(); }
    }
  }
  /** After every batch: bring every view and the display model to exactly what the engine says (the safety net behind the animation). */
  private syncAll() {
    for (const a of this.ctl.state.actors) {
      this.ctl.display.actors[a.id] = this.ctl.viewOf(a.id);
      const h = this.heroes.get(a.id); if (h) { if (h.form !== a.form) h.setForm(a.form); h.setShield(a.guard); h.airY = null; if (a.ko && !h.ko) { h.ko = true; void h.play('Death'); } else if (!a.ko && h.ko) { h.ko = false; h.idle(); } }
      const f = this.foes.get(a.id); if (f) { f.ko = a.ko; f.spr.setVisible(!a.ko).setAlpha(a.ko ? 0 : 1); f.shadow.setVisible(!a.ko); if (!a.ko && f.spr.x !== f.bx) f.place(f.bx, f.by); }
      this.syncProps(a.id);
    }
    this.actingId = null; this.ctl.touch();
  }

  /* ------------------------------------------------------------------ playback */
  private async play(evs: BattleEvent[]) {
    let i = 0;
    while (i < evs.length && !this.dead) {
      const e = evs[i];
      if (e.t === 'turn_start') { this.actingId = this.foes.has(e.actor) ? e.actor : null; if (this.foes.has(e.actor)) this.ctl.display.activeId = e.actor; i++; continue; }
      if (e.t === 'intent') { const d = this.ctl.display.actors[e.actor]; if (d) d.intent = { ability: e.ability, targets: e.targets }; this.ctl.touch(); i++; continue; }
      if (e.t === 'reaction_prompt') { await this.cue(e); this.ctl.cueStarted(); i++; continue; }
      if (e.t === 'action' || e.t === 'reaction') {
        const j = this.groupEnd(evs, i + 1), group = evs.slice(i + 1, j);
        if (e.t === 'action') await this.doAction(e, group, evs[j]?.t === 'reaction_prompt'); else await this.doStrike(e, group);
        i = j; continue;
      }
      await this.applyAux(e); i++;
    }
  }
  private groupEnd(evs: BattleEvent[], from: number) { let j = from; while (j < evs.length && !END_OF_GROUP.has(evs[j].t)) j++; return j; }
  private makeCtx(actor: string, ab: AbilityDef, targets: string[], group: BattleEvent[]): Ctx {
    const hits = group.filter((x): x is HitEv | DodgeEv => (x.t === 'hit' && !extra(x)) || x.t === 'dodged'), aux = group.filter(x => !hits.includes(x as HitEv));
    const ctx: Ctx = { actor, ab, targets, hits, aux, landed: new Set(), maxIdx: hits.reduce((m, h) => Math.max(m, h.idx), 0), landIdx: i => { for (const h of hits) if (h.idx === i && !ctx.landed.has(h)) { ctx.landed.add(h); this.land(h); } }, landAll: () => { for (const h of hits) if (!ctx.landed.has(h)) { ctx.landed.add(h); this.land(h); } } };
    return ctx;
  }
  private async doAction(e: Extract<BattleEvent, { t: 'action' }>, group: BattleEvent[], prompts: boolean) {
    const ab = ABILITIES[e.ability], ctx = this.makeCtx(e.actor, ab, e.targets, group);
    if (this.heroes.has(e.actor)) {
      this.actingId = e.actor; await heroMove(this, ctx); ctx.landAll(); await this.finishAux(ctx);
      const h = this.hero(e.actor); h.airY = null; if (!h.ko) { if (Math.abs(h.spr.x - h.bx) > 4) await retreat(this, h); else h.idle(); } h.spr.setFlipX(false); await this.unfocus(); this.actingId = null; return;
    }
    this.actingId = e.actor; await this.enemyWindup(ctx);
    if (prompts) { this.carry = { ab, actor: e.actor, targets: e.targets }; return; }
    await this.enemyStrike(ctx); ctx.landAll(); await this.finishAux(ctx); await this.enemyReset(e.actor);
  }
  /** the second half of a telegraphed foe action, after the player's answer */
  private async doStrike(e: Extract<BattleEvent, { t: 'reaction' }>, group: BattleEvent[]) {
    const c = this.carry; this.carry = null; if (!c) { for (const x of group) await this.applyAux(x); return; }
    await this.reactionVisual(e);
    const ctx = this.makeCtx(c.actor, c.ab, c.targets, group); await this.enemyStrike(ctx); ctx.landAll(); await this.finishAux(ctx); await this.enemyReset(c.actor);
  }
  private async finishAux(ctx: Ctx) { for (const x of ctx.aux) await this.applyAux(x); }

  /* ------------------------------------------------------------------ event application */
  private async cue(e: Extract<BattleEvent, { t: 'reaction_prompt' }>) {
    txPlay('tx_cue'); const ab = ABILITIES[e.ability];
    for (const id of e.targets) { const h = this.heroes.get(id); if (!h) continue; this.float(h.x, h.y - 150, '!', { color: '#ff6a5a', size: 44, ms: 700 }); void this.pulse('ef-circle-warn', h.x, h.y + 6, { w0: 110, w1: 180, ms: 560, a: 0.38, depth: 4, tint: ab.tags.includes('heavy') ? RED : 0xffb06a }); }
    await this.wait(90);
  }
  private async reactionVisual(e: Extract<BattleEvent, { t: 'reaction' }>) {
    const txt: Record<string, [string, string]> = { 'dodge:perfect': ['PERFECT DODGE', '#ffe38a'], 'parry:perfect': ['PARRY!', '#ffe38a'], 'dodge:good': ['GOOD DODGE', '#9fe8ff'], 'parry:good': ['GOOD PARRY', '#9fe8ff'], 'standard:standard': ['GUARDED', '#9fe8ff'], 'dodge:miss': ['MISS', '#ff9a8a'], 'parry:miss': ['MISS', '#ff9a8a'] };
    txPlay(e.grade === 'perfect' ? (e.kind === 'parry' ? 'parry_perfect' : 'tx_perfect') : e.grade === 'good' || e.grade === 'standard' ? 'tx_good' : 'tx_hurt', e.grade === 'miss' ? 0.2 : 0.9);
    const hs = e.targets.map(id => this.heroes.get(id)).filter((h): h is HeroView => !!h && !h.ko); if (!hs.length) return;
    const c = centroid(this, hs.map(h => h.id)), t = txt[`${e.kind}:${e.grade}`]; if (t) this.float(c.x, c.y - 92, t[0], { color: t[1], size: e.grade === 'perfect' ? 34 : 24, ms: 1100 });
    if (e.grade === 'perfect') for (const h of hs) { void this.pulse('ab/ring', h.chest.x, h.chest.y, { w0: 60, w1: 260, ms: 340, tint: GOLD }); this.blip('ab/flash', h.chest.x, h.chest.y, { w: 90, a: 0.9 }, 300); }
  }
  /** a single hit (or whiff) landing on its target */
  private land(h: HitEv | DodgeEv) {
    const tp = this.viewPos(h.target);
    if (h.t === 'dodged') { const hv = this.heroes.get(h.target); if (hv && h.idx === 0) { txPlay('tx_dodge'); void this.dodgeHop(hv); this.float(tp.x, tp.y - 40, h.evade ? 'EVADED' : 'DODGED', { color: h.evade ? '#e8eeff' : '#9fe8ff', size: 22 }); } return; }
    const d = this.ctl.display.actors[h.target]; if (d) { d.hp = h.hp; d.maxHp = h.maxHp; this.ctl.touch(); }
    const foe = this.foes.get(h.target), hero = this.heroes.get(h.target);
    txPlay(h.crit ? 'tx_crit' : h.dmg >= 60 ? 'tx_hit_heavy' : hero ? 'tx_hurt' : 'tx_hit', h.crit ? 1 : 0.9);
    const color = h.dot ? '#ffa24a' : hero ? '#ff8f80' : h.crit ? '#ffd24a' : h.consume || h.det ? '#ffd0f4' : h.echo || h.pulse ? '#cfd8ff' : '#ffffff', size = h.crit ? 40 : h.dmg >= 60 ? 32 : 26;
    this.float(tp.x + Phaser.Math.Between(-14, 14), tp.y - 30, `${h.dmg}${h.crit ? '!' : ''}`, { color, size });
    if (h.weak > 0) this.float(tp.x, tp.y - 62, 'WEAK', { color: '#8fe8ff', size: 15, ms: 800 }); else if (h.weak < 0) this.float(tp.x, tp.y - 62, 'RESIST', { color: '#9aa7b0', size: 15, ms: 800 });
    if (h.exposed) this.float(tp.x, tp.y - 78, 'EXPOSED ×1.25', { color: '#ffffff', size: 14, ms: 800 });
    if (foe) { this.flash(foe.spr, 0xffffff); this.tweens.add({ targets: foe.spr, x: foe.spr.x + 9, duration: 55, yoyo: true }); this.blip('ef-hit-spark', tp.x + Phaser.Math.Between(-10, 10), tp.y + Phaser.Math.Between(-14, 14), { w: h.crit ? 96 : 64, a: 0.95 }, 230); }
    if (hero) { if (!h.killed && !hero.ko) { hero.spr.setTint(0xff8070); this.time.delayedCall(170, () => hero.spr.clearTint()); void hero.play('Hurt', { stopAt: 5, fps: 24 }).then(() => { if (!hero.ko) hero.idle(); }); } this.shake(140, h.dmg > 50 ? 0.006 : 0.003); }
    else if (h.crit || h.dmg >= 60) this.shake(110, 0.0035);
  }
  private async dodgeHop(h: HeroView) { h.airY = h.by; h.spr.setAlpha(0.55); await this.tw(h.spr, { y: h.by - 26, x: h.bx - 36 }, 120); await this.tw(h.spr, { y: h.by, x: h.bx }, 150, 'Sine.easeIn'); h.spr.setAlpha(1); h.airY = null; }
  private async applyAux(e: BattleEvent) {
    const disp = this.ctl.display.actors;
    switch (e.t) {
      case 'resource': { const d = disp[e.actor]; if (d) { d.energy = e.energy; d.drive = e.drive; d.od = e.od; this.ctl.touch(); } break; }
      case 'guard': { const d = disp[e.actor]; if (d) d.guard = e.on; this.heroes.get(e.actor)?.setShield(e.on); this.ctl.touch(); break; }
      case 'status': { const d = disp[e.actor]; if (d) { d.statuses = d.statuses.filter(s => s.id !== e.id); if (e.op !== 'expire') d.statuses.push({ id: e.id, turns: e.turns, stacks: e.stacks }); this.ctl.touch(); } this.syncProps(e.actor); const p = this.viewPos(e.actor), def = STATUSES[e.id]; if (e.op === 'apply') this.float(p.x, p.y - 92, `${def.name.toUpperCase()}${def.kind === 'mark' ? ` ×${e.stacks}` : ''}`, { color: e.id === 'burn' ? '#ffa24a' : '#cfe8ff', size: 16, ms: 800 }); break; }
      case 'break_dmg': { const d = disp[e.actor]; if (d?.brk) { d.brk.cur = e.cur; this.ctl.touch(); } break; }
      case 'break': { txPlay('tx_break'); const v = this.foe(e.actor), c = v.center; if (disp[e.actor]?.brk) disp[e.actor].brk!.exposed = true; this.ctl.touch(); this.banner('BREAK!', '#9fe8ff', `${ENEMIES[this.ctl.state.actors.find(a => a.id === e.actor)!.defId].name} is exposed`); void this.pulse('b14/shatter', c.x, c.y, { w0: 80, w1: 340, ms: 420 }); this.shake(220, 0.006); await this.tw(v.spr, { angle: -6 }, 120); await this.tw(v.spr, { angle: 0 }, 220); break; }
      case 'expose_end': { const d = disp[e.actor]; if (d?.brk) { d.brk.exposed = false; d.brk.cur = d.brk.max; this.ctl.touch(); } break; }
      case 'stagger': { const v = this.foes.get(e.actor); if (v && this.ctl.state.actors.find(a => a.id === e.actor)?.stagger === false) { this.float(v.x, v.center.y - 30, 'STAGGERED', { color: '#9fe8ff', size: 20 }); await this.tw(v.spr, { angle: 5 }, 110); await this.tw(v.spr, { angle: 0 }, 160); } break; }
      case 'form': { const d = disp[e.actor]; if (d) { d.form = e.form; this.ctl.touch(); } const h = this.heroes.get(e.actor); if (h && e.op === 'exit') { h.setForm(0); if (!h.ko) this.float(h.x, h.y - 170, e.reason === 'manual' ? 'REVERT' : 'FORM ENDS', { color: '#ffd98a', size: 22 }); void this.pulse('kk/halo', h.x, h.y, { w0: 90, w1: 260, ms: 380, a: 0.7 }); } else if (h && h.form !== e.form) h.setForm(e.form); break; }
      case 'phase': { txPlay('boss_phase'); const v = this.foe(e.actor); this.ctl.display.actors[e.actor].intent = null; this.banner(e.text, '#ff8a6a', 'The second phase begins'); this.shake(500, 0.009); this.camFlash(260, 255, 120, 90); v.pose('roar'); this.blip('ef-circle-slam', v.x, v.y + 6, { w: 140, a: 0.9, depth: 4 }, 500); void this.pulse('ef-circle-slam', v.x, v.y + 6, { w0: 150, w1: 700, ms: 700, a: 0.8, depth: 4 }); v.spr.setTint(0xffb0a0); await this.wait(900); v.spr.clearTint(); v.loop(); break; }
      case 'ko': await this.applyKo(e.actor); break;
      case 'end': {
        txPlay(e.outcome === 'won' ? 'tx_win' : 'tx_lose');
        if (e.outcome === 'won') { const up = [...this.heroes.values()].filter(h => !h.ko); this.banner('VICTORY', '#ffd98a'); for (const h of up) void this.pulse('kk/halo', h.x, h.y, { w0: 90, w1: 300, ms: 700, a: 0.8 }); await Promise.all(up.map(h => h.play(h.has('Victory') ? 'Victory' : h.has('Uppercut') ? 'Uppercut' : 'Idle', h.has('Victory') ? { fps: 12 } : { stopAt: 11, fps: 20 }))); } else this.banner('DEFEAT', '#ff8a7a');
        await this.wait(350); break;
      }
      case 'hit': if (e.counter) await this.counter(e); else if (e.echo) await this.echo(e); else if (extra(e)) await this.extraHit(e); break;
      default: break;
    }
  }
  /** delayed blows, spent marks, domain cuts, executions and damage over time */
  private async extraHit(e: HitEv) {
    const p = this.viewPos(e.target), key = e.det ?? e.consume ?? (e.pulse ? 'domain' : e.execute ? 'execute' : null), d = key ? EXTRA_FX[key] : null;
    if (d) {
      if (d.fall) await Promise.all([-46, 0, 46].map((dx, i) => this.wait(i * 70).then(() => this.fly(SPEAR_FALL, { x: p.x + dx - 30, y: p.y - 320 }, { x: p.x + dx * 0.4, y: p.y + 20 }, 190, { w: 120, rotate: false }))));
      txPlay(e.pulse ? 'tx_beam' : 'tx_burst', 0.7); void this.pulse(d.fx, p.x, p.y, { w0: d.size * 0.5, w1: d.size, ms: 360 });
      if (e.consume) this.float(p.x, p.y - 104, `${STATUSES[e.consume].name.toUpperCase()} BURST`, { color: '#ffd0f4', size: 16 }); if (e.execute) this.float(p.x, p.y - 104, 'FINISHED', { color: '#ffd98a', size: 24 });
    }
    this.land(e); await this.wait(e.dot ? 120 : 170);
  }
  private async echo(e: HitEv) {
    const h = this.heroes.get(e.source), p = this.viewPos(e.target); if (!h) { this.land(e); return; }
    const g = this.copyOf(h, p.x - 96, p.y + 76, h.hero === 'vex' ? 0xa070ff : 0xdfe8ff, 0.75); await this.tw(g, { x: p.x - 66, alpha: 0.4 }, 110);
    txPlay('tx_swing', 0.6); void this.pulse(h.hero === 'vex' ? 'vg/r_slash' : 'b32/ks_cut', p.x - 10, p.y, { w0: 70, w1: 150, ms: 220 }); this.land(e); await this.wait(110); g.destroy();
  }
  private async counter(e: HitEv) {
    const h = this.heroes.get(e.source), f = this.foes.get(e.target); if (!h || !f) { this.land(e); return; }
    const basic = ABILITIES[HEROES[h.hero].forms[h.form].abilities[0]], ch = CHOREO[basic.id], clip = ch.clips[0];
    if (e.idx === 0) this.float(h.x, h.y - 168, 'COUNTER', { color: '#ffe38a', size: 20 });
    if (basic.tags.includes('ranged')) { await h.play(clip, { fps: 30, stopAt: h.contact(clip) }); await this.fly(ch.fx!, { x: h.x + 50, y: h.y - 90 }, f.center, 180, { w: ch.size ?? 100 }); this.land(e); if (ch.hit) void this.pulse(ch.hit, f.center.x, f.center.y, { w0: 60, w1: 150, ms: 200 }); h.idle(); return; }
    const k = h.contact(clip); await this.tw(h.spr, { x: Math.max(h.bx, f.x - 140), y: f.y + 6 }, 110); let done = false; const fire = () => { if (done) return; done = true; this.land(e); if (ch.fx) void this.pulse(ch.fx, f.center.x - 20, f.center.y, { w0: 60, w1: 150, ms: 200 }); };
    await h.play(clip, { stopAt: Math.min(h.info(clip).frames - 1, k + 2), fps: 28, events: { [k]: fire } }); fire(); await this.tw(h.spr, { x: h.bx, y: h.by }, 150); h.idle();
  }
  private async applyKo(id: string) {
    txPlay('tx_ko'); const h = this.heroes.get(id), f = this.foes.get(id), d = this.ctl.display.actors[id]; d.ko = true; d.statuses = []; this.ctl.touch(); this.syncProps(id);
    if (h) { h.ko = true; this.float(h.x, h.y - 150, 'DOWN', { color: '#ff8f80', size: 26 }); await h.play('Death'); return; }
    if (!f) return; f.ko = true; const c = f.center;
    void this.pulse('ef-death-burst', c.x, c.y, { w0: 80, w1: f.cfg.w * 2.2, ms: 480 }); this.flash(f.spr, 0xffffff, 120); if (f.cfg.pose) f.pose('death'); await this.wait(120);
    await Promise.all([this.tw(f.spr, { alpha: 0, y: f.spr.y + 8 }, 460), this.tw(f.shadow, { alpha: 0 }, 460)]); f.spr.setVisible(false); this.shake(160, 0.004);
  }

  /* ------------------------------------------------------------------ foe choreography */
  /** where a foe action is aimed: its hero, or the middle of the party */
  private aim(targets: string[]): { x: number; y: number } { const hs = targets.map(id => this.heroes.get(id)).filter((h): h is HeroView => !!h); const list = hs.length ? hs : [...this.heroes.values()]; return { x: list.reduce((s, h) => s + h.bx, 0) / list.length, y: list.reduce((s, h) => s + h.by, 0) / list.length }; }
  private async enemyWindup(c: Ctx) {
    const v = this.foe(c.actor), fx = FOE_FX[c.ab.id], hero = this.aim(c.targets); v.loop(); txPlay('tx_windup', 0.8);
    void this.focus((v.x + hero.x) / 2, (v.y + hero.y) / 2 - 30, c.targets.length > 1 ? 1.02 : 1.05, 300);
    if (fx === 'e_melee' || fx === 'e_lunge') { v.spr.setTint(0xffb0a0); await Promise.all([this.tw(v.spr, { x: v.bx + 22, angle: 7 }, fx === 'e_lunge' ? 380 : 260), this.tw(v.shadow, { x: v.bx + 22 }, 260)]); }
    else if (fx === 'e_bolt' || fx === 'e_volley') { v.spr.setTint(0xc0b0ff); void this.pulse('ef-bolt-hit', v.center.x - 40, v.center.y - 10, { w0: 20, w1: 100, ms: 420, a: 0.9, tint: 0xb090ff }); await this.tw(v.spr, { y: v.by - 16 }, 340); }
    else if (fx === 'w_smash') { v.pose('rupture_windup'); await this.tw(v.spr, { y: v.by - 12 }, 360); }
    else if (fx === 'w_spear') { v.pose('sweep_windup'); await this.tw(v.spr, { x: v.bx + 16 }, 280); }
    else if (fx === 'w_quake') { v.pose('rupture_windup'); void this.pulse('ef-circle-warn', hero.x + 80, hero.y, { w0: 300, w1: 640, ms: 640, a: 0.55, depth: 4, tint: 0xff6a4a }); await this.tw(v.spr, { y: v.by - 16 }, 400); }
    else if (fx === 'w_charge') { v.pose('charge_windup'); void this.pulse('ef-chevron', (v.x + hero.x) / 2, hero.y + 8, { w0: 240, w1: 260, ms: 520, a: 0.7, depth: 4 }); await this.tw(v.spr, { x: v.bx + 30 }, 380); }
  }
  private async enemyStrike(c: Ctx) {
    const v = this.foe(c.actor), fx = FOE_FX[c.ab.id], hero = this.aim(c.targets), marks = c.targets.map(id => this.viewPos(id)), hp = { x: hero.x + 10, y: hero.y - 78 }, dodged = c.hits.length > 0 && c.hits.every(x => x.t === 'dodged'); v.spr.clearTint(); v.spr.tintMode = Phaser.TintModes.MULTIPLY;
    const through = async (dx: number, ms: number) => { await Promise.all([this.tw(v.spr, { x: hero.x + dx, y: hero.y + 4, angle: 0 }, ms, 'Cubic.easeIn'), this.tw(v.shadow, { x: hero.x + dx }, ms)]); };
    if (fx !== 'e_bolt' && fx !== 'e_volley') txPlay(fx.startsWith('w_') ? 'tx_slam' : 'tx_swing', 0.8); else txPlay('tx_bolt', 0.8);
    if (fx === 'e_melee' || fx === 'e_lunge') { await through(dodged ? -60 : 96, fx === 'e_lunge' ? 130 : 110); void this.pulse('b14/slash', hp.x + 30, hp.y, { w0: 70, w1: 200, ms: 220, rot: -0.7, tint: 0xff8a7a }); c.landIdx(0); await this.wait(110); }
    else if (fx === 'e_bolt') { await this.tw(v.spr, { y: v.by }, 100); await this.fly('ef-bolt', { x: v.center.x - 50, y: v.center.y }, hp, 250, { w: 62 }); void this.pulse('ef-bolt-hit', hp.x, hp.y, { w0: 60, w1: 180, ms: 240 }); c.landIdx(0); await this.wait(100); }
    else if (fx === 'e_volley') {
      await this.tw(v.spr, { y: v.by }, 100);
      for (let w = 0; w <= c.maxIdx; w++) { const from = { x: v.center.x - 50, y: v.center.y }; await Promise.all(Array.from({ length: Math.max(3, marks.length * 2) }, (_, k) => new Promise<void>(res => this.time.delayedCall(this.T(k * 40), () => { const to = marks[k % marks.length]; void this.fly('ef-bolt', from, { x: to.x + Phaser.Math.Between(-20, 20), y: to.y + Phaser.Math.Between(-30, 30) }, 230, { w: 46 }).then(() => res()); })))); for (const to of marks) void this.pulse('ef-bolt-hit', to.x, to.y, { w0: 60, w1: 170, ms: 220 }); c.landIdx(w); await this.wait(60); }
    }
    else if (fx === 'w_smash') { v.pose('rupture_release'); await through(150, 150); void this.pulse('ef-circle-slam', hero.x + 40, hero.y + 4, { w0: 120, w1: 420, ms: 420, depth: 4 }); this.shake(280, 0.01); c.landIdx(0); await this.wait(170); }
    else if (fx === 'w_spear') { v.pose('sweep_strike'); for (let k = 0; k <= c.maxIdx; k++) { await this.tw(v.spr, { x: hero.x + 220 - k * 20, y: hero.y + 4 }, 110, 'Cubic.easeIn'); void this.pulse('b14/lash_a', hp.x + 40, hp.y - k * 12, { w0: 220, w1: 280, ms: 200, tint: 0xff8a9a }); c.landIdx(k); await this.wait(90); await this.tw(v.spr, { x: v.bx, y: v.by }, 120); } }
    else if (fx === 'w_quake') { v.pose('rupture_release'); await this.tw(v.spr, { y: v.by + 6 }, 110, 'Cubic.easeIn'); void this.pulse('ef-circle-slam', v.x - 80, v.y + 6, { w0: 160, w1: 1500, ms: 560, depth: 4 }); this.shake(520, 0.012); await this.wait(300); c.landIdx(0); await this.wait(220); }
    else if (fx === 'w_charge') { v.pose('charge_strike'); await through(dodged ? -150 : 150, 170); void this.pulse('ef-chevron', hero.x + 40, hero.y + 6, { w0: 200, w1: 300, ms: 280, a: 0.9, depth: 4 }); this.shake(300, 0.011); c.landIdx(0); await this.wait(200); }
  }
  private async enemyReset(id: string) { const v = this.foe(id); if (v.ko) return; v.spr.clearTint(); v.loop(); await Promise.all([this.tw(v.spr, { x: v.bx, y: v.by, angle: 0 }, 260, 'Cubic.easeOut'), this.tw(v.shadow, { x: v.bx }, 260), this.unfocus()]); v.pose(null); this.actingId = null; }
  destroyAll() { this.dead = true; }
}
void SH;
