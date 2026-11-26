/** The Fracture Tactics battle scene. It never decides anything: it plays the ordered events the engine produced, group by group, with real Kai animation, procedural enemy motion (named poses for the Warden) and Rush effect sprites. Damage numbers, HP, Energy and statuses reach the display model only as each hit lands. */
import Phaser from 'phaser';
import { ASSET_BASE } from '../../app/assetBase';
import { BEAM_MUZZLE, SPHERE_RELEASE } from '../../content/handAnchors';
import { ABILITIES, ENEMIES } from '../content';
import type { AbilityDef, BattleEvent } from '../core/types';
import type { BattleController } from './BattleController';
import { txPlay } from './audio';
import { ENEMY_ART, EnemyView, HeroView, KAI_CLIPS_USED, KAI_FORMS, SH, SW, clipSheet, enemyKey, heroSheetKey, heroUrl, parseClips, type ClipSet } from './views';

const FX_PATHS: Record<string, string> = {};
for (const n of ['burst', 'comet', 'erupt', 'glyph', 'halo', 'orb', 'pillar', 'sbeam', 'sigil', 'slash', 'tele', 'tpring']) FX_PATHS[`kk-${n}`] = `art/kaikit/${n}.png`;
for (const n of ['beam_seg', 'dome', 'flash', 'impact', 'muzzle', 'orb', 'ring', 'sphere', 'streak', 'trail']) FX_PATHS[`ab-${n}`] = `art/fx/kai-abilities/${n}.png`;
for (const n of ['jab', 'slash', 'xslash', 'shatter', 'shock_ring', 'ring_f1', 'bloom', 'comet_flash', 'comet_streak', 'lash_a', 'pop', 'sigil_f2', 'ember_burst', 'shards', 'glint']) FX_PATHS[`b14-${n}`] = `art/fx/b14/${n}.png`;
for (const n of ['aimline', 'bolt-hit', 'bolt', 'chevron', 'circle-slam', 'circle-warn', 'death-burst', 'hit-spark']) FX_PATHS[`ef-${n}`] = `art/enemies/fx/${n}.png`;
export const ICONS = ['impact', 'dash', 'lance', 'nova', 'kai_surge', 'kai_scatter', 'kai_rise', 'kai_crucible', 'sig_1', 'tx_guard', 'tx_charge', 'tx_form', 'tx_revert', 'tx_claw', 'tx_bolt', 'tx_volley', 'tx_quake'];
const SLOTS = { hero: [{ x: 300, y: 512 }, { x: 214, y: 560 }, { x: 132, y: 608 }], foe3: [{ x: 775, y: 492 }, { x: 935, y: 556 }, { x: 1090, y: 498 }], foe1: [{ x: 900, y: 540 }], foe2: [{ x: 840, y: 518 }, { x: 990, y: 556 }], foe4: [{ x: 760, y: 490 }, { x: 880, y: 552 }, { x: 1000, y: 498 }, { x: 1110, y: 556 }] };
const GOLD = 0xffd98a, TEAL = 0x5fe3d6, RED = 0xff5a4a;
type HitEv = Extract<BattleEvent, { t: 'hit' }>; type DodgeEv = Extract<BattleEvent, { t: 'dodged' }>;
interface Ctx { actor: string; ab: AbilityDef; targets: string[]; hits: (HitEv | DodgeEv)[]; aux: BattleEvent[]; landed: Set<BattleEvent>; maxIdx: number; landIdx(i: number): void; landAll(): void }
const END_OF_GROUP = new Set(['turn_start', 'action', 'reaction_prompt', 'end', 'battle_start', 'intent']);

export class BattleScene extends Phaser.Scene {
  private heroes = new Map<string, HeroView>(); private foes = new Map<string, EnemyView>(); private clips: ClipSet[] = [];
  private busy = false; private dead = false; private sp = 1; private ringG!: Phaser.GameObjects.Graphics; private uiG!: Phaser.GameObjects.Graphics;
  private overhead = new Map<string, { name: Phaser.GameObjects.Text; plate: Phaser.GameObjects.Text; icon: Phaser.GameObjects.Image; stat: Phaser.GameObjects.Text }>();
  private light!: Phaser.GameObjects.Image; private cam!: Phaser.Cameras.Scene2D.Camera; private focusP = { z: 1, x: SW / 2, y: SH / 2 }; private actingId: string | null = null; private marker!: Phaser.GameObjects.Ellipse;
  private carry: { ab: AbilityDef; actor: string; targets: string[] } | null = null; private ready = false; private clock = 0;
  constructor(private readonly ctl: BattleController) { super({ key: 'TacticsBattle' }); }

  /* ------------------------------------------------------------------ loading */
  preload() {
    const L = this.load, B = ASSET_BASE; L.setPath('');
    L.image('tx-bg', `${B}art/tactics/gloam_bg.webp`); L.image('tx-light', `${B}art/tactics/light_overlay.webp`);
    for (const [k, p] of Object.entries(FX_PATHS)) L.image(k, `${B}${p}`);
    for (const n of ICONS) L.image(`ic-${n}`, `${B}ui/icons/${n}.png`);
    KAI_FORMS.forEach((f, i) => L.json(`tx-kai-m${i}`, `${B}art/${f}/east/manifest.json`));
    for (const id of new Set(this.ctl.state.actors.filter(a => a.side === 'enemy').map(a => ENEMIES[a.defId].art))) L.json(`tx-json-${id}`, `${B}${ENEMY_ART[id].json}`);
    L.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (f: Phaser.Loader.File) => console.error(`[tactics] failed to load ${f.key} (${f.url})`));
  }
  create() {
    this.clips = KAI_FORMS.map((_, i) => parseClips(this.cache.json.get(`tx-kai-m${i}`)));
    this.clips.forEach((set, form) => { for (const clip of KAI_CLIPS_USED) { const c = set[clip]; if (c) this.load.spritesheet(heroSheetKey(form, clip), heroUrl(form, clipSheet(c)), { frameWidth: c.fw, frameHeight: c.fh, endFrame: c.frames - 1 }); } });
    const arts = new Set(this.ctl.state.actors.filter(a => a.side === 'enemy').map(a => ENEMIES[a.defId].art));
    for (const id of arts) { const j = this.cache.json.get(`tx-json-${id}`) as { frame_width: number; frame_height: number; frames: number }; this.load.spritesheet(enemyKey(id), `${ASSET_BASE}${ENEMY_ART[id].sheet}`, { frameWidth: j.frame_width, frameHeight: j.frame_height, endFrame: j.frames - 1 }); }
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.build()); this.load.start();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.dead = true; });
  }
  private build() {
    if (this.dead) return;
    this.cam = this.cameras.main; this.cam.setBackgroundColor('#070d12');
    this.add.image(SW / 2, SH / 2 + 4, 'tx-bg').setDisplaySize(SW * 1.1, SH * 1.1).setScrollFactor(0.9).setDepth(0).setTint(0xd8e4e4);
    const heroes = this.ctl.state.actors.filter(a => a.side === 'hero'), foes = this.ctl.state.actors.filter(a => a.side === 'enemy');
    heroes.forEach((a, i) => { const p = SLOTS.hero[i]; this.heroes.set(a.id, new HeroView(this, this.clips, p.x, p.y, 'ab-dome', () => this.sp)); });
    const fs = foes.length === 1 ? SLOTS.foe1 : foes.length === 2 ? SLOTS.foe2 : foes.length === 3 ? SLOTS.foe3 : SLOTS.foe4;
    foes.forEach((a, i) => { const art = ENEMIES[a.defId].art, cfg = ENEMY_ART[art], j = this.cache.json.get(`tx-json-${art}`) as { frames: number; fps: number }, p = fs[i]; this.foes.set(a.id, new EnemyView(this, a.id, art, cfg, p.x, p.y, a.hp, j.frames, j.fps, () => this.sp)); this.makeOverhead(a.id, a.name); });
    this.light = this.add.image(0, 0, 'tx-light').setOrigin(0, 0).setDisplaySize(SW * 0.64 * 1.04, SH * 0.74 * 1.04).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(30).setScrollFactor(1.08);
    this.uiG = this.add.graphics().setDepth(40); this.ringG = this.add.graphics().setDepth(45);
    this.marker = this.add.ellipse(0, 0, 150, 34).setStrokeStyle(3, GOLD, 0.9).setFillStyle(GOLD, 0.08).setDepth(3).setVisible(false);
    this.motes(); this.ready = true; this.ctl.ready();
  }
  private motes() { if (this.ctl.settings.reduced) return; for (let i = 0; i < 22; i++) { const m = this.add.image(Phaser.Math.Between(0, SW), Phaser.Math.Between(120, SH - 40), 'ab-flash').setBlendMode(Phaser.BlendModes.ADD).setScale(0.05 + Math.random() * 0.06).setAlpha(0).setDepth(31); this.tweens.add({ targets: m, y: m.y - 80 - Math.random() * 90, x: m.x + 30 - Math.random() * 60, alpha: { from: 0, to: 0.55 }, duration: 3600 + Math.random() * 3200, delay: Math.random() * 4000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); } }

  /* ------------------------------------------------------------------ small tools */
  private T(ms: number) { return ms * this.sp; }
  wait(ms: number): Promise<void> { return new Promise(res => { if (this.dead) { res(); return; } this.time.delayedCall(this.T(ms), res); }); }
  tw(targets: object | object[], props: Record<string, unknown>, ms: number, ease = 'Sine.easeOut'): Promise<void> { return new Promise(res => { if (this.dead) { res(); return; } this.tweens.add({ targets, ...props, duration: this.T(ms), ease, onComplete: () => res() }); }); }
  private hero0() { return [...this.heroes.values()][0]; }
  hero(id: string) { return this.heroes.get(id)!; } foe(id: string) { return this.foes.get(id)!; }
  private viewPos(id: string) { const h = this.heroes.get(id); if (h) return h.chest; const f = this.foes.get(id)!; return f.center; }
  img(key: string, x: number, y: number, o: { w?: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number; add?: boolean } = {}) {
    const im = this.add.image(x, y, key).setOrigin(o.ox ?? 0.5, o.oy ?? 0.5).setAlpha(o.a ?? 1).setRotation(o.rot ?? 0).setDepth(o.depth ?? 35); if (o.add !== false) im.setBlendMode(Phaser.BlendModes.ADD); if (o.tint) im.setTint(o.tint); if (o.w) im.setScale(o.w / im.width); return im;
  }
  /** a short flash sprite that fades out and removes itself */
  blip(key: string, x: number, y: number, o: { w?: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number } = {}, ms = 260) { const im = this.img(key, x, y, o); this.tweens.add({ targets: im, alpha: 0, duration: this.T(ms), onComplete: () => im.destroy() }); return im; }
  /** an effect sprite that grows from w0 to w1 while fading out */
  async pulse(key: string, x: number, y: number, o: { w0: number; w1: number; ms: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number; ease?: string; keep?: boolean }) {
    const im = this.img(key, x, y, { w: o.w0, a: o.a ?? 1, tint: o.tint, rot: o.rot, ox: o.ox, oy: o.oy, depth: o.depth }); const k = o.w1 / o.w0;
    await this.tw(im, { scaleX: im.scaleX * k, scaleY: im.scaleY * k, alpha: o.keep ? o.a ?? 1 : 0 }, o.ms, o.ease); if (!o.keep) im.destroy(); return im;
  }
  async fly(key: string, from: { x: number; y: number }, to: { x: number; y: number }, ms: number, o: { w?: number; tint?: number; arc?: number; rotate?: boolean } = {}) {
    const im = this.img(key, from.x, from.y, { w: o.w ?? 40, tint: o.tint, rot: o.rotate === false ? 0 : Math.atan2(to.y - from.y, to.x - from.x) }); const arc = o.arc ?? 0, p = { t: 0 };
    await new Promise<void>(res => { if (this.dead) { res(); return; } this.tweens.add({ targets: p, t: 1, duration: this.T(ms), ease: 'Sine.easeIn', onUpdate: () => im.setPosition(from.x + (to.x - from.x) * p.t, from.y + (to.y - from.y) * p.t - Math.sin(p.t * Math.PI) * arc), onComplete: () => res() }); }); im.destroy();
  }
  line(a: { x: number; y: number }, b: { x: number; y: number }, color: number, w: number, ms: number) {
    const g = this.add.graphics().setDepth(36).setBlendMode(Phaser.BlendModes.ADD); g.lineStyle(w * 2.4, color, 0.25).lineBetween(a.x, a.y, b.x, b.y); g.lineStyle(w, 0xffffff, 0.95).lineBetween(a.x, a.y, b.x, b.y);
    this.tweens.add({ targets: g, alpha: 0, duration: this.T(ms), onComplete: () => g.destroy() });
  }
  /** a one-frame colour flash (Phaser 4: FILL tint mode, then back to multiply) */
  flash(spr: Phaser.GameObjects.Sprite, color: number, ms = 70) { spr.setTint(color); spr.tintMode = Phaser.TintModes.FILL; this.time.delayedCall(ms, () => { spr.clearTint(); spr.tintMode = Phaser.TintModes.MULTIPLY; }); }
  camFlash(ms: number, r: number, g: number, b: number) { if (!this.ctl.settings.reduced) this.cam.flash(this.T(ms), r, g, b); }
  shake(ms: number, k: number) { if (!this.ctl.settings.reduced) this.cam.shake(this.T(ms), k); }
  /** Zoom toward a point, but never past the edge of the backdrop: the centre is clamped so no black ever shows. */
  private focus(x: number, y: number, z: number, ms: number) { const cx = Phaser.Math.Clamp(x, SW / 2 / z, SW - SW / 2 / z), cy = Phaser.Math.Clamp(y, SH / 2 / z, SH - SH / 2 / z); return new Promise<void>(res => { if (this.dead) { res(); return; } this.tweens.add({ targets: this.focusP, z, x: cx, y: cy, duration: this.T(ms), ease: 'Sine.easeInOut', onUpdate: () => { this.cam.setZoom(this.focusP.z); this.cam.centerOn(this.focusP.x, this.focusP.y); }, onComplete: () => res() }); }); }
  private unfocus() { return this.focus(SW / 2, SH / 2, 1, 260); }
  float(x: number, y: number, text: string, o: { color?: string; size?: number; stroke?: string; ms?: number } = {}) {
    const t = this.add.text(x, y, text, { fontFamily: 'Bahnschrift, Segoe UI, Arial, sans-serif', fontStyle: '700', fontSize: `${o.size ?? 26}px`, color: o.color ?? '#ffffff', stroke: o.stroke ?? '#10151c', strokeThickness: 5 }).setOrigin(0.5).setDepth(60);
    this.tweens.add({ targets: t, y: y - 52, alpha: { from: 1, to: 0 }, duration: this.T(o.ms ?? 900), ease: 'Cubic.easeOut', onComplete: () => t.destroy() }); return t;
  }
  banner(text: string, color = '#ffd98a', sub = '') {
    const t = this.add.text(SW / 2, 196, text, { fontFamily: 'Bahnschrift, Segoe UI, Arial, sans-serif', fontStyle: '700', fontSize: '46px', color, stroke: '#0a0f14', strokeThickness: 8 }).setOrigin(0.5).setDepth(70).setScrollFactor(0).setAlpha(0).setScale(1.25);
    const u = sub ? this.add.text(SW / 2, 238, sub, { fontFamily: 'Bahnschrift, Segoe UI, Arial, sans-serif', fontSize: '20px', color: '#cfe7ee', stroke: '#0a0f14', strokeThickness: 5 }).setOrigin(0.5).setDepth(70).setScrollFactor(0).setAlpha(0) : null;
    this.tweens.add({ targets: [t, ...(u ? [u] : [])], alpha: 1, scale: 1, duration: this.T(260), ease: 'Back.easeOut' }); this.time.delayedCall(this.T(1500), () => this.tweens.add({ targets: [t, ...(u ? [u] : [])], alpha: 0, duration: 380, onComplete: () => { t.destroy(); u?.destroy(); } }));
  }

  /* ------------------------------------------------------------------ overhead UI for foes */
  private makeOverhead(id: string, name: string) {
    const f = { fontFamily: 'Bahnschrift, Segoe UI, Arial, sans-serif', fontStyle: '700' };
    this.overhead.set(id, { name: this.add.text(0, 0, name.toUpperCase(), { ...f, fontSize: '15px', color: '#e8f1f4', stroke: '#0a0f14', strokeThickness: 4 }).setOrigin(0.5).setDepth(41), plate: this.add.text(0, 0, '', { ...f, fontSize: '15px', color: '#ffe9b0', stroke: '#0a0f14', strokeThickness: 4 }).setOrigin(0, 0.5).setDepth(43), icon: this.add.image(0, 0, 'ic-impact').setDisplaySize(30, 30).setDepth(43).setVisible(false), stat: this.add.text(0, 0, '', { ...f, fontSize: '13px', color: '#9fe8ff', stroke: '#0a0f14', strokeThickness: 3 }).setOrigin(0.5).setDepth(41) });
  }
  private drawOverhead(dt: number) {
    const g = this.uiG; g.clear(); const disp = this.ctl.display.actors, hover = this.ctl.hoverTargets, tt = this.time.now / 1000;
    for (const [id, v] of this.foes) {
      const a = disp[id], o = this.overhead.get(id)!, show = !v.ko && !!a; for (const x of [o.name, o.plate, o.icon, o.stat]) x.setVisible(show && (x !== o.icon || !!a?.intent));
      if (!show) continue;
      const w = v.cfg.w * 1.0 + 20, x = v.x, top = v.y - v.cfg.hpTop * (v.baseScale > 1 ? 1 : 1) - 6, y = top; v.shownHp += (a.hp - v.shownHp) * Math.min(1, dt * 0.014); v.shownBrk += ((a.brk ? a.brk.cur / a.brk.max : 0) - v.shownBrk) * Math.min(1, dt * 0.014);
      const isHover = hover.includes(id);
      g.fillStyle(0x05080c, 0.78).fillRoundedRect(x - w / 2 - 3, y - 3, w + 6, 17, 4); g.fillStyle(0x3a1018, 1).fillRect(x - w / 2, y, w, 8); g.fillStyle(a.hp / a.maxHp < 0.34 ? 0xff7a4a : 0xe0463e, 1).fillRect(x - w / 2, y, w * Math.max(0, v.shownHp / a.maxHp), 8); g.fillStyle(0xffffff, 0.18).fillRect(x - w / 2, y, w * Math.max(0, v.shownHp / a.maxHp), 3);
      if (a.brk) { const exp = a.brk.exposed; g.fillStyle(0x0c1820, 1).fillRect(x - w / 2, y + 10, w, 4); g.fillStyle(exp ? 0xffffff : 0x56d8ff, exp ? 0.6 + 0.4 * Math.sin(tt * 18) : 1).fillRect(x - w / 2, y + 10, w * (exp ? 1 : Math.max(0, v.shownBrk)), 4); }
      o.name.setPosition(x, y - 14); o.stat.setPosition(x, y + 24).setText(`${a.brk?.exposed ? 'EXPOSED ' : ''}${a.statuses.map(s => `${s.id === 'burn' ? 'BURN' : s.id.toUpperCase()} ${s.turns}`).join('  ')}`.trim());
      const it = a.intent, ab = it ? ABILITIES[it.ability] : null;
      if (ab && it) { const tgt = it.targets.length > 1 ? 'ALL' : it.targets[0] ? this.ctl.state.actors.find(q => q.id === it.targets[0])?.name.toUpperCase() ?? '' : ''; const label = `${ab.name}${tgt ? `  → ${tgt}` : ''}`; o.plate.setText(label); const tw0 = o.plate.width + 44; const py = y - 40 - (ENEMIES[this.ctl.state.actors.find(q => q.id === id)!.defId].boss ? 0 : (this.ctl.state.actors.find(q => q.id === id)!.slot % 2) * 36); g.fillStyle(0x090d13, 0.88).fillRoundedRect(x - tw0 / 2, py - 17, tw0, 34, 7); g.lineStyle(1.5, ab.tags.includes('heavy') ? RED : GOLD, 0.9).strokeRoundedRect(x - tw0 / 2, py - 17, tw0, 34, 7); o.icon.setTexture(`ic-${ab.icon}`).setPosition(x - tw0 / 2 + 20, py).setDisplaySize(26, 26).setVisible(true); o.plate.setPosition(x - tw0 / 2 + 38, py); }
      else { o.plate.setText(''); o.icon.setVisible(false); }
      if (isHover) { const c = v.center, s = v.cfg.w * 0.9, y2 = c.y; g.lineStyle(3, GOLD, 0.95); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.moveTo(c.x + sx * s, y2 + sy * s * 0.62 - sy * 12); g.lineTo(c.x + sx * s, y2 + sy * s * 0.62); g.lineTo(c.x + sx * (s - 14), y2 + sy * s * 0.62); g.strokePath(); } }
    }
    const act = this.actingId ?? (this.ctl.mode === 'command' || this.ctl.mode === 'timing' ? this.ctl.display.activeId : null);
    const av = act ? this.heroes.get(act) ?? this.foes.get(act) : null; if (av && !(av as { ko?: boolean }).ko) this.marker.setVisible(true).setPosition(av.x, av.y + 8).setAlpha(0.7 + 0.3 * Math.sin(tt * 6)).setScale(this.heroes.has(act!) ? 1 : (this.foes.get(act!)!.cfg.w / 100 + 0.4)); else this.marker.setVisible(false);
  }
  /** Persistent stance glow: embers while a form is awake, a cool ring while Surge runs. Pure presentation of the display model. */
  private drawAuras() {
    const t = this.clock / 1000;
    for (const [id, h] of this.heroes) {
      const a = this.ctl.display.actors[id], form = false, surge = !!a && !a.ko && a.statuses.some(x => x.id === 'surge'), want = surge ? 'b14-bloom' : null;
      if (!want || this.ctl.settings.reduced && !form) { if (h.aura) { h.aura.destroy(); h.aura = null; } continue; }
      if (h.aura && h.aura.texture.key !== want) { h.aura.destroy(); h.aura = null; }
      if (!h.aura) h.aura = this.img(want, h.x, h.y - 6, { w: form ? 170 : 120, a: 0.4, tint: form ? 0xffa850 : 0x7fe8ff, depth: 9 });
      h.aura.setPosition(h.x + 6, h.y - 4 + Math.sin(t * 3) * 2).setAlpha((form ? 0.38 : 0.3) + 0.12 * Math.sin(t * 4)).setAngle(t * 20);
    }
  }
  private drawRings() {
    const g = this.ringG; g.clear(); const p = this.ctl.prompt; if (!p || !p.live) return;
    const t = p.elapsed / p.total, center = p.kind === 'reaction' ? 0.5 : 1;
    const pts = p.kind === 'reaction' ? p.targets.map(id => this.heroes.get(id)).filter((h): h is HeroView => !!h).map(h => h.chest) : [this.hero0().chest];
    const goal = center, k = Math.min(1.1, t / goal), r = 120 - 84 * Math.min(1, k), perfect = Math.abs(t - goal) < (p.kind === 'reaction' ? 80 / 600 : 90 / 520);
    for (const c of pts) { g.lineStyle(4, 0xffffff, 0.25 + 0.5 * (1 - Math.min(1, k))).strokeCircle(c.x, c.y, r); g.lineStyle(perfect ? 7 : 3, perfect ? GOLD : TEAL, perfect ? 1 : 0.85).strokeCircle(c.x, c.y, 36); }
  }

  /* ------------------------------------------------------------------ frame loop */
  update(_t: number, dt: number) {
    if (!this.ready || this.dead) return;
    this.sp = this.ctl.settings.quick ? 0.62 : 1; this.clock += dt; this.ctl.tick(dt);
    this.light.setAlpha(0.42 + 0.1 * Math.sin(this.clock / 1400)); this.light.x = Math.sin(this.clock / 5200) * 10;
    this.drawOverhead(dt); this.drawRings(); this.drawAuras();
    if (!this.busy && this.ctl.mode === 'presenting') {
      const evs = this.ctl.pull();
      if (evs.length) { this.busy = true; this.play(evs).catch(e => console.error('[tactics] playback', e)).finally(() => { this.busy = false; this.syncAll(); this.ctl.presented(); }); }
      else { this.syncAll(); this.ctl.presented(); }
    }
  }
  /** After every batch: bring every view and the display model to exactly what the engine says (the safety net behind the animation). */
  private syncAll() {
    for (const a of this.ctl.state.actors) {
      this.ctl.display.actors[a.id] = this.ctl.viewOf(a.id);
      const h = this.heroes.get(a.id); if (h) { if (h.form !== a.form) h.setForm(a.form); h.setShield(a.guard); if (a.ko && !h.ko) { h.ko = true; void h.play('Death'); } else if (!a.ko && h.ko) { h.ko = false; h.idle(); } }
      const f = this.foes.get(a.id); if (f) { f.ko = a.ko; f.spr.setVisible(!a.ko).setAlpha(a.ko ? 0 : 1); f.shadow.setVisible(!a.ko); if (!a.ko && f.spr.x !== f.bx) f.place(f.bx, f.by); }
    }
    this.actingId = null; this.ctl.touch();
  }

  /* ------------------------------------------------------------------ playback */
  private async play(evs: BattleEvent[]) {
    let i = 0;
    while (i < evs.length && !this.dead) {
      const e = evs[i];
      if (e.t === 'turn_start') { this.actingId = this.foes.has(e.actor) ? e.actor : null; if (this.foes.has(e.actor)) this.ctl.display.activeId = e.actor; i++; continue; }
      if (e.t === 'intent') { this.ctl.display.actors[e.actor] && (this.ctl.display.actors[e.actor].intent = { ability: e.ability, targets: e.targets }); this.ctl.touch(); i++; continue; }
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
    const hits = group.filter((x): x is HitEv | DodgeEv => (x.t === 'hit' && !x.counter && !x.dot) || x.t === 'dodged'), aux = group.filter(x => !hits.includes(x as HitEv));
    const ctx: Ctx = { actor, ab, targets, hits, aux, landed: new Set(), maxIdx: hits.reduce((m, h) => Math.max(m, h.idx), 0), landIdx: i => { for (const h of hits) if (h.idx === i && !ctx.landed.has(h)) { ctx.landed.add(h); this.land(h); } }, landAll: () => { for (const h of hits) if (!ctx.landed.has(h)) { ctx.landed.add(h); this.land(h); } } };
    return ctx;
  }
  private async doAction(e: Extract<BattleEvent, { t: 'action' }>, group: BattleEvent[], prompts: boolean) {
    const ab = ABILITIES[e.ability], ctx = this.makeCtx(e.actor, ab, e.targets, group);
    if (this.heroes.has(e.actor)) {
      await this.heroAct(ctx); ctx.landAll(); await this.finishAux(ctx); this.hero(e.actor).idle(); this.hero(e.actor).spr.setFlipX(false); await this.unfocus(); return;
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
  private async finishAux(ctx: Ctx) {
    for (const x of ctx.aux) await this.applyAux(x);
    for (const x of ctx.aux) if (x.t === 'hit' && x.counter) { /* handled in applyAux */ }
  }

  /* ------------------------------------------------------------------ event application */
  private async cue(e: Extract<BattleEvent, { t: 'reaction_prompt' }>) {
    txPlay('tx_cue'); const ab = ABILITIES[e.ability]; for (const id of e.targets) { const h = this.heroes.get(id); if (!h) continue; this.float(h.x, h.chest.y - 70, '!', { color: '#ff6a5a', size: 44, ms: 700 }); }
    void this.pulse('ef-circle-warn', this.hero0().x, this.hero0().y + 6, { w0: 120, w1: 190, ms: 560, a: 0.38, depth: 4, tint: ab.tags.includes('heavy') ? RED : 0xffb06a });
    await this.wait(90);
  }
  private async reactionVisual(e: Extract<BattleEvent, { t: 'reaction' }>) {
    const h = this.hero0(), c = h.chest, txt: Record<string, [string, string]> = { 'dodge:perfect': ['PERFECT DODGE', '#ffe38a'], 'parry:perfect': ['PARRY!', '#ffe38a'], 'dodge:good': ['GOOD DODGE', '#9fe8ff'], 'parry:good': ['GOOD PARRY', '#9fe8ff'], 'standard:standard': ['GUARDED', '#9fe8ff'], 'dodge:miss': ['MISS', '#ff9a8a'], 'parry:miss': ['MISS', '#ff9a8a'] };
    txPlay(e.grade === 'perfect' ? (e.kind === 'parry' ? 'parry_perfect' : 'tx_perfect') : e.grade === 'good' || e.grade === 'standard' ? 'tx_good' : 'tx_hurt', e.grade === 'miss' ? 0.2 : 0.9);
    const t = txt[`${e.kind}:${e.grade}`]; if (t) this.float(c.x, c.y - 84, t[0], { color: t[1], size: e.grade === 'perfect' ? 34 : 24, ms: 1100 });
    if (e.grade === 'perfect') { void this.pulse('ab-ring', c.x, c.y, { w0: 60, w1: 260, ms: 340, tint: GOLD }); this.blip('ab-flash', c.x, c.y, { w: 90, a: 0.9 }, 300); }
  }
  /** a single hit (or whiff) landing on its target */
  private land(h: HitEv | DodgeEv) {
    const tp = this.viewPos(h.target);
    if (h.t === 'dodged') { txPlay('tx_dodge'); const hv = this.heroes.get(h.target); if (hv) { void this.dodgeHop(hv); } this.float(tp.x, tp.y - 40, 'DODGED', { color: '#9fe8ff', size: 22 }); return; }
    const d = this.ctl.display.actors[h.target]; if (d) { d.hp = h.hp; d.maxHp = h.maxHp; this.ctl.touch(); }
    const foe = this.foes.get(h.target), hero = this.heroes.get(h.target);
    txPlay(h.crit ? 'tx_crit' : h.dmg >= 60 ? 'tx_hit_heavy' : this.heroes.has(h.target) ? 'tx_hurt' : 'tx_hit', h.crit ? 1 : 0.9);
    const color = h.dot ? '#ffa24a' : hero ? '#ff8f80' : h.crit ? '#ffd24a' : '#ffffff', size = h.crit ? 40 : h.dmg >= 60 ? 32 : 26;
    this.float(tp.x + Phaser.Math.Between(-14, 14), tp.y - 30, `${h.dmg}${h.crit ? '!' : ''}`, { color, size });
    if (h.weak > 0) this.float(tp.x, tp.y - 62, 'WEAK', { color: '#8fe8ff', size: 15, ms: 800 }); else if (h.weak < 0) this.float(tp.x, tp.y - 62, 'RESIST', { color: '#9aa7b0', size: 15, ms: 800 });
    if (h.exposed) this.float(tp.x, tp.y - 78, 'EXPOSED ×1.25', { color: '#ffffff', size: 14, ms: 800 });
    if (foe) { this.flash(foe.spr, 0xffffff); this.tweens.add({ targets: foe.spr, x: foe.spr.x + 9, duration: 55, yoyo: true }); const sp = this.img('ef-hit-spark', tp.x + Phaser.Math.Between(-10, 10), tp.y + Phaser.Math.Between(-14, 14), { w: h.crit ? 96 : 64, a: 0.95 }); this.tweens.add({ targets: sp, alpha: 0, duration: this.T(230), onComplete: () => sp.destroy() }); }
    if (hero) { if (!h.killed && !hero.ko) { hero.spr.setTint(0xff8070); this.time.delayedCall(170, () => hero.spr.clearTint()); void hero.play('Hurt', { stopAt: 5, fps: 24 }).then(() => { if (!hero.ko) hero.idle(); }); } this.shake(140, h.dmg > 50 ? 0.006 : 0.003); }
    else if (h.crit || h.dmg >= 60) this.shake(110, 0.0035);
  }
  private async dodgeHop(h: HeroView) { h.spr.setAlpha(0.55); await this.tw(h.spr, { y: h.by - 26, x: h.bx - 36 }, 120); await this.tw(h.spr, { y: h.by, x: h.bx }, 150, 'Sine.easeIn'); h.spr.setAlpha(1); }
  private async applyAux(e: BattleEvent) {
    const disp = this.ctl.display.actors;
    switch (e.t) {
      case 'resource': { const d = disp[e.actor]; if (d) { d.energy = e.energy; d.drive = e.drive; d.od = e.od; this.ctl.touch(); } break; }
      case 'guard': { const d = disp[e.actor]; if (d) d.guard = e.on; this.heroes.get(e.actor)?.setShield(e.on); this.ctl.touch(); break; }
      case 'status': { const d = disp[e.actor]; if (d) { d.statuses = d.statuses.filter(s => s.id !== e.id); if (e.op !== 'expire') d.statuses.push({ id: e.id, turns: e.turns }); this.ctl.touch(); } const p = this.viewPos(e.actor); if (e.op === 'apply') this.float(p.x, p.y - 90, e.id === 'burn' ? 'BURNING' : e.id.toUpperCase(), { color: e.id === 'burn' ? '#ffa24a' : '#9fe8ff', size: 18 }); break; }
      case 'break_dmg': { const d = disp[e.actor]; if (d?.brk) { d.brk.cur = e.cur; this.ctl.touch(); } break; }
      case 'break': { txPlay('tx_break'); const v = this.foe(e.actor), c = v.center; if (disp[e.actor]?.brk) disp[e.actor].brk!.exposed = true; this.ctl.touch(); this.banner('BREAK!', '#9fe8ff', `${ENEMIES[this.ctl.state.actors.find(a => a.id === e.actor)!.defId].name} is exposed`); void this.pulse('b14-shatter', c.x, c.y, { w0: 80, w1: 340, ms: 420 }); this.shake(220, 0.006); await this.tw(v.spr, { angle: -6 }, 120); await this.tw(v.spr, { angle: 0 }, 220); break; }
      case 'expose_end': { const d = disp[e.actor]; if (d?.brk) { d.brk.exposed = false; d.brk.cur = d.brk.max; this.ctl.touch(); } break; }
      case 'stagger': { const v = this.foes.get(e.actor); if (v && this.ctl.state.actors.find(a => a.id === e.actor)?.stagger === false) { this.float(v.x, v.center.y - 30, 'STAGGERED', { color: '#9fe8ff', size: 20 }); await this.tw(v.spr, { angle: 5 }, 110); await this.tw(v.spr, { angle: 0 }, 160); } break; }
      case 'form': { const d = disp[e.actor]; if (d) { d.form = e.form; this.ctl.touch(); } const h = this.heroes.get(e.actor); if (h && e.op === 'exit') { h.setForm(0); this.float(h.x, h.chest.y - 90, e.reason === 'manual' ? 'REVERT' : 'FORM ENDS', { color: '#ffd98a', size: 22 }); void this.pulse('kk-halo', h.x, h.y, { w0: 90, w1: 260, ms: 380, a: 0.7 }); } else if (h && e.op === 'enter') h.setForm(e.form); break; }
      case 'phase': { txPlay('boss_phase'); const v = this.foe(e.actor); this.ctl.display.actors[e.actor].intent = null; this.banner(e.text, '#ff8a6a', 'The second phase begins'); this.shake(500, 0.009); this.camFlash(260, 255, 120, 90); v.pose('roar'); this.blip('ef-circle-slam', v.x, v.y + 6, { w: 140, a: 0.9, depth: 4 }, 500); void this.pulse('ef-circle-slam', v.x, v.y + 6, { w0: 150, w1: 700, ms: 700, a: 0.8, depth: 4 }); v.spr.setTint(0xffb0a0); await this.wait(900); v.spr.clearTint(); v.loop(); break; }
      case 'ko': await this.applyKo(e.actor); break;
      case 'end': { txPlay(e.outcome === 'won' ? 'tx_win' : 'tx_lose'); if (e.outcome === 'won') { const h = this.hero0(); if (h && !h.ko) { this.banner('VICTORY', '#ffd98a'); void this.pulse('kk-halo', h.x, h.y, { w0: 90, w1: 340, ms: 700, a: 0.8 }); await (h.form === 1 ? h.play('Victory', { fps: 12 }) : h.play('Uppercut', { stopAt: 11, fps: 20 })); } } else this.banner('DEFEAT', '#ff8a7a'); await this.wait(350); break; }
      case 'hit': if (e.counter) await this.counter(e); else if (e.dot) this.land(e); break;
      default: break;
    }
  }
  private async counter(e: HitEv) {
    const h = this.heroes.get(e.source), f = this.foes.get(e.target); if (!h || !f) return;
    await this.tw(h.spr, { x: Math.max(h.bx, f.x - 150) }, 110); await h.play('BasicPunch', { stopAt: 7, fps: 26, events: { 5: () => { this.land(e); void this.pulse('b14-slash', f.center.x - 20, f.center.y, { w0: 60, w1: 150, ms: 200 }); } } }); await this.tw(h.spr, { x: h.bx }, 150); h.idle();
  }
  private async applyKo(id: string) {
    txPlay('tx_ko'); const h = this.heroes.get(id), f = this.foes.get(id);
    if (h) { h.ko = true; this.ctl.display.actors[id].ko = true; this.ctl.touch(); await h.play('Death'); return; }
    if (!f) return; f.ko = true; this.ctl.display.actors[id].ko = true; this.ctl.touch(); const c = f.center;
    void this.pulse('ef-death-burst', c.x, c.y, { w0: 80, w1: f.cfg.w * 2.2, ms: 480 }); this.flash(f.spr, 0xffffff, 120); if (f.cfg.pose) f.pose('death'); await this.wait(120);
    await Promise.all([this.tw(f.spr, { alpha: 0, y: f.spr.y + 8 }, 460), this.tw(f.shadow, { alpha: 0 }, 460)]); f.spr.setVisible(false); this.shake(160, 0.004);
  }

  /* ------------------------------------------------------------------ Kai choreography */
  private async approach(h: HeroView, f: EnemyView, ms = 230) { const x = f.x - 118 - f.cfg.w * 0.3, y = f.y + 6; h.spr.setFlipX(false); void h.play('Run', { loop: true }); await this.tw(h.spr, { x, y }, ms, 'Cubic.easeOut'); h.shadow.setPosition(h.spr.x, y + 4); }
  private async retreat(h: HeroView, ms = 230) { h.spr.setFlipX(true); void h.play('Run', { loop: true }); await this.tw(h.spr, { x: h.bx, y: h.by }, ms, 'Cubic.easeOut'); h.spr.setFlipX(false); h.shadow.setPosition(h.bx, h.by + 4); h.idle(); }
  private tracker(h: HeroView) { return this.time.addEvent({ delay: 16, loop: true, callback: () => h.shadow.setPosition(h.spr.x, h.spr.y + 4) }); }
  private muzzle(h: HeroView) { const a = BEAM_MUZZLE[h.form === 0 ? 'base' : 'f1'].east; return { x: h.spr.x + a.x, y: h.spr.y + a.y }; }
  private orbHand(h: HeroView) { const a = SPHERE_RELEASE[h.form === 0 ? 'base' : 'f1'].east; return { x: h.spr.x + a.x, y: h.spr.y + a.y }; }
  private centroid(ids: string[]) { const p = ids.map(id => this.viewPos(id)); return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length }; }
  private async heroAct(c: Ctx) {
    const h = this.hero(c.actor), fx = c.ab.fx, foes = c.targets.filter(id => this.foes.has(id)), f0 = foes[0] ? this.foe(foes[0]) : null, tr = this.tracker(h);
    try {
      if (f0) void this.focus((h.bx + f0.x) / 2 + 20, (h.by + f0.y) / 2 - 40, fx === 'kai_nova' || fx === 'kai_crucible' ? 1.04 : 1.07, 260);
      switch (fx) {
        case 'kai_basic': {
          const f = f0!, n = c.maxIdx + 1, form = h.form; await this.approach(h, f);
          for (let i = 0; i < n; i++) {
            const fin = form === 1 && i === n - 1;
            txPlay('tx_swing'); await h.play(fin ? 'Uppercut' : 'BasicPunch', { stopAt: fin ? 11 : 8, fps: fin ? 28 : 24, events: { [fin ? 6 : 5]: () => { c.landIdx(i); void this.pulse(fin ? 'kk-slash' : 'b14-jab', f.center.x - 26, f.center.y + (fin ? -20 : 0), { w0: fin ? 70 : 50, w1: fin ? 190 : 120, ms: 220, rot: fin ? -0.9 : 0, tint: form === 1 ? 0xffb05a : 0xffffff }); } } });
            await this.wait(c.hits.find(x => x.idx === i && 'crit' in x && x.crit) ? 110 : 50);
          }
          await this.retreat(h); break;
        }
        case 'kai_surge': { txPlay('tx_charge'); await h.play('Uppercut', { stopAt: 11, fps: 26, events: { 3: () => { void this.pulse('kk-halo', h.x, h.y - 8, { w0: 80, w1: 300, ms: 520, a: 0.9 }); }, 6: () => { void this.pulse('b14-bloom', h.x, h.chest.y, { w0: 60, w1: 260, ms: 420 }); this.camFlash(120, 255, 200, 120); } } }); break; }
        case 'kai_lance': {
          txPlay('tx_charge', 0.6); await h.play('Beam', { stopAt: 18, fps: 22, events: { 4: () => { this.blip('ab-flash', this.muzzle(h).x, this.muzzle(h).y, { w: 70, a: 0.9 }, 300); }, 10: () => { void this.fireLance(c, h); } } }); await this.wait(240); break;
        }
        case 'kai_nova': {
          let orb: Phaser.GameObjects.Image | null = null; const ctr = this.centroid(foes);
          await h.play('Sphere', { stopAt: 19, fps: 22, events: { 7: () => { const p = this.orbHand(h); orb = this.img('kk-orb', p.x - 6, p.y - 22, { w: 20, a: 0.95 }); this.tweens.add({ targets: orb, scale: orb.scale * 4.2, duration: this.T(420), ease: 'Sine.easeOut' }); }, 16: () => { if (orb) { const o = orb, p = this.orbHand(h); o.setPosition(p.x, p.y - 12); void this.fly('kk-orb', p, { x: ctr.x, y: ctr.y }, 360, { w: 96, arc: 60, rotate: false }).then(() => { void this.novaBurst(c, foes); }); o.destroy(); orb = null; } } } });
          await this.wait(620); break;
        }
        case 'kai_scatter': {
          await h.play('Beam', { stopAt: 18, fps: 22, events: { 10: () => { void this.scatter(c, h, foes); } } }); await this.wait(900); break;
        }
        case 'kai_rise': {
          await h.play('Slam', { stopAt: 16, fps: 22, events: { 11: () => { void this.pillars(c, foes); } } }); await this.wait(780); break;
        }
        case 'kai_crucible': {
          await h.play('Slam', { stopAt: 16, fps: 22, events: { 11: () => { void this.crucible(c, foes); } } }); await this.wait(1350); break;
        }
        case 'kai_lunge': {
          const f = f0!; const orb = { v: null as Phaser.GameObjects.Image | null };
          await h.play('Lunge', { stopAt: 2, fps: 18, events: { 0: () => { const p = this.orbHand(h); orb.v = this.img('kk-orb', p.x, p.y - 16, { w: 18 }); this.tweens.add({ targets: orb.v, scale: orb.v.scale * 5, angle: 360, duration: this.T(520) }); } } });
          await this.wait(340); orb.v?.destroy();
          txPlay('tx_dash'); void h.play('Dash', { fps: 34, stopAt: 6 }); this.blip('b14-comet_streak', h.x, h.chest.y, { w: 260, a: 0.8, ox: 1, rot: 0 }, 260); const sx = h.x; await this.tw(h.spr, { x: f.x - 96 - f.cfg.w * 0.28, y: f.y + 6 }, 150, 'Cubic.easeIn');
          c.landIdx(0); txPlay('tx_hit_heavy'); void this.pulse('kk-slash', f.center.x - 20, f.center.y, { w0: 80, w1: 220, ms: 220, rot: -0.4, tint: 0xffc060 }); void h.play('Uppercut', { stopAt: 9, fps: 30 }); await this.wait(150);
          void this.pulse('kk-comet', f.center.x, f.y + 6, { w0: 150, w1: 420, ms: 520, oy: 0.82, ox: 0.5 }); void this.pulse('kk-burst', f.center.x, f.center.y, { w0: 120, w1: 360, ms: 380 }); this.shake(260, 0.008); c.landIdx(1); this.camFlash(110, 255, 220, 140); await this.wait(200); void sx;
          await this.retreat(h, 260); break;
        }
        case 'guard': { txPlay('tx_guard'); await this.tw(h.spr, { scaleY: 0.94 }, 90); void this.pulse('ab-dome', h.x + 8, h.chest.y + 6, { w0: 130, w1: 190, ms: 420, a: 0.9, tint: 0x9fe8ff }); void this.pulse('kk-halo', h.x, h.y, { w0: 70, w1: 200, ms: 360, a: 0.7 }); await this.tw(h.spr, { scaleY: 1 }, 140); await this.wait(120); break; }
        case 'charge': {
          txPlay('tx_charge'); const base = h.chest; for (let i = 0; i < 4; i++) this.time.delayedCall(this.T(i * 90), () => { void this.pulse('kk-tpring', base.x, base.y, { w0: 260 - i * 20, w1: 40, ms: 520, a: 0.7 }); }); await this.tw(h.spr, { scaleY: 0.95 }, 220); this.blip('ab-flash', base.x, base.y, { w: 120 }, 300); void this.pulse('b14-bloom', base.x, base.y, { w0: 40, w1: 240, ms: 380 }); await this.tw(h.spr, { scaleY: 1 }, 130); break;
        }
        case 'transform': {
          txPlay('tx_transform'); void this.pulse('kk-sigil', h.x, h.y + 6, { w0: 120, w1: 360, ms: 1100, a: 0.9, depth: 5 }); h.form = 1; await h.play('Transform', { fps: 20, events: { 6: () => { void this.pulse('kk-erupt', h.x, h.y + 6, { w0: 130, w1: 230, ms: 560, oy: 0.95 }); this.camFlash(180, 255, 220, 150); }, 7: () => { void this.pulse('b14-sigil_f2', h.x, h.chest.y, { w0: 120, w1: 520, ms: 620 }); this.shake(320, 0.007); this.float(h.x, h.chest.y - 100, 'FLAREBOUND', { color: '#ffb35a', size: 30, ms: 1300 }); } } }); await this.wait(160); break;
        }
        case 'revert': { txPlay('tx_revert'); await this.wait(60); break; }
        default: await this.wait(300);
      }
    } finally { tr.remove(); }
  }
  private async fireLance(c: Ctx, h: HeroView) {
    const m = this.muzzle(h), foes = c.targets, p = this.viewPos(foes[0]);
    for (let k = 0; k < 3; k++) {
      txPlay('tx_beam');
      this.line(m, p, 0xfff1b0, 7, 260); this.blip('kk-sbeam', p.x, p.y, { w: 120, a: 0.9, rot: Math.atan2(p.y - m.y, p.x - m.x) }, 240); void this.pulse('ab-impact', p.x, p.y, { w0: 60, w1: 160, ms: 240 });
      c.landIdx(k * 2); for (const nb of foes.slice(1)) { this.line(p, this.viewPos(nb), 0xffe29a, 4, 220); void this.pulse('ab-impact', this.viewPos(nb).x, this.viewPos(nb).y, { w0: 40, w1: 110, ms: 220 }); }
      c.landIdx(k * 2 + 1); await this.wait(150);
    }
  }
  private async novaBurst(c: Ctx, foes: string[]) {
    txPlay('tx_burst'); for (const id of foes) { const p = this.viewPos(id); void this.pulse('kk-burst', p.x, p.y, { w0: 100, w1: 300, ms: 400 }); } this.shake(240, 0.006); c.landIdx(0); await this.wait(240);
    for (const id of foes) { const p = this.viewPos(id); void this.pulse('kk-orb', p.x, p.y, { w0: 90, w1: 220, ms: 320, a: 0.9 }); } c.landIdx(1);
  }
  private async scatter(c: Ctx, h: HeroView, foes: string[]) {
    const m = this.muzzle(h), waves = c.maxIdx + 1;
    for (let w = 0; w < waves; w++) {
      const arr: Promise<void>[] = []; txPlay('tx_bolt');
      for (let k = 0; k < 3; k++) { const t = this.viewPos(foes[(w * 3 + k) % foes.length]), to = { x: t.x + Phaser.Math.Between(-24, 24), y: t.y + Phaser.Math.Between(-26, 26) }; arr.push(new Promise(res => { this.time.delayedCall(this.T(k * 55), () => { void this.fly('ab-orb', m, to, 210, { w: 34, tint: 0xffc060, arc: 24 }).then(() => { void this.pulse('ab-impact', to.x, to.y, { w0: 36, w1: 100, ms: 200 }); res(); }); }); })); }
      await Promise.all(arr); c.landIdx(w); await this.wait(60);
    }
  }
  private async pillars(c: Ctx, ids: string[]) {
    const prim = this.viewPos(ids[0]); const mk = (x: number, y: number) => { void this.pulse('kk-sigil', x, y + 6, { w0: 60, w1: 150, ms: 360, a: 0.8, depth: 5 }); const im = this.img('kk-pillar', x, y + 8, { w: 100, oy: 0.95, a: 0.95 }); im.setScale(im.scaleX, 0.1); this.tweens.add({ targets: im, scaleY: im.scaleX * 1.25, duration: this.T(150), ease: 'Cubic.easeOut', yoyo: false, onComplete: () => { this.tweens.add({ targets: im, alpha: 0, duration: this.T(260), onComplete: () => im.destroy() }); } }); };
    const prime = this.foe(ids[0]);
    for (let k = 0; k < 4; k++) { txPlay('tx_pillar'); mk(prime.x + Phaser.Math.Between(-18, 18), prime.y); this.shake(90, 0.003); await this.wait(80); c.landIdx(k); await this.wait(50); }
    for (let k = 4; k <= c.maxIdx; k++) { for (const nb of ids.slice(1)) { const v = this.foe(nb); mk(v.x, v.y); } await this.wait(80); c.landIdx(k); await this.wait(80); } void prim;
  }
  private async crucible(c: Ctx, ids: string[]) {
    const ctr = this.centroid(ids), gy = Math.max(...ids.map(id => this.foe(id).y)) + 4; const sig = this.img('kk-sigil', ctr.x, gy, { w: 70, a: 0.0, depth: 5 }); this.tweens.add({ targets: sig, alpha: 0.95, scale: sig.scale * 5, duration: this.T(420) });
    const gl = this.img('kk-glyph', ctr.x, gy, { w: 200, a: 0.6, depth: 5 }); this.tweens.add({ targets: gl, angle: 360, duration: this.T(1800) });
    const back = ids.map(id => { const v = this.foe(id); const o = { v, x: v.spr.x }; this.tweens.add({ targets: v.spr, x: v.spr.x + (ctr.x - v.spr.x) * 0.35, duration: this.T(380), ease: 'Sine.easeInOut' }); return o; });
    await this.wait(420);
    txPlay('tx_charge'); for (let k = 0; k < 3; k++) { txPlay('tx_pillar', 0.7); void this.pulse('kk-tpring', ctr.x, ctr.y, { w0: 80, w1: 400, ms: 360, a: 0.9 }); this.shake(90, 0.003); c.landIdx(k); await this.wait(260); }
    txPlay('tx_burst'); void this.pulse('kk-erupt', ctr.x, gy, { w0: 220, w1: 360, ms: 700, oy: 0.95 }); for (const id of ids) { const p = this.viewPos(id); void this.pulse('kk-burst', p.x, p.y, { w0: 120, w1: 340, ms: 420 }); } this.shake(420, 0.011); this.camFlash(140, 255, 220, 140); c.landIdx(3);
    await this.wait(260); for (const b of back) void this.tw(b.v.spr, { x: b.x }, 240); sig.destroy(); gl.destroy(); await this.wait(240);
  }

  /* ------------------------------------------------------------------ foe choreography */
  private async enemyWindup(c: Ctx) {
    const v = this.foe(c.actor), fx = c.ab.fx, hero = this.hero0(); v.loop(); txPlay('tx_windup', 0.8);
    void this.focus((v.x + hero.x) / 2, (v.y + hero.y) / 2 - 30, 1.05, 300);
    if (fx === 'e_melee' || fx === 'e_lunge') { v.spr.setTint(0xffb0a0); await Promise.all([this.tw(v.spr, { x: v.bx + 22, angle: 7 }, fx === 'e_lunge' ? 380 : 260), this.tw(v.shadow, { x: v.bx + 22 }, 260)]); }
    else if (fx === 'e_bolt' || fx === 'e_volley') { v.spr.setTint(0xc0b0ff); void this.pulse('ef-bolt-hit', v.center.x - 40, v.center.y - 10, { w0: 20, w1: 100, ms: 420, a: 0.9, tint: 0xb090ff }); await this.tw(v.spr, { y: v.by - 16 }, 340); }
    else if (fx === 'w_smash') { v.pose('rupture_windup'); await this.tw(v.spr, { y: v.by - 12 }, 360); }
    else if (fx === 'w_spear') { v.pose('sweep_windup'); await this.tw(v.spr, { x: v.bx + 16 }, 280); }
    else if (fx === 'w_quake') { v.pose('rupture_windup'); void this.pulse('ef-circle-warn', hero.x + 120, hero.y, { w0: 260, w1: 560, ms: 640, a: 0.55, depth: 4, tint: 0xff6a4a }); await this.tw(v.spr, { y: v.by - 16 }, 400); }
    else if (fx === 'w_charge') { v.pose('charge_windup'); void this.pulse('ef-chevron', (v.x + hero.x) / 2, hero.y + 8, { w0: 240, w1: 260, ms: 520, a: 0.7, depth: 4 }); await this.tw(v.spr, { x: v.bx + 30 }, 380); }
  }
  private async enemyStrike(c: Ctx) {
    const v = this.foe(c.actor), fx = c.ab.fx, hero = this.hero0(), hp = hero.chest, dodged = c.hits.length > 0 && c.hits.every(x => x.t === 'dodged'); v.spr.clearTint(); v.spr.tintMode = Phaser.TintModes.MULTIPLY;
    const through = async (dx: number, ms: number) => { await Promise.all([this.tw(v.spr, { x: hero.x + dx, y: hero.y + 4, angle: 0 }, ms, 'Cubic.easeIn'), this.tw(v.shadow, { x: hero.x + dx }, ms)]); };
    if (fx !== 'e_bolt' && fx !== 'e_volley') txPlay(fx.startsWith('w_') ? 'tx_slam' : 'tx_swing', 0.8); else txPlay('tx_bolt', 0.8);
    if (fx === 'e_melee' || fx === 'e_lunge') {
      await through(dodged ? -60 : 96, fx === 'e_lunge' ? 130 : 110); void this.pulse('b14-slash', hp.x + 30, hp.y, { w0: 70, w1: 200, ms: 220, rot: -0.7, tint: 0xff8a7a }); c.landIdx(0); await this.wait(110);
    } else if (fx === 'e_bolt') { await this.tw(v.spr, { y: v.by }, 100); await this.fly('ef-bolt', { x: v.center.x - 50, y: v.center.y }, hp, 250, { w: 62 }); void this.pulse('ef-bolt-hit', hp.x, hp.y, { w0: 60, w1: 180, ms: 240 }); c.landIdx(0); await this.wait(100); }
    else if (fx === 'e_volley') { await this.tw(v.spr, { y: v.by }, 100); for (let w = 0; w <= c.maxIdx; w++) { const from = { x: v.center.x - 50, y: v.center.y }; await Promise.all([0, 1, 2].map(k => new Promise<void>(res => this.time.delayedCall(this.T(k * 50), () => { void this.fly('ef-bolt', from, { x: hp.x + Phaser.Math.Between(-20, 20), y: hp.y + Phaser.Math.Between(-30, 30) }, 230, { w: 46 }).then(() => res()); })))); void this.pulse('ef-bolt-hit', hp.x, hp.y, { w0: 60, w1: 170, ms: 220 }); c.landIdx(w); await this.wait(60); } }
    else if (fx === 'w_smash') { v.pose('rupture_release'); await this.tw(v.spr, { y: v.by + 6 }, 110, 'Cubic.easeIn'); void this.pulse('ef-circle-slam', hero.x + 40, hero.y + 4, { w0: 120, w1: 420, ms: 420, depth: 4 }); this.shake(280, 0.01); c.landIdx(0); await this.wait(140); }
    else if (fx === 'w_spear') { v.pose('sweep_strike'); for (let k = 0; k <= c.maxIdx; k++) { await this.tw(v.spr, { x: v.bx - 90 - k * 18 }, 90, 'Cubic.easeIn'); void this.pulse('b14-lash_a', hp.x + 40, hp.y - k * 12, { w0: 220, w1: 280, ms: 200, tint: 0xff8a9a }); c.landIdx(k); await this.wait(90); await this.tw(v.spr, { x: v.bx }, 100); } }
    else if (fx === 'w_quake') { v.pose('rupture_release'); await this.tw(v.spr, { y: v.by + 6 }, 110, 'Cubic.easeIn'); void this.pulse('ef-circle-slam', v.x - 80, v.y + 6, { w0: 160, w1: 1200, ms: 560, depth: 4 }); this.shake(520, 0.012); await this.wait(300); c.landIdx(0); await this.wait(220); }
    else if (fx === 'w_charge') { v.pose('charge_strike'); await through(dodged ? -150 : 120, 170); void this.pulse('ef-chevron', hero.x + 40, hero.y + 6, { w0: 200, w1: 300, ms: 280, a: 0.9, depth: 4 }); this.shake(300, 0.011); c.landIdx(0); await this.wait(200); }
  }
  private async enemyReset(id: string) { const v = this.foe(id); if (v.ko) return; v.spr.clearTint(); v.loop(); await Promise.all([this.tw(v.spr, { x: v.bx, y: v.by, angle: 0 }, 260, 'Cubic.easeOut'), this.tw(v.shadow, { x: v.bx }, 260), this.unfocus()]); v.pose(null); this.actingId = null; }
  destroyAll() { this.dead = true; }
}
void SH;
