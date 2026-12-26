import { MAX_SPARKS, rgba } from './shared';
import { clamp } from '../../../core/Math';
import type { Dir } from '../../content';
import type { AvatarId } from '../../save/profile';
import { dist, type Pt } from '../../world/nav';
import { artUrl, loadImage } from '../assets';
import type { LayerDef } from '../../layers';
import { FAM_FRAMES, famArt, famHover, famMotion, drawFrame, drawFamiliar } from '../sprites';
import type { ClipSet, Pose } from '../../world/locomotion';
import type { CityRuntime, Visitor } from '../runtime';

const depth = (y: number) => 0.82 + 0.3 * clamp((y - 430) / 456, 0, 1);

const HERO_SCALE = 1.0;

/** where every painted host's neck sits, as a fraction of the image height (the puppet split line) */
const HOST_NECK = 0.185;

/** Everyone you meet: the host, heroes, creatures and your companion. */
export class People {
  constructor(private readonly city: CityRuntime) {}

  async loadCreatures(keep: Set<string>, into: CityRuntime['creatures']) {
    const slots: Pt[] = [
      [520, 700],
      [340, 790],
      [700, 820],
      [1250, 690],
    ]; // all four stand clear of the Bond shrine
    const ids = this.city.o.beastIds.filter(i => /^[a-z_]{2,24}$/.test(i)).slice(0, 4);
    // the articulated presentation is loaded only when there is a visitor to pose, as its own chunk, and never in reduced effects
    const [imgs, rig] = await Promise.all([
      Promise.all(ids.map(i => loadImage(artUrl(`beasts/sp/${i}.webp`)))),
      ids.length && !this.city.o.reduced ? import('../../../beasts/rig/RigCreature').catch(() => null) : null,
    ]);
    if (rig) this.city.rig = rig;
    imgs.forEach((img, i) => {
      if (img) {
        keep.add(img.src);
        into.push({
          img,
          at: slots[i],
          phase: i * 1.7,
          id: ids[i],
          hop: 0,
          cv: rig?.hasRig(ids[i]) ? document.createElement('canvas') : null,
        });
      }
    });
  }
  greetFamiliar() {
    if (this.city.loading || this.city.o.hideFamiliar || dist(this.city.fam.pos, this.city.avatar.pos) > 190) return false;
    this.city.fam.react();
    this.greetGesture();
    this.greetGesture();
    this.city.o.onFamiliar();
    this.city.air.burst(this.city.fam.pos[0], this.city.fam.pos[1] - 40, '#ffe9a8', 10);
    return true;
  }
  /** how strongly a layer's moment is playing right now (0..1, a rise-and-fall envelope) */
  actOf(L: LayerDef): number {
    if (!L.moment) return 0;
    let a = 0;
    for (const f of this.city.fx) if (f.kind === L.moment) a = Math.max(a, Math.sin(Math.min(1, f.t / f.dur) * Math.PI));
    return a;
  }
  /** A host is one painted still, posed as a two-piece puppet split at the neck: it breathes and shifts its weight at rest, bows its head when the
   *  player steps up, leans and looks toward them while they are near, and nods in speech rhythm while a conversation with it is open. */
  drawHost(g: CanvasRenderingContext2D, t: number, dt: number) {
    const h = this.city.space.host!,
      im = this.city.host!,
      k = h.h / im.height,
      w = im.width * k,
      calm = this.city.o.reduced,
      near = !!this.city.near && this.city.near.id === h.id,
      talk = this.city.talking === h.id;
    if (near && !this.city.hostNear) this.city.hostGreet = 0;
    this.city.hostNear = near;
    this.city.hostGreet += dt;
    this.city.hostAttn += ((near || talk ? 1 : 0) - this.city.hostAttn) * (1 - Math.exp(-4 * dt));
    const side = Math.sign(this.city.avatar.pos[0] - h.at[0]) || -1,
      a = this.city.hostAttn,
      breathe = calm ? 0 : Math.sin(t * 1.6 + h.at[0]) * 0.012;
    const bow = calm ? 0 : Math.sin(Math.min(1, this.city.hostGreet / 0.75) * Math.PI),
      speech = talk && !calm ? Math.max(0, Math.sin(this.city.talkT * 1.9)) : 0;
    const lean = calm ? 0 : side * a * 0.022 + Math.sin(t * 0.5 + h.at[0]) * 0.006;
    const headRot = calm
        ? 0
        : (side * a * 2.2 + Math.sin(t * 0.37 + h.at[1]) * 0.7 + speech * Math.sin(this.city.talkT * 7.5) * 1.6) * (Math.PI / 180),
      headDip = calm ? 0 : bow * 3.2 + speech * Math.abs(Math.sin(this.city.talkT * 7.5)) * 1.2;
    g.save();
    g.translate(h.at[0], h.at[1]);
    g.fillStyle = 'rgba(0,0,0,.34)';
    g.beginPath();
    g.ellipse(lean * 60, 3, w * 0.34, 10, 0, 0, Math.PI * 2);
    g.fill();
    if (near) {
      g.shadowColor = rgba(this.city.accent(), 0.8);
      g.shadowBlur = 24;
    }
    g.transform(1, 0, -lean, 1, 0, 0);
    g.scale(1 + breathe * 0.3, 1 + breathe);
    const neck = HOST_NECK * im.height,
      top = h.h * HOST_NECK;
    g.drawImage(im, 0, neck - 2, im.width, im.height - neck + 2, -w / 2, -h.h + top - 2 * k, w, h.h - top + 2 * k);
    g.translate(0, -h.h + top + headDip);
    g.rotate(headRot);
    g.drawImage(im, 0, 0, im.width, neck + 3, -w / 2, -top, w, top + 3 * k);
    g.restore();
  }
  /** a creature still: breathes, sniffs the air in two quick dips every few seconds, hops when greeted, and leans toward a close avatar */
  drawCreature(g: CanvasRenderingContext2D, c: Visitor, t: number) {
    const h = 112,
      k = h / c.img.height,
      w = c.img.width * k,
      calm = this.city.o.reduced,
      toward = this.city.avatar.pos[0] < c.at[0] ? 1 : -1;
    // articulated: tail, wings, head and limbs bend on the shared rig (idle, and a flourish when greeted); the still picture is the fallback
    let src: CanvasImageSource = c.img,
      sw = w,
      sh = h;
    if (c.cv && this.city.rig && !calm) {
      const since = c.greetAt !== undefined ? t - c.greetAt : 99,
        act = since < 1.1 ? 'cast' : 'idle';
      if ((this.city.rigTick & 1) === 0 || act !== 'idle') {
        if (!this.city.rig.posedInto(c.cv, c.id, c.img, act, since, t + c.phase, 260)) c.cv = null;
      }
      if (c.cv?.width) {
        src = c.cv;
        sh = h * (1 + this.city.rig.RIG_PAD.top);
        sw = (c.cv.width / c.cv.height) * sh;
      }
    }
    const hop = calm ? 0 : Math.abs(Math.sin(t * 5.2 + c.phase)) * 16 * c.hop,
      cyc = (t * 0.27 + c.phase * 0.13) % 1,
      sniff = calm || cyc < 0.86 ? 0 : Math.abs(Math.sin(((cyc - 0.86) / 0.14) * Math.PI * 2)) * 0.035;
    const land = calm ? 0 : Math.max(0, 1 - Math.abs(Math.sin(t * 5.2 + c.phase)) * 6) * c.hop * 0.08,
      lean = calm ? 0 : (c.lean ?? 0) * 0.07;
    g.save();
    g.translate(c.at[0], c.at[1]);
    g.fillStyle = 'rgba(0,0,0,.3)';
    g.beginPath();
    g.ellipse(0, 2, w * 0.4 * (1 - hop / 80), 8 * (1 - hop / 80), 0, 0, Math.PI * 2);
    g.fill();
    g.scale(-toward, 1);
    g.translate(0, -hop);
    g.transform(1, 0, lean, 1, 0, 0);
    const sq = calm ? 1 : 1 + Math.sin(t * 3 + c.phase) * 0.015 - sniff - land;
    g.scale(1 / sq, sq);
    g.drawImage(src, -sw / 2, -sh, sw, sh);
    g.restore();
  }
  /** the clips one hero has in one facing, for Locomotion (null while its sheets are missing) */
  clips(hero: AvatarId, face: Dir): ClipSet | null {
    const d = this.city.heroes.get(hero)?.[face];
    return d?.Idle && d.Run ? { Idle: d.Idle, Run: d.Run, Walk: d.Walk, Greet: d.Greet } : null;
  }
  /** the avatar acknowledges what it just interacted with (Victory where the form has one, otherwise a settle from rest) */
  greetGesture() {
    const c = this.clips(this.city.o.avatar, this.city.avatar.face);
    if (c) this.city.loco.greet(c);
  }
  /** a host or hero the player is talking to: it turns to the avatar and talks until the conversation closes */
  beginTalk(id: string) {
    this.city.talking = id;
    this.city.talkT = 0;
  }
  drawHeroAt(g: CanvasRenderingContext2D, hero: AvatarId, p: Pt, face: Dir, pose: Pose) {
    const d = this.city.heroes.get(hero)?.[face];
    const s = HERO_SCALE * depth(p[1]);
    g.save();
    // contact shadow: tighter while a foot is planted under the body, wider in the passing frames of the gait
    const swing = pose.clip === 'Walk' || pose.clip === 'Run' ? Math.abs(Math.sin((pose.frame / 8) * Math.PI * 2)) : 0;
    g.fillStyle = 'rgba(0,0,0,.36)';
    g.beginPath();
    g.ellipse(p[0], p[1] + 1, (34 + swing * 4) * s, (10 - swing * 1.5) * s, 0, 0, Math.PI * 2);
    g.fill();
    const c = d?.[pose.clip] ?? d?.Idle;
    if (c) drawFrame(g, c, Math.min(pose.frame, c.frames - 1), p[0], p[1], s);
    else {
      g.fillStyle = '#ccd';
      g.fillRect(p[0] - 18, p[1] - 90, 36, 90);
    }
    g.restore();
  }
  /** the companion was left far behind and rejoins: a fading wisp where it was, a bloom where it lands (the ring is drawn with it) */
  famWarp(from: Pt) {
    if (this.city.o.hideFamiliar || this.city.o.reduced) return;
    const c = this.city.accent();
    this.city.air.burst(from[0], from[1] - 40, c, 14);
    this.city.air.burst(this.city.fam.pos[0], this.city.fam.pos[1] - 40, c, 22);
    this.city.famVel = [0, 0];
  }
  drawFam(g: CanvasRenderingContext2D, t: number) {
    const f = this.city.famSheet!,
      art = famArt(this.city.o.avatar),
      M = famMotion(art),
      calm = this.city.o.reduced,
      sp = Math.hypot(this.city.famVel[0], this.city.famVel[1]),
      go = Math.min(1, sp / 260);
    const fr =
      this.city.fam.state === 'react'
        ? FAM_FRAMES.react[Math.floor(t * 8) % 3]
        : this.city.fam.state === 'move'
          ? FAM_FRAMES.move[Math.floor(t * M.flap * (0.7 + go * 0.5)) % 4]
          : FAM_FRAMES.idle[Math.floor(t * 6) % 4];
    // a trotting companion bounces with distance covered (two hops per 90 px); fliers bob on their own wingbeat and dip as they speed up
    const trot = M.trot ? Math.abs(Math.sin((this.city.famDist / 90) * Math.PI)) * 7 * go : 0,
      bob = M.trot ? 0 : Math.sin(t * M.rate) * M.bob * (1 - go * 0.5) - go * 6;
    const s = depth(this.city.fam.pos[1]) * (this.city.fam.catchUp > 0 && !calm ? 1 - this.city.fam.catchUp * 0.45 : 1),
      hover = famHover(art) * s + (calm ? 0 : bob + trot),
      bank = calm ? 0 : clamp(this.city.famVel[0] / 300, -1, 1) * M.bank;
    g.save();
    g.fillStyle = 'rgba(0,0,0,.28)';
    const sh = 1 - Math.min(0.45, hover / 260);
    g.beginPath();
    g.ellipse(this.city.fam.pos[0], this.city.fam.pos[1] + 2, 30 * s * sh, 8 * s * sh, 0, 0, Math.PI * 2);
    g.fill();
    if (M.ember && !calm && go > 0.3 && this.city.sparks.length < MAX_SPARKS - 4 && Math.random() < go * 0.5)
      this.city.sparks.push({
        x: this.city.fam.pos[0] - this.city.famVel[0] * 0.05,
        y: this.city.fam.pos[1] - hover - 20,
        vx: -this.city.famVel[0] * 0.15,
        vy: -20,
        life: 0,
        max: 0.6,
        s: 2.2,
        c: '#ffb45a',
      });
    if (this.city.fam.catchUp > 0) {
      g.globalCompositeOperation = 'lighter';
      const r = (0.6 - this.city.fam.catchUp) * 160 + 20;
      g.strokeStyle = rgba(this.city.accent(), this.city.fam.catchUp / 0.6);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(this.city.fam.pos[0], this.city.fam.pos[1] - hover, r, 0, Math.PI * 2);
      g.stroke();
      g.globalCompositeOperation = 'source-over';
    }
    if (bank) {
      g.translate(this.city.fam.pos[0], this.city.fam.pos[1] - hover);
      g.rotate(bank);
      g.translate(-this.city.fam.pos[0], -(this.city.fam.pos[1] - hover));
    }
    drawFamiliar(g, f, art, fr, this.city.fam.pos[0], this.city.fam.pos[1] - hover, s * 0.92, this.city.fam.flip);
    g.restore();
  }
}
