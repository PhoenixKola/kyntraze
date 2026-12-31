import { CARD } from '../../content/cards';
import type { Clash, Side, Snap, SnapUnit } from '../../core/types';
import type { LivingCard } from '../LivingCard';
import { lgCue } from '../audio';
import { ALLEGIANCE_TINT as TINT, BOSSES, FAMILY_FX, KITS, SHOWPIECES, SHOWS } from '../kits';
import { SH, SW, coreAt, coreHit, feetAt } from '../layout';
import type { LegendsScene, Point } from '../LegendsScene';

/** Strikes, techniques and defeats. */
export class Attacks {
  constructor(private readonly scene: LegendsScene) {}

  /** One attacker's lane. A creature throws its whole card at the target; a champion leaps out of the card; a caster fires from it. */
  async strike(a: LivingCard, target: LivingCard | null, lane: Clash, before: Snap) {
    const def = CARD[a.card],
      kit = KITS[a.card],
      tint = kit?.tint ?? TINT[def.allegiance],
      foeSide = (1 - a.side) as Side,
      aim = target ? target.chest : coreHit(foeSide),
      far = Math.hypot(aim.x - a.home.x, aim.y - a.home.y) || 1,
      way = { x: (aim.x - a.home.x) / far, y: (aim.y - a.home.y) / far },
      boss = BOSSES[a.card];
    const unit = (id: number) => before.players.flatMap(p => p.units).find(u => u?.iid === id) ?? null;
    const hit = () => {
      this.scene.motion.impact(aim, way, tint, boss ? 1.6 : a.hero ? 1.35 : target ? 1 : 1.2);
      if (kit)
        this.scene.fx.art(kit.fx, target ? target.chest : coreHit(foeSide), kit.size * (target ? target.home.scale : 1), 460, {
          flip: a.side === 1,
        });
      if (a.hero) {
        const at = target ? target.chest : coreHit(foeSide),
          big = def.kind === 'overdrive' || (def.stage ?? 0) >= 2;
        this.scene.fx.accent(a.card, 'contact', at, 150 * (target ? target.home.scale : 1), { flip: a.side === 1 });
        if (big) this.scene.fx.accent(a.card, 'heavy', at, 210 * (target ? target.home.scale : 1));
        if (target) this.scene.fx.accent(a.card, 'ground', target.foot, 170 * target.home.scale);
      }
      if (boss) {
        const at = target ? target.chest : coreHit(foeSide);
        this.scene.fx.art(boss.fx, at, boss.size, 520, { flip: a.side === 1 });
        this.scene.fx.art(boss.ground, { x: at.x, y: at.y + 50 }, boss.size, 520, { flat: 0.4 });
        lgCue('slam');
        this.scene.shake(0.012, 320);
      }
      if (target) {
        const t = unit(target.iid)!,
          back = unit(a.iid)!;
        const land = (who: LivingCard, u: SnapUnit, amount: number, push: Point) => {
          if (amount <= 0) return;
          if (u.keywords.barrier) {
            this.scene.fx.number(who.chest, 'BARRIER', '#ffe08a', 24);
            this.scene.fx.ring(who.chest, 0xffd76a);
            this.scene.cinema.shards(who.chest, 0xffd76a);
            who.barrier = false;
            this.scene.ctl.wound(who.iid, 0, 0, true);
            return;
          }
          const full = amount + (u.marks.brand ? 1 : 0),
            soaked = Math.min(u.guard, full);
          if (soaked) this.scene.fx.number({ x: who.chest.x, y: who.chest.y + 18 }, `GUARD ${soaked}`, '#e4ecff', 22);
          this.scene.ctl.wound(who.iid, full - soaked, soaked);
          if (full - soaked <= 0) {
            lgCue('ward');
            return;
          }
          const dealt = full - soaked,
            weight = dealt / Math.max(1, u.health);
          this.scene.fx.number({ x: who.chest.x, y: who.chest.y - 16 }, `-${dealt}`, '#ff8a6a', weight >= 1 ? 42 : 34);
          this.scene.fx.burst(who.chest, 0xff7a4a, 10 + Math.round(10 * Math.min(1, weight)));
          this.scene.motion.react(who, weight, weight >= 1 ? 0xffd070 : 0xffffff, push);
        };
        land(target, t, lane.toBlocker, way);
        land(a, back, lane.toAttacker, { x: -way.x, y: -way.y });
        lgCue('hit');
        this.scene.shake(0.005, 160);
      }
      if (lane.toCore > 0) {
        const core2 = coreHit(foeSide);
        if (target)
          void this.scene.fx.bolt(a.chest, core2, 0xff7a4a, 260).then(() => {
            this.scene.ctl.woundCore(foeSide, lane.toCore);
            this.scene.fx.number(core2, `-${lane.toCore}`, '#ff6a5a', 46);
            this.scene.fx.burst(core2, 0xff5a3a, 20, 90);
          });
        else {
          this.scene.ctl.woundCore(foeSide, lane.toCore);
          this.scene.fx.number({ x: core2.x + 30, y: core2.y }, `-${lane.toCore}`, '#ff6a5a', 46);
          this.scene.fx.burst(core2, tint, 22, 96);
          this.scene.fx.ring(core2, tint, 150, 150);
        }
        lgCue('core');
        this.scene.shake(0.009, 280);
      }
    };
    a.busy = true;
    a.raise(true);
    if (boss) lgCue('charge', 0.7);
    if (this.scene.reduced) {
      await this.scene.tw(a, { size: 1.1, lift: 0.5 }, 200);
      if (a.ranged) this.scene.fx.beam(a.chest, aim, tint);
      hit();
      await this.scene.wait(420);
    } else if (a.ranged) {
      lgCue('cast');
      await this.scene.motion.gather(a, boss ? 420 : 260);
      if (a.hero) this.scene.fx.accent(a.card, 'gather', a.chest, 170 * a.home.scale);
      else this.scene.fx.ring(a.chest, tint, 90, 90);
      await this.scene.wait(170);
      const muzzle = { x: a.chest.x + way.x * 34, y: a.chest.y + way.y * 34 };
      if (a.hero) this.scene.fx.accent(a.card, 'cast', muzzle, 130 * a.home.scale, { flip: way.x < 0 });
      void this.scene.tw(a, { popX: way.x * -8, popY: way.y * 10, x: a.home.x - way.x * 14, y: a.home.y - way.y * 14 }, 90, 'Quad.easeOut');
      if (a.hero) this.scene.fx.beam(muzzle, aim, tint, def.kind === 'overdrive' ? 1.8 : 1.1);
      else await this.scene.fx.bolt(muzzle, aim, tint, 260);
      hit();
      await this.scene.wait(360);
    } else if (a.hero) {
      await this.scene.tw(
        a,
        { size: 1.12, lift: 0.8, pop: 1.18, popY: 6, x: a.home.x - way.x * 16, y: a.home.y - way.y * 16, angle: -way.x * 5 },
        250,
        'Back.easeOut',
      );
      this.scene.fx.accent(a.card, 'gather', a.chest, 115 * a.home.scale);
      await this.scene.wait(90);
      lgCue('swing');
      const q = this.scene.fx.spirit(a),
        trail = this.scene.fx.echoes(q, a, tint),
        from = { x: a.x, y: a.y };
      a.figure = 0;
      a.hit(0.7, tint);
      await this.scene.tw(
        q,
        { x: aim.x - way.x * 46, y: aim.y - way.y * 46 + 10, size: (def.kind === 'overdrive' ? 1.75 : 1.5) * a.size, angle: way.x * 16 },
        190,
        'Cubic.easeIn',
      );
      trail.remove();
      this.scene.fx.streak(from, { x: q.x, y: q.y }, tint, 120);
      hit();
      await this.scene.tw(q, { x: q.x + way.x * 16, y: q.y + way.y * 16 }, 130, 'Quad.easeOut');
      void this.scene.tw(q, { alpha: 0, size: q.size * 1.12 }, 190).then(() => this.scene.fx.dismiss(q));
      await this.scene.wait(130);
      a.figure = 1;
      a.hit(0.8, tint);
    } else {
      await this.scene.tw(
        a,
        {
          size: 1.18,
          lift: 1,
          x: a.home.x - way.x * 30,
          y: a.home.y - way.y * 30,
          yaw: -way.x * 0.5,
          pitch: way.y * 0.35,
          angle: -way.x * 7,
        },
        boss ? 420 : 230,
        'Back.easeOut',
      );
      if (boss) this.scene.fx.ring(a.chest, boss.tint, 160, 160);
      lgCue('swing');
      const trail = this.scene.fx.echoes(a, a, tint, 30),
        from = { x: a.x, y: a.y };
      await this.scene.tw(
        a,
        { x: aim.x - way.x * 62, y: aim.y - way.y * 62, size: 1.12, yaw: way.x * 0.4, pitch: -way.y * 0.4, angle: way.x * 9 },
        150,
        'Cubic.easeIn',
      );
      trail.remove();
      this.scene.fx.streak(from, { x: a.x, y: a.y }, tint, 110);
      hit();
      await this.scene.wait(80);
      await this.scene.tw(a, { x: a.x - way.x * 26, y: a.y - way.y * 26, yaw: 0, pitch: 0, angle: way.x * -4 }, 130, 'Quad.easeOut');
    }
    this.scene.fieldSnap = this.scene.fieldSnap && { ...this.scene.fieldSnap, attack: null };
    await this.scene.motion.rest(a, 340);
  }
  /** the card burns away from below */
  async fall(a: LivingCard) {
    const tint = TINT[CARD[a.card].allegiance];
    lgCue('death');
    a.raise(true);
    a.dead = a.busy = true;
    a.hit(1, 0xff8a40);
    if (!this.scene.reduced) for (const v of [-5, 4, -3, 2]) await this.scene.tw(a, { angle: v, x: a.home.x + v }, 38);
    const embers = this.scene.time.addEvent({
      delay: 90,
      repeat: 5,
      callback: () =>
        a.active && this.scene.fx.rising({ x: a.x, y: a.y + (60 - 130 * a.gone) * a.home.scale }, a.gone < 0.5 ? 0xff9a4a : tint, 5),
    });
    await this.scene.tw(a, { gone: 1, size: 0.94, angle: 0 }, 720, 'Sine.easeIn');
    embers.remove();
    // a table rebuilt mid-fall (state reload, reconnect) has already torn this actor down
    if (this.scene.actors.get(a.iid) === a) this.scene.actors.delete(a.iid);
    a.destroy();
  }
  /** where a side's spell comes from: its matching champion if standing, otherwise its Core */
  caster(side: Side, allegiance: string): { actor: LivingCard | null; at: Point } {
    const champ =
      [...this.scene.actors.values()].find(a => a.side === side && a.hero && !a.dead && CARD[a.card].allegiance === allegiance) ?? null;
    return { actor: champ, at: champ ? champ.chest : { x: coreAt(side).x + 50, y: coreAt(side).y } };
  }
  async technique(card: string, side: Side, targets: string[], before: Snap, boosted: boolean) {
    const def = CARD[card],
      tint = TINT[def.allegiance],
      from = this.caster(side, def.allegiance),
      show = SHOWS[card];
    const list = targets
      .filter(t => t.startsWith('u:'))
      .map(t => this.scene.actors.get(Number(t.slice(2))))
      .filter((a): a is LivingCard => !!a);
    const piece = SHOWPIECES[card] && (!def.boost?.with || boosted) ? SHOWPIECES[card] : null,
      family = FAMILY_FX[def.allegiance];
    if (show || family)
      await this.scene.need(from.actor?.card ?? (def.allegiance === 'neutral' ? card : `${def.allegiance}_champion`), side, [
        show?.fx ?? family,
      ]);
    if (card === 'ren_meteor' && list.length > 1) {
      const [mine, them] = list,
        u = before.players.flatMap(p => p.units).find(x => x?.iid === mine.iid)!;
      if (show) this.scene.fx.art(show.fx, them.chest, show.size, 700);
      await this.strike(mine, them, { attacker: mine.iid, blocker: them.iid, toBlocker: u.attack, toAttacker: 0, toCore: 0 }, before);
      return;
    }
    if (boosted) this.scene.fx.number({ x: from.at.x, y: from.at.y - 70 }, def.boost?.with ? 'LINKED' : 'AWAKENED', '#ffe08a', 24);
    const partner =
      boosted && def.boost?.with
        ? ([...this.scene.actors.values()].find(a => a.side === side && a.hero && !a.dead && CARD[a.card].allegiance === def.boost!.with) ??
          null)
        : null;
    if (piece) {
      await this.scene.cinema.cutin(partner && from.actor ? [from.actor.card, partner.card] : [card], def.name, tint);
      if (partner) {
        this.scene.fx.ring(partner.chest, TINT[CARD[partner.card].allegiance], 150, 150);
        void this.scene.motion.gather(partner);
        this.scene.fx.beam(partner.chest, from.at, TINT[CARD[partner.card].allegiance], 0.8);
      }
    }
    if (from.actor) {
      lgCue('cast');
      this.scene.fx.accent(from.actor.card, 'gather', from.at, 170 * from.actor.home.scale);
      await this.scene.motion.gather(from.actor);
      await this.scene.wait(120);
      this.scene.fx.accent(from.actor.card, 'cast', from.at, 130 * from.actor.home.scale, { flip: side === 1 });
    } else {
      lgCue('cast');
      this.scene.fx.ring(from.at, tint, 90, 90);
      await this.scene.wait(220);
    }
    const harmful = def.effects?.some(e => e.op === 'damage' || e.op === 'defeat' || e.op === 'return' || e.op === 'consume');
    // area Techniques reach every unit on the side they strike
    const everyone = !list.length
      ? [...this.scene.actors.values()].filter(a =>
          def.effects?.some(e => 'who' in e && ((e.who === 'enemies' && a.side !== side) || (e.who === 'allies' && a.side === side))),
        )
      : list;
    const row = { x: SW / 2, y: feetAt((side === 0 ? 1 : 0) as Side, 2).y };
    if (piece)
      await this.scene.cinema.perform(
        card,
        from.at,
        everyone.filter(a => a.side !== side || !harmful),
        side,
        tint,
      );
    if (show?.mode === 'sweep') {
      const to = everyone[0]?.chest ?? row;
      const im = this.scene.fx.art(show.fx, from.at, show.size, 900, { flip: side === 1, from: 0.4 });
      if (im) await this.scene.tw(im, { x: to.x, y: to.y }, 520, 'Cubic.easeIn');
    }
    if (show?.mode === 'ground') {
      this.scene.fx.art(show.fx, card === 'vex_domain' ? from.at : row, show.size * 2.4, 900, { flat: 0.42, from: 0.3 });
      this.scene.shake(0.008, 300);
    }
    if (!everyone.length) {
      const at = { x: SW / 2, y: SH / 2 - 20 };
      await this.scene.fx.bolt(from.at, at, tint, 260);
      this.scene.fx.ring(at, tint, 220, 90);
      this.scene.fx.burst(at, tint, 18, 120);
    } else
      await Promise.all(
        everyone.map(async (a, i) => {
          if (show?.mode === 'fall') {
            const im = this.scene.fx.art(show.fx, { x: a.chest.x, y: a.chest.y - 190 }, show.size, 800, { from: 0.8 });
            if (im) await this.scene.tw(im, { y: a.chest.y }, 360, 'Quad.easeIn');
          } else if (show?.mode === 'beam') {
            this.scene.fx.beam(from.at, a.chest, tint, 3);
            this.scene.fx.art(show.fx, a.chest, show.size, 560);
            this.scene.shake(0.012, 420);
            await this.scene.wait(220);
          } else if (card === 'kai_lance' || card === 'sora_lance') this.scene.fx.beam(from.at, a.chest, tint, 1.2);
          else if (show?.mode !== 'sweep') {
            if (i) await this.scene.wait(i * 60);
            await this.scene.fx.bolt(from.at, a.chest, tint, 300);
          }
          if (show && (show.mode === 'target' || show.mode === 'sweep')) this.scene.fx.art(show.fx, a.chest, show.size * a.home.scale, 620);
          else if (!show && family && harmful && a.side !== side) this.scene.fx.art(family, a.chest, 120 * a.home.scale, 420);
          if (harmful && a.side !== side) {
            this.scene.fx.burst(a.chest, tint, 18, 70);
            this.scene.shake(0.004, 140);
            if (from.actor)
              this.scene.fx.accent(from.actor.card, piece ? 'heavy' : 'contact', a.chest, (piece ? 190 : 150) * a.home.scale, {
                flip: side === 1,
              });
          } else {
            this.scene.fx.ring(a.chest, tint);
            this.scene.fx.rising(a.foot, tint, 10);
          }
        }),
      );
    // Silver Echo says what it does: a silver afterimage steps out in front of the ally and holds there
    if (card === 'kai_echo' && list[0] && !this.scene.skipping) {
      const a = list[0],
        echo = this.scene.fx.spirit(a, { flat: [0.87, 0.91, 1, 0.8], alpha: 0.85, pop: 1.05 });
      echo.depth(72);
      this.scene.fx.number({ x: a.chest.x, y: a.chest.y - 50 }, 'SILVER ECHO: GUARD 3', '#e8f0ff', 24);
      await this.scene.tw(echo, { y: a.y + (a.side === 0 ? -34 : 34), size: 1.12 }, 320, 'Back.easeOut');
      await this.scene.wait(420);
      await this.scene.tw(echo, { alpha: 0 }, 260);
      this.scene.fx.dismiss(echo);
    }
    if (partner) void this.scene.motion.rest(partner);
    if (from.actor) await this.scene.motion.rest(from.actor, 260);
    await this.scene.wait(60);
  }
}
