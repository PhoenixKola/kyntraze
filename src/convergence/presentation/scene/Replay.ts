import { heroCol } from './shared';
import { UI_FONT } from '../../../ui/fonts';
import Phaser from 'phaser';
import type { BEvent } from '../../core/battle/shared';
import { defOf, type Family } from '../../content/units';
import { FORM_ABILITY } from '../../content/forms';
import { Actor, type ViewUnit } from '../Actor';
import { accentLook, coreKey, type Beat } from '../../../presentation/accents';
import type { ConvScene } from '../ConvScene';
import { drained, hatched, riftCast } from '../riftCasts';

const TINT: Record<Family, number> = {
  strike: 0xffe2a0,
  spin: 0xff5a3c,
  dash: 0xb56bff,
  bolt: 0x6fd8ff,
  volley: 0xffe08a,
  burst: 0xffa23c,
  shield: 0xffe08a,
  heal: 0x9dffb4,
  root: 0x7fe6ff,
  knock: 0xffa23c,
  summon: 0xb48cff,
  energize: 0xd8ffb0,
  expose: 0xff6a8a,
  zone: 0xff8a3c,
  brand: 0xff7a2e,
};

const STATUS: Record<string, number> = {
  root: 0x7fe6ff,
  slow: 0x6fa8ff,
  stun: 0xc9a5ff,
  expose: 0xff6a8a,
  mark: 0xb56bff,
  brand: 0xff7a2e,
};

const BOLT = (id: string): number => TINT[defOf(id).ability.family === 'bolt' ? 'bolt' : 'volley'];

/** Turns the events of a battle into motion, light and sound. */
export class Replay {
  constructor(private readonly scene: ConvScene) {}

  text(msg: string, uid: number, color: string, t0: number, dur = 18, size = 1, rise = 1, agg?: string, sum?: number, suffix = '') {
    if (agg) {
      const l = this.scene.labels.find(x => x.uid === uid && x.agg === agg && t0 - x.t0 < 10 && t0 >= x.t0);
      if (l) {
        l.sum = (l.sum ?? 0) + (sum ?? 0);
        l.t.setText(`${l.sum}${suffix}`);
        l.t0 = t0;
        return;
      }
    }
    let tx = this.scene.texts.pop();
    if (!tx) tx = this.scene.add.text(0, 0, '', { fontFamily: UI_FONT, fontStyle: '800' }).setOrigin(0.5).setDepth(60);
    tx.setText(msg + suffix)
      .setColor(color)
      .setFontSize(Math.round(Math.max(18, Math.min(30, (this.scene.proj.cw / this.scene.dpr) * 0.2)) * size * this.scene.dpr))
      .setStroke('#05060c', Math.round(4 * this.scene.dpr))
      .setVisible(true)
      .setAlpha(1);
    this.scene.labels.push({ t: tx, t0, dur, uid, rise, agg, sum });
  }
  apply(e: BEvent) {
    const T = this.scene.base + e.tick,
      a = this.scene.actors.get(e.actor),
      tg = this.scene.actors.get(e.target),
      ev = this.scene.pb!.result.events,
      reduced = this.scene.opts.reducedEffects;
    const faceTo = (x: Actor | undefined, y: Actor | undefined) => {
      if (!x || !y) return;
      const ax = x.logical(T).x,
        bx = y.logical(T).x;
      if (Math.abs(ax - bx) > 0.05) x.face = bx >= ax ? 1 : -1;
    };
    switch (e.kind) {
      case 'spawn':
        if (a) {
          a.max = e.amount;
          a.hp = e.hp;
          a.energy = e.energy;
        }
        break;
      case 'move':
        if (a) {
          a.cell = e.from;
          a.setPose({ kind: 'move', t0: T, dur: e.dur, from: e.from, to: e.to });
          const f = this.faceCells(e.from, e.to);
          if (f) a.face = f;
        }
        break;
      case 'attack':
        if (a) {
          faceTo(a, tg);
          a.setPose({ kind: 'attack', t0: T, dur: e.dur });
          a.swing = { t0: T, dur: e.dur, at: tg ? tg.logical(T) : null, cast: false };
          if (tg && a.range() > 1 && !reduced) {
            this.scene.fx.bolt(T + e.dur * 0.5, e.dur * 0.5, a.u.uid, tg.u.uid, BOLT(a.def.id), 0.9);
          }
        }
        break;
      case 'cast':
        if (a) {
          faceTo(a, tg);
          const ab = FORM_ABILITY[e.ability] ?? a.def.ability;
          a.setPose({ kind: 'cast', t0: T, dur: e.dur });
          a.swing = { t0: T, dur: e.dur, at: tg ? tg.logical(T) : null, cast: true };
          a.energy = 0;
          if (a.def.hero) this.text(ab.name.toUpperCase(), a.u.uid, '#ffe9b0', T, 26, 0.72, 1);
          const at = e.tick + e.dur,
            fam = ab.family,
            hits = ev.filter(x => x.tick === at && x.actor === e.actor && (x.kind === 'hit' || x.kind === 'heal' || x.kind === 'shield')),
            c = TINT[fam],
            t1 = this.scene.base + at;
          const first = hits[0] ? hits[0].target : e.target;
          if (a.def.hero && !reduced) {
            const h = a.def.hero;
            this.accent(h, a.stage, 'gather', e.actor, T, Math.max(6, e.dur), 'chest', 1.8, 0.5, 0.8);
            this.accent(h, a.stage, 'cast', e.actor, t1 - 1, 8, 'chest', 0.6, 1.1);
            if (first !== e.actor && fam !== 'heal' && fam !== 'shield' && fam !== 'energize')
              this.accent(h, a.stage, 'ground', first, t1, 14, 'feet', 0.8, 1.9, 0.85);
          }
          if (!reduced && !riftCast(this.scene.fx, ab.id, { T, t1, dur: e.dur, actor: e.actor, first, hits }))
            switch (fam) {
              case 'strike':
              case 'knock':
              case 'burst':
                for (const h of hits) this.scene.fx.shock(t1, 10, h.target, c, h.target === first ? 1.1 : 0.7);
                break;
              case 'spin':
                this.scene.fx.cyclone(t1 - 2, 14, e.actor, c);
                break;
              case 'bolt':
                this.scene.fx.beam(t1, 9, e.actor, e.target, c);
                break;
              case 'volley':
                hits.forEach((h, i) => this.scene.fx.bolt(t1 - 2 + i, 5, e.actor, h.target, c, 1.1));
                break;
              case 'root':
                this.scene.fx.swirl(t1 - 2, 16, first, c, 0.8);
                break;
              case 'expose':
                this.scene.fx.rift(t1 - 4, 18, first, c);
                break;
              case 'summon':
                this.scene.fx.halo(t1, 16, e.actor, c);
                break;
              case 'energize':
                for (const h of ev.filter(x => x.tick === at && x.actor === e.actor && x.kind === 'energy'))
                  this.scene.fx.ring(t1, 14, h.target, c, 0.7, 3, 'chest');
                break;
              case 'heal':
                for (const h of hits) this.scene.fx.rise(t1, 24, h.target, c);
                break;
              case 'brand':
                this.scene.fx.rift(t1 - 2, 16, first, c);
                break;
              case 'dash':
              case 'shield':
              case 'zone':
                break;
            }
        }
        break;
      case 'hit':
        if (tg) {
          if (e.hp < tg.hp) tg.lose(T, tg.hp);
          tg.hp = e.hp;
          tg.energy = e.energy;
          tg.shield = Math.max(0, tg.shield - e.absorbed);
          {
            const A = a && this.scene.anchor(a.u.uid, 'chest'),
              B = this.scene.anchor(tg.u.uid, 'chest'),
              dir: 1 | -1 = A && B && A.x > B.x ? -1 : 1,
              weight = (e.amount / Math.max(1, tg.max)) * 4;
            tg.struck(
              T,
              e.amount > 0 ? Math.min(1, 0.25 + weight) : 0.1,
              dir,
              e.absorbed > 0 && e.amount === 0 ? 0xffe08a : e.ability ? 0xffe0b0 : 0xffffff,
            );
          }
          if (a?.def.hero && !reduced)
            this.accent(
              a.def.hero,
              a.stage,
              e.ability ? 'heavy' : 'contact',
              tg.u.uid,
              T,
              e.ability ? 12 : 8,
              'chest',
              e.ability ? 0.7 : 0.55,
              e.ability ? 1.5 : 1.0,
            );
          const arc = a?.def.type === 'arcane';
          const share = e.amount / Math.max(1, tg.max);
          if (e.ability && share >= 0.3) {
            this.scene.weigh(90, 0.12, 0.0022);
            if (!reduced) this.wave(tg, T, 1.4, 0xffd27a, 0.7);
          }
          if (e.ability) this.text(String(e.amount), tg.u.uid, share >= 0.3 ? '#ffb347' : '#ffd27a', T, 22, 1.15 + Math.min(0.75, share));
          else if (e.amount > 0) this.text(String(e.amount), tg.u.uid, arc ? '#d9b8ff' : '#fff4e0', T, 18, 0.74, 1, 'b', e.amount);
          if (!reduced) {
            this.scene.fx.burst(T, 8, tg.u.uid, arc ? 0xb48cff : 0xffe2a0, e.ability ? 10 : 6, e.ability ? 1.3 : 0.9);
          }
          if (tg.alive && !tg.acting(T) && e.hp > 0) tg.setPose({ kind: 'hurt', t0: T });
        }
        break;
      case 'miss':
        if (a) this.text('MISS', e.actor, '#9fb0c4', T, 14, 0.62);
        break;
      case 'heal':
        if (tg) {
          tg.hp = e.hp;
          this.text(`+${e.amount}`, tg.u.uid, '#9dffb4', T, 22, 0.8, 1, 'h', e.amount);
        }
        break;
      case 'shield':
        if (tg) {
          if (e.amount >= 0) {
            tg.shield += e.amount;
            this.scene.fx.dome(T, 22, tg.u.uid, 0xffe08a);
          } else tg.shield = Math.max(0, tg.shield + e.amount);
        }
        break;
      case 'stun':
        if (tg) {
          tg.stunUntil = T + e.dur;
          tg.status.stun = T + e.dur;
        }
        break;
      case 'status':
        if (tg) {
          const st = STATUS[e.ability];
          if (e.ability === 'brand' && !reduced) {
            this.scene.fx.shock(T + e.dur, 12, tg.u.uid, TINT.brand, 1.5);
            this.scene.fx.burst(T + e.dur, 10, tg.u.uid, 0xffd2a0, 12, 1.5);
          }
          if (st) {
            tg.status[e.ability] = T + e.dur;
            if (e.ability === 'stun') tg.stunUntil = T + e.dur;
            if (!reduced) this.scene.fx.ring(T, 12, tg.u.uid, st, 0.6, 3, 'chest');
          }
        }
        break;
      case 'energy':
        if (tg) {
          tg.energy = e.energy;
          if (e.amount < 0) {
            this.text(`${e.amount} energy`, tg.u.uid, '#8fdcff', T + 3, 22, 0.66);
            if (!reduced) drained(this.scene.fx, T, tg.u.uid, e.actor);
          }
        }
        break;
      case 'dash':
        if (a) {
          faceTo(a, tg);
          a.cell = e.from;
          a.setPose({ kind: 'move', t0: T, dur: 3, from: e.from, to: e.to });
          if (!reduced) this.scene.fx.burst(T, 8, a.u.uid, TINT.dash, 6, 1.1);
        }
        break;
      case 'knock':
        if (tg) {
          tg.cell = e.from;
          tg.setPose({ kind: 'move', t0: T, dur: 4, from: e.from, to: e.to });
          if (!reduced && e.ability !== 'pull') this.scene.fx.ring(T, 10, tg.u.uid, TINT.knock, 0.6, 3);
        }
        break;
      case 'zone':
        this.scene.fx.zone(T, e.dur, e.cell, e.amount, TINT.zone);
        break;
      case 'summon':
        {
          const own = this.scene.actors.get(e.target),
            d = defOf(e.ability);
          if (own && !this.scene.actors.has(e.actor)) {
            const u: ViewUnit = { uid: e.actor, def: d.id, rank: 1, side: own.u.side, cell: e.cell },
              n = new Actor(this.scene, u, this.scene.art, e.hp, e.amount, d.energy, this.scene.idles);
            n.dim = 1;
            n.face = own.face;
            n.born = T;
            n.epoch = this.scene.base;
            this.scene.actors.set(e.actor, n);
            if (d.id === 'shardling' && !reduced) hatched(this.scene.fx, T, e.actor);
            else this.scene.fx.halo(T, 14, e.actor, TINT.summon);
          }
        }
        break;
      case 'expire':
        if (a) {
          a.alive = false;
          a.hp = 0;
          a.setPose({ kind: 'dead', t0: T });
          if (!reduced) this.scene.fx.burst(T, 10, a.u.uid, TINT.summon, 6, 1);
        }
        break;
      case 'interrupt':
        if (a?.alive) {
          a.setPose({ kind: 'idle' });
          a.swing = null;
        }
        break;
      case 'form':
        if (a) this.scene.growth.onForm(a, e, T);
        break;
      case 'charge':
        if (a) {
          a.res = e.amount;
          const f = this.scene.actors.get(e.target);
          if (f) {
            const was = f.bond;
            f.bond = e.dur;
            a.bond = e.dur;
            f.paired = true;
            if (f.bond >= 100 && was < 100 && !reduced) {
              this.scene.fx.ring(T, 14, f.u.uid, heroCol(a.def.hero!), 0.8, 3, 'chest');
              this.wave(f, T, 1, heroCol(a.def.hero!), 0.6);
            }
          }
        }
        break;
      case 'merge':
        if (a && tg) this.scene.growth.onMerge(a, tg, e, T);
        break;
      case 'reform':
        if (a) this.scene.growth.onReform(a, e, T);
        break;
      case 'death':
        if (a) {
          a.alive = false;
          a.odUntil = -1;
          a.hp = 0;
          a.setPose({ kind: 'dead', t0: T });
          this.scene.fx.burst(T, 14, a.u.uid, 0xffffff, 10, 1.6);
          if (this.decides(e)) {
            this.scene.weigh(720, 0.22, 0.004);
            this.scene.lean(a.u.uid);
            if (!reduced) {
              this.wave(a, T, 3, 0xfff0c0, 1);
              this.scene.fx.shock(T, 18, a.u.uid, 0xffe2a0, 2.2);
              this.scene.fx.ring(T + 2, 16, a.u.uid, 0xffffff, 1.6, 4, 'chest');
            }
          }
        }
        break;
      case 'end':
        break;
    }
  }
  /** the fall that settles the fight: the last one of a battle ended by a wipe */
  private decides(e: BEvent) {
    const r = this.scene.pb!.result;
    return r.reason === 'wipe' && r.events.filter(x => x.kind === 'death').at(-1) === e;
  }
  wave(a: Actor, t0: number, reach: number, col: number, power: number) {
    if (this.scene.waves.length < 16) this.scene.waves.push({ cell: a.cell, t0, col, reach, a: power });
  }
  /** a hero line's own element on a beat, riding a unit (Kai sparks, Ren claws, Sora shards, Vex cuts, Astra blades) */
  accent(
    hero: string,
    stage: number,
    beat: Beat,
    uid: number,
    t0: number,
    dur: number,
    part: 'feet' | 'chest' | 'head',
    w0: number,
    w1: number,
    a = 0.9,
  ) {
    if (this.scene.opts.reducedEffects || this.scene.sprFx.length > 40) return;
    const l = accentLook(hero, beat),
      ck = l && coreKey(hero, stage, l.name);
    if (!l || !ck) return;
    const key = `cv-${ck}`;
    if (!this.scene.textures.exists(key)) return;
    const img = this.scene.add
      .image(0, 0, key)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(l.flat ? 9.6 : 41)
      .setVisible(false);
    this.scene.sprFx.push({
      img,
      t0,
      dur,
      uid,
      part: l.flat ? 'feet' : part,
      w0,
      w1,
      dy0: 0,
      dy1: 0,
      a,
      spin: 0,
      rot0: 0,
      flat: l.flat ? 0.5 : 1,
    });
  }
  private faceCells(a: number, b: number): 1 | -1 | 0 {
    const cA = this.scene.proj.cell(a),
      cB = this.scene.proj.cell(b);
    return Math.abs(cA.x - cB.x) < 0.5 ? 0 : cB.x > cA.x ? 1 : -1;
  }
  settle(a: Actor, T: number) {
    const tr = a.travel;
    if (tr && T >= tr.t0 + tr.dur) {
      a.cell = tr.to;
      a.travel = null;
      if (a.pose.kind === 'move') a.setPose({ kind: 'idle' });
    }
  }
}
