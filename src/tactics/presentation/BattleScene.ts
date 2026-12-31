/** The Fracture Tactics battle scene. It never decides anything: it plays the ordered events the engine produced, group by group, with the real hero sheets (stage.ts, moves.ts, finishers.ts), the foes' own state frames (foeMoves.ts) and effect sprites. Damage numbers, HP, Energy and statuses reach the display model only as each hit lands. */
import { BattleFx } from './battle/BattleFx';
import { BattleScreen } from './battle/BattleScreen';
import { Overheads } from './battle/Overheads';
import { Outcomes } from './battle/Outcomes';
import { Actions } from './battle/Actions';
import Phaser from 'phaser';
import { registerContourFilter } from '../../game/render/contourFilter';
import { ASSET_BASE } from '../../app/assetBase';
import { growthSheet, viewerLooks } from '../../bonds/cosmetic';
import { companionBody, companionFxPath, fusionArtPath } from '../../characters/resolve';
import type { BondStage } from '../../bonds/model';
import { ITEM_ABILITIES, ABILITIES, ENCOUNTERS, ENEMIES, FAMILIARS, HEROES, STATUSES } from '../content';
import { PACE_SCALE, paceOf, type BattleController } from './BattleController';
import { txCue, txDuck, txMusic, txPreload, txStop } from './audio';
import { STATUS_FX, fxFiles, fxKeysFor, isSequence } from './choreo';
import { Feedback } from './feedback';
import { accentKeys } from '../../presentation/accents';
import { FOE_ART } from './foeArt';
import { FamiliarView, famFuseKey, famFxKey, famKey, famUrl, type FamSheet } from './familiarView';
import { Mantle } from './overdrive';
import { FormRegalia, pieceKey, pieceUrl, piecesOf } from '../../game/render/formRegalia';
import { PIECES } from '../../presentation/forms/pieces';
import { FORMS, formArtUrl, formIdOf, formsOf, hex, type FormId } from '../../presentation/forms/forms';
import { formReveal, warmForms } from '../../ui/revealStore';
import { FOE_SOUND, MOMENT, REVEAL_SOUND, odSound, voiceFor } from './sound';
import { ARENA_LOOK, foeLayout } from './layout';
import {
  CLIPS_USED,
  EnemyView,
  HERO_ART,
  HeroView,
  SH,
  SW,
  VH,
  VW,
  viewLeft,
  viewRight,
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
export interface Overhead {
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

export class BattleScene extends Phaser.Scene {
  readonly fx = new BattleFx(this);
  readonly screen = new BattleScreen(this);
  readonly heads = new Overheads(this);
  readonly outcomes = new Outcomes(this);
  readonly actions = new Actions(this);
  /** P02: this device's chosen companion looks for the party, read once per battle */ private looks: Record<string, BondStage> = {};
  readonly heroes = new Map<string, HeroView>();
  readonly foes = new Map<string, EnemyView>();
  readonly familiars = new Map<string, FamiliarView>();
  readonly mantles = new Map<string, Mantle>();
  private clips = new Map<string, ClipSet[]>();
  private busy = false;
  dead = false;
  sp = 1;
  uiG!: Phaser.GameObjects.Graphics;
  fb!: Feedback;
  readonly seen = new Set<string>();
  overhead = new Map<string, Overhead>();
  /** what each transformed hero wears, and the mark burnt into the floor under them */ private readonly worn = new Map<
    string,
    { gear: FormRegalia; mark: Phaser.GameObjects.Image; px: number; show: number }
  >();
  /** scene time: frozen by pause, slowed by a hit-stop, hurried by a skip */ stageT = 0;
  readonly hopping = new Set<string>();
  private foeProps = new Map<string, Map<string, Phaser.GameObjects.Sprite>>();
  private light!: Phaser.GameObjects.Image;
  private backdrop?: Phaser.GameObjects.Image;
  cam!: Phaser.Cameras.Scene2D.Camera;
  actingId: string | null = null;
  marker!: Phaser.GameObjects.Sprite;
  private ready = false;
  private clock = 0;
  constructor(readonly ctl: BattleController) {
    super({ key: 'TacticsBattle' });
  }

  /* ------------------------------------------------------------------ loading */
  private party() {
    return this.ctl.state.actors.filter(a => a.side === 'hero');
  }
  private foeActors() {
    return this.ctl.state.actors.filter(a => a.side === 'enemy');
  }
  /** every foe this battle can field: those present, and anything they may summon, raise or leave behind */
  private foeRoster(): string[] {
    const out = new Set<string>(),
      add = (id: string) => {
        if (out.has(id)) return;
        out.add(id);
        const d = ENEMIES[id];
        for (const q of [...(d.parts ?? []), ...(d.phases ?? []).flatMap(x => x.parts ?? [])]) add(q.enemy);
        if (d.hatch) add(d.hatch.enemy);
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
    this.backdrop = this.add.image(0, 0, 'tx-bg').setScrollFactor(0.9).setDepth(0).setTint(arena.shade);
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
      .image(0, 0, 'tx-light')
      .setOrigin(0, 0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.5)
      .setDepth(30)
      .setScrollFactor(1.08)
      .setTint(arena.light);
    this.fit();
    this.uiG = this.add.graphics().setDepth(40);
    this.fb = new Feedback(this, this.ctl);
    this.ctl.staged = true;
    this.ctl.onAnswer = (a, targets) => this.fb.pressed(a, targets);
    this.marker = this.fx.img('tf/fx_cue_target', 0, 0, { w: 160, depth: 3, keep: true }).setVisible(false);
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
  /** Lays the painted parts over the whole view; called again when the window changes shape. */
  fit() {
    if (!this.backdrop || this.dead) return;
    const { x, y } = this.screen.focusP,
      cover = 1.1 * Math.max(VW / SW, VH / SH),
      ground = SH * 0.76;
    this.cam.setSize(VW * RES, VH * RES);
    this.cam.centerOn(x, y);
    // grown around the line the fighters stand on, so the painted ground stays under their feet
    this.backdrop
      .setPosition(PX(SW / 2, 0.9), PY(ground - ((ground - (SH / 2 + 4)) * cover) / 1.1, 0.9))
      .setDisplaySize(SW * cover, SH * cover);
    this.light.setPosition(PX(viewLeft(), 1.08), PY((SH - VH) / 2, 1.08)).setDisplaySize(VW * 0.64 * 1.04, VH * 0.74 * 1.04);
  }
  private ambientMotes() {
    if (this.ctl.settings.reduced) return;
    for (let i = 0; i < 22; i++) {
      const m = this.add
        .image(Phaser.Math.Between(viewLeft(), viewRight()), Phaser.Math.Between(120, SH - 40), 'ab/flash')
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
    if (!this.overhead.has(id)) this.heads.makeOverhead(id, a.name);
    if (arrive) {
      v.spr.y -= 60;
      v.shadow.setAlpha(0);
      v.spr.setAlpha(0);
      void this.tw(v.spr, { y: at.y, alpha: v.ghostly }, 420, 'Back.easeOut');
      void this.tw(v.shadow, { alpha: 1 }, 420);
      void this.fx.pulse('tf/fx_column', at.x, at.y + 14, { w0: 90, w1: 180, ms: 560, a: 0.9, tint: 0xd0b0ff, oy: 0.96, depth: 36 });
      void this.fx.pulse('tf/fx_shock', at.x, at.y + 4, { w0: 60, w1: 300, ms: 520, a: 0.9, depth: 6, flat: 0.3 });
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
  say(cue: string, gain = 1, rate = 1) {
    if (!this.ctl.skipping) txCue(cue, gain, rate);
  }
  get reducedEffects() {
    return this.ctl.settings.reduced;
  }

  /* ------------------------------------------------------------------ lingering statuses */
  /** Adds and removes the props that stand for an actor's statuses (from the display model). */
  syncProps(id: string) {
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
            Array.from({ length: k === 'legion' ? 3 : 1 }, () => this.fx.copyOf(h, h.x, h.y, k === 'legion' ? 0xa070ff : 0xdfe8ff, 0)),
          );
        else h.props.set(k, [this.fx.img(d.fx, h.x, h.y, { w: d.size, a: 0, depth: d.at === 'ground' ? 4 : 11, keep: true })]);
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
        if (d.size)
          m.set(k, this.fx.img(d.fx, 0, 0, { w: d.size, a: 0, depth: k === 'buried' ? 11 : d.at === 'ground' ? 4 : 37, keep: true }));
      }
    const v = this.foes.get(id);
    if (v && !want.includes('buried')) v.sink(false, 160);
    else v?.sink(true, 420);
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
          o.setPosition(v.x, d.at === 'ground' ? v.y + 4 : v.y - v.cfg.hpTop * (d.at === 'dome' ? 0.5 : 0.42)).setAlpha(
            k === 'buried' ? 1 : d.at === 'dome' ? 0.34 + 0.08 * Math.sin(t * 2.4) : d.at === 'body' ? 0.5 + 0.12 * Math.sin(t * 4) : 0.7,
          );
      }
    }
  }
  /* ------------------------------------------------------------------ frame loop */
  update(_t: number, dt: number) {
    if (!this.ready || this.dead) return;
    this.sp = PACE_SCALE[paceOf(this.ctl.settings)];
    this.ctl.tick(dt);
    this.screen.pace(dt);
    this.stageT += dt * this.screen.rate;
    const still = this.screen.rate < 0.5;
    if (!still) this.clock += dt;
    this.light.setAlpha(0.42 + 0.1 * Math.sin(this.clock / 1400));
    this.light.x = PX(viewLeft(), 1.08) + Math.sin(this.clock / 5200) * 10;
    for (const h of this.heroes.values()) {
      h.shadow.setPosition(h.spr.x, (h.airY ?? h.spr.y) + 4);
      h.spr.setDepth(h.spotlight ? 26 : 10 + (h.airY ?? h.spr.y) / 1000);
      h.surging = !!this.ctl.display.actors[h.id]?.statuses.some(x => x.id === 'surge');
      h.updateEdge(still ? 0 : dt, this.ctl.settings.reduced);
      h.shield?.setPosition(h.spr.x + 46, h.spr.y - 80);
    }
    for (const f of this.foes.values()) {
      f.update(dt, still || this.ctl.settings.reduced);
      f.spr.setDepth((this.screen.spot.has(f.id) ? 25 : 10) + f.spr.y / 1000);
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
    this.heads.drawOverhead(dt);
    this.fb.update();
    this.drawProps();
    const p = this.ctl.prompt;
    if (!this.busy && p && !p.live && !p.met && (this.ctl.mode === 'timing' || this.ctl.mode === 'reaction')) {
      this.busy = true;
      (this.ctl.mode === 'timing' ? this.actions.timedAction() : this.actions.timedStrike())
        .catch(e => console.error('[tactics] playback', e))
        .finally(() => this.batchDone());
    } else if (!this.busy && this.ctl.mode === 'presenting') {
      const evs = this.ctl.pull();
      if (evs.length) {
        this.busy = true;
        this.actions
          .play(evs)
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

  destroyAll() {
    this.dead = true;
  }
}
