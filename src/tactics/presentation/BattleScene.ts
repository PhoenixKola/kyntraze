/** The Fracture Tactics battle scene. It never decides anything: it plays the ordered events the engine produced, group by group, with the real hero sheets (stage.ts, moves.ts, finishers.ts), the foes' own state frames (foeMoves.ts) and effect sprites. Damage numbers, HP, Energy and statuses reach the display model only as each hit lands. */
import Phaser from 'phaser';
import { registerContourFilter } from '../../game/render/contourFilter';
import { ASSET_BASE } from '../../app/assetBase';
import { ABILITIES, ENCOUNTERS, ENEMIES, HEROES, STATUSES } from '../content';
import type { AbilityDef, BattleEvent } from '../core/types';
import type { BattleController } from './BattleController';
import { txCue, txDuck, txMusic, txPreload, txStop } from './audio';
import { CHOREO, EXTRA_FX, SPEAR_FALL, STATUS_FX, fxFiles, fxKeysFor, isPainted, isSequence } from './choreo';
import { Feedback } from './feedback';
import { enemyReset, enemyStrike, enemyWindup } from './foeMoves';
import { retreat, type Ctx, type DodgeEv, type HitEv } from './moves';
import { FOE_SOUND, MOMENT, REVEAL_SOUND, voiceFor } from './sound';
import { heroMove } from './stage';
import { CLIPS_USED, ENEMY_ART, EnemyView, HERO_ART, HeroView, SH, SW, clipSheet, enemyKey, heroSheetKey, heroUrl, parseClips, type ClipSet } from './views';

const ENEMY_FX = ['aimline', 'bolt-hit', 'bolt', 'chevron', 'circle-slam', 'circle-warn', 'death-burst', 'hit-spark'];
/** Heroes front to back. A lone hero stands centre stage; a party stays above the HUD cards. */
const SLOTS = { h1: [{ x: 300, y: 512 }], h2: [{ x: 348, y: 486 }, { x: 196, y: 448 }], h3: [{ x: 392, y: 484 }, { x: 262, y: 436 }, { x: 130, y: 482 }], foe1: [{ x: 900, y: 540 }], foe2: [{ x: 840, y: 518 }, { x: 990, y: 556 }], foe3: [{ x: 775, y: 492 }, { x: 935, y: 556 }, { x: 1090, y: 498 }], foe4: [{ x: 742, y: 486 }, { x: 872, y: 556 }, { x: 1012, y: 488 }, { x: 1142, y: 556 }] };
const GOLD = 0xffd98a, RED = 0xff5a4a, MAX_FX = 220;
const FONT = 'Bahnschrift, Segoe UI, Arial, sans-serif';
type Box = { x0: number; x1: number; y0: number; y1: number };
const END_OF_GROUP = new Set(['turn_start', 'action', 'reaction_prompt', 'end', 'battle_start', 'intent']);
/** hits that follow an action (shown after its own strikes) */
const extra = (h: HitEv) => !!(h.counter || h.dot || h.det || h.consume || h.echo || h.pulse || h.execute);

export class BattleScene extends Phaser.Scene {
  readonly heroes = new Map<string, HeroView>(); readonly foes = new Map<string, EnemyView>(); private clips = new Map<string, ClipSet[]>();
  private busy = false; private dead = false; private sp = 1; private uiG!: Phaser.GameObjects.Graphics; private fb!: Feedback;
  /** transient effect sprites, oldest first: a hard ceiling so no sequence can pile up draw calls */
  private readonly fx = new Set<Phaser.GameObjects.Sprite>(); private readonly seen = new Set<string>(); private readonly ducks: number[] = []; private stop = 0; private rate = 1; private wasPaused = false;
  /** foes lifted above a finisher's dimmed stage */ readonly spot = new Set<string>();
  private readonly reticles = new Map<string, Phaser.GameObjects.Sprite>();
  private overhead = new Map<string, { name: Phaser.GameObjects.Text; plate: Phaser.GameObjects.Text; icon: Phaser.GameObjects.Image; stat: Phaser.GameObjects.Text }>();
  private foeProps = new Map<string, Map<string, Phaser.GameObjects.Sprite>>();
  private light!: Phaser.GameObjects.Image; private cam!: Phaser.Cameras.Scene2D.Camera; private focusP = { z: 1, x: SW / 2, y: SH / 2 }; private actingId: string | null = null; private marker!: Phaser.GameObjects.Sprite;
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
    const cues: string[] = [...Object.values(MOMENT)];
    for (const a of this.party()) { for (const f of HEROES[a.defId].forms) for (const id of f.abilities) cues.push(...Object.values(voiceFor(id, a.defId, f.id))); for (const r of REVEAL_SOUND[a.defId] ?? []) if (r) cues.push(...Object.values(r)); }
    for (const id of foeAbilities) { const v = FOE_SOUND[id]; if (v) cues.push(v.wind, v.strike, ...(v.impact ? [v.impact] : [])); }
    txPreload(cues);
    L.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (f: Phaser.Loader.File) => console.error(`[tactics] failed to load ${f.key} (${f.url})`));
  }
  create() {
    for (const a of this.party()) {
      const sets = HERO_ART[a.defId].map((_, i) => parseClips(this.cache.json.get(`tx-m-${a.defId}${i}`))); this.clips.set(a.defId, sets);
      sets.forEach((set, form) => { for (const clip of CLIPS_USED) { const c = set[clip]; if (c) this.load.spritesheet(heroSheetKey(a.defId, form, clip), heroUrl(a.defId, form, clipSheet(c)), { frameWidth: c.fw, frameHeight: c.fh, endFrame: c.frames - 1 }); } });
    }
    for (const id of new Set(this.foeActors().map(a => ENEMIES[a.defId].art))) { const j = this.cache.json.get(`tx-json-${id}`) as { frame_width: number; frame_height: number; frames: number }; this.load.spritesheet(enemyKey(id), `${ASSET_BASE}${ENEMY_ART[id].sheet}`, { frameWidth: j.frame_width, frameHeight: j.frame_height, endFrame: j.frames - 1 }); }
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.build()); this.load.start();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.dead = true; txStop(); txDuck(1); });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => { this.dead = true; });
  }
  private build() {
    if (this.dead) return;
    this.cam = this.cameras.main; this.cam.setBackgroundColor('#070d12'); registerContourFilter(this.game);
    for (const k of this.fxKeys()) if (isSequence(k) && !this.anims.exists(`${k}-seq`)) this.anims.create({ key: `${k}-seq`, frames: fxFiles(k).filter(([key]) => this.textures.exists(key)).map(([key]) => ({ key })), frameRate: 12, repeat: -1 });
    this.add.image(SW / 2, SH / 2 + 4, 'tx-bg').setDisplaySize(SW * 1.1, SH * 1.1).setScrollFactor(0.9).setDepth(0).setTint(0xd8e4e4);
    const heroes = this.party(), foes = this.foeActors();
    const hs = heroes.length === 1 ? SLOTS.h1 : heroes.length === 2 ? SLOTS.h2 : SLOTS.h3;
    heroes.forEach((a, i) => { const p = hs[i]; this.heroes.set(a.id, new HeroView(this, a.id, a.defId, this.clips.get(a.defId)!, p.x, p.y, 'tf/fx_barrier', () => this.sp, a.form)); });
    const fs = foes.length === 1 ? SLOTS.foe1 : foes.length === 2 ? SLOTS.foe2 : foes.length === 3 ? SLOTS.foe3 : SLOTS.foe4;
    foes.forEach((a, i) => { const art = ENEMIES[a.defId].art, cfg = ENEMY_ART[art], j = this.cache.json.get(`tx-json-${art}`) as { fps: number }, p = fs[i]; this.foes.set(a.id, new EnemyView(this, a.id, art, cfg, p.x, p.y, a.hp, j.fps, () => this.sp)); this.makeOverhead(a.id, a.name); });
    this.light = this.add.image(0, 0, 'tx-light').setOrigin(0, 0).setDisplaySize(SW * 0.64 * 1.04, SH * 0.74 * 1.04).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(30).setScrollFactor(1.08);
    this.uiG = this.add.graphics().setDepth(40); this.fb = new Feedback(this, this.ctl);
    this.marker = this.img('tf/fx_cue_target', 0, 0, { w: 160, depth: 3, keep: true }).setVisible(false);
    this.ambientMotes(); this.ready = true; this.syncAll(); txMusic(ENCOUNTERS[this.ctl.encounter].boss ? 'warden' : 'gloam'); this.ctl.ready();
  }
  private ambientMotes() { if (this.ctl.settings.reduced) return; for (let i = 0; i < 22; i++) { const m = this.add.image(Phaser.Math.Between(0, SW), Phaser.Math.Between(120, SH - 40), 'ab/flash').setBlendMode(Phaser.BlendModes.ADD).setScale(0.05 + Math.random() * 0.06).setAlpha(0).setDepth(31); this.tweens.add({ targets: m, y: m.y - 80 - Math.random() * 90, x: m.x + 30 - Math.random() * 60, alpha: { from: 0, to: 0.55 }, duration: 3600 + Math.random() * 3200, delay: Math.random() * 4000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); } }

  /* ------------------------------------------------------------------ small tools (shared with moves.ts) */
  T(ms: number) { return ms * this.sp; }
  wait(ms: number): Promise<void> { return new Promise(res => { if (this.dead) { res(); return; } this.time.delayedCall(this.T(ms), res); }); }
  tw(targets: object | object[], props: Record<string, unknown>, ms: number, ease = 'Sine.easeOut'): Promise<void> { return new Promise(res => { if (this.dead) { res(); return; } this.tweens.add({ targets, ...props, duration: this.T(ms), ease, onComplete: () => res() }); }); }
  hero(id: string) { return this.heroes.get(id)!; } foe(id: string) { return this.foes.get(id)!; }
  viewPos(id: string): { x: number; y: number } { const h = this.heroes.get(id); if (h) return h.chest; const f = this.foes.get(id)!; return f.center; }
  /** One effect sprite by key; four-frame effects animate. `keep` marks a long-lived prop outside the transient ceiling. */
  img(key: string, x: number, y: number, o: { w?: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number; add?: boolean; keep?: boolean } = {}): Phaser.GameObjects.Sprite {
    const seq = isSequence(key), tex = seq ? `${key}#0` : key, ok = this.textures.exists(tex); if (!ok) console.error(`[tactics] missing effect texture ${key}`);
    const im = this.add.sprite(x, y, ok ? tex : 'ab/flash'); if (seq && this.anims.exists(`${key}-seq`)) im.play(`${key}-seq`);
    im.setOrigin(o.ox ?? 0.5, o.oy ?? 0.5).setAlpha(o.a ?? 1).setRotation(o.rot ?? 0).setDepth(o.depth ?? 35); if (o.add !== false && !isPainted(key)) im.setBlendMode(Phaser.BlendModes.ADD); if (o.tint) im.setTint(o.tint); if (o.w) im.setScale(o.w / this.fxWidth(key, im)); if (!ok) im.setVisible(false);
    if (!o.keep) { this.fx.add(im); im.once(Phaser.GameObjects.Events.DESTROY, () => this.fx.delete(im)); if (this.fx.size > MAX_FX) this.fx.values().next().value?.destroy(); }
    return im;
  }
  /** the widest frame of an effect, so an animated one never swells past the size asked for */
  private fxWidth(key: string, im: Phaser.GameObjects.Sprite) { return Math.max(1, ...(isSequence(key) ? fxFiles(key).filter(([k]) => this.textures.exists(k)).map(([k]) => this.textures.get(k).getSourceImage().width) : [im.width])); }
  /** a short flash sprite that fades out and removes itself */
  blip(key: string, x: number, y: number, o: { w?: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number } = {}, ms = 260) { const im = this.img(key, x, y, o); this.tweens.add({ targets: im, alpha: 0, duration: this.T(ms), onComplete: () => im.destroy() }); return im; }
  /** an effect sprite that grows from w0 to w1 while fading out */
  async pulse(key: string, x: number, y: number, o: { w0: number; w1: number; ms: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number; ease?: string; /** squash onto the floor */ flat?: number }) {
    const im = this.img(key, x, y, { w: o.w0, a: o.a ?? 1, tint: o.tint, rot: o.rot, ox: o.ox, oy: o.oy, depth: o.depth }); const k = o.w1 / o.w0; if (o.flat) im.scaleY *= o.flat;
    await this.tw(im, { scaleX: im.scaleX * k, scaleY: im.scaleY * k, alpha: 0 }, o.ms, o.ease ?? 'Quad.easeIn'); im.destroy();
  }
  async fly(key: string, from: { x: number; y: number }, to: { x: number; y: number }, ms: number, o: { w?: number; tint?: number; arc?: number; rotate?: boolean } = {}) {
    const im = this.img(key, from.x, from.y, { w: o.w ?? 40, tint: o.tint, rot: o.rotate === false ? 0 : Math.atan2(to.y - from.y, to.x - from.x) }); const arc = o.arc ?? 0, p = { t: 0 };
    await new Promise<void>(res => { if (this.dead) { res(); return; } this.tweens.add({ targets: p, t: 1, duration: this.T(ms), ease: 'Sine.easeIn', onUpdate: () => im.setPosition(from.x + (to.x - from.x) * p.t, from.y + (to.y - from.y) * p.t - Math.sin(p.t * Math.PI) * arc), onComplete: () => res() }); }); im.destroy();
  }
  /** a generated energy streak laid from a to b; the caller owns it */
  beam(a: { x: number; y: number }, b: { x: number; y: number }, o: { h: number; tint?: number; a?: number; depth?: number }): Phaser.GameObjects.Sprite {
    const im = this.img('tf/fx_streak', a.x, a.y, { ox: 0.07, a: o.a ?? 1, tint: o.tint, depth: o.depth ?? 36, rot: Math.atan2(b.y - a.y, b.x - a.x) }); im.setDisplaySize(Math.hypot(b.x - a.x, b.y - a.y) * 1.16 + 20, o.h); return im;
  }
  streak(a: { x: number; y: number }, b: { x: number; y: number }, o: { w: number; tint?: number; ms: number; depth?: number }) { const im = this.beam(a, b, { h: o.w, tint: o.tint, depth: o.depth }); this.tweens.add({ targets: im, alpha: 0, scaleY: im.scaleY * 0.25, duration: this.T(o.ms), ease: 'Quad.easeIn', onComplete: () => im.destroy() }); }
  /** motes drawn into a point, or thrown up out of it */
  motes(at: { x: number; y: number }, tint: number, n: number, way: 'in' | 'out', ms: number) {
    const count = this.ctl.settings.reduced ? Math.ceil(n / 4) : n;
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996, d = 80 + ((i * 47) % 150), far = { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d * 0.7 - (way === 'out' ? 90 : 0) };
      this.time.delayedCall(this.T((i / count) * ms * 0.5), () => { if (this.dead) return; const from = way === 'in' ? far : at, to = way === 'in' ? at : far, m = this.img('ab/flash', from.x, from.y, { w: 10 + ((i * 13) % 18), tint, depth: i % 2 ? 37 : 24, a: way === 'in' ? 0 : 0.95 }); void this.tw(m, { x: to.x, y: to.y, alpha: way === 'in' ? 0.95 : 0 }, ms * 0.6, way === 'in' ? 'Cubic.easeIn' : 'Sine.easeOut').then(() => m.destroy()); });
    }
  }
  each(p: { t: number }, to: { t: number }, ms: number, ease: string, fn: (t: number) => void): Promise<void> { return new Promise(res => { if (this.dead) { res(); return; } this.tweens.add({ targets: p, t: to.t, duration: this.T(ms), ease, onUpdate: () => fn(p.t), onComplete: () => res() }); }); }
  say(cue: string, gain = 1, rate = 1) { if (!this.ctl.skipping) txCue(cue, gain, rate); }
  /** lowers the score until the returned release is called */
  duck(level: number): () => void { this.ducks.push(level); txDuck(Math.min(...this.ducks)); return () => { const i = this.ducks.indexOf(level); if (i >= 0) this.ducks.splice(i, 1); txDuck(this.ducks.length ? Math.min(...this.ducks) : 1); }; }
  /** a few frames of near-stillness on a decisive contact */
  hitstop(ms: number) { this.stop = Math.max(this.stop, this.ctl.settings.reduced ? ms * 0.3 : ms); }
  hurtVignette() { if (this.ctl.settings.reduced) return; const r = this.add.rectangle(SW / 2, SH / 2, SW * 1.4, SH * 1.4, 0xa01818, 0.2).setDepth(58).setScrollFactor(0); this.tweens.add({ targets: r, fillAlpha: 0, duration: this.T(300), onComplete: () => r.destroy() }); }
  seenBefore(key: string): boolean { const had = this.seen.has(key); this.seen.add(key); return had; }
  cutin(hero: string, form: number, title: string, tint: number, ms: number, sub?: string) { if (this.ctl.skipping) return; const n = this.ctl.announce({ kind: 'cutin', hero, form, title, sub: sub ?? HEROES[hero].forms[form].name, tint: `#${tint.toString(16).padStart(6, '0')}`, ms: this.T(ms) }); this.time.delayedCall(this.T(ms), () => this.ctl.clearAnnounce(n)); }
  stamp(title: string, sub: string, grade: 'perfect' | 'good' | 'miss') { const n = this.ctl.announce({ kind: 'stamp', title, sub, grade, ms: 1000 }); this.time.delayedCall(1000, () => this.ctl.clearAnnounce(n)); }
  focusHome() { return this.unfocus(); }
  /** a tinted copy of the hero's current frame (afterimages and summons) */
  copyOf(h: HeroView, x: number, y: number, tint: number, alpha: number): Phaser.GameObjects.Sprite { const f = h.frameNow(); return this.add.sprite(x, y, f.key, f.frame).setOrigin(f.ox, f.oy).setTint(tint).setAlpha(alpha).setDepth(9 + y / 1000); }
  ghost(h: HeroView, ms: number, tint: number) { if (this.ctl.settings.reduced) return; const g = this.copyOf(h, h.x, h.y, tint, 0.55); this.tweens.add({ targets: g, alpha: 0, duration: this.T(ms), onComplete: () => g.destroy() }); }
  /** a one-frame colour flash (Phaser 4: FILL tint mode, then back to multiply) */
  flash(spr: Phaser.GameObjects.Sprite, color: number, ms = 60) { spr.setTint(color); spr.tintMode = Phaser.TintModes.FILL; window.setTimeout(() => { if (spr.active) { spr.clearTint(); spr.tintMode = Phaser.TintModes.MULTIPLY; } }, ms); }
  /** a tinted wash that peaks well short of white, so the blow it marks stays visible */
  camFlash(ms: number, r: number, g: number, b: number) {
    if (this.ctl.settings.reduced || ms <= 0) return; const v = this.add.rectangle(SW / 2, SH / 2, SW * 1.4, SH * 1.4, (r << 16) | (g << 8) | b, 0.42).setDepth(57).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: v, fillAlpha: 0, duration: this.T(ms), ease: 'Quad.easeOut', onComplete: () => v.destroy() });
  }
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
    }
    this.drawReticles(hover, tt);
    const act = this.actingId ?? (this.ctl.mode === 'command' || this.ctl.mode === 'timing' ? this.ctl.display.activeId : null);
    const av = act ? this.heroes.get(act) ?? this.foes.get(act) : null; if (av && !av.ko) { const w = this.heroes.has(act!) ? 160 : this.foes.get(act!)!.cfg.w * 1.5 + 70, k = w / this.marker.width; this.marker.setVisible(true).setPosition(av.x, av.y + 6).setAlpha(0.6 + 0.25 * Math.sin(tt * 6)).setScale(k, k * 0.27); } else this.marker.setVisible(false);
  }
  /** the aimed-at foes (or ally) wear a turning reticle around the body */
  private drawReticles(hover: string[], tt: number) {
    for (const [id, r] of this.reticles) if (!hover.includes(id)) { r.destroy(); this.reticles.delete(id); }
    for (const id of hover) {
      const h = this.heroes.get(id), f = this.foes.get(id); if (!h && (!f || f.ko)) continue;
      let r = this.reticles.get(id); if (!r) { r = this.img('tf/fx_cue_target', 0, 0, { w: 100, depth: 39, keep: true }); this.reticles.set(id, r); }
      const c = h ? h.chest : f!.center, w = (h ? 150 : f!.cfg.w * 1.5 + 40) * (1 + 0.05 * Math.sin(tt * 7)); r.setPosition(c.x, c.y).setScale(w / r.width).setAngle(tt * 40).setAlpha(0.85);
    }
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
        else h.props.set(k, [this.img(d.fx, h.x, h.y, { w: d.size, a: 0, depth: d.at === 'ground' ? 4 : 11, keep: true })]);
      }
      return;
    }
    const m = this.foeProps.get(id) ?? new Map<string, Phaser.GameObjects.Sprite>(); this.foeProps.set(id, m);
    for (const [k, o] of m) if (!want.includes(k)) { o.destroy(); m.delete(k); }
    for (const k of want) if (!m.has(k)) { const d = STATUS_FX[k]; if (d.size) m.set(k, this.img(d.fx, 0, 0, { w: d.size, a: 0, depth: d.at === 'ground' ? 4 : 37, keep: true })); }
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
  /* ------------------------------------------------------------------ frame loop */
  update(_t: number, dt: number) {
    if (!this.ready || this.dead) return;
    this.sp = this.ctl.settings.quick ? 0.62 : 1; this.ctl.tick(dt); this.pace(dt); const still = this.rate < 0.5; if (!still) this.clock += dt;
    this.light.setAlpha(0.42 + 0.1 * Math.sin(this.clock / 1400)); this.light.x = Math.sin(this.clock / 5200) * 10;
    for (const h of this.heroes.values()) { h.shadow.setPosition(h.spr.x, (h.airY ?? h.spr.y) + 4); h.spr.setDepth(h.spotlight ? 26 : 10 + (h.airY ?? h.spr.y) / 1000); h.surging = !!this.ctl.display.actors[h.id]?.statuses.some(x => x.id === 'surge'); h.updateEdge(still ? 0 : dt, this.ctl.settings.reduced); h.shield?.setPosition(h.spr.x + 46, h.spr.y - 80); }
    for (const f of this.foes.values()) { f.update(dt, still || this.ctl.settings.reduced); f.spr.setDepth((this.spot.has(f.id) ? 25 : 10) + f.spr.y / 1000); }
    this.drawOverhead(dt); this.fb.update(); this.drawProps();
    if (!this.busy && this.ctl.mode === 'presenting') {
      const evs = this.ctl.pull();
      if (evs.length) { this.busy = true; this.play(evs).catch(e => console.error('[tactics] playback', e)).finally(() => { this.busy = false; if (this.dead) return; this.syncAll(); this.ctl.presented(); }); }
      else { this.syncAll(); this.ctl.presented(); }
    }
  }
  /** One clock for everything on stage: frozen by pause, near-frozen through a hit-stop, hurried by a skip. The timing window runs on its own presenter clock and is never touched. */
  private pace(dt: number) {
    const paused = this.ctl.paused;
    if (paused !== this.wasPaused) { this.wasPaused = paused; if (paused) { txStop(); txDuck(0.3); } else txDuck(this.ducks.length ? Math.min(...this.ducks) : 1); }
    if (!paused && this.stop > 0) this.stop -= dt;
    const rate = paused ? 0 : this.stop > 0 ? 0.05 : this.ctl.skipping ? 7 : 1; if (rate === this.rate) return; this.rate = rate; this.tweens.timeScale = rate; this.time.timeScale = rate; this.anims.globalTimeScale = rate;
  }
  /** After every batch: bring every view and the display model to exactly what the engine says (the safety net behind the animation). */
  private syncAll() {
    for (const a of this.ctl.state.actors) {
      this.ctl.display.actors[a.id] = this.ctl.viewOf(a.id);
      const h = this.heroes.get(a.id); if (h) { if (h.form !== a.form) h.setForm(a.form); h.setShield(a.guard); h.airY = null; if (a.ko && !h.ko) { h.ko = true; void h.play('Death'); } else if (!a.ko && h.ko) { h.ko = false; h.idle(); } }
      const f = this.foes.get(a.id); if (f) { f.ko = a.ko; f.exposed = !!a.brk?.exposed; f.spr.setVisible(!a.ko).setAlpha(a.ko ? 0 : 1).setAngle(0); f.shadow.setVisible(!a.ko); if (!a.ko) { if (f.spr.x !== f.bx || f.spr.y !== f.by) f.place(f.bx, f.by); f.rest(); } }
      this.syncProps(a.id);
    }
    this.actingId = null; this.fb.settle(); this.ctl.setSkippable(false); this.ctl.touch();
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
    const h = this.heroes.get(actor), ctx: Ctx = { snd: voiceFor(ab.id, h?.hero ?? 'kai', h?.form ?? 0), actor, ab, targets, hits, aux, landed: new Set(), maxIdx: hits.reduce((m, h) => Math.max(m, h.idx), 0), landIdx: i => { for (const h of hits) if (h.idx === i && !ctx.landed.has(h)) { ctx.landed.add(h); this.land(h); } }, landAll: () => { for (const h of hits) if (!ctx.landed.has(h)) { ctx.landed.add(h); this.land(h); } } };
    return ctx;
  }
  private async doAction(e: Extract<BattleEvent, { t: 'action' }>, group: BattleEvent[], prompts: boolean) {
    const ab = ABILITIES[e.ability], ctx = this.makeCtx(e.actor, ab, e.targets, group);
    if (this.heroes.has(e.actor)) {
      this.actingId = e.actor; const h = this.hero(e.actor); this.ctl.setSkippable(true); if (e.timing === 'perfect') this.fb.perfectStrike(h);
      await heroMove(this, ctx); ctx.landAll(); await this.finishAux(ctx);
      h.airY = null; if (!h.ko) { if (Math.abs(h.spr.x - h.bx) > 4 || Math.abs(h.spr.y - h.by) > 4) await retreat(this, h); else h.idle(); } h.spr.setFlipX(false); await this.unfocus(); this.actingId = null; this.fb.settle(); this.ctl.setSkippable(false); return;
    }
    this.actingId = e.actor; await enemyWindup(this, ctx);
    if (prompts) { this.carry = { ab, actor: e.actor, targets: e.targets }; return; }
    await enemyStrike(this, ctx); ctx.landAll(); await this.finishAux(ctx); await this.endFoe(e.actor);
  }
  private async endFoe(id: string) { await enemyReset(this, id); this.fb.settle(); this.actingId = null; }
  /** the second half of a telegraphed foe action, after the player's answer */
  private async doStrike(e: Extract<BattleEvent, { t: 'reaction' }>, group: BattleEvent[]) {
    const c = this.carry; this.carry = null; if (!c) { for (const x of group) await this.applyAux(x); return; }
    this.fb.verdict(e);
    const ctx = this.makeCtx(c.actor, c.ab, c.targets, group); await enemyStrike(this, ctx); ctx.landAll(); await this.finishAux(ctx); await this.endFoe(c.actor);
  }
  private async finishAux(ctx: Ctx) { for (const x of ctx.aux) await this.applyAux(x); }

  /* ------------------------------------------------------------------ event application */
  private async cue(e: Extract<BattleEvent, { t: 'reaction_prompt' }>) { this.fb.cue(e); await this.wait(90); }
  /** a single hit (or whiff) landing on its target */
  private land(h: HitEv | DodgeEv) {
    const tp = this.viewPos(h.target);
    if (h.t === 'dodged') { const hv = this.heroes.get(h.target); if (hv && h.idx === 0) { void this.dodgeHop(hv); this.float(tp.x, tp.y - 40, h.evade ? 'EVADED' : 'DODGED', { color: h.evade ? '#e8eeff' : '#9fe8ff', size: 22 }); } this.fb.dodged(h); return; }
    const d = this.ctl.display.actors[h.target]; if (d) { d.hp = h.hp; d.maxHp = h.maxHp; this.ctl.touch(); }
    const foe = this.foes.get(h.target), hero = this.heroes.get(h.target);
    const color = h.dot ? '#ffa24a' : hero ? '#ff8f80' : h.crit ? '#ffd24a' : h.consume || h.det ? '#ffd0f4' : h.echo || h.pulse ? '#cfd8ff' : '#ffffff', size = h.crit ? 42 : h.dmg >= 60 ? 34 : 26;
    this.float(tp.x + Phaser.Math.Between(-14, 14), tp.y - 30, `${h.dmg}${h.crit ? '!' : ''}`, { color, size });
    if (h.weak > 0) this.float(tp.x, tp.y - 62, 'WEAK', { color: '#8fe8ff', size: 15, ms: 800 }); else if (h.weak < 0) this.float(tp.x, tp.y - 62, 'RESIST', { color: '#9aa7b0', size: 15, ms: 800 });
    if (h.exposed) this.float(tp.x, tp.y - 78, 'EXPOSED ×1.25', { color: '#ffffff', size: 14, ms: 800 });
    this.fb.hit(h);
    if (foe) { this.flash(foe.spr, 0xffffff); this.tweens.add({ targets: foe.spr, x: foe.spr.x + 9, duration: 55, yoyo: true }); }
    if (hero) { if (!h.killed && !hero.ko && !this.fb.parrying) { hero.spr.setTint(0xff8070); this.time.delayedCall(170, () => hero.spr.clearTint()); void hero.play('Hurt', { stopAt: 5, fps: 24 }).then(() => { if (!hero.ko) hero.idle(); }); } this.shake(140, h.dmg > 50 ? 0.006 : 0.003); }
    else if (h.crit || h.dmg >= 60) this.shake(110, 0.0035);
  }
  private async dodgeHop(h: HeroView) { h.airY = h.by; h.spr.setAlpha(0.55); await this.tw(h.spr, { y: h.by - 26, x: h.bx - 36 }, 120); await this.tw(h.spr, { y: h.by, x: h.bx }, 150, 'Sine.easeIn'); h.spr.setAlpha(1); h.airY = null; }
  private async applyAux(e: BattleEvent) {
    const disp = this.ctl.display.actors;
    switch (e.t) {
      case 'resource': { const d = disp[e.actor]; if (d) { d.energy = e.energy; d.drive = e.drive; d.od = e.od; this.ctl.touch(); } break; }
      case 'battle_start': { if (ENCOUNTERS[e.encounter].boss) { const v = [...this.foes.values()][0]; v.roar(); this.say(MOMENT.bossArrive); this.say(MOMENT.bossRoar); this.banner(ENCOUNTERS[e.encounter].name.toUpperCase(), '#ff8a6a', 'Break its guard'); this.shake(500, 0.007); await this.wait(900); v.rest(); } break; }
      case 'guard': { const d = disp[e.actor]; if (d) d.guard = e.on; this.heroes.get(e.actor)?.setShield(e.on); this.ctl.touch(); break; }
      case 'status': { const d = disp[e.actor]; if (d) { d.statuses = d.statuses.filter(s => s.id !== e.id); if (e.op !== 'expire') d.statuses.push({ id: e.id, turns: e.turns, stacks: e.stacks }); this.ctl.touch(); } this.syncProps(e.actor); const p = this.viewPos(e.actor), def = STATUSES[e.id]; if (e.op === 'apply') { this.float(p.x, p.y - 92, `${def.name.toUpperCase()}${def.kind === 'mark' ? ` ×${e.stacks}` : ''}`, { color: e.id === 'burn' ? '#ffa24a' : '#cfe8ff', size: 16, ms: 800 }); if (def.kind === 'mark') this.attachMark(e.actor, e.id); } break; }
      case 'break_dmg': { const d = disp[e.actor]; if (d?.brk) { d.brk.cur = e.cur; this.ctl.touch(); } break; }
      case 'break': { this.say(MOMENT.break); const v = this.foe(e.actor), c = v.center; v.exposed = true; v.hurt(600, true); this.hitstop(160); void this.pulse('tf/fx_parry', c.x, c.y, { w0: 100, w1: 380, ms: 420, tint: 0x9fe8ff }); if (disp[e.actor]?.brk) disp[e.actor].brk!.exposed = true; this.ctl.touch(); this.banner('BREAK!', '#9fe8ff', `${ENEMIES[this.ctl.state.actors.find(a => a.id === e.actor)!.defId].name} is exposed`); void this.pulse('b14/shatter', c.x, c.y, { w0: 80, w1: 340, ms: 420 }); this.shake(220, 0.006); await this.tw(v.spr, { angle: -6 }, 120); await this.tw(v.spr, { angle: 0 }, 220); break; }
      case 'expose_end': { const d = disp[e.actor]; if (d?.brk) { d.brk.exposed = false; d.brk.cur = d.brk.max; this.ctl.touch(); } const v = this.foes.get(e.actor); if (v) { v.exposed = false; v.rest(); } break; }
      case 'stagger': { const v = this.foes.get(e.actor); if (v && this.ctl.state.actors.find(a => a.id === e.actor)?.stagger === false) { this.float(v.x, v.center.y - 30, 'STAGGERED', { color: '#9fe8ff', size: 20 }); await this.tw(v.spr, { angle: 5 }, 110); await this.tw(v.spr, { angle: 0 }, 160); } break; }
      case 'form': { const d = disp[e.actor]; if (d) { d.form = e.form; this.ctl.touch(); } const h = this.heroes.get(e.actor); if (h && e.op === 'exit') { this.say(REVEAL_SOUND[h.hero]?.[h.form]?.end ?? MOMENT.guard); h.setForm(0); if (!h.ko) this.float(h.x, h.y - 170, e.reason === 'manual' ? 'REVERT' : 'FORM ENDS', { color: '#ffd98a', size: 22 }); void this.pulse('kk/halo', h.x, h.y, { w0: 90, w1: 260, ms: 380, a: 0.7 }); } else if (h && h.form !== e.form) h.setForm(e.form); break; }
      case 'phase': { this.say('syn:boss_phase'); this.say(MOMENT.bossRoar); const v = this.foe(e.actor); this.ctl.display.actors[e.actor].intent = null; this.banner(e.text, '#ff8a6a', 'The second phase begins'); this.shake(500, 0.009); this.camFlash(260, 255, 120, 90); v.roar(); this.blip('ef-circle-slam', v.x, v.y + 6, { w: 140, a: 0.9, depth: 4 }, 500); void this.pulse('ef-circle-slam', v.x, v.y + 6, { w0: 150, w1: 700, ms: 700, a: 0.8, depth: 4 }); v.spr.setTint(0xffb0a0); await this.wait(900); v.spr.clearTint(); v.rest(); break; }
      case 'ko': await this.applyKo(e.actor); break;
      case 'end': {
        this.say(e.outcome === 'won' ? MOMENT.win : MOMENT.lose); txMusic(e.outcome === 'won' ? 'victory' : 'defeat', 0.4);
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
      this.say(e.consume ? MOMENT.consume : MOMENT.swing); if (e.consume) this.motes(p, 0xffd0f4, 14, 'in', 220); void this.pulse(d.fx, p.x, p.y, { w0: d.size * 0.5, w1: d.size, ms: 360 });
      if (e.consume) this.float(p.x, p.y - 104, `${STATUSES[e.consume].name.toUpperCase()} BURST`, { color: '#ffd0f4', size: 16 }); if (e.execute) this.float(p.x, p.y - 104, 'FINISHED', { color: '#ffd98a', size: 24 });
    }
    this.land(e); await this.wait(e.dot ? 120 : 170);
  }
  private async echo(e: HitEv) {
    const h = this.heroes.get(e.source), p = this.viewPos(e.target); if (!h) { this.land(e); return; }
    const g = this.copyOf(h, p.x - 96, p.y + 76, h.hero === 'vex' ? 0xa070ff : 0xdfe8ff, 0.75); await this.tw(g, { x: p.x - 66, alpha: 0.4 }, 110);
    this.say(MOMENT.swing); void this.pulse(h.hero === 'vex' ? 'vg/r_slash' : 'b32/ks_cut', p.x - 10, p.y, { w0: 70, w1: 150, ms: 220 }); this.land(e); await this.wait(110); g.destroy();
  }
  private async counter(e: HitEv) {
    const h = this.heroes.get(e.source), f = this.foes.get(e.target); if (!h || !f) { this.land(e); return; }
    const basic = ABILITIES[HEROES[h.hero].forms[h.form].abilities[0]], ch = CHOREO[basic.id], clip = ch.clips[0];
    if (e.idx === 0) { this.float(h.x, h.y - 168, 'COUNTER', { color: '#ffe38a', size: 24 }); this.say(MOMENT.dash); }
    if (basic.tags.includes('ranged')) { await h.play(clip, { fps: 30, stopAt: h.contact(clip) }); await this.fly(ch.fx!, { x: h.x + 50, y: h.y - 90 }, f.center, 180, { w: ch.size ?? 100 }); this.land(e); if (ch.hit) void this.pulse(ch.hit, f.center.x, f.center.y, { w0: 60, w1: 150, ms: 200 }); h.idle(); return; }
    const k = h.contact(clip); await this.tw(h.spr, { x: Math.max(h.bx, f.x - 140), y: f.y + 6 }, 110); let done = false; const fire = () => { if (done) return; done = true; this.land(e); if (ch.fx) void this.pulse(ch.fx, f.center.x - 20, f.center.y, { w0: 60, w1: 150, ms: 200 }); };
    await h.play(clip, { stopAt: Math.min(h.info(clip).frames - 1, k + 2), fps: 28, events: { [k]: fire } }); fire(); await this.tw(h.spr, { x: h.bx, y: h.by }, 150); h.idle();
  }
  private async applyKo(id: string) {
    const h = this.heroes.get(id), f = this.foes.get(id), d = this.ctl.display.actors[id]; d.ko = true; d.statuses = []; this.ctl.touch(); this.syncProps(id);
    if (h) { h.ko = true; this.say(MOMENT.heroDown); this.float(h.x, h.y - 150, 'DOWN', { color: '#ff8f80', size: 26 }); await h.play('Death'); return; }
    if (!f) return; f.ko = true; const c = f.center, boss = f.cfg.w > 150;
    this.say(boss ? MOMENT.bossDown : MOMENT.foeDown); this.flash(f.spr, 0xffffff, 120); this.hitstop(boss ? 220 : 60); f.deathFrame(0);
    for (let i = 0; i < f.cfg.frames.death.length; i++) { f.deathFrame(i); if (boss) { void this.pulse('ef-death-burst', c.x + (i - 1) * 60, c.y + 20, { w0: 80, w1: 260, ms: 420 }); this.shake(220, 0.008); } await this.wait(boss ? 280 : 90); }
    void this.pulse('ef-death-burst', c.x, c.y + (boss ? 60 : 20), { w0: 80, w1: f.cfg.w * 2.2, ms: 480 }); void this.pulse('tf/fx_dust', f.x, f.y + 12, { w0: f.cfg.w, w1: f.cfg.w * 2.6, ms: 520, a: 0.7, oy: 0.92, depth: 36 });
    await Promise.all([this.tw(f.spr, { alpha: 0, y: f.spr.y + 8 }, boss ? 620 : 400), this.tw(f.shadow, { alpha: 0 }, boss ? 620 : 400)]); f.spr.setVisible(false); this.shake(160, 0.004);
  }
  /** a mark arrives from above and settles on its owner's head */
  private attachMark(id: string, status: string) { const d = STATUS_FX[status], v = this.viewPos(id); if (!d?.fx) return; this.say(MOMENT.mark); const m = this.img(d.fx, v.x - 30, v.y - 190, { w: d.size * 2.6, a: 0 }), k = m.scaleX / 2.6; void this.tw(m, { x: v.x, y: v.y - 62, scaleX: k, scaleY: k, alpha: 1 }, 260, 'Cubic.easeIn').then(() => this.tw(m, { scaleX: k * 1.7, scaleY: k * 1.7, alpha: 0 }, 200)).then(() => m.destroy()); }

  destroyAll() { this.dead = true; }
}
