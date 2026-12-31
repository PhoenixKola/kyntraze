import { extra, FONT } from './shared';
import Phaser from 'phaser';
import { ABILITIES, ENCOUNTERS, ENEMIES, HEROES, STATUSES } from '../../content';
import type { BattleEvent } from '../../core/types';
import { txMusic } from '../audio';
import { CHOREO, EXTRA_FX, hitKey, SPEAR_FALL } from '../choreo';
import { foeTone } from '../foeMoves';
import type { DodgeEv, HitEv } from '../moves';
import { MOMENT, REVEAL_SOUND, odSound } from '../sound';
import { type EnemyView, type HeroView, PX, PY, RES, SH, SW } from '../views';
import type { BattleScene } from '../BattleScene';

/** an echo strike wears its own hero's cut (each is in that hero's stage set, so it is loaded whoever else is in the party) */
const ECHO_LOOK: Record<string, { tint: number; cut: string }> = {
  kai: { tint: 0xdfe8ff, cut: 'b32/ks_cut' },
  vex: { tint: 0xa070ff, cut: 'vg/r_slash' },
  astra: { tint: 0xf0d890, cut: 'ax/orbit_blade' },
};

/** Shows what an action did: hits, status, assists, counters and falls. */
export class Outcomes {
  constructor(private readonly scene: BattleScene) {}

  /** a single hit (or whiff) landing on its target */
  land(h: HitEv | DodgeEv) {
    const tp = this.scene.viewPos(h.target);
    if (h.t === 'dodged') {
      const fv = this.scene.foes.get(h.target);
      if (fv && h.idx === 0) {
        this.scene.say(MOMENT.phased);
        this.scene.screen.float(fv.x, fv.center.y - 30, 'PHASED', { color: '#d8c8ff', size: 24 });
        for (let i = 0; i < 3; i++)
          this.scene.time.delayedCall(this.scene.T(i * 60), () => {
            const g = this.scene.add
              .sprite(fv.x, fv.y, fv.spr.texture.key, fv.spr.frame.name)
              .setOrigin(fv.spr.originX, fv.spr.originY)
              .setScale(fv.spr.scaleX, fv.spr.scaleY)
              .setFlipX(true)
              .setTint(0xb090ff)
              .setAlpha(0.5)
              .setDepth(34);
            this.scene.tweens.add({ targets: g, x: g.x + 90, alpha: 0, duration: this.scene.T(380), onComplete: () => g.destroy() });
          });
        return;
      }
      if (fv) return;
    }
    if (h.t === 'dodged') {
      const hv = this.scene.heroes.get(h.target);
      if (hv && h.idx === 0) {
        void this.dodgeHop(hv);
        this.scene.screen.float(tp.x, tp.y - 40, h.evade ? 'EVADED' : 'DODGED', { color: h.evade ? '#e8eeff' : '#9fe8ff', size: 22 });
      }
      this.scene.fb.dodged(h);
      return;
    }
    const d = this.scene.ctl.display.actors[h.target];
    if (d) {
      d.hp = h.hp;
      d.maxHp = h.maxHp;
      this.scene.ctl.touch();
    }
    const foe = this.scene.foes.get(h.target),
      hero = this.scene.heroes.get(h.target);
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
    this.scene.screen.float(tp.x + Phaser.Math.Between(-14, 14), tp.y - 30, h.immune ? 'SHIELDED' : `${h.dmg}${h.crit ? '!' : ''}`, {
      color: h.immune ? '#a8e8ff' : color,
      size: h.immune ? 22 : size,
    });
    if (foe && !h.dot && !h.immune && this.scene.heroes.has(h.source)) this.count(h.dmg);
    if (hero) this.scene.familiars.get(h.target)?.flinch();
    if (h.weak > 0) this.scene.screen.float(tp.x, tp.y - 62, 'WEAK', { color: '#8fe8ff', size: 15, ms: 800 });
    else if (h.weak < 0) this.scene.screen.float(tp.x, tp.y - 62, 'RESIST', { color: '#9aa7b0', size: 15, ms: 800 });
    if (h.held) this.scene.screen.float(tp.x, tp.y - 100, 'UNYIELDING', { color: '#ffd98a', size: 26, ms: 1200 });
    if (h.exposed) this.scene.screen.float(tp.x, tp.y - 78, 'EXPOSED ×1.25', { color: '#ffffff', size: 14, ms: 800 });
    this.scene.fb.hit(h);
    if (foe) {
      // the blow's weight decides the response: a shield refusal only pings, a guard rocks, a crit or a kill throws the body back
      const heavy = Math.min(1, h.dmg / Math.max(1, h.maxHp * 0.08)),
        k = h.immune ? 0 : (h.guard ? 0.3 : 0.55 + 0.45 * heavy) * (h.crit ? 1.45 : 1) * (h.killed ? 1.3 : 1) * (h.dot ? 0.4 : 1);
      if (k > 0) foe.react(k, 1, h.crit ? 0xffd070 : h.weak > 0 ? 0xc8f4ff : 0xffffff);
      else foe.shine(0.5, 0xa8e8ff);
      if (!h.dot && !h.immune && k > 0.7)
        void this.scene.fx.pulse('tf/fx_dust', foe.x - 10, foe.y + 6, {
          w0: foe.cfg.w * 0.8,
          w1: foe.cfg.w * 1.8,
          ms: 380,
          a: 0.45 * Math.min(1, k),
          oy: 0.92,
          depth: 4,
        });
    }
    if (hero) {
      if (!h.killed && !hero.ko && !this.scene.fb.parrying) {
        hero.spr.setTint(0xff8070);
        this.scene.time.delayedCall(170, () => hero.spr.clearTint());
        void hero.play('Hurt', { stopAt: 5, fps: 24 }).then(() => {
          if (!hero.ko) hero.idle();
        });
      }
      this.scene.screen.shake(140, h.dmg > 50 ? 0.006 : 0.003);
    } else if (h.crit || h.dmg >= 60) this.scene.screen.shake(110, 0.0035);
  }
  private run: { n: number; sum: number; text: Phaser.GameObjects.Text } | null = null;
  /** a flurry adds up in plain sight: from the second blow of one action, how many landed and what they came to */
  private count(dmg: number) {
    const sc = this.scene;
    if (!this.run) {
      const text = sc.add
        .text(PX(SW * 0.5), PY(SH * 0.3), '', {
          fontFamily: FONT,
          resolution: RES,
          fontStyle: '700',
          fontSize: '34px',
          color: '#ffe3a0',
          stroke: '#1a1008',
          strokeThickness: 7,
        })
        .setOrigin(0.5)
        .setDepth(61)
        .setScrollFactor(0)
        .setVisible(false);
      this.run = { n: 0, sum: 0, text };
    }
    const r = this.run;
    r.n++;
    r.sum += dmg;
    if (r.n < 2) return;
    sc.tweens.killTweensOf(r.text);
    r.text.setText(`${r.n} HITS   ${r.sum}`).setVisible(true).setAlpha(1).setScale(1.22);
    sc.tweens.add({ targets: r.text, scale: 1, duration: sc.T(150), ease: 'Back.easeOut' });
  }
  /** the action is over: its count lingers a moment, then goes */
  endCount() {
    const r = this.run;
    this.run = null;
    if (!r) return;
    if (r.n < 2) r.text.destroy();
    else
      this.scene.tweens.add({
        targets: r.text,
        alpha: 0,
        delay: this.scene.T(520),
        duration: this.scene.T(260),
        onComplete: () => r.text.destroy(),
      });
  }
  async dodgeHop(h: HeroView) {
    if (this.scene.hopping.has(h.id)) return;
    this.scene.hopping.add(h.id);
    h.airY = h.by;
    h.spr.setAlpha(0.55);
    await this.scene.tw(h.spr, { y: h.by - 26, x: h.bx - 36 }, 120);
    await this.scene.tw(h.spr, { y: h.by, x: h.bx }, 150, 'Sine.easeIn');
    h.spr.setAlpha(1);
    h.airY = null;
  }
  async applyAux(e: BattleEvent) {
    const disp = this.scene.ctl.display.actors;
    switch (e.t) {
      case 'resource': {
        const d = disp[e.actor];
        if (d) {
          d.energy = e.energy;
          d.drive = e.drive;
          d.od = e.od;
          d.ult = e.ult;
          this.scene.ctl.touch();
        }
        break;
      }
      case 'link': {
        this.scene.ctl.display.link = e.value;
        this.scene.ctl.touch();
        break;
      }
      case 'supply': {
        this.scene.ctl.display.items = { ...this.scene.ctl.display.items, [e.id]: e.left };
        this.scene.ctl.touch();
        break;
      }
      case 'partner': {
        const h = this.scene.heroes.get(e.actor);
        if (h) this.scene.screen.float(h.x, h.y - 172, 'LINK', { color: '#ffe38a', size: 22 });
        break;
      }
      case 'revive': {
        const d = disp[e.actor],
          h = this.scene.heroes.get(e.actor);
        if (d) {
          d.ko = false;
          d.hp = e.hp;
          this.scene.ctl.touch();
        }
        if (h) {
          h.ko = false;
          h.idle();
          this.scene.say(MOMENT.revive);
          void this.scene.fx.pulse('tf/fx_column', h.x, h.y + 12, { w0: 90, w1: 220, ms: 720, tint: 0xffc070, oy: 0.96, depth: 36 });
          this.scene.screen.float(h.x, h.y - 160, 'REVIVED', { color: '#ffd98a', size: 26 });
          await this.scene.wait(420);
        }
        break;
      }
      case 'battle_start': {
        if (ENCOUNTERS[e.encounter].boss) {
          const v = [...this.scene.foes.values()][0];
          v.roar();
          this.scene.say(MOMENT.bossArrive);
          this.scene.say(MOMENT.bossRoar);
          this.scene.screen.banner(ENCOUNTERS[e.encounter].name.toUpperCase(), '#ff8a6a', 'Break its guard');
          this.scene.screen.shake(500, 0.007);
          await this.scene.wait(900);
          v.rest();
        }
        break;
      }
      case 'guard': {
        const d = disp[e.actor];
        if (d) d.guard = e.on;
        this.scene.heroes.get(e.actor)?.setShield(e.on);
        this.scene.ctl.touch();
        break;
      }
      case 'status': {
        const d = disp[e.actor];
        if (d) {
          d.statuses = d.statuses.filter(s => s.id !== e.id);
          if (e.op !== 'expire') d.statuses.push({ id: e.id, turns: e.turns, stacks: e.stacks });
          this.scene.ctl.touch();
        }
        this.scene.syncProps(e.actor);
        const p = this.scene.viewPos(e.actor),
          def = STATUSES[e.id];
        if (e.op === 'apply') {
          this.scene.screen.float(p.x, p.y - 92, `${def.name.toUpperCase()}${def.kind === 'mark' ? ` ×${e.stacks}` : ''}`, {
            color: e.id === 'burn' ? '#ffa24a' : '#cfe8ff',
            size: 16,
            ms: 800,
          });
          if (def.kind === 'mark') this.scene.heads.attachMark(e.actor, e.id);
        }
        break;
      }
      case 'break_dmg': {
        const d = disp[e.actor];
        if (d?.brk) {
          d.brk.cur = e.cur;
          this.scene.ctl.touch();
        }
        break;
      }
      case 'break': {
        this.scene.say(MOMENT.break);
        const v = this.scene.foe(e.actor),
          c = v.center;
        v.exposed = true;
        v.hurt(600, true);
        this.scene.screen.hitstop(160);
        void this.scene.fx.pulse('tf/fx_parry', c.x, c.y, { w0: 100, w1: 380, ms: 420, tint: 0x9fe8ff });
        if (disp[e.actor]?.brk) disp[e.actor].brk!.exposed = true;
        this.scene.ctl.touch();
        this.scene.screen.banner(
          'BREAK!',
          '#9fe8ff',
          `${ENEMIES[this.scene.ctl.state.actors.find(a => a.id === e.actor)!.defId].name} is exposed`,
        );
        void this.scene.fx.pulse('b14/shatter', c.x, c.y, { w0: 80, w1: 340, ms: 420 });
        this.scene.screen.shake(220, 0.006);
        await this.scene.tw(v.spr, { angle: -6 }, 120);
        await this.scene.tw(v.spr, { angle: 0 }, 220);
        break;
      }
      case 'expose_end': {
        const d = disp[e.actor];
        if (d?.brk) {
          d.brk.exposed = false;
          d.brk.cur = d.brk.max;
          this.scene.ctl.touch();
        }
        const v = this.scene.foes.get(e.actor);
        if (v) {
          v.exposed = false;
          v.rest();
        }
        break;
      }
      case 'stagger': {
        const v = this.scene.foes.get(e.actor);
        if (v && this.scene.ctl.state.actors.find(a => a.id === e.actor)?.stagger === false) {
          this.scene.screen.float(v.x, v.center.y - 30, 'STAGGERED', { color: '#9fe8ff', size: 20 });
          await this.scene.tw(v.spr, { angle: 5 }, 110);
          await this.scene.tw(v.spr, { angle: 0 }, 160);
        }
        break;
      }
      case 'form': {
        const d = disp[e.actor];
        if (d) {
          d.form = e.form;
          this.scene.ctl.touch();
        }
        const h = this.scene.heroes.get(e.actor);
        if (h && e.op === 'exit') {
          this.scene.say(REVEAL_SOUND[h.hero]?.[h.form]?.end ?? MOMENT.guard);
          h.setForm(0);
          if (!h.ko)
            this.scene.screen.float(h.x, h.y - 170, e.reason === 'manual' ? 'REVERT' : 'FORM ENDS', { color: '#ffd98a', size: 22 });
          void this.scene.fx.pulse('kk/halo', h.x, h.y, { w0: 90, w1: 260, ms: 380, a: 0.7 });
        } else if (h && h.form !== e.form) h.setForm(e.form);
        break;
      }
      case 'phase': {
        this.scene.say('syn:boss_phase');
        this.scene.say(MOMENT.bossRoar);
        const v = this.scene.foe(e.actor);
        this.scene.ctl.display.actors[e.actor].intent = null;
        this.scene.screen.banner(e.text, '#ff8a6a', 'The second phase begins');
        this.scene.screen.shake(500, 0.009);
        this.scene.screen.camFlash(260, 255, 120, 90);
        v.roar();
        this.scene.fx.blip('ef-circle-slam', v.x, v.y + 6, { w: 140, a: 0.9, depth: 4 }, 500);
        void this.scene.fx.pulse('ef-circle-slam', v.x, v.y + 6, { w0: 150, w1: 700, ms: 700, a: 0.8, depth: 4 });
        v.spr.setTint(0xffb0a0);
        await this.scene.wait(900);
        v.restTint();
        v.rest();
        break;
      }
      case 'ko':
        await this.applyKo(e.actor);
        break;
      case 'end': {
        this.scene.say(e.outcome === 'won' ? MOMENT.win : MOMENT.lose);
        txMusic(e.outcome === 'won' ? 'victory' : 'defeat', 0.4);
        if (e.outcome === 'won') {
          const up = [...this.scene.heroes.values()].filter(h => !h.ko);
          this.scene.screen.banner('VICTORY', '#ffd98a');
          for (const h of up) void this.scene.fx.pulse('kk/halo', h.x, h.y, { w0: 90, w1: 300, ms: 700, a: 0.8 });
          await Promise.race([
            this.scene.wait(2600),
            Promise.all(
              up.map(h =>
                h.play(
                  h.has('Victory') ? 'Victory' : h.has('Uppercut') ? 'Uppercut' : 'Idle',
                  h.has('Victory') ? { fps: 12 } : { stopAt: 11, fps: 20 },
                ),
              ),
            ),
          ]);
        } else this.scene.screen.banner('DEFEAT', '#ff8a7a');
        await this.scene.wait(350);
        break;
      }
      case 'spawn': {
        this.scene.say(MOMENT.spawn);
        this.scene.addFoe(e.actor, true);
        this.scene.ctl.display.actors[e.actor] = { ...this.scene.ctl.viewOf(e.actor), ko: false };
        this.scene.ctl.touch();
        await this.scene.wait(260);
        break;
      }
      case 'mend': {
        const d = disp[e.actor];
        if (d) {
          d.hp = e.hp;
          this.scene.ctl.touch();
        }
        const p = this.scene.viewPos(e.actor);
        this.scene.say(MOMENT.mend);
        this.scene.screen.float(p.x, p.y - 60, `+${e.amount}`, { color: '#8cf2a0', size: 26 });
        this.scene.fx.motes(p, 0x8cf2a0, 12, 'out', 600);
        await this.scene.wait(120);
        break;
      }
      case 'shield': {
        const v = this.scene.foes.get(e.actor);
        if (!v) break;
        this.scene.say(e.on ? MOMENT.shielded : MOMENT.break);
        void this.scene.fx.pulse(e.on ? 'tf/fx_barrier' : 'tf/fx_parry', e.on ? v.x - v.cfg.w * 0.5 : v.x, v.center.y, {
          w0: 80,
          w1: e.on ? 180 : 360,
          ms: 520,
          tint: 0xa8e8ff,
        });
        this.scene.screen.float(v.x, v.center.y - 40, e.on ? 'SHIELDED' : 'SHIELD DOWN', { color: '#a8e8ff', size: 24 });
        await this.scene.wait(240);
        break;
      }
      case 'overdrive': {
        const d = disp[e.actor],
          h = this.scene.heroes.get(e.actor);
        if (d) {
          d.odLeft = e.on ? 2 : 0;
          this.scene.ctl.touch();
        }
        if (!h) break;
        if (e.on) {
          this.scene.raiseMantle(h, false);
          break;
        }
        const m = this.scene.mantles.get(e.actor);
        if (m) {
          this.scene.say(odSound(h.hero).end);
          m.leave();
          void this.scene.fx.pulse('tf/fx_shock', h.chest.x, h.chest.y, { w0: 300, w1: 60, ms: 420, a: 0.8 });
          if (e.reason === 'spent') this.scene.screen.float(h.x, h.y - 170, 'OVERDRIVE ENDS', { color: '#ffd98a', size: 20 });
          await this.scene.familiars.get(e.actor)?.reform();
        }
        break;
      }
      case 'hit':
        if (e.assist) await this.assist(e);
        else if (e.reflected) {
          const from = this.scene.foes.get(e.source),
            to = this.scene.viewPos(e.target);
          if (from) this.scene.fx.streak(from.center, to, { w: 50, tint: 0xa8e8ff, ms: 260 });
          this.scene.screen.float(to.x, to.y - 90, 'REFLECTED', { color: '#a8e8ff', size: 20 });
          this.land(e);
          await this.scene.wait(200);
        } else if (e.counter && this.scene.foes.has(e.source)) {
          const f = this.scene.foe(e.source);
          f.strike();
          this.scene.screen.float(f.x, f.center.y - 40, 'RIPOSTE', { color: '#d8a8ff', size: 22 });
          this.scene.fx.streak(f.center, this.scene.viewPos(e.target), { w: 60, tint: 0xd090ff, ms: 240 });
          this.land(e);
          await this.scene.wait(240);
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
    const f = this.scene.familiars.get(e.source),
      p = this.scene.viewPos(e.target);
    if (!f || f.mode === 'merged') {
      this.land(e);
      return;
    }
    if (e.idx === 0) await f.dart(p);
    f.impact(p, e.idx);
    this.land(e);
    await this.scene.wait(90);
    if (e.idx >= e.of - 1 || e.killed) void f.back();
  }
  /** delayed blows, spent marks, domain cuts, executions and damage over time */
  private async extraHit(e: HitEv) {
    const p = this.scene.viewPos(e.target),
      key = e.det ?? e.consume ?? (e.pulse ? 'domain' : e.execute ? 'execute' : null),
      d = key ? EXTRA_FX[key] : null;
    if (d) {
      if (d.fall)
        await Promise.all(
          [-46, 0, 46].map((dx, i) =>
            this.scene.wait(i * 70).then(() =>
              this.scene.fx.fly(SPEAR_FALL, { x: p.x + dx - 30, y: p.y - 320 }, { x: p.x + dx * 0.4, y: p.y + 20 }, 190, {
                w: 120,
                rotate: false,
              }),
            ),
          ),
        );
      this.scene.say(e.consume ? MOMENT.consume : MOMENT.swing);
      if (e.consume) this.scene.fx.motes(p, 0xffd0f4, 14, 'in', 220);
      void this.scene.fx.pulse(d.fx, p.x, p.y, { w0: d.size * 0.5, w1: d.size, ms: 360 });
      if (e.consume)
        this.scene.screen.float(p.x, p.y - 104, `${STATUSES[e.consume].name.toUpperCase()} BURST`, { color: '#ffd0f4', size: 16 });
      if (e.execute) this.scene.screen.float(p.x, p.y - 104, 'FINISHED', { color: '#ffd98a', size: 24 });
    }
    this.land(e);
    await this.scene.wait(e.dot ? 120 : 170);
  }
  private async echo(e: HitEv) {
    const h = this.scene.heroes.get(e.source),
      p = this.scene.viewPos(e.target);
    if (!h) {
      this.land(e);
      return;
    }
    const look = ECHO_LOOK[h.hero] ?? { tint: 0xdfe8ff, cut: hitKey(h.hero) },
      g = this.scene.fx.copyOf(h, p.x - 96, p.y + 76, look.tint, 0.75);
    await this.scene.tw(g, { x: p.x - 66, alpha: 0.4 }, 110);
    this.scene.say(MOMENT.swing);
    void this.scene.fx.pulse(look.cut, p.x - 10, p.y, { w0: 70, w1: 150, ms: 220 });
    this.land(e);
    await this.scene.wait(110);
    g.destroy();
  }
  private async counter(e: HitEv) {
    const h = this.scene.heroes.get(e.source),
      f = this.scene.foes.get(e.target);
    if (!h || !f) {
      this.land(e);
      return;
    }
    const basic = ABILITIES[HEROES[h.hero].forms[h.form].abilities[0]],
      ch = CHOREO[basic.id],
      clip = ch.clips[0];
    if (e.idx === 0) {
      this.scene.screen.float(h.x, h.y - 168, 'COUNTER', { color: '#ffe38a', size: 24 });
      this.scene.say(MOMENT.dash);
    }
    if (basic.tags.includes('ranged')) {
      await h.play(clip, { fps: 30, stopAt: h.contact(clip) });
      await this.scene.fx.fly(ch.fx!, { x: h.x + 50, y: h.y - 90 }, f.center, 180, { w: ch.size ?? 100 });
      this.land(e);
      if (ch.hit) void this.scene.fx.pulse(ch.hit, f.center.x, f.center.y, { w0: 60, w1: 150, ms: 200 });
      h.idle();
      return;
    }
    const k = h.contact(clip);
    await this.scene.tw(h.spr, { x: Math.max(h.bx, f.x - 140), y: f.y + 6 }, 110);
    let done = false;
    const fire = () => {
      if (done) return;
      done = true;
      this.land(e);
      if (ch.fx) void this.scene.fx.pulse(ch.fx, f.center.x - 20, f.center.y, { w0: 60, w1: 150, ms: 200 });
    };
    await h.play(clip, { stopAt: Math.min(h.info(clip).frames - 1, k + 2), fps: 28, events: { [k]: fire } });
    fire();
    await this.scene.tw(h.spr, { x: h.bx, y: h.by }, 150);
    h.idle();
  }
  private async applyKo(id: string) {
    const h = this.scene.heroes.get(id),
      f = this.scene.foes.get(id),
      d = this.scene.ctl.display.actors[id];
    d.ko = true;
    d.statuses = [];
    this.scene.ctl.touch();
    this.scene.syncProps(id);
    if (h) {
      h.ko = true;
      this.scene.say(MOMENT.heroDown);
      this.scene.screen.float(h.x, h.y - 150, 'DOWN', { color: '#ff8f80', size: 26 });
      await h.play('Death');
      return;
    }
    if (!f) return;
    f.ko = true;
    const c = f.center,
      boss = f.boss;
    this.scene.say(boss ? MOMENT.bossDown : MOMENT.foeDown);
    f.shine(1);
    const last = ![...this.scene.foes.values()].some(x => !x.ko);
    this.scene.screen.hitstop(boss ? 220 : last ? 190 : 90);
    if (last && !boss) {
      this.scene.screen.shake(260, 0.007);
      void this.scene.screen.focus(f.x - 40, c.y, 1.1, 220);
    }
    f.deathFrame(0);
    if (boss) await this.bossFall(f, id);
    else
      for (let i = 0; i < f.cfg.frames.death.length; i++) {
        f.deathFrame(i);
        await this.scene.wait(90);
      }
    void this.scene.fx.pulse('ef-death-burst', c.x, c.y + (boss ? 60 : 20), { w0: 80, w1: f.cfg.w * 2.2, ms: 480 });
    void this.scene.fx.pulse('tf/fx_dust', f.x, f.y + 12, { w0: f.cfg.w, w1: f.cfg.w * 2.6, ms: 520, a: 0.7, oy: 0.92, depth: 36 });
    await Promise.all([
      this.scene.tw(f.spr, { alpha: 0, y: f.spr.y + 8 }, boss ? 620 : 400),
      this.scene.tw(f.shadow, { alpha: 0 }, boss ? 620 : 400),
    ]);
    f.spr.setVisible(false);
    this.scene.screen.shake(160, 0.004);
  }
  /** A boss falls on its own authored frames: the camera closes in, it staggers with cracks of its own colour, collapses, and only then dissolves. */
  private async bossFall(f: EnemyView, id: string) {
    const tone = foeTone(ENEMIES[this.scene.defOf(id)].abilities),
      c = f.center,
      d = f.cfg.frames.death,
      calm = this.scene.ctl.settings.reduced;
    await this.scene.screen.focus(f.x - 40, c.y, 1.12, 360);
    for (let i = 0; i < d.length; i++) {
      f.deathFrame(i);
      f.shine(0.8, tone);
      if (i === 0)
        for (let k = 0; k < 4; k++)
          this.scene.time.delayedCall(
            this.scene.T(k * 110),
            () =>
              void this.scene.fx.pulse('tf/fx_perfect', c.x + ((k * 53) % 120) - 60, c.y + ((k * 37) % 100) - 60, {
                w0: 30,
                w1: 110,
                ms: 300,
                tint: tone,
              }),
          );
      void this.scene.fx.pulse('ef-death-burst', c.x + (i - 1) * 50, c.y + 20, { w0: 80, w1: 240, ms: 420 });
      if (!calm) this.scene.fx.motes(c, tone, 10 + i * 6, 'out', 520);
      this.scene.screen.shake(i === d.length - 1 ? 380 : 220, i === d.length - 1 ? 0.011 : 0.007);
      await this.scene.wait(i === 0 ? 560 : 460);
    }
    void this.scene.fx.pulse('tf/fx_shock', f.x, f.y + 4, { w0: 80, w1: f.cfg.w * 4, ms: 620, a: 0.8, tint: tone, depth: 6, flat: 0.28 });
    this.scene.screen.camFlash(260, (tone >> 16) & 255, (tone >> 8) & 255, tone & 255, c);
    void this.scene.screen.focusHome();
  }
}
