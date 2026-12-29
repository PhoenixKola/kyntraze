import { FONT } from './shared';
import type Phaser from 'phaser';
import { ABILITIES, STATUSES } from '../../content';
import { forecast } from '../../core/engine';
import { guardFactor } from '../../core/turns';
import { STATUS_FX } from '../choreo';
import { MOMENT } from '../sound';
import { SH, SW, RES } from '../views';
import type { BattleScene, Overhead } from '../BattleScene';

const GOLD = 0xffd98a;

const RED = 0xff5a4a;

/** The life bars, marks and aiming signs above the fighters. */
export class Overheads {
  constructor(private readonly scene: BattleScene) {}

  /** the harm on its way to each hero, over their heads */ private readonly incoming = new Map<string, Phaser.GameObjects.Text>();
  private readonly reticles = new Map<string, Phaser.GameObjects.Sprite>();

  /* ------------------------------------------------------------------ overhead UI for foes */
  makeOverhead(id: string, name: string) {
    const text = (size: number, color: string, ox: number) =>
      this.scene.add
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
    this.scene.overhead.set(id, {
      name: text(15, '#f2f7f8', 0.5).setText(name),
      act: text(14, '#ffe9b0', 0),
      dmg: text(26, '#ffffff', 0),
      tag: text(13, '#8fe8ff', 0),
      note: text(12, '#9fe8ff', 0.5),
      icon: this.scene.add.image(0, 0, 'ic-tx_claw').setDepth(43).setVisible(false),
      marks: [],
    });
  }
  /** a status as a small picture with its count, left to right under the bar */
  private drawMarks(o: Overhead, list: { id: string; turns: number; stacks: number }[], x: number, y: number) {
    list.forEach((s, i) => {
      const d = STATUSES[s.id],
        q = (o.marks[i] ??= {
          im: this.scene.add.image(0, 0, 'ic-tx_claw').setDepth(42),
          n: this.scene.add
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
      this.scene.uiG.fillStyle(0x060a10, 0.8).fillCircle(px, y, 12);
      this.scene.uiG.lineStyle(1.5, d.kind === 'buff' ? 0xffc46a : d.kind === 'mark' ? 0xc08aff : 0x6ad8ff, 0.95).strokeCircle(px, y, 12);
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
      run = this.scene.ctl.settings.reduced ? 0 : (tt * 1.6) % 1;
    for (let i = 0; i < n; i++) {
      const t = (i + run) / n,
        u = 1 - t;
      this.scene.uiG
        .fillStyle(color, alpha * (0.35 + 0.65 * t))
        .fillCircle(u * u * from.x + 2 * u * t * mx + t * t * to.x, u * u * from.y + 2 * u * t * my + t * t * to.y, 1.5 + t);
    }
    this.scene.uiG.lineStyle(1.5, color, alpha).strokeCircle(to.x, to.y, 5);
  }
  drawOverhead(dt: number) {
    const g = this.scene.uiG;
    g.clear();
    const { actors: disp } = this.scene.ctl.display,
      hover = this.scene.ctl.hoverTargets,
      picking = this.scene.ctl.mode === 'command',
      calm = this.scene.ctl.settings.reduced,
      tt = this.scene.time.now / 1000,
      due = new Map<string, number>();
    for (const [id, v] of this.scene.foes) {
      const a = disp[id],
        o = this.scene.overhead.get(id)!,
        show = !v.ko && !!a && !a.ko,
        on = show && picking && hover.includes(id),
        aim = on ? this.scene.ctl.aim[id] : undefined;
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
      const through = guardFactor(this.scene.ctl.state, this.scene.ctl.state.actors.find(q => q.id === id)!),
        note = a.brk?.exposed
          ? 'BROKEN'
          : through <= 0
            ? 'SHIELDED'
            : through < 1
              ? this.scene.ctl.state.actors.some(q => q.partOf === id && !q.ko)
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
      // everyone is named; the one you aim at stands out
      const lit = on || v.boss,
        named = lit || picking;
      if (named)
        o.name
          .setPosition(x, y - 12)
          .setScale(lit ? 1 : 0.84)
          .setAlpha(lit ? 1 : 0.85)
          .setVisible(true);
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
      if (picking) {
        o.act
          .setText(ab.name)
          .setScale(on ? 1 : 0.84)
          .setAlpha(on ? 1 : 0.85)
          .setPosition(x + r + 7, iy);
        const end = x + r + 9 + o.act.displayWidth,
          crowded = [...this.scene.foes].some(([q, f]) => q !== id && !f.ko && f.x > x && f.x - 20 < end && Math.abs(f.y - v.y) < 60);
        o.act.setVisible(on || (!crowded && end < SW - 8));
      }
      if (picking)
        for (const t of it.targets) {
          const hv = this.scene.heroes.get(t);
          if (hv && !hv.ko) this.drawThread({ x: x - r - 3, y: iy }, { x: hv.x + 14, y: hv.y - 160 }, c, on ? 0.95 : 0.55, tt);
        }
      if (picking) for (const f of forecast(this.scene.ctl.state, id)) due.set(f.id, (due.get(f.id) ?? 0) + f.total);
    }
    this.drawIncoming(due);
    this.drawReticles(hover, tt);
    // spots are on-screen stage positions: a focused (panned and zoomed) camera moves the fighters, so the pickers must follow it
    const fz = this.scene.screen.focusP.z,
      spot = (x: number, y: number, w: number, h: number) => ({
        x: (x - this.scene.screen.focusP.x) * fz + SW / 2,
        y: (y - this.scene.screen.focusP.y) * fz + SH / 2,
        w: w * fz,
        h: h * fz,
      });
    for (const [id, v] of this.scene.foes)
      this.scene.ctl.spots[id] = spot(v.x, v.y, Math.max(100, Math.min(250, v.cfg.w * 1.2)), Math.max(110, Math.min(280, v.cfg.hpTop)));
    for (const [id, h] of this.scene.heroes) this.scene.ctl.spots[id] = spot(h.x, h.y, 128, 185);
    const act =
      this.scene.actingId ??
      (this.scene.ctl.mode === 'command' || this.scene.ctl.mode === 'timing' ? this.scene.ctl.display.activeId : null);
    const av = act ? (this.scene.heroes.get(act) ?? this.scene.foes.get(act)) : null;
    if (av && !av.ko) {
      const w = this.scene.heroes.has(act!) ? 160 : this.scene.foes.get(act!)!.cfg.w * 1.5 + 70,
        k = w / this.scene.marker.width;
      this.scene.marker
        .setVisible(true)
        .setPosition(av.x, av.y + 6)
        .setAlpha(0.6 + 0.25 * Math.sin(tt * 6))
        .setScale(k, k * 0.27);
    } else this.scene.marker.setVisible(false);
  }
  /** what the announced attacks add up to on each hero if nothing is dodged; gold turns red when it would knock them out */
  private drawIncoming(due: Map<string, number>) {
    for (const [id, t] of this.incoming) if (!due.has(id)) t.setVisible(false);
    for (const [id, total] of due) {
      const h = this.scene.heroes.get(id);
      if (!h || h.ko) continue;
      let t = this.incoming.get(id);
      if (!t) {
        t = this.scene.add
          .text(0, 0, '', { fontFamily: FONT, resolution: RES, fontStyle: '700', fontSize: '19px', stroke: '#0a0f14', strokeThickness: 4 })
          .setOrigin(0.5)
          .setDepth(43);
        this.incoming.set(id, t);
      }
      const ko = total >= this.scene.ctl.display.actors[id].hp,
        x = h.x + 14,
        y = h.y - 184,
        c = ko ? RED : GOLD;
      t.setText(ko ? `-${total}  KO` : `-${total}`)
        .setColor(ko ? '#ff8d7f' : '#ffe9b0')
        .setPosition(x, y)
        .setVisible(true);
      const w = t.width + 20;
      this.scene.uiG.fillStyle(0x070b11, 0.88).fillRoundedRect(x - w / 2, y - 14, w, 28, 6);
      this.scene.uiG.lineStyle(2, c, 1).strokeRoundedRect(x - w / 2, y - 14, w, 28, 6);
    }
  }
  /** the aimed-at foes (or ally) stand in a ring on the floor */
  private drawReticles(hover: string[], tt: number) {
    for (const [id, r] of this.reticles)
      if (!hover.includes(id)) {
        r.destroy();
        this.reticles.delete(id);
      }
    for (const id of hover) {
      const h = this.scene.heroes.get(id),
        f = this.scene.foes.get(id);
      if (!h && (!f || f.ko)) continue;
      let r = this.reticles.get(id);
      if (!r) {
        r = this.scene.fx.img('tf/fx_cue_target', 0, 0, { w: 100, depth: 3, keep: true }).setTint(h ? 0x8fffe0 : 0xffa078);
        this.reticles.set(id, r);
      }
      const b = this.scene.ctl.spots[id];
      if (!b) continue;
      const k = ((b.w * 1.25 + 56) * (1 + 0.04 * Math.sin(tt * 7))) / r.width;
      r.setPosition(b.x, b.y - 2)
        .setScale(k, k * 0.27)
        .setAlpha(1);
    }
  }
  /** a mark arrives from above and settles on its owner's head */
  attachMark(id: string, status: string) {
    const d = STATUS_FX[status],
      v = this.scene.viewPos(id);
    if (!d?.fx) return;
    this.scene.say(MOMENT.mark);
    const m = this.scene.fx.img(d.fx, v.x - 30, v.y - 190, { w: d.size * 2.6, a: 0 }),
      k = m.scaleX / 2.6;
    void this.scene
      .tw(m, { x: v.x, y: v.y - 62, scaleX: k, scaleY: k, alpha: 1 }, 260, 'Cubic.easeIn')
      .then(() => this.scene.tw(m, { scaleX: k * 1.7, scaleY: k * 1.7, alpha: 0 }, 200))
      .then(() => m.destroy());
  }
}
