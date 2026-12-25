/** The Fracture Tactics battle scene. It never decides anything: it plays the ordered events the engine produced, group by group, with the real hero sheets (stage.ts, moves.ts, finishers.ts), the foes' own state frames (foeMoves.ts) and effect sprites. Damage numbers, HP, Energy and statuses reach the display model only as each hit lands. */
import { UI_FONT } from '../../ui/fonts';
import Phaser from 'phaser';
import { registerContourFilter } from '../../game/render/contourFilter';
import { ASSET_BASE } from '../../app/assetBase';
import { growthSheet, viewerLooks } from '../../bonds/cosmetic';
import { companionBody, companionFxPath, fusionArtPath } from '../../characters/resolve';
import type { BondStage } from '../../bonds/model';
import { ITEM_ABILITIES, ABILITIES, ENCOUNTERS, ENEMIES, FAMILIARS, HEROES, STATUSES } from '../content';
import { guardFactor } from '../core/engine';
import type { AbilityDef, BattleEvent } from '../core/types';
import { PACE_SCALE, paceOf, type BattleController } from './BattleController';
import { foeContact, heroContact, repeatSaves } from './contact';
import { txCue, txDuck, txMusic, txPreload, txStop } from './audio';
import { CHOREO, EXTRA_FX, hitKey, SPEAR_FALL, STATUS_FX, fxFiles, fxKeysFor, isPainted, isSequence } from './choreo';
import { Feedback } from './feedback';
import { accentKeys } from '../../presentation/accents';
import { enemyReset, foeStrike, foeSupport, foeTone, foeWindup } from './foeMoves';
import { FOE_ART } from './foeArt';
import { FamiliarView, famFuseKey, famFxKey, famKey, famUrl, type FamSheet } from './familiarView';
import { Mantle } from './overdrive';
import { retreat, type Ctx, type DodgeEv, type HitEv } from './moves';
import { FormRegalia, pieceKey, pieceUrl, piecesOf } from '../../game/render/formRegalia';
import { PIECES } from '../../presentation/forms/pieces';
import { FORMS, formArtUrl, formIdOf, formsOf, hex, type FormId, type PaintedId } from '../../presentation/forms/forms';
import { formReveal, warmForms } from '../../ui/revealStore';
import { FOE_SOUND, MOMENT, REVEAL_SOUND, odSound, voiceFor } from './sound';
import { heroMove } from './stage';
import { ARENA_LOOK, foeLayout } from './layout';
import {
  CLIPS_USED,
  EnemyView,
  HERO_ART,
  HeroView,
  SH,
  SW,
  clipSheet,
  enemyKey,
  foeSheet,
  heroSheetKey,
  heroUrl,
  parseClips,
  PX,
  PY,
  RES,
  type ClipSet,
} from './views';

const ENEMY_FX = ['aimline', 'bolt-hit', 'bolt', 'chevron', 'circle-slam', 'circle-warn', 'death-burst', 'hit-spark'];
/** Heroes front to back. A lone hero stands centre stage; a party stays above the HUD cards. */
const SLOTS = {
  h1: [{ x: 330, y: 506 }],
  h2: [
    { x: 384, y: 498 },
    { x: 214, y: 440 },
  ],
  h3: [
    { x: 376, y: 500 },
    { x: 232, y: 430 },
    { x: 118, y: 490 },
  ],
};
/** a blow whose result is still open: its hits wait here until the press is known */
interface Gate {
  open: boolean;
  asked: boolean;
  queue: (() => void)[];
  rest: BattleEvent[];
  done: Promise<void>;
  pass: (fn: () => void) => void;
}
interface Overhead {
  name: Phaser.GameObjects.Text;
  act: Phaser.GameObjects.Text;
  dmg: Phaser.GameObjects.Text;
  tag: Phaser.GameObjects.Text;
  note: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Image;
  marks: { im: Phaser.GameObjects.Image; n: Phaser.GameObjects.Text }[];
}
/** the companion sheet family a recruit wears: its Tactics familiar rule, else the active registry's companion */
const famArt = (id: string) => FAMILIARS[id]?.art ?? companionBody(id, 0, 'tactics').manifest;
const GOLD = 0xffd98a,
  RED = 0xff5a4a,
  MAX_FX = 220;
/** an echo strike wears its own hero's cut (each is in that hero's stage set, so it is loaded whoever else is in the party) */
const ECHO_LOOK: Record<string, { tint: number; cut: string }> = {
  kai: { tint: 0xdfe8ff, cut: 'b32/ks_cut' },
  vex: { tint: 0xa070ff, cut: 'vg/r_slash' },
  astra: { tint: 0xf0d890, cut: 'ax/orbit_blade' },
};
const FONT = UI_FONT;
const END_OF_GROUP = new Set(['turn_start', 'action', 'reaction_prompt', 'end', 'battle_start', 'intent']);
/** hits that follow an action (shown after its own strikes) */
const extra = (h: HitEv) => !!(h.counter || h.dot || h.det || h.consume || h.echo || h.pulse || h.execute || h.assist || h.reflected);

export class BattleScene extends Phaser.Scene {
  /** P02: this device's chosen companion looks for the party, read once per battle */ private looks: Record<string, BondStage> = {};
  readonly heroes = new Map<string, HeroView>();
  readonly foes = new Map<string, EnemyView>();
  readonly familiars = new Map<string, FamiliarView>();
  private readonly mantles = new Map<string, Mantle>();
  private clips = new Map<string, ClipSet[]>();
  private busy = false;
  private dead = false;
  private sp = 1;
  private uiG!: Phaser.GameObjects.Graphics;
  private fb!: Feedback;
  /** transient effect sprites, oldest first: a hard ceiling so no sequence can pile up draw calls */
  private readonly fx = new Set<Phaser.GameObjects.Sprite>();
  private readonly seen = new Set<string>();
  private readonly ducks: number[] = [];
  private stop = 0;
  private rate = 1;
  private wasPaused = false;
  /** foes lifted above a finisher's dimmed stage */ readonly spot = new Set<string>();
  private readonly reticles = new Map<string, Phaser.GameObjects.Sprite>();
  private overhead = new Map<string, Overhead>();
  /** what each transformed hero wears, and the mark burnt into the floor under them */ private readonly worn = new Map<
    string,
    { gear: FormRegalia; mark: Phaser.GameObjects.Image; px: number; show: number }
  >();
  /** scene time: frozen by pause, slowed by a hit-stop, hurried by a skip */ private stageT = 0;
  /** first contacts seen, for contactTimes.ts */ readonly contacts: Record<string, number> = {};
  private readonly hopping = new Set<string>();
  private foeProps = new Map<string, Map<string, Phaser.GameObjects.Sprite>>();
  private light!: Phaser.GameObjects.Image;
  private cam!: Phaser.Cameras.Scene2D.Camera;
  private focusP = { z: 1, x: SW / 2, y: SH / 2 };
  private actingId: string | null = null;
  private marker!: Phaser.GameObjects.Sprite;
  private carry: { ab: AbilityDef; actor: string; targets: string[] } | null = null;
  private ready = false;
  private clock = 0;
  constructor(private readonly ctl: BattleController) {
    super({ key: 'TacticsBattle' });
  }

  /* ------------------------------------------------------------------ loading */
  private party() {
    return this.ctl.state.actors.filter(a => a.side === 'hero');
  }
  private foeActors() {
    return this.ctl.state.actors.filter(a => a.side === 'enemy');
  }
  /** every foe this battle can field: those present, and anything they may summon or raise */
  private foeRoster(): string[] {
    const out = new Set<string>(),
      add = (id: string) => {
        if (out.has(id)) return;
        out.add(id);
        const d = ENEMIES[id];
        for (const q of [...(d.parts ?? []), ...(d.phases ?? []).flatMap(x => x.parts ?? [])]) add(q.enemy);
        for (const a of d.abilities) {
          const s = ABILITIES[a].summon;
          if (s) add(s.enemy);
        }
      };
    for (const a of this.foeActors()) add(a.defId);
    return [...out];
  }
  defOf(id: string): string {
    return this.ctl.state.actors.find(a => a.id === id)!.defId;
  }
  private kitIds() {
    return this.party().flatMap(a => HEROES[a.defId].forms.flatMap(f => f.abilities));
  }
  private fxKeys() {
    return [
      ...fxKeysFor(
        this.party().map(a => a.defId),
        this.kitIds(),
      ),
      ...this.party().flatMap(a => accentKeys(a.defId, a.forms)),
    ];
  }
  preload() {
    const L = this.load,
      B = ASSET_BASE;
    L.setPath('');
    L.image('tx-bg', `${B}art/tactics/${ENCOUNTERS[this.ctl.encounter].arena}_bg.webp`);
    L.image('tx-light', `${B}art/tactics/light_overlay.webp`);
    L.json('tx-fam-manifest', `${B}art/fam/manifest.json`);
    for (const a of this.party())
      HEROES[a.defId].forms.forEach((_, f) => {
        for (const kind of ['shot', 'burst', 'sigil'] as const)
          L.image(famFxKey(famArt(a.defId), f, kind), `${B}${companionFxPath(a.defId, f, kind, 'tactics')}`);
      });
    for (const a of this.party())
      for (const kind of ['wrap', 'crest', 'flare'] as const)
        L.image(famFuseKey(famArt(a.defId), kind), `${B}${fusionArtPath(a.defId, kind, 'tactics')}`);
    for (const k of this.fxKeys()) for (const [key, path] of fxFiles(k)) L.image(key, `${B}${path}`);
    for (const n of ENEMY_FX) L.image(`ef-${n}`, `${B}art/enemies/fx/${n}.png`);
    const foeAbilities = this.foeRoster().flatMap(id => ENEMIES[id].abilities);
    const forms = this.party().flatMap(a => formsOf(a.defId));
    for (const id of piecesOf(forms)) L.spritesheet(pieceKey(id), pieceUrl(id), { frameWidth: PIECES[id].w, frameHeight: PIECES[id].h });
    for (const id of forms) L.image(`fm-${id}`, formArtUrl(id, 'mark'));
    for (const a of this.party()) warmForms(a.defId, true);
    for (const n of new Set([
      ...[...this.kitIds(), ...foeAbilities, ...ITEM_ABILITIES.map(a => a.id)].map(id => ABILITIES[id].icon),
      ...Object.values(STATUSES).map(s => s.icon),
    ]))
      L.image(`ic-${n}`, `${B}ui/icons/${n}.png`);
    for (const a of this.party()) HERO_ART[a.defId].forEach((f, i) => L.json(`tx-m-${a.defId}${i}`, `${B}art/${f}/east/manifest.json`));
    for (const art of new Set(this.foeRoster().map(id => ENEMIES[id].art)))
      L.spritesheet(enemyKey(art), `${B}${foeSheet(art)}`, {
        frameWidth: FOE_ART[art].fw,
        frameHeight: FOE_ART[art].fh,
        endFrame: FOE_ART[art].count - 1,
      });
    const cues: string[] = [...Object.values(MOMENT)];
    for (const a of this.party()) {
      for (const f of HEROES[a.defId].forms) for (const id of f.abilities) cues.push(...Object.values(voiceFor(id, a.defId, f.id)));
      for (const r of REVEAL_SOUND[a.defId] ?? []) if (r) cues.push(...Object.values(r));
    }
    for (const id of foeAbilities) {
      const v = FOE_SOUND[id];
      if (v) cues.push(v.wind, v.strike, ...(v.impact ? [v.impact] : []));
    }
    for (const a of this.party()) cues.push(...Object.values(odSound(a.defId)));
    txPreload(cues);
    L.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (f: Phaser.Loader.File) => console.error(`[tactics] failed to load ${f.key} (${f.url})`));
  }
  create() {
    for (const a of this.party()) {
      const sets = HERO_ART[a.defId].map((_, i) => parseClips(this.cache.json.get(`tx-m-${a.defId}${i}`)));
      this.clips.set(a.defId, sets);
      sets.forEach((set, form) => {
        for (const clip of CLIPS_USED) {
          const c = set[clip];
          if (c)
            this.load.spritesheet(heroSheetKey(a.defId, form, clip), heroUrl(a.defId, form, clipSheet(c)), {
              frameWidth: c.fw,
              frameHeight: c.fh,
              endFrame: c.frames - 1,
            });
        }
      });
    }
    const fam = this.cache.json.get('tx-fam-manifest') as Record<string, FamSheet>;
    this.looks = viewerLooks(this.party().map(a => famArt(a.defId))); // P02: read once per battle; cosmetic only
    for (const a of this.party())
      HEROES[a.defId].forms.forEach((_, f) => {
        const art = famArt(a.defId),
          g = growthSheet(art, this.looks[art] ?? 1, f);
        if (g)
          this.load.spritesheet(famKey(art, f, g.stage), `${ASSET_BASE}${g.path}`, { frameWidth: g.fw, frameHeight: g.fh, endFrame: 11 });
        else this.load.spritesheet(famKey(art, f), famUrl(art, f), { frameWidth: fam[art].fw, frameHeight: fam[art].fh });
      });
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.build());
    this.load.start();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.dead = true;
      formReveal.clear();
      txStop();
      txDuck(1);
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.dead = true;
    });
  }
  private build() {
    if (this.dead) return;
    if (!this.textures.exists('tx-glow')) {
      const t = this.textures.createCanvas('tx-glow', 256, 256)!,
        cx = t.getContext(),
        gr = cx.createRadialGradient(128, 128, 0, 128, 128, 128);
      for (const [o, a] of [
        [0, 1],
        [0.25, 0.7],
        [0.55, 0.25],
        [1, 0],
      ])
        gr.addColorStop(o, `rgba(255,255,255,${a})`);
      cx.fillStyle = gr;
      cx.fillRect(0, 0, 256, 256);
      t.refresh();
    }
    this.cam = this.cameras.main;
    this.cam.setBackgroundColor('#070d12');
    this.cam.setZoom(RES);
    this.cam.centerOn(SW / 2, SH / 2);
    registerContourFilter(this.game);
    for (const k of this.fxKeys())
      if (isSequence(k) && !this.anims.exists(`${k}-seq`))
        this.anims.create({
          key: `${k}-seq`,
          frames: fxFiles(k)
            .filter(([key]) => this.textures.exists(key))
            .map(([key]) => ({ key })),
          frameRate: 12,
          repeat: -1,
        });
    const arena = ARENA_LOOK[ENCOUNTERS[this.ctl.encounter].arena];
    this.add
      .image(PX(SW / 2, 0.9), PY(SH / 2 + 4, 0.9), 'tx-bg')
      .setDisplaySize(SW * 1.1, SH * 1.1)
      .setScrollFactor(0.9)
      .setDepth(0)
      .setTint(arena.shade);
    const heroes = this.party(),
      foes = this.foeActors();
    const hs = heroes.length === 1 ? SLOTS.h1 : heroes.length === 2 ? SLOTS.h2 : SLOTS.h3,
      fam = this.cache.json.get('tx-fam-manifest') as Record<string, FamSheet>;
    heroes.forEach((a, i) => {
      const p = hs[i],
        h = new HeroView(this, a.id, a.defId, this.clips.get(a.defId)!, p.x, p.y, 'tf/fx_barrier', () => this.sp, a.form);
      this.heroes.set(a.id, h);
      const art = famArt(a.defId),
        g = growthSheet(art, this.looks[art] ?? 1, 0);
      this.familiars.set(a.id, g ? new FamiliarView(this, h, art, g, g.stage) : new FamiliarView(this, h, art, fam[art]));
    });
    // a foe that has yet to arrive (its spawn is still to be shown) is created when it does
    const coming = new Set(this.ctl.unseen().flatMap(e => (e.t === 'spawn' ? [e.actor] : [])));
    for (const a of foes) if (!coming.has(a.id)) this.addFoe(a.id);
    this.light = this.add
      .image(PX(0, 1.08), PY(0, 1.08), 'tx-light')
      .setOrigin(0, 0)
      .setDisplaySize(SW * 0.64 * 1.04, SH * 0.74 * 1.04)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.5)
      .setDepth(30)
      .setScrollFactor(1.08)
      .setTint(arena.light);
    this.uiG = this.add.graphics().setDepth(40);
    this.fb = new Feedback(this, this.ctl);
    this.ctl.staged = true;
    this.ctl.onAnswer = (a, targets) => this.fb.pressed(a, targets);
    this.marker = this.img('tf/fx_cue_target', 0, 0, { w: 160, depth: 3, keep: true }).setVisible(false);
    for (const a of heroes)
      this.worn.set(a.id, {
        gear: new FormRegalia(this),
        mark: this.add.image(0, 0, 'tx-glow').setDepth(2.2).setVisible(false),
        px: 0,
        show: 0,
      });
    this.ambientMotes();
    this.ready = true;
    for (const a of heroes) if (a.odLeft > 0) this.raiseMantle(this.hero(a.id), true);
    this.syncAll();
    txMusic(ENCOUNTERS[this.ctl.encounter].boss ? 'warden' : 'gloam');
    this.ctl.ready();
  }
  private ambientMotes() {
    if (this.ctl.settings.reduced) return;
    for (let i = 0; i < 22; i++) {
      const m = this.add
        .image(Phaser.Math.Between(0, SW), Phaser.Math.Between(120, SH - 40), 'ab/flash')
        .setTint(ARENA_LOOK[ENCOUNTERS[this.ctl.encounter].arena].mote)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.05 + Math.random() * 0.06)
        .setAlpha(0)
        .setDepth(31);
      this.tweens.add({
        targets: m,
        y: m.y - 80 - Math.random() * 90,
        x: m.x + 30 - Math.random() * 60,
        alpha: { from: 0, to: 0.55 },
        duration: 3600 + Math.random() * 3200,
        delay: Math.random() * 4000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  /** puts a foe on its mark; a late arrival fades and rises into place */
  addFoe(id: string, arrive = false) {
    if (this.foes.has(id)) return;
    const a = this.ctl.state.actors.find(q => q.id === id)!,
      def = ENEMIES[a.defId],
      at = foeLayout(this.ctl.state, id);
    const v = new EnemyView(this, id, def.art, def.boss, at.x, at.y, a.hp, () => this.sp, at.scale);
    if (a.defId === 'regent_decoy') {
      v.ghostly = 0.62;
      v.tint = 0x9fd8ff;
      v.spr.setTint(v.tint);
    }
    this.foes.set(id, v);
    if (!this.overhead.has(id)) this.makeOverhead(id, a.name);
    if (arrive) {
      v.spr.y -= 60;
      v.shadow.setAlpha(0);
      v.spr.setAlpha(0);
      void this.tw(v.spr, { y: at.y, alpha: v.ghostly }, 420, 'Back.easeOut');
      void this.tw(v.shadow, { alpha: 1 }, 420);
      void this.pulse('tf/fx_column', at.x, at.y + 14, { w0: 90, w1: 180, ms: 560, a: 0.9, tint: 0xd0b0ff, oy: 0.96, depth: 36 });
      void this.pulse('tf/fx_shock', at.x, at.y + 4, { w0: 60, w1: 300, ms: 520, a: 0.9, depth: 6, flat: 0.3 });
    }
  }
  raiseMantle(h: HeroView, settled: boolean) {
    if (this.mantles.has(h.id)) return;
    const m = new Mantle(this, h, h.form);
    if (settled) m.settle();
    this.mantles.set(h.id, m);
    const f = this.familiars.get(h.id);
    if (f) f.mode = 'merged';
  }

  /* ------------------------------------------------------------------ small tools (shared with moves.ts) */
  T(ms: number) {
    return ms * this.sp;
  }
  wait(ms: number): Promise<void> {
    return new Promise(res => {
      if (this.dead) {
        res();
        return;
      }
      this.time.delayedCall(this.T(ms), res);
    });
  }
  tw(targets: object | object[], props: Record<string, unknown>, ms: number, ease = 'Sine.easeOut'): Promise<void> {
    return new Promise(res => {
      if (this.dead) {
        res();
        return;
      }
      this.tweens.add({ targets, ...props, duration: this.T(ms), ease, onComplete: () => res() });
    });
  }
  hero(id: string) {
    return this.heroes.get(id)!;
  }
  foe(id: string) {
    return this.foes.get(id)!;
  }
  viewPos(id: string): { x: number; y: number } {
    const h = this.heroes.get(id);
    if (h) return h.chest;
    const f = this.foes.get(id)!;
    return f.center;
  }
  /** One effect sprite by key; four-frame effects animate. `keep` marks a long-lived prop outside the transient ceiling. */
  img(
    key: string,
    x: number,
    y: number,
    o: {
      w?: number;
      a?: number;
      tint?: number;
      rot?: number;
      ox?: number;
      oy?: number;
      depth?: number;
      add?: boolean;
      keep?: boolean;
    } = {},
  ): Phaser.GameObjects.Sprite {
    const seq = isSequence(key),
      tex = seq ? `${key}#0` : key,
      ok = this.textures.exists(tex);
    if (!ok) console.error(`[tactics] missing effect texture ${key}`);
    const im = this.add.sprite(x, y, ok ? tex : 'ab/flash');
    if (seq && this.anims.exists(`${key}-seq`)) im.play(`${key}-seq`);
    im.setOrigin(o.ox ?? 0.5, o.oy ?? 0.5)
      .setAlpha(o.a ?? 1)
      .setRotation(o.rot ?? 0)
      .setDepth(o.depth ?? 35);
    if (o.add !== false && !isPainted(key)) im.setBlendMode(Phaser.BlendModes.ADD);
    if (o.tint) im.setTint(o.tint);
    if (o.w) im.setScale(o.w / this.fxWidth(key, im));
    if (!ok) im.setVisible(false);
    if (!o.keep) {
      this.fx.add(im);
      im.once(Phaser.GameObjects.Events.DESTROY, () => this.fx.delete(im));
      if (this.fx.size > MAX_FX) this.fx.values().next().value?.destroy();
    }
    return im;
  }
  /** the widest frame of an effect, so an animated one never swells past the size asked for */
  private fxWidth(key: string, im: Phaser.GameObjects.Sprite) {
    return Math.max(
      1,
      ...(isSequence(key)
        ? fxFiles(key)
            .filter(([k]) => this.textures.exists(k))
            .map(([k]) => this.textures.get(k).getSourceImage().width)
        : [im.width]),
    );
  }
  /** a short flash sprite that fades out and removes itself */
  blip(
    key: string,
    x: number,
    y: number,
    o: { w?: number; a?: number; tint?: number; rot?: number; ox?: number; oy?: number; depth?: number } = {},
    ms = 260,
  ) {
    const im = this.img(key, x, y, o);
    this.tweens.add({ targets: im, alpha: 0, duration: this.T(ms), onComplete: () => im.destroy() });
    return im;
  }
  /** an effect sprite that grows from w0 to w1 while fading out */
  async pulse(
    key: string,
    x: number,
    y: number,
    o: {
      w0: number;
      w1: number;
      ms: number;
      a?: number;
      tint?: number;
      rot?: number;
      ox?: number;
      oy?: number;
      depth?: number;
      ease?: string;
      /** squash onto the floor */ flat?: number;
    },
  ) {
    const im = this.img(key, x, y, { w: o.w0, a: o.a ?? 1, tint: o.tint, rot: o.rot, ox: o.ox, oy: o.oy, depth: o.depth });
    const k = o.w1 / o.w0;
    if (o.flat) im.scaleY *= o.flat;
    await this.tw(im, { scaleX: im.scaleX * k, scaleY: im.scaleY * k, alpha: 0 }, o.ms, o.ease ?? 'Quad.easeIn');
    im.destroy();
  }
  async fly(
    key: string,
    from: { x: number; y: number },
    to: { x: number; y: number },
    ms: number,
    o: { w?: number; tint?: number; arc?: number; rotate?: boolean } = {},
  ) {
    const im = this.img(key, from.x, from.y, {
      w: o.w ?? 40,
      tint: o.tint,
      rot: o.rotate === false ? 0 : Math.atan2(to.y - from.y, to.x - from.x),
    });
    const arc = o.arc ?? 0,
      p = { t: 0 };
    await new Promise<void>(res => {
      if (this.dead) {
        res();
        return;
      }
      this.tweens.add({
        targets: p,
        t: 1,
        duration: this.T(ms),
        ease: 'Sine.easeIn',
        onUpdate: () => im.setPosition(from.x + (to.x - from.x) * p.t, from.y + (to.y - from.y) * p.t - Math.sin(p.t * Math.PI) * arc),
        onComplete: () => res(),
      });
    });
    im.destroy();
  }
  /** a generated energy streak laid from a to b; the caller owns it */
  beam(
    a: { x: number; y: number },
    b: { x: number; y: number },
    o: { h: number; tint?: number; a?: number; depth?: number },
  ): Phaser.GameObjects.Sprite {
    const im = this.img('tf/fx_streak', a.x, a.y, {
      ox: 0.07,
      a: o.a ?? 1,
      tint: o.tint,
      depth: o.depth ?? 36,
      rot: Math.atan2(b.y - a.y, b.x - a.x),
    });
    im.setDisplaySize(Math.hypot(b.x - a.x, b.y - a.y) * 1.16 + 20, o.h);
    return im;
  }
  streak(a: { x: number; y: number }, b: { x: number; y: number }, o: { w: number; tint?: number; ms: number; depth?: number }) {
    const im = this.beam(a, b, { h: o.w, tint: o.tint, depth: o.depth });
    this.tweens.add({
      targets: im,
      alpha: 0,
      scaleY: im.scaleY * 0.25,
      duration: this.T(o.ms),
      ease: 'Quad.easeIn',
      onComplete: () => im.destroy(),
    });
  }
  /** motes drawn into a point, or thrown up out of it */
  motes(at: { x: number; y: number }, tint: number, n: number, way: 'in' | 'out', ms: number) {
    const count = this.ctl.settings.reduced ? Math.ceil(n / 4) : n;
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996,
        d = 80 + ((i * 47) % 150),
        far = { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d * 0.7 - (way === 'out' ? 90 : 0) };
      this.time.delayedCall(this.T((i / count) * ms * 0.5), () => {
        if (this.dead) return;
        const from = way === 'in' ? far : at,
          to = way === 'in' ? at : far,
          m = this.img('ab/flash', from.x, from.y, { w: 10 + ((i * 13) % 18), tint, depth: i % 2 ? 37 : 24, a: way === 'in' ? 0 : 0.95 });
        void this.tw(
          m,
          { x: to.x, y: to.y, alpha: way === 'in' ? 0.95 : 0 },
          ms * 0.6,
          way === 'in' ? 'Cubic.easeIn' : 'Sine.easeOut',
        ).then(() => m.destroy());
      });
    }
  }
  each(p: { t: number }, to: { t: number }, ms: number, ease: string, fn: (t: number) => void): Promise<void> {
    return new Promise(res => {
      if (this.dead) {
        res();
        return;
      }
      this.tweens.add({ targets: p, t: to.t, duration: this.T(ms), ease, onUpdate: () => fn(p.t), onComplete: () => res() });
    });
  }
  say(cue: string, gain = 1, rate = 1) {
    if (!this.ctl.skipping) txCue(cue, gain, rate);
  }
  /** lowers the score until the returned release is called */
  duck(level: number): () => void {
    this.ducks.push(level);
    txDuck(Math.min(...this.ducks));
    return () => {
      const i = this.ducks.indexOf(level);
      if (i >= 0) this.ducks.splice(i, 1);
      txDuck(this.ducks.length ? Math.min(...this.ducks) : 1);
    };
  }
  /** a few frames of near-stillness on a decisive contact */
  hitstop(ms: number) {
    this.stop = Math.max(this.stop, this.ctl.settings.reduced ? ms * 0.3 : ms);
  }
  hurtVignette() {
    if (this.ctl.settings.reduced) return;
    const r = this.add
      .rectangle(PX(SW / 2), PY(SH / 2), SW * 1.4, SH * 1.4, 0xa01818, 0.2)
      .setDepth(58)
      .setScrollFactor(0);
    this.tweens.add({ targets: r, fillAlpha: 0, duration: this.T(300), onComplete: () => r.destroy() });
  }
  seenBefore(key: string): boolean {
    const had = this.seen.has(key);
    this.seen.add(key);
    return had;
  }
  cutin(hero: string, form: number, title: string, tint: number, ms: number, sub?: string) {
    if (this.ctl.skipping) return;
    const n = this.ctl.announce({
      kind: 'cutin',
      hero,
      form,
      title,
      sub: sub ?? HEROES[hero].forms[form].name,
      tint: `#${tint.toString(16).padStart(6, '0')}`,
      ms: this.T(ms),
    });
    this.time.delayedCall(this.T(ms), () => this.ctl.clearAnnounce(n));
  }
  stamp(title: string, sub: string, grade: 'perfect' | 'good' | 'miss') {
    const n = this.ctl.announce({ kind: 'stamp', title, sub, grade, ms: 1000 });
    this.time.delayedCall(1000, () => this.ctl.clearAnnounce(n));
  }
  focusHome() {
    return this.unfocus();
  }
  /** a tinted copy of the hero's current frame (afterimages and summons) */
  copyOf(h: HeroView, x: number, y: number, tint: number, alpha: number): Phaser.GameObjects.Sprite {
    const f = h.frameNow();
    return this.add
      .sprite(x, y, f.key, f.frame)
      .setOrigin(f.ox, f.oy)
      .setTint(tint)
      .setAlpha(alpha)
      .setDepth(9 + y / 1000);
  }
  /** a fading tinted copy of a foe's current frame: the trail of an agile body */
  foeGhost(v: EnemyView, tint: number, ms: number) {
    if (this.ctl.settings.reduced) return;
    const g = this.add
      .sprite(v.spr.x, v.spr.y, v.spr.texture.key, v.spr.frame.name)
      .setOrigin(v.spr.originX, v.spr.originY)
      .setScale(v.spr.scaleX, v.spr.scaleY)
      .setFlipX(true)
      .setTint(tint)
      .setAlpha(0.45)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(v.spr.depth - 0.01);
    this.tweens.add({ targets: g, alpha: 0, duration: this.T(ms), onComplete: () => g.destroy() });
  }
  ghost(h: HeroView, ms: number, tint: number) {
    if (this.ctl.settings.reduced) return;
    const g = this.copyOf(h, h.x, h.y, tint, 0.55);
    this.tweens.add({ targets: g, alpha: 0, duration: this.T(ms), onComplete: () => g.destroy() });
  }
  /** A bloom on the moment, not the screen: a soft tinted glow centred where the camera is looking (or `at`), peaking well short of white so the blow it marks stays visible. Never a full-frame wash. */
  camFlash(ms: number, r: number, g: number, b: number, at?: { x: number; y: number }) {
    if (this.ctl.settings.reduced || ms <= 0) return;
    const p = at ?? { x: this.focusP.x, y: this.focusP.y + 40 };
    const v = this.add
      .image(p.x, p.y, 'tx-glow')
      .setTint((r << 16) | (g << 8) | b)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.42)
      .setDepth(57)
      .setScale(560 / 256, 380 / 256);
    this.tweens.add({
      targets: v,
      alpha: 0,
      scaleX: v.scaleX * 1.25,
      scaleY: v.scaleY * 1.25,
      duration: this.T(ms),
      ease: 'Quad.easeOut',
      onComplete: () => v.destroy(),
    });
  }
  /** The commit of a transformation or a merge: the new body lit from inside in the form's colour, swelling out as two fading shells. The hero stays readable underneath. */
  formShell(h: HeroView, tint: number) {
    for (const [i, a] of [
      [0, 0.75],
      [1, 0.45],
    ] as const) {
      const g = this.copyOf(h, h.x, h.y, tint, a)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(h.spr.depth + 0.5);
      const k = g.scaleX;
      this.tweens.add({
        targets: g,
        alpha: 0,
        scaleX: k * (1.18 + i * 0.22),
        scaleY: k * (1.12 + i * 0.18),
        delay: this.T(i * 90),
        duration: this.T(460 + i * 120),
        ease: 'Cubic.easeOut',
        onComplete: () => g.destroy(),
      });
    }
  }
  shake(ms: number, k: number) {
    if (!this.ctl.settings.reduced) this.cam.shake(this.T(ms), k);
  }
  /** the stage falls into shadow behind a spotlit hero; returns the release */
  dim(alpha: number, ms: number): () => void {
    const r = this.add
      .rectangle(PX(SW / 2), PY(SH / 2), SW * 1.4, SH * 1.4, 0x03060c, 0)
      .setDepth(20)
      .setScrollFactor(0);
    this.tweens.add({ targets: r, fillAlpha: alpha, duration: this.T(ms) });
    return () => {
      this.tweens.add({ targets: r, fillAlpha: 0, duration: this.T(420), onComplete: () => r.destroy() });
    };
  }
  /** the painted moment, on the stage's own clock: a skip or a pause carries it along */
  async painting(id: PaintedId, first: boolean, ms: number) {
    if (this.ctl.skipping) return;
    formReveal.show(id, first ? 'full' : 'band', this.ctl.settings.reduced);
    await this.wait(ms);
    formReveal.leave();
  }
  edgePreview(h: HeroView, form: number | null) {
    h.igniting = form;
  }
  get reducedEffects() {
    return this.ctl.settings.reduced;
  }
  /** Zoom toward a point, but never past the edge of the backdrop: the centre is clamped so no black ever shows. */
  focus(x: number, y: number, z: number, ms: number) {
    const cx = Phaser.Math.Clamp(x, SW / 2 / z, SW - SW / 2 / z),
      cy = Phaser.Math.Clamp(y, SH / 2 / z, SH - SH / 2 / z);
    return new Promise<void>(res => {
      if (this.dead) {
        res();
        return;
      }
      this.tweens.add({
        targets: this.focusP,
        z,
        x: cx,
        y: cy,
        duration: this.T(ms),
        ease: 'Sine.easeInOut',
        onUpdate: () => {
          this.cam.setZoom(this.focusP.z * RES);
          this.cam.centerOn(this.focusP.x, this.focusP.y);
        },
        onComplete: () => res(),
      });
    });
  }
  private unfocus() {
    return this.focus(SW / 2, SH / 2, 1, 260);
  }
  float(x: number, y: number, text: string, o: { color?: string; size?: number; stroke?: string; ms?: number } = {}) {
    const t = this.add
      .text(x, y, text, {
        fontFamily: FONT,
        resolution: RES,
        fontStyle: '700',
        fontSize: `${o.size ?? 26}px`,
        color: o.color ?? '#ffffff',
        stroke: o.stroke ?? '#10151c',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(60);
    this.tweens.add({
      targets: t,
      y: y - 52,
      alpha: { from: 1, to: 0 },
      duration: this.T(o.ms ?? 900),
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
    return t;
  }
  banner(text: string, color = '#ffd98a', sub = '', size = 46) {
    const t = this.add
      .text(PX(SW / 2), PY(196), text, {
        fontFamily: FONT,
        resolution: RES,
        fontStyle: '700',
        fontSize: `${size}px`,
        color,
        stroke: '#0a0f14',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(70)
      .setScrollFactor(0)
      .setAlpha(0)
      .setScale(1.25);
    const room = this.scale.width * 0.92;
    if (t.width > room) t.setFontSize(Math.floor((size * room) / t.width));
    const u = sub
      ? this.add
          .text(PX(SW / 2), PY(238), sub, {
            fontFamily: FONT,
            resolution: RES,
            fontSize: '20px',
            color: '#cfe7ee',
            stroke: '#0a0f14',
            strokeThickness: 5,
          })
          .setOrigin(0.5)
          .setDepth(70)
          .setScrollFactor(0)
          .setAlpha(0)
      : null;
    this.tweens.add({ targets: [t, ...(u ? [u] : [])], alpha: 1, scale: 1, duration: this.T(260), ease: 'Back.easeOut' });
    this.time.delayedCall(this.T(1300), () =>
      this.tweens.add({
        targets: [t, ...(u ? [u] : [])],
        alpha: 0,
        duration: 380,
        onComplete: () => {
          t.destroy();
          u?.destroy();
        },
      }),
    );
  }

  /* ------------------------------------------------------------------ overhead UI for foes */
  private makeOverhead(id: string, name: string) {
    const text = (size: number, color: string, ox: number) =>
      this.add
        .text(0, 0, '', {
          fontFamily: FONT,
          resolution: RES,
          fontStyle: '700',
          fontSize: `${size}px`,
          color,
          stroke: '#0a0f14',
          strokeThickness: 4,
        })
        .setOrigin(ox, 0.5)
        .setDepth(43);
    this.overhead.set(id, {
      name: text(15, '#f2f7f8', 0.5).setText(name),
      act: text(14, '#ffe9b0', 0),
      dmg: text(26, '#ffffff', 0),
      tag: text(13, '#8fe8ff', 0),
      note: text(12, '#9fe8ff', 0.5),
      icon: this.add.image(0, 0, 'ic-tx_claw').setDepth(43).setVisible(false),
      marks: [],
    });
  }
  /** a status as a small picture with its count, left to right under the bar */
  private drawMarks(o: Overhead, list: { id: string; turns: number; stacks: number }[], x: number, y: number) {
    list.forEach((s, i) => {
      const d = STATUSES[s.id],
        q = (o.marks[i] ??= {
          im: this.add.image(0, 0, 'ic-tx_claw').setDepth(42),
          n: this.add
            .text(0, 0, '', {
              fontFamily: FONT,
              resolution: RES,
              fontStyle: '700',
              fontSize: '12px',
              color: '#ffffff',
              stroke: '#0a0f14',
              strokeThickness: 4,
            })
            .setOrigin(0.5)
            .setDepth(43),
        });
      const px = x + i * 27;
      this.uiG.fillStyle(0x060a10, 0.8).fillCircle(px, y, 12);
      this.uiG.lineStyle(1.5, d.kind === 'buff' ? 0xffc46a : d.kind === 'mark' ? 0xc08aff : 0x6ad8ff, 0.95).strokeCircle(px, y, 12);
      q.im.setTexture(`ic-${d.icon}`).setPosition(px, y).setDisplaySize(19, 19).setVisible(true);
      q.n
        .setText(`${d.kind === 'mark' ? s.stacks : s.turns}`)
        .setPosition(px + 9, y + 8)
        .setVisible(true);
    });
    for (let i = list.length; i < o.marks.length; i++) {
      o.marks[i].im.setVisible(false);
      o.marks[i].n.setVisible(false);
    }
  }
  /** a dotted arc from an intent to whoever it is meant for */
  private drawThread(from: { x: number; y: number }, to: { x: number; y: number }, color: number, alpha: number, tt: number) {
    const mx = (from.x + to.x) / 2,
      my = Math.min(from.y, to.y) - 40 - Math.abs(from.x - to.x) * 0.1,
      n = Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 15),
      run = this.ctl.settings.reduced ? 0 : (tt * 1.6) % 1;
    for (let i = 0; i < n; i++) {
      const t = (i + run) / n,
        u = 1 - t;
      this.uiG
        .fillStyle(color, alpha * (0.35 + 0.65 * t))
        .fillCircle(u * u * from.x + 2 * u * t * mx + t * t * to.x, u * u * from.y + 2 * u * t * my + t * t * to.y, 1.5 + t);
    }
    this.uiG.lineStyle(1.5, color, alpha).strokeCircle(to.x, to.y, 5);
  }
  private drawOverhead(dt: number) {
    const g = this.uiG;
    g.clear();
    const { actors: disp } = this.ctl.display,
      hover = this.ctl.hoverTargets,
      picking = this.ctl.mode === 'command',
      calm = this.ctl.settings.reduced,
      tt = this.time.now / 1000;
    for (const [id, v] of this.foes) {
      const a = disp[id],
        o = this.overhead.get(id)!,
        show = !v.ko && !!a && !a.ko,
        on = show && picking && hover.includes(id),
        aim = on ? this.ctl.aim[id] : undefined;
      for (const x of [o.name, o.act, o.dmg, o.tag, o.note, o.icon]) x.setVisible(false);
      if (!show) {
        this.drawMarks(o, [], 0, 0);
        continue;
      }
      const w = v.boss ? 270 : Math.max(88, Math.min(150, v.cfg.w * 0.85 + 14)),
        h = v.boss ? 12 : 8,
        x = v.x,
        x0 = x - w / 2,
        y = Math.max(v.boss ? 128 : 112, v.y - v.cfg.hpTop - 8),
        live = Math.max(0, a.hp / a.maxHp);
      v.shownHp += (a.hp - v.shownHp) * Math.min(1, dt * (a.hp < v.shownHp ? 0.0045 : 0.014));
      v.shownBrk += ((a.brk ? a.brk.cur / a.brk.max : 0) - v.shownBrk) * Math.min(1, dt * 0.014);
      g.fillStyle(0x04070b, 0.82).fillRoundedRect(x0 - 2, y - 2, w + 4, h + 4, 3);
      g.fillStyle(0xfff1e0, 0.85).fillRect(x0, y, w * Math.max(0, v.shownHp / a.maxHp), h);
      g.fillStyle(0xd93a44, 1).fillRect(x0, y, w * live, h);
      g.fillStyle(0xff8f86, 0.75).fillRect(x0, y, w * live, h * 0.38);
      if (aim && aim.total > 0) {
        const cut = Math.min(a.hp, aim.total) / a.maxHp;
        g.fillStyle(0xfff4d8, calm ? 0.75 : 0.62 + 0.3 * Math.sin(tt * 7)).fillRect(x0 + w * (live - cut), y, w * cut, h);
      }
      if (a.brk) {
        const exp = a.brk.exposed;
        g.fillStyle(0x04070b, 0.82).fillRect(x0 - 1, y + h + 3, w + 2, 5);
        g.fillStyle(exp ? 0xffffff : 0x5fe0ff, exp ? 0.6 + 0.4 * Math.sin(tt * 18) : 1).fillRect(
          x0,
          y + h + 4,
          w * (exp ? 1 : Math.max(0, Math.min(1, v.shownBrk))),
          3,
        );
      }
      const through = guardFactor(this.ctl.state, this.ctl.state.actors.find(q => q.id === id)!),
        note = a.brk?.exposed
          ? 'BROKEN'
          : through <= 0
            ? 'SHIELDED'
            : through < 1
              ? this.ctl.state.actors.some(q => q.partOf === id && !q.ko)
                ? 'SHIELDED'
                : 'ARMOURED'
              : '';
      const under = y + h + (a.brk ? 10 : 5);
      this.drawMarks(o, a.statuses, x0 + 11, under + 12);
      if (note)
        o.note
          .setText(note)
          .setPosition(x, under + (a.statuses.length ? 34 : 9))
          .setVisible(true);
      const named = on || v.boss;
      if (named) o.name.setPosition(x, y - 12).setVisible(true);
      if (aim) {
        o.dmg
          .setText(aim.shield <= 0 ? '0' : `${aim.total}`)
          .setColor(aim.lethal || aim.execute ? '#ffd35a' : '#ffffff')
          .setPosition(x0 + w + 8, y + h / 2)
          .setVisible(true);
        const tag = aim.lethal || aim.execute ? 'KO' : aim.weak > 1 ? 'WEAK' : aim.weak < 1 ? 'RESIST' : '';
        if (tag)
          o.tag
            .setText(tag)
            .setColor(tag === 'KO' ? '#ffd35a' : tag === 'WEAK' ? '#7ff0ff' : '#a9b6bd')
            .setPosition(x0 + w + 9, y + h / 2 + 20)
            .setVisible(true);
      }
      const it = a.intent,
        ab = it ? ABILITIES[it.ability] : null;
      if (!ab || !it) continue;
      const iy = y - (named ? 40 : 24),
        heavy = ab.tags.includes('heavy'),
        c = heavy ? RED : GOLD,
        r = heavy ? 17 : 15;
      g.fillStyle(0x070b11, 0.9).fillCircle(x, iy, r);
      if (heavy && !calm) g.lineStyle(3, RED, 0.25 + 0.25 * Math.sin(tt * 6)).strokeCircle(x, iy, r + 4);
      g.lineStyle(2, c, 1).strokeCircle(x, iy, r);
      o.icon
        .setTexture(`ic-${ab.icon}`)
        .setPosition(x, iy)
        .setDisplaySize(r * 1.55, r * 1.55)
        .setVisible(true);
      if (on)
        o.act
          .setText(ab.name)
          .setPosition(x + r + 7, iy)
          .setVisible(true);
      if (picking)
        for (const t of it.targets) {
          const hv = this.heroes.get(t);
          if (hv && !hv.ko) this.drawThread({ x: x - r - 3, y: iy }, { x: hv.x + 14, y: hv.y - 160 }, c, on ? 0.95 : 0.34, tt);
        }
    }
    this.drawReticles(hover, tt);
    // spots are on-screen stage positions: a focused (panned and zoomed) camera moves the fighters, so the pickers must follow it
    const fz = this.focusP.z,
      spot = (x: number, y: number, w: number, h: number) => ({
        x: (x - this.focusP.x) * fz + SW / 2,
        y: (y - this.focusP.y) * fz + SH / 2,
        w: w * fz,
        h: h * fz,
      });
    for (const [id, v] of this.foes)
      this.ctl.spots[id] = spot(v.x, v.y, Math.max(100, Math.min(250, v.cfg.w * 1.2)), Math.max(110, Math.min(280, v.cfg.hpTop)));
    for (const [id, h] of this.heroes) this.ctl.spots[id] = spot(h.x, h.y, 128, 185);
    const act = this.actingId ?? (this.ctl.mode === 'command' || this.ctl.mode === 'timing' ? this.ctl.display.activeId : null);
    const av = act ? (this.heroes.get(act) ?? this.foes.get(act)) : null;
    if (av && !av.ko) {
      const w = this.heroes.has(act!) ? 160 : this.foes.get(act!)!.cfg.w * 1.5 + 70,
        k = w / this.marker.width;
      this.marker
        .setVisible(true)
        .setPosition(av.x, av.y + 6)
        .setAlpha(0.6 + 0.25 * Math.sin(tt * 6))
        .setScale(k, k * 0.27);
    } else this.marker.setVisible(false);
  }
  /** the aimed-at foes (or ally) stand in a ring on the floor */
  private drawReticles(hover: string[], tt: number) {
    for (const [id, r] of this.reticles)
      if (!hover.includes(id)) {
        r.destroy();
        this.reticles.delete(id);
      }
    for (const id of hover) {
      const h = this.heroes.get(id),
        f = this.foes.get(id);
      if (!h && (!f || f.ko)) continue;
      let r = this.reticles.get(id);
      if (!r) {
        r = this.img('tf/fx_cue_target', 0, 0, { w: 100, depth: 3, keep: true }).setTint(h ? 0x8fffe0 : 0xffa078);
        this.reticles.set(id, r);
      }
      const b = this.ctl.spots[id];
      if (!b) continue;
      const k = ((b.w * 1.25 + 56) * (1 + 0.04 * Math.sin(tt * 7))) / r.width;
      r.setPosition(b.x, b.y - 2)
        .setScale(k, k * 0.27)
        .setAlpha(1);
    }
  }

  /* ------------------------------------------------------------------ lingering statuses */
  /** Adds and removes the props that stand for an actor's statuses (from the display model). */
  private syncProps(id: string) {
    const a = this.ctl.display.actors[id];
    if (!a) return;
    const want = a.ko ? [] : a.statuses.map(s => s.id).filter(s => STATUS_FX[s]);
    const h = this.heroes.get(id);
    if (h) {
      for (const [k, list] of h.props)
        if (!want.includes(k)) {
          list.forEach(o => o.destroy());
          h.props.delete(k);
        }
      for (const k of want) {
        if (h.props.has(k)) continue;
        const d = STATUS_FX[k];
        if (d.at === 'copy')
          h.props.set(
            k,
            Array.from({ length: k === 'legion' ? 3 : 1 }, () => this.copyOf(h, h.x, h.y, k === 'legion' ? 0xa070ff : 0xdfe8ff, 0)),
          );
        else h.props.set(k, [this.img(d.fx, h.x, h.y, { w: d.size, a: 0, depth: d.at === 'ground' ? 4 : 11, keep: true })]);
      }
      return;
    }
    const m = this.foeProps.get(id) ?? new Map<string, Phaser.GameObjects.Sprite>();
    this.foeProps.set(id, m);
    for (const [k, o] of m)
      if (!want.includes(k)) {
        o.destroy();
        m.delete(k);
      }
    for (const k of want)
      if (!m.has(k)) {
        const d = STATUS_FX[k];
        if (d.size) m.set(k, this.img(d.fx, 0, 0, { w: d.size, a: 0, depth: d.at === 'ground' ? 4 : 37, keep: true }));
      }
  }
  private drawProps() {
    const t = this.clock / 1000;
    for (const h of this.heroes.values()) {
      const f = h.frameNow();
      for (const [k, list] of h.props)
        list.forEach((o, i) => {
          const s = o as Phaser.GameObjects.Sprite,
            d = STATUS_FX[k];
          if (d.at === 'copy') {
            const off =
              k === 'legion'
                ? [
                    [-62, -18],
                    [-104, 6],
                    [60, -26],
                  ][i]
                : k === 'shift'
                  ? [-26, -2]
                  : k === 'echo'
                    ? [-60, -12]
                    : [56, -6];
            s.setTexture(f.key, f.frame)
              .setOrigin(f.ox, f.oy)
              .setPosition(h.x + off[0], h.y + off[1] + Math.sin(t * 3 + i) * 3)
              .setAlpha((k === 'legion' ? 0.34 : 0.42) + 0.08 * Math.sin(t * 5 + i))
              .setDepth(9 + (h.y + off[1]) / 1000);
          } else
            s.setPosition(h.x + (d.at === 'body' ? 40 : 0), d.at === 'ground' ? h.y + 2 : h.y - 74).setAlpha(0.42 + 0.16 * Math.sin(t * 4));
        });
    }
    for (const [id, m] of this.foeProps) {
      const v = this.foes.get(id)!,
        marks = [...m.keys()].filter(k => STATUS_FX[k].at === 'head');
      let head = 0;
      for (const [k, o] of m) {
        const d = STATUS_FX[k];
        if (v.ko) {
          o.setAlpha(0);
          continue;
        }
        if (d.at === 'head') {
          o.setPosition(v.x + (head - (marks.length - 1) / 2) * 44, v.y - v.cfg.hpTop * 0.72 + Math.sin(t * 3 + head) * 4).setAlpha(0.85);
          head++;
        } else
          o.setPosition(v.x, d.at === 'ground' ? v.y + 4 : v.y - v.cfg.hpTop * 0.42).setAlpha(
            d.at === 'body' ? 0.5 + 0.12 * Math.sin(t * 4) : 0.7,
          );
      }
    }
  }
  /* ------------------------------------------------------------------ frame loop */
  update(_t: number, dt: number) {
    if (!this.ready || this.dead) return;
    this.sp = PACE_SCALE[paceOf(this.ctl.settings)];
    this.ctl.tick(dt);
    this.pace(dt);
    this.stageT += dt * this.rate;
    const still = this.rate < 0.5;
    if (!still) this.clock += dt;
    this.light.setAlpha(0.42 + 0.1 * Math.sin(this.clock / 1400));
    this.light.x = PX(0, 1.08) + Math.sin(this.clock / 5200) * 10;
    for (const h of this.heroes.values()) {
      h.shadow.setPosition(h.spr.x, (h.airY ?? h.spr.y) + 4);
      h.spr.setDepth(h.spotlight ? 26 : 10 + (h.airY ?? h.spr.y) / 1000);
      h.surging = !!this.ctl.display.actors[h.id]?.statuses.some(x => x.id === 'surge');
      h.updateEdge(still ? 0 : dt, this.ctl.settings.reduced);
      h.shield?.setPosition(h.spr.x + 46, h.spr.y - 80);
    }
    for (const f of this.foes.values()) {
      f.update(dt, still || this.ctl.settings.reduced);
      f.spr.setDepth((this.spot.has(f.id) ? 25 : 10) + f.spr.y / 1000);
    }
    for (const f of this.familiars.values()) f.update(dt, still);
    for (const [id, m] of this.mantles) {
      m.update(dt, still);
      if (m.gone) {
        m.destroy();
        this.mantles.delete(id);
      }
    }
    this.drawForms(dt, still);
    this.drawOverhead(dt);
    this.fb.update();
    this.drawProps();
    const p = this.ctl.prompt;
    if (!this.busy && p && !p.live && !p.met && (this.ctl.mode === 'timing' || this.ctl.mode === 'reaction')) {
      this.busy = true;
      (this.ctl.mode === 'timing' ? this.timedAction() : this.timedStrike())
        .catch(e => console.error('[tactics] playback', e))
        .finally(() => this.batchDone());
    } else if (!this.busy && this.ctl.mode === 'presenting') {
      const evs = this.ctl.pull();
      if (evs.length) {
        this.busy = true;
        this.play(evs)
          .catch(e => console.error('[tactics] playback', e))
          .finally(() => this.batchDone());
      } else {
        this.busy = true;
        this.batchDone();
      }
    }
  }
  private batchDone() {
    if (this.dead) return;
    this.syncAll();
    void this.stepForward().then(() => {
      this.busy = false;
      if (!this.dead) this.ctl.presented();
    });
  }
  /** whoever acts next takes the front mark; the hero who held it falls back */
  private async stepForward() {
    const s = this.ctl.state,
      up = s.phase === 'command' && s.active ? this.heroes.get(s.active) : null,
      front = [...this.heroes.values()].reduce((a, b) => (b.bx > a.bx ? b : a));
    if (!up || up === front || this.ctl.hasEvents()) return;
    const [ux, uy] = [up.bx, up.by];
    [up.bx, up.by, front.bx, front.by] = [front.bx, front.by, ux, uy];
    await Promise.all(
      [up, front].map(async h => {
        if (h.ko) {
          h.place(h.bx, h.by);
          return;
        }
        h.spr.setFlipX(h !== up);
        void h.play('Run', { loop: true });
        await this.tw(h.spr, { x: h.bx, y: h.by }, 210, 'Sine.easeInOut');
        h.spr.setFlipX(false);
        h.idle();
      }),
    );
  }
  /** a transformed hero wears the form: its great pieces, its light on the floor and its mark burning underfoot */
  private drawForms(dt: number, still: boolean) {
    let glow = 0;
    for (const [id, w] of this.worn) {
      const h = this.heroes.get(id)!,
        fid: FormId | null = h.ko ? null : formIdOf(h.hero, h.form),
        merged = this.mantles.has(id),
        vx = dt > 0 && !still ? ((h.spr.x - w.px) / dt) * 1000 : 0;
      w.px = h.spr.x;
      const left = this.ctl.state.actors.find(a => a.id === id)!.formLeft;
      w.gear.update({
        dt: still ? 0 : dt / 1000,
        id: fid,
        drive: Math.min(this.ctl.display.actors[id].drive, left * 14),
        x: h.spr.x,
        y: h.spr.y,
        scale: 1.12,
        facing: h.spr.flipX ? 'west' : 'east',
        vx: Phaser.Math.Clamp(vx, -900, 900),
        vy: 0,
        maxSpeed: 900,
        dashing: Math.abs(vx) > 520,
        striking: this.actingId === id && this.ctl.mode !== 'command',
        flying: h.airY !== null && h.spr.y < h.airY - 20,
        alpha: h.spr.visible ? h.spr.alpha : 0,
        bank: 0,
        yielded: merged,
        crowded: false,
        reduced: this.ctl.settings.reduced,
        depth: h.spr.depth,
      });
      w.show += ((fid ? 1 : 0) - w.show) * Math.min(1, dt * 0.006);
      if (fid && this.textures.exists(`fm-${fid}`)) w.mark.setTexture(`fm-${fid}`).setTint(0xffffff);
      const t = this.clock / 1000;
      w.mark
        .setVisible(w.show > 0.02 && w.mark.texture.key !== 'tx-glow')
        .setPosition(h.spr.x, (h.airY ?? h.spr.y) + 6)
        .setDisplaySize(250 * (0.7 + 0.3 * w.show), 92 * (0.7 + 0.3 * w.show))
        .setAlpha(w.show * (0.72 + 0.14 * Math.sin(t * 2.4)))
        .setDepth(h.spotlight ? 21 : 2.2);
      if (fid && h.bx > 300) glow = hex(FORMS[fid].main);
    }
    this.light.setTint(glow || ARENA_LOOK[ENCOUNTERS[this.ctl.encounter].arena].light);
  }
  /** One clock for everything on stage: frozen by pause, near-frozen through a hit-stop, hurried by a skip. The timing window runs on its own presenter clock and is never touched. */
  private pace(dt: number) {
    const paused = this.ctl.paused;
    if (paused !== this.wasPaused) {
      this.wasPaused = paused;
      if (paused) {
        txStop();
        txDuck(0.3);
      } else txDuck(this.ducks.length ? Math.min(...this.ducks) : 1);
    }
    if (!paused && this.stop > 0) this.stop -= dt;
    const p = this.ctl.prompt,
      held = !!p?.met,
      rate = paused ? 0 : held || this.stop > 0 ? 0.05 : this.ctl.skipping && !p?.live ? 7 : 1;
    if (rate === this.rate) return;
    this.rate = rate;
    this.tweens.timeScale = rate;
    this.time.timeScale = rate;
    this.anims.globalTimeScale = rate;
  }
  /** After every batch: bring every view and the display model to exactly what the engine says (the safety net behind the animation). */
  private syncAll() {
    for (const a of this.ctl.state.actors) {
      this.ctl.display.actors[a.id] = this.ctl.viewOf(a.id);
      const h = this.heroes.get(a.id);
      if (h) {
        if (h.form !== a.form) h.setForm(a.form);
        h.setShield(a.guard);
        h.airY = null;
        if (a.ko && !h.ko) {
          h.ko = true;
          void h.play('Death');
        } else if (!a.ko && h.ko) {
          h.ko = false;
          h.idle();
        }
      }
      if (a.side === 'enemy' && !this.foes.has(a.id) && !a.ko) this.addFoe(a.id);
      if (h) {
        const fv = this.familiars.get(a.id)!;
        if (a.odLeft > 0 && !a.ko) this.raiseMantle(h, true);
        else {
          this.mantles.get(a.id)?.leave();
          if (fv.mode !== 'follow') fv.mode = 'follow';
        }
      }
      const f = this.foes.get(a.id);
      if (f) {
        f.ko = a.ko;
        f.exposed = !!a.brk?.exposed;
        f.spr
          .setVisible(!a.ko)
          .setAlpha(a.ko ? 0 : 1)
          .setAngle(0);
        f.shadow.setVisible(!a.ko);
        if (!a.ko) {
          if (f.spr.x !== f.bx || f.spr.y !== f.by) f.place(f.bx, f.by);
          f.rest();
        }
      }
      this.syncProps(a.id);
    }
    this.ctl.display.link = this.ctl.state.link;
    this.ctl.display.items = { ...this.ctl.state.items };
    this.actingId = null;
    this.fb.settle();
    this.hopping.clear();
    this.ctl.setSkippable(false);
    this.ctl.touch();
  }

  /* ------------------------------------------------------------------ playback */
  private async play(evs: BattleEvent[]) {
    let i = 0;
    while (i < evs.length && !this.dead) {
      const e = evs[i];
      if (e.t === 'turn_start') {
        this.actingId = this.foes.has(e.actor) ? e.actor : null;
        if (this.foes.has(e.actor)) {
          this.ctl.display.activeId = e.actor;
          this.ctl.touch();
          await this.wait(200);
        }
        i++;
        continue;
      }
      if (e.t === 'intent') {
        const d = this.ctl.display.actors[e.actor];
        if (d) d.intent = { ability: e.ability, targets: e.targets };
        this.ctl.touch();
        i++;
        continue;
      }
      if (e.t === 'reaction_prompt') {
        await this.cue(e);
        if (this.ctl.settings.timing === 'auto') this.ctl.cueStarted();
        i++;
        continue;
      }
      if (e.t === 'action' || e.t === 'reaction') {
        const j = this.groupEnd(evs, i + 1),
          group = evs.slice(i + 1, j);
        if (e.t === 'action') {
          await this.doAction(e, group, evs[j]?.t === 'reaction_prompt');
          if (evs[j]?.t !== 'reaction_prompt') await this.wait(230);
        } else await this.doStrike(e, group);
        i = j;
        continue;
      }
      await this.applyAux(e);
      i++;
    }
  }
  private groupEnd(evs: BattleEvent[], from: number) {
    let j = from;
    while (j < evs.length && !END_OF_GROUP.has(evs[j].t)) j++;
    return j;
  }
  private readonly split = (group: BattleEvent[]) => {
    const hits = group.filter((x): x is HitEv | DodgeEv => (x.t === 'hit' && !extra(x)) || x.t === 'dodged');
    return { hits, aux: group.filter(x => !hits.includes(x as HitEv)), maxIdx: hits.reduce((m, h) => Math.max(m, h.idx), 0) };
  };
  private makeCtx(actor: string, ab: AbilityDef, targets: string[], group: BattleEvent[], gate?: Gate): Ctx {
    const h = this.heroes.get(actor),
      land = (i: number | null) => {
        for (const q of ctx.hits)
          if ((i === null || q.idx === i) && !ctx.landed.has(q)) {
            ctx.landed.add(q);
            this.land(q);
          }
      },
      go = (i: number | null) => (gate ? gate.pass(() => land(i)) : land(i)),
      ctx: Ctx = {
        snd: voiceFor(ab.id, h?.hero ?? 'kai', h?.form ?? 0),
        actor,
        ab,
        targets,
        ...this.split(group),
        landed: new Set(),
        landIdx: i => go(i),
        landAll: () => go(null),
      };
    return ctx;
  }
  /** Holds a blow's hits until the press that decides them is known. `fill` puts the real result in place of the staged one. */
  private gate(kind: 'action' | 'reaction', key: string, saved: number, fill: (e: BattleEvent, group: BattleEvent[]) => void): Gate {
    const t0 = this.stageT;
    let opened: () => void = () => undefined;
    const g: Gate = {
      open: false,
      asked: false,
      queue: [],
      rest: [],
      done: new Promise(res => {
        opened = res;
      }),
      pass: fn => {
        if (g.open) {
          fn();
          return;
        }
        g.queue.push(fn);
        if (g.asked) return;
        g.asked = true;
        this.contacts[key] = Math.round((this.stageT - t0) / this.sp + saved);
        this.ctl.meet(() => {
          const evs = this.ctl.pull(),
            i = evs.findIndex(e => e.t === kind),
            j = this.groupEnd(evs, i + 1);
          fill(evs[i], evs.slice(i + 1, j));
          g.rest = [...evs.slice(0, i), ...evs.slice(j)];
          g.open = true;
          for (const f of g.queue.splice(0)) f();
          opened();
        });
      },
    };
    return g;
  }
  /** opens the timing window so that its ring closes `est` scene-milliseconds from now */
  private windowIn(est: number, want: number, rise: number) {
    const t0 = this.stageT,
      lead = Math.min(want, est);
    this.time.delayedCall(Math.max(0, est - lead), () => {
      const p = this.ctl.prompt;
      if (this.dead || !p || p.live || p.met) return;
      const real = Math.max(140, est - (this.stageT - t0));
      this.ctl.cueStarted(real);
      if (!this.ctl.paused) txCue('syn:tx_rise', rise, 600 / real);
    });
  }
  private get windowScale() {
    return this.ctl.prompt?.scale ?? 1;
  }
  /** The player's strike: the move plays at once, and the press is judged on the blow itself. */
  private async timedAction() {
    const evs = this.ctl.forecast(),
      i = evs.findIndex(e => e.t === 'action'),
      e = evs[i] as Extract<BattleEvent, { t: 'action' }>,
      group = evs.slice(i + 1, this.groupEnd(evs, i + 1)),
      ab = ABILITIES[e.ability],
      hero = this.hero(e.actor),
      again = this.seen.has(`${hero.hero}:${ab.id}`),
      saved = repeatSaves(ab, again);
    const first = this.split(group).hits[0]?.target ?? e.targets.find(id => this.foes.has(id)) ?? e.actor;
    this.ctl.prompt!.targets = [first];
    const gate = this.gate('action', ab.id, saved, (_e, real) => Object.assign(ctx, this.split(real))),
      ctx = this.makeCtx(e.actor, ab, e.targets, group, gate);
    this.windowIn(heroContact(ab, again) * this.sp, 520 * this.windowScale, 0.3);
    await this.heroAction(ctx, gate);
    await this.wait(230);
    if (gate.rest.length) await this.play(gate.rest);
  }
  /** The foe's blow falls while the player answers it: the ring closes on the contact. */
  private async timedStrike() {
    const c = this.carry,
      p = this.ctl.prompt!;
    this.carry = null;
    if (!c) {
      this.ctl.cueStarted();
      await this.wait(300);
      this.ctl.meet(() => undefined);
      return;
    }
    const evs = this.ctl.forecast(),
      i = evs.findIndex(e => e.t === 'reaction'),
      group = evs.slice(i + 1, this.groupEnd(evs, i + 1)),
      foe = this.foe(c.actor),
      key = `${this.defOf(c.actor)}:${c.ab.id}`,
      est = foeContact(this.defOf(c.actor), c.ab.id) * this.sp,
      lead = 640 * p.scale;
    this.hopping.clear();
    const at = this.viewPos(p.targets[0]);
    void this.focus(
      (foe.x + at.x * 2) / 3,
      at.y - 10,
      this.ctl.settings.reduced ? 1.03 : p.targets.length > 1 ? 1.07 : 1.15,
      lead / this.sp,
    );
    this.windowIn(Math.max(est, lead), lead, 0.75);
    if (lead > est) await this.wait((lead - est) / this.sp);
    const gate = this.gate('reaction', key, 0, (e, real) => {
        Object.assign(ctx, this.split(real));
        this.fb.verdict(e as Extract<BattleEvent, { t: 'reaction' }>);
      }),
      ctx = this.makeCtx(c.actor, c.ab, c.targets, group, gate);
    await foeStrike(this, ctx);
    ctx.landAll();
    await gate.done;
    await this.finishAux(ctx);
    await this.endFoe(c.actor);
    if (gate.rest.length) await this.play(gate.rest);
  }
  private async heroAction(ctx: Ctx, gate?: Gate) {
    this.actingId = ctx.actor;
    const h = this.hero(ctx.actor);
    this.ctl.setSkippable(true);
    await heroMove(this, ctx);
    ctx.landAll();
    await gate?.done;
    await this.finishAux(ctx);
    h.airY = null;
    if (!h.ko) {
      if (Math.abs(h.spr.x - h.bx) > 4 || Math.abs(h.spr.y - h.by) > 4) await retreat(this, h);
      else h.idle();
    }
    h.spr.setFlipX(false);
    await this.unfocus();
    this.actingId = null;
    this.fb.settle();
    this.ctl.setSkippable(false);
  }
  private async doAction(e: Extract<BattleEvent, { t: 'action' }>, group: BattleEvent[], prompts: boolean) {
    const ab = ABILITIES[e.ability],
      ctx = this.makeCtx(e.actor, ab, e.targets, group);
    if (this.heroes.has(e.actor)) {
      await this.heroAction(ctx);
      return;
    }
    this.actingId = e.actor;
    await foeWindup(this, ctx);
    if (prompts) {
      this.carry = { ab, actor: e.actor, targets: e.targets };
      return;
    }
    if (ab.friendly || ab.target === 'self' || ab.summon) await foeSupport(this, ctx);
    else await foeStrike(this, ctx);
    ctx.landAll();
    await this.finishAux(ctx);
    await this.endFoe(e.actor);
  }
  private async endFoe(id: string) {
    await enemyReset(this, id);
    this.fb.settle();
    this.actingId = null;
  }
  /** the second half of a telegraphed foe action when defence is automatic */
  private async doStrike(e: Extract<BattleEvent, { t: 'reaction' }>, group: BattleEvent[]) {
    const c = this.carry;
    this.carry = null;
    if (!c) {
      for (const x of group) await this.applyAux(x);
      return;
    }
    this.fb.verdict(e);
    const ctx = this.makeCtx(c.actor, c.ab, c.targets, group);
    await foeStrike(this, ctx);
    ctx.landAll();
    await this.finishAux(ctx);
    await this.endFoe(c.actor);
  }
  private async finishAux(ctx: Ctx) {
    for (const x of ctx.aux) await this.applyAux(x);
  }

  /* ------------------------------------------------------------------ event application */
  private async cue(e: Extract<BattleEvent, { t: 'reaction_prompt' }>) {
    this.fb.cue(e);
    await this.wait(90);
  }
  /** a single hit (or whiff) landing on its target */
  private land(h: HitEv | DodgeEv) {
    const tp = this.viewPos(h.target);
    if (h.t === 'dodged') {
      const fv = this.foes.get(h.target);
      if (fv && h.idx === 0) {
        this.say(MOMENT.phased);
        this.float(fv.x, fv.center.y - 30, 'PHASED', { color: '#d8c8ff', size: 24 });
        for (let i = 0; i < 3; i++)
          this.time.delayedCall(this.T(i * 60), () => {
            const g = this.add
              .sprite(fv.x, fv.y, fv.spr.texture.key, fv.spr.frame.name)
              .setOrigin(fv.spr.originX, fv.spr.originY)
              .setScale(fv.spr.scaleX, fv.spr.scaleY)
              .setFlipX(true)
              .setTint(0xb090ff)
              .setAlpha(0.5)
              .setDepth(34);
            this.tweens.add({ targets: g, x: g.x + 90, alpha: 0, duration: this.T(380), onComplete: () => g.destroy() });
          });
        return;
      }
      if (fv) return;
    }
    if (h.t === 'dodged') {
      const hv = this.heroes.get(h.target);
      if (hv && h.idx === 0) {
        void this.dodgeHop(hv);
        this.float(tp.x, tp.y - 40, h.evade ? 'EVADED' : 'DODGED', { color: h.evade ? '#e8eeff' : '#9fe8ff', size: 22 });
      }
      this.fb.dodged(h);
      return;
    }
    const d = this.ctl.display.actors[h.target];
    if (d) {
      d.hp = h.hp;
      d.maxHp = h.maxHp;
      this.ctl.touch();
    }
    const foe = this.foes.get(h.target),
      hero = this.heroes.get(h.target);
    const color = h.dot
        ? '#ffa24a'
        : hero
          ? '#ff8f80'
          : h.crit
            ? '#ffd24a'
            : h.consume || h.det
              ? '#ffd0f4'
              : h.echo || h.pulse
                ? '#cfd8ff'
                : '#ffffff',
      size = h.crit ? 42 : h.dmg >= 60 ? 34 : 26;
    this.float(tp.x + Phaser.Math.Between(-14, 14), tp.y - 30, h.immune ? 'SHIELDED' : `${h.dmg}${h.crit ? '!' : ''}`, {
      color: h.immune ? '#a8e8ff' : color,
      size: h.immune ? 22 : size,
    });
    if (hero) this.familiars.get(h.target)?.flinch();
    if (h.weak > 0) this.float(tp.x, tp.y - 62, 'WEAK', { color: '#8fe8ff', size: 15, ms: 800 });
    else if (h.weak < 0) this.float(tp.x, tp.y - 62, 'RESIST', { color: '#9aa7b0', size: 15, ms: 800 });
    if (h.exposed) this.float(tp.x, tp.y - 78, 'EXPOSED ×1.25', { color: '#ffffff', size: 14, ms: 800 });
    this.fb.hit(h);
    if (foe) {
      // the blow's weight decides the response: a shield refusal only pings, a guard rocks, a crit or a kill throws the body back
      const heavy = Math.min(1, h.dmg / Math.max(1, h.maxHp * 0.08)),
        k = h.immune ? 0 : (h.guard ? 0.3 : 0.55 + 0.45 * heavy) * (h.crit ? 1.45 : 1) * (h.killed ? 1.3 : 1) * (h.dot ? 0.4 : 1);
      if (k > 0) foe.react(k, 1, h.crit ? 0xffd070 : h.weak > 0 ? 0xc8f4ff : 0xffffff);
      else foe.shine(0.5, 0xa8e8ff);
      if (!h.dot && !h.immune && k > 0.7)
        void this.pulse('tf/fx_dust', foe.x - 10, foe.y + 6, {
          w0: foe.cfg.w * 0.8,
          w1: foe.cfg.w * 1.8,
          ms: 380,
          a: 0.45 * Math.min(1, k),
          oy: 0.92,
          depth: 4,
        });
    }
    if (hero) {
      if (!h.killed && !hero.ko && !this.fb.parrying) {
        hero.spr.setTint(0xff8070);
        this.time.delayedCall(170, () => hero.spr.clearTint());
        void hero.play('Hurt', { stopAt: 5, fps: 24 }).then(() => {
          if (!hero.ko) hero.idle();
        });
      }
      this.shake(140, h.dmg > 50 ? 0.006 : 0.003);
    } else if (h.crit || h.dmg >= 60) this.shake(110, 0.0035);
  }
  async dodgeHop(h: HeroView) {
    if (this.hopping.has(h.id)) return;
    this.hopping.add(h.id);
    h.airY = h.by;
    h.spr.setAlpha(0.55);
    await this.tw(h.spr, { y: h.by - 26, x: h.bx - 36 }, 120);
    await this.tw(h.spr, { y: h.by, x: h.bx }, 150, 'Sine.easeIn');
    h.spr.setAlpha(1);
    h.airY = null;
  }
  private async applyAux(e: BattleEvent) {
    const disp = this.ctl.display.actors;
    switch (e.t) {
      case 'resource': {
        const d = disp[e.actor];
        if (d) {
          d.energy = e.energy;
          d.drive = e.drive;
          d.od = e.od;
          d.ult = e.ult;
          this.ctl.touch();
        }
        break;
      }
      case 'link': {
        this.ctl.display.link = e.value;
        this.ctl.touch();
        break;
      }
      case 'supply': {
        this.ctl.display.items = { ...this.ctl.display.items, [e.id]: e.left };
        this.ctl.touch();
        break;
      }
      case 'partner': {
        const h = this.heroes.get(e.actor);
        if (h) this.float(h.x, h.y - 172, 'LINK', { color: '#ffe38a', size: 22 });
        break;
      }
      case 'revive': {
        const d = disp[e.actor],
          h = this.heroes.get(e.actor);
        if (d) {
          d.ko = false;
          d.hp = e.hp;
          this.ctl.touch();
        }
        if (h) {
          h.ko = false;
          h.idle();
          this.say(MOMENT.revive);
          void this.pulse('tf/fx_column', h.x, h.y + 12, { w0: 90, w1: 220, ms: 720, tint: 0xffc070, oy: 0.96, depth: 36 });
          this.float(h.x, h.y - 160, 'REVIVED', { color: '#ffd98a', size: 26 });
          await this.wait(420);
        }
        break;
      }
      case 'battle_start': {
        if (ENCOUNTERS[e.encounter].boss) {
          const v = [...this.foes.values()][0];
          v.roar();
          this.say(MOMENT.bossArrive);
          this.say(MOMENT.bossRoar);
          this.banner(ENCOUNTERS[e.encounter].name.toUpperCase(), '#ff8a6a', 'Break its guard');
          this.shake(500, 0.007);
          await this.wait(900);
          v.rest();
        }
        break;
      }
      case 'guard': {
        const d = disp[e.actor];
        if (d) d.guard = e.on;
        this.heroes.get(e.actor)?.setShield(e.on);
        this.ctl.touch();
        break;
      }
      case 'status': {
        const d = disp[e.actor];
        if (d) {
          d.statuses = d.statuses.filter(s => s.id !== e.id);
          if (e.op !== 'expire') d.statuses.push({ id: e.id, turns: e.turns, stacks: e.stacks });
          this.ctl.touch();
        }
        this.syncProps(e.actor);
        const p = this.viewPos(e.actor),
          def = STATUSES[e.id];
        if (e.op === 'apply') {
          this.float(p.x, p.y - 92, `${def.name.toUpperCase()}${def.kind === 'mark' ? ` ×${e.stacks}` : ''}`, {
            color: e.id === 'burn' ? '#ffa24a' : '#cfe8ff',
            size: 16,
            ms: 800,
          });
          if (def.kind === 'mark') this.attachMark(e.actor, e.id);
        }
        break;
      }
      case 'break_dmg': {
        const d = disp[e.actor];
        if (d?.brk) {
          d.brk.cur = e.cur;
          this.ctl.touch();
        }
        break;
      }
      case 'break': {
        this.say(MOMENT.break);
        const v = this.foe(e.actor),
          c = v.center;
        v.exposed = true;
        v.hurt(600, true);
        this.hitstop(160);
        void this.pulse('tf/fx_parry', c.x, c.y, { w0: 100, w1: 380, ms: 420, tint: 0x9fe8ff });
        if (disp[e.actor]?.brk) disp[e.actor].brk!.exposed = true;
        this.ctl.touch();
        this.banner('BREAK!', '#9fe8ff', `${ENEMIES[this.ctl.state.actors.find(a => a.id === e.actor)!.defId].name} is exposed`);
        void this.pulse('b14/shatter', c.x, c.y, { w0: 80, w1: 340, ms: 420 });
        this.shake(220, 0.006);
        await this.tw(v.spr, { angle: -6 }, 120);
        await this.tw(v.spr, { angle: 0 }, 220);
        break;
      }
      case 'expose_end': {
        const d = disp[e.actor];
        if (d?.brk) {
          d.brk.exposed = false;
          d.brk.cur = d.brk.max;
          this.ctl.touch();
        }
        const v = this.foes.get(e.actor);
        if (v) {
          v.exposed = false;
          v.rest();
        }
        break;
      }
      case 'stagger': {
        const v = this.foes.get(e.actor);
        if (v && this.ctl.state.actors.find(a => a.id === e.actor)?.stagger === false) {
          this.float(v.x, v.center.y - 30, 'STAGGERED', { color: '#9fe8ff', size: 20 });
          await this.tw(v.spr, { angle: 5 }, 110);
          await this.tw(v.spr, { angle: 0 }, 160);
        }
        break;
      }
      case 'form': {
        const d = disp[e.actor];
        if (d) {
          d.form = e.form;
          this.ctl.touch();
        }
        const h = this.heroes.get(e.actor);
        if (h && e.op === 'exit') {
          this.say(REVEAL_SOUND[h.hero]?.[h.form]?.end ?? MOMENT.guard);
          h.setForm(0);
          if (!h.ko) this.float(h.x, h.y - 170, e.reason === 'manual' ? 'REVERT' : 'FORM ENDS', { color: '#ffd98a', size: 22 });
          void this.pulse('kk/halo', h.x, h.y, { w0: 90, w1: 260, ms: 380, a: 0.7 });
        } else if (h && h.form !== e.form) h.setForm(e.form);
        break;
      }
      case 'phase': {
        this.say('syn:boss_phase');
        this.say(MOMENT.bossRoar);
        const v = this.foe(e.actor);
        this.ctl.display.actors[e.actor].intent = null;
        this.banner(e.text, '#ff8a6a', 'The second phase begins');
        this.shake(500, 0.009);
        this.camFlash(260, 255, 120, 90);
        v.roar();
        this.blip('ef-circle-slam', v.x, v.y + 6, { w: 140, a: 0.9, depth: 4 }, 500);
        void this.pulse('ef-circle-slam', v.x, v.y + 6, { w0: 150, w1: 700, ms: 700, a: 0.8, depth: 4 });
        v.spr.setTint(0xffb0a0);
        await this.wait(900);
        v.restTint();
        v.rest();
        break;
      }
      case 'ko':
        await this.applyKo(e.actor);
        break;
      case 'end': {
        this.say(e.outcome === 'won' ? MOMENT.win : MOMENT.lose);
        txMusic(e.outcome === 'won' ? 'victory' : 'defeat', 0.4);
        if (e.outcome === 'won') {
          const up = [...this.heroes.values()].filter(h => !h.ko);
          this.banner('VICTORY', '#ffd98a');
          for (const h of up) void this.pulse('kk/halo', h.x, h.y, { w0: 90, w1: 300, ms: 700, a: 0.8 });
          await Promise.race([
            this.wait(2600),
            Promise.all(
              up.map(h =>
                h.play(
                  h.has('Victory') ? 'Victory' : h.has('Uppercut') ? 'Uppercut' : 'Idle',
                  h.has('Victory') ? { fps: 12 } : { stopAt: 11, fps: 20 },
                ),
              ),
            ),
          ]);
        } else this.banner('DEFEAT', '#ff8a7a');
        await this.wait(350);
        break;
      }
      case 'spawn': {
        this.say(MOMENT.spawn);
        this.addFoe(e.actor, true);
        this.ctl.display.actors[e.actor] = { ...this.ctl.viewOf(e.actor), ko: false };
        this.ctl.touch();
        await this.wait(260);
        break;
      }
      case 'mend': {
        const d = disp[e.actor];
        if (d) {
          d.hp = e.hp;
          this.ctl.touch();
        }
        const p = this.viewPos(e.actor);
        this.say(MOMENT.mend);
        this.float(p.x, p.y - 60, `+${e.amount}`, { color: '#8cf2a0', size: 26 });
        this.motes(p, 0x8cf2a0, 12, 'out', 600);
        await this.wait(120);
        break;
      }
      case 'shield': {
        const v = this.foes.get(e.actor);
        if (!v) break;
        this.say(e.on ? MOMENT.shielded : MOMENT.break);
        void this.pulse(e.on ? 'tf/fx_barrier' : 'tf/fx_parry', e.on ? v.x - v.cfg.w * 0.5 : v.x, v.center.y, {
          w0: 80,
          w1: e.on ? 180 : 360,
          ms: 520,
          tint: 0xa8e8ff,
        });
        this.float(v.x, v.center.y - 40, e.on ? 'SHIELDED' : 'SHIELD DOWN', { color: '#a8e8ff', size: 24 });
        await this.wait(240);
        break;
      }
      case 'overdrive': {
        const d = disp[e.actor],
          h = this.heroes.get(e.actor);
        if (d) {
          d.odLeft = e.on ? 2 : 0;
          this.ctl.touch();
        }
        if (!h) break;
        if (e.on) {
          this.raiseMantle(h, false);
          break;
        }
        const m = this.mantles.get(e.actor);
        if (m) {
          this.say(odSound(h.hero).end);
          m.leave();
          void this.pulse('tf/fx_shock', h.chest.x, h.chest.y, { w0: 300, w1: 60, ms: 420, a: 0.8 });
          if (e.reason === 'spent') this.float(h.x, h.y - 170, 'OVERDRIVE ENDS', { color: '#ffd98a', size: 20 });
          await this.familiars.get(e.actor)?.reform();
        }
        break;
      }
      case 'hit':
        if (e.assist) await this.assist(e);
        else if (e.reflected) {
          const from = this.foes.get(e.source),
            to = this.viewPos(e.target);
          if (from) this.streak(from.center, to, { w: 50, tint: 0xa8e8ff, ms: 260 });
          this.float(to.x, to.y - 90, 'REFLECTED', { color: '#a8e8ff', size: 20 });
          this.land(e);
          await this.wait(200);
        } else if (e.counter && this.foes.has(e.source)) {
          const f = this.foe(e.source);
          f.strike();
          this.float(f.x, f.center.y - 40, 'RIPOSTE', { color: '#d8a8ff', size: 22 });
          this.streak(f.center, this.viewPos(e.target), { w: 60, tint: 0xd090ff, ms: 240 });
          this.land(e);
          await this.wait(240);
          f.rest();
        } else if (e.counter) await this.counter(e);
        else if (e.echo) await this.echo(e);
        else if (extra(e)) await this.extraHit(e);
        break;
      default:
        break;
    }
  }
  /** the familiar darts out, strikes once or in a flurry, and goes home */
  private async assist(e: HitEv) {
    const f = this.familiars.get(e.source),
      p = this.viewPos(e.target);
    if (!f || f.mode === 'merged') {
      this.land(e);
      return;
    }
    if (e.idx === 0) await f.dart(p);
    f.impact(p, e.idx);
    this.land(e);
    await this.wait(90);
    if (e.idx >= e.of - 1 || e.killed) void f.back();
  }
  /** delayed blows, spent marks, domain cuts, executions and damage over time */
  private async extraHit(e: HitEv) {
    const p = this.viewPos(e.target),
      key = e.det ?? e.consume ?? (e.pulse ? 'domain' : e.execute ? 'execute' : null),
      d = key ? EXTRA_FX[key] : null;
    if (d) {
      if (d.fall)
        await Promise.all(
          [-46, 0, 46].map((dx, i) =>
            this.wait(i * 70).then(() =>
              this.fly(SPEAR_FALL, { x: p.x + dx - 30, y: p.y - 320 }, { x: p.x + dx * 0.4, y: p.y + 20 }, 190, { w: 120, rotate: false }),
            ),
          ),
        );
      this.say(e.consume ? MOMENT.consume : MOMENT.swing);
      if (e.consume) this.motes(p, 0xffd0f4, 14, 'in', 220);
      void this.pulse(d.fx, p.x, p.y, { w0: d.size * 0.5, w1: d.size, ms: 360 });
      if (e.consume) this.float(p.x, p.y - 104, `${STATUSES[e.consume].name.toUpperCase()} BURST`, { color: '#ffd0f4', size: 16 });
      if (e.execute) this.float(p.x, p.y - 104, 'FINISHED', { color: '#ffd98a', size: 24 });
    }
    this.land(e);
    await this.wait(e.dot ? 120 : 170);
  }
  private async echo(e: HitEv) {
    const h = this.heroes.get(e.source),
      p = this.viewPos(e.target);
    if (!h) {
      this.land(e);
      return;
    }
    const look = ECHO_LOOK[h.hero] ?? { tint: 0xdfe8ff, cut: hitKey(h.hero) },
      g = this.copyOf(h, p.x - 96, p.y + 76, look.tint, 0.75);
    await this.tw(g, { x: p.x - 66, alpha: 0.4 }, 110);
    this.say(MOMENT.swing);
    void this.pulse(look.cut, p.x - 10, p.y, { w0: 70, w1: 150, ms: 220 });
    this.land(e);
    await this.wait(110);
    g.destroy();
  }
  private async counter(e: HitEv) {
    const h = this.heroes.get(e.source),
      f = this.foes.get(e.target);
    if (!h || !f) {
      this.land(e);
      return;
    }
    const basic = ABILITIES[HEROES[h.hero].forms[h.form].abilities[0]],
      ch = CHOREO[basic.id],
      clip = ch.clips[0];
    if (e.idx === 0) {
      this.float(h.x, h.y - 168, 'COUNTER', { color: '#ffe38a', size: 24 });
      this.say(MOMENT.dash);
    }
    if (basic.tags.includes('ranged')) {
      await h.play(clip, { fps: 30, stopAt: h.contact(clip) });
      await this.fly(ch.fx!, { x: h.x + 50, y: h.y - 90 }, f.center, 180, { w: ch.size ?? 100 });
      this.land(e);
      if (ch.hit) void this.pulse(ch.hit, f.center.x, f.center.y, { w0: 60, w1: 150, ms: 200 });
      h.idle();
      return;
    }
    const k = h.contact(clip);
    await this.tw(h.spr, { x: Math.max(h.bx, f.x - 140), y: f.y + 6 }, 110);
    let done = false;
    const fire = () => {
      if (done) return;
      done = true;
      this.land(e);
      if (ch.fx) void this.pulse(ch.fx, f.center.x - 20, f.center.y, { w0: 60, w1: 150, ms: 200 });
    };
    await h.play(clip, { stopAt: Math.min(h.info(clip).frames - 1, k + 2), fps: 28, events: { [k]: fire } });
    fire();
    await this.tw(h.spr, { x: h.bx, y: h.by }, 150);
    h.idle();
  }
  private async applyKo(id: string) {
    const h = this.heroes.get(id),
      f = this.foes.get(id),
      d = this.ctl.display.actors[id];
    d.ko = true;
    d.statuses = [];
    this.ctl.touch();
    this.syncProps(id);
    if (h) {
      h.ko = true;
      this.say(MOMENT.heroDown);
      this.float(h.x, h.y - 150, 'DOWN', { color: '#ff8f80', size: 26 });
      await h.play('Death');
      return;
    }
    if (!f) return;
    f.ko = true;
    const c = f.center,
      boss = f.boss;
    this.say(boss ? MOMENT.bossDown : MOMENT.foeDown);
    f.shine(1);
    this.hitstop(boss ? 220 : 60);
    f.deathFrame(0);
    if (boss) await this.bossFall(f, id);
    else
      for (let i = 0; i < f.cfg.frames.death.length; i++) {
        f.deathFrame(i);
        await this.wait(90);
      }
    void this.pulse('ef-death-burst', c.x, c.y + (boss ? 60 : 20), { w0: 80, w1: f.cfg.w * 2.2, ms: 480 });
    void this.pulse('tf/fx_dust', f.x, f.y + 12, { w0: f.cfg.w, w1: f.cfg.w * 2.6, ms: 520, a: 0.7, oy: 0.92, depth: 36 });
    await Promise.all([this.tw(f.spr, { alpha: 0, y: f.spr.y + 8 }, boss ? 620 : 400), this.tw(f.shadow, { alpha: 0 }, boss ? 620 : 400)]);
    f.spr.setVisible(false);
    this.shake(160, 0.004);
  }
  /** A boss falls on its own authored frames: the camera closes in, it staggers with cracks of its own colour, collapses, and only then dissolves. */
  private async bossFall(f: EnemyView, id: string) {
    const tone = foeTone(ENEMIES[this.defOf(id)].abilities),
      c = f.center,
      d = f.cfg.frames.death,
      calm = this.ctl.settings.reduced;
    await this.focus(f.x - 40, c.y, 1.12, 360);
    for (let i = 0; i < d.length; i++) {
      f.deathFrame(i);
      f.shine(0.8, tone);
      if (i === 0)
        for (let k = 0; k < 4; k++)
          this.time.delayedCall(
            this.T(k * 110),
            () =>
              void this.pulse('tf/fx_perfect', c.x + ((k * 53) % 120) - 60, c.y + ((k * 37) % 100) - 60, {
                w0: 30,
                w1: 110,
                ms: 300,
                tint: tone,
              }),
          );
      void this.pulse('ef-death-burst', c.x + (i - 1) * 50, c.y + 20, { w0: 80, w1: 240, ms: 420 });
      if (!calm) this.motes(c, tone, 10 + i * 6, 'out', 520);
      this.shake(i === d.length - 1 ? 380 : 220, i === d.length - 1 ? 0.011 : 0.007);
      await this.wait(i === 0 ? 560 : 460);
    }
    void this.pulse('tf/fx_shock', f.x, f.y + 4, { w0: 80, w1: f.cfg.w * 4, ms: 620, a: 0.8, tint: tone, depth: 6, flat: 0.28 });
    this.camFlash(260, (tone >> 16) & 255, (tone >> 8) & 255, tone & 255, c);
    void this.focusHome();
  }
  /** a mark arrives from above and settles on its owner's head */
  private attachMark(id: string, status: string) {
    const d = STATUS_FX[status],
      v = this.viewPos(id);
    if (!d?.fx) return;
    this.say(MOMENT.mark);
    const m = this.img(d.fx, v.x - 30, v.y - 190, { w: d.size * 2.6, a: 0 }),
      k = m.scaleX / 2.6;
    void this.tw(m, { x: v.x, y: v.y - 62, scaleX: k, scaleY: k, alpha: 1 }, 260, 'Cubic.easeIn')
      .then(() => this.tw(m, { scaleX: k * 1.7, scaleY: k * 1.7, alpha: 0 }, 200))
      .then(() => m.destroy());
  }

  destroyAll() {
    this.dead = true;
  }
}
