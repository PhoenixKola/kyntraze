import { TEAM_COL, heroCol, CORE_COLS, HEAT_COLS } from './colours';
import { formIdOf } from '../../../presentation/forms/forms';
import { UI_FONT } from '../../../ui/fonts';
import { TUNE, formMods } from '../../content/kits';
import { helpAim, passTarget, strikeArc, strikeReach } from '../../core/aim';
import { predictSamples } from '../../core/bot';
import { landing, level } from '../../core/levels';
import { factorsOf } from '../../core/special';
import { CORE_R, FIELD, PLAYER_R } from '../../core/types';
import { imgNow } from '../assets';
import { TAU, clamp, glowLine, light, ribbon, type Brush } from '../paint';
import type { PV, RView } from '../snapshot';
import { formColour, markUrl } from '../wear';
import type { ArenaView, Pt, DrawOpts } from '../view';

/** Everything painted on the floor: markers, zones, aim and warnings. */
export class ArenaGround {
  constructor(private readonly view: ArenaView) {}

  drawMarkers({ c, now, px }: Brush, sky: boolean) {
    for (const m of this.view.markers) {
      if ((m.alt ?? 0) >= 0.5 !== sky) continue;
      c.save();
      c.globalAlpha = m.on === false ? 0.35 : 1;
      light(c, m.x, m.y, m.r * 1.8, m.col, 0.35);
      c.fillStyle = `${m.col}33`;
      c.beginPath();
      c.arc(m.x, m.y, m.r * (1 + Math.sin(now * 4 + m.x) * 0.06), 0, TAU);
      c.fill();
      glowLine(c, Math.max(2.5, px * 2), m.col);
      c.strokeStyle = m.col;
      c.lineWidth = Math.max(2, px * 1.6);
      c.setLineDash([m.r * 0.3, m.r * 0.2]);
      c.lineDashOffset = -now * 20;
      c.beginPath();
      c.arc(m.x, m.y, m.r * 1.25, 0, TAU);
      c.stroke();
      c.setLineDash([]);
      if (m.label) {
        c.fillStyle = '#fff';
        c.font = `800 ${Math.max(11 * px, m.r * 0.9)}px ${UI_FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(m.label, m.x, m.y + 1);
      }
      c.restore();
    }
  }
  drawZones({ c, now, calm }: Brush, rv: RView, sky: boolean) {
    for (const z of rv.zones) {
      if (z.alt >= 0.5 !== sky) continue;
      const col = z.kind === 'anchor' ? '#b38aff' : z.kind === 'orbit' ? '#e0b24a' : '#ff8a4a',
        a = Math.min(1, z.t / 40),
        dir = z.kind === 'anchor' ? -1 : 1;
      light(c, z.x, z.y, z.r * 1.15, col, 0.62 * a);
      c.save();
      c.globalAlpha = a;
      c.beginPath();
      c.arc(z.x, z.y, z.r, 0, TAU);
      glowLine(c, 3, col);
      c.strokeStyle = col;
      c.lineWidth = 2.5;
      c.translate(z.x, z.y);
      c.rotate(calm ? 0 : now * 0.9 * dir);
      for (let i = 0; i < 3; i++) {
        c.rotate(TAU / 3);
        c.beginPath();
        for (let j = 0; j <= 12; j++) {
          const u = j / 12,
            r = z.r * (0.94 - u * 0.72),
            t = u * 2 * dir;
          c.lineTo(Math.cos(t) * r, Math.sin(t) * r);
        }
        c.globalAlpha = a * 0.6;
        c.stroke();
        if (z.kind === 'orbit') {
          c.globalAlpha = a;
          c.fillStyle = '#fff2c0';
          c.beginPath();
          c.arc(z.r * 0.62, 0, 7, 0, TAU);
          c.fill();
        }
      }
      c.restore();
    }
    for (const f of rv.fields) {
      if (f.alt >= 0.5 !== sky) continue;
      const tx = -f.ny * f.half,
        ty = f.nx * f.half,
        col = f.kind === 'guard' ? '#7fd0ff' : '#b38aff',
        a = Math.min(1, f.t / 20),
        tele = f.wind > 0;
      c.save();
      c.globalAlpha = (tele ? 0.5 : 1) * a;
      c.lineCap = 'round';
      if (tele) c.setLineDash([10, 12]);
      if (!tele) light(c, f.x, f.y, f.half * 1.3, col, 0.5 * a);
      c.beginPath();
      c.moveTo(f.x - tx, f.y - ty);
      c.quadraticCurveTo(f.x + f.nx * 26, f.y + f.ny * 26, f.x + tx, f.y + ty);
      glowLine(c, tele ? 3 : 9, col);
      if (!tele) {
        c.strokeStyle = '#ffffff';
        c.lineWidth = 3;
        c.stroke();
      }
      c.restore();
    }
  }
  /** flat things under the athletes: shadows, team rings, the ring of boost, form marks, ribbons and the local aim */
  drawGround(b: Brush, rv: RView, o: DrawOpts, sky: boolean) {
    const { c, px, now, plain, calm } = b,
      cb = this.view.opts.colorblind,
      live = rv.phase === 'live' || rv.phase === 'so_live',
      me = rv.players[this.view.opts.localSeats[0]];
    if (!sky)
      for (const p of rv.players) if (p.active && p.alt > 0.02) this.drawBeneath(b, p.x, p.y, p.alt, TEAM_COL(p.team, cb), PLAYER_R);
    if (me?.active && live && this.view.opts.showHints && level(me, rv.core) && rv.core.alt >= 0.5 === sky) {
      this.view.lift(b, rv.core.alt);
      this.drawCorePath(b, rv, me);
    }
    for (const p of rv.players) {
      if (!p.active || p.alt >= 0.5 !== sky) continue;
      this.view.lift(b, p.alt);
      const a = this.view.actors.anim(p),
        tc = TEAM_COL(p.team, cb),
        hc = heroCol(p.hero),
        local = this.view.opts.localSeats.includes(p.idx),
        sp = Math.hypot(p.vx, p.vy),
        id = p.form > 0 ? formIdOf(p.hero, p.form) : null;
      const last = a.path[a.path.length - 1];
      if (last && Math.hypot(p.x - last.x, p.y - last.y) > 150) a.path = [];
      if (b.dt > 0) {
        a.path.push({ x: p.x, y: p.y });
        while (a.path.length > (p.boosting || p.dashT > 0 ? 16 : 5)) a.path.shift();
      }
      if (p.sonic > 0) this.drawSonic(b, p, a.path, id ? formColour(id) : hc);
      else if (p.slideT > 0) this.drawSlide(b, p, tc);
      if (sp > 430 && !plain) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        ribbon(c, a.path, p.form > 0 ? 62 : 46, id ? formColour(id) : tc, clamp((sp - 430) / 260, 0, 1) * 0.55);
        ribbon(c, a.path, 16, '#ffffff', clamp((sp - 430) / 260, 0, 1) * 0.4);
        c.restore();
        if (p.air === 0 && Math.random() < b.dt * 22) this.view.fx.dust(p.x, p.y + 8, Math.atan2(-p.vy, -p.vx), 1);
      }
      if (id) {
        const im = imgNow(markUrl(id)),
          g = a.wear.open,
          wings = this.view.opts.regalia;
        light(c, p.x, p.y, (wings ? 210 : 118) * g, formColour(id), wings ? 0.5 : 0.62, 0.7);
        if (im) {
          const w = (wings ? 250 : 128) * (0.7 + 0.3 * Math.min(1, g)) * (calm ? 1 : 1 + 0.03 * Math.sin(now * 3));
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = (plain ? 0.35 : 0.6) * Math.min(1, g);
          c.drawImage(im, p.x - w / 2, p.y - w / 4, w, w / 2);
          c.restore();
        }
      } else light(c, p.x, p.y, local ? 150 : 90, tc, local ? 0.55 : 0.2, 0.75);
      c.save();
      c.globalAlpha = 0.42;
      c.fillStyle = '#000';
      c.beginPath();
      c.ellipse(p.x, p.y + 5, PLAYER_R * 1.15, PLAYER_R * 0.6, 0, 0, TAU);
      c.fill();
      c.restore();
      c.save();
      c.translate(p.x, p.y + 3);
      c.scale(1, 0.78);
      c.globalAlpha = p.stagger > 0 ? 0.5 : 1;
      if (p.team === 1) {
        c.setLineDash([15, 9]);
        c.lineDashOffset = 5;
      }
      c.beginPath();
      c.arc(0, 0, PLAYER_R + 2, 0, TAU);
      glowLine(c, Math.max(local ? 4.5 : 3.4, px * 2), tc, local ? 1 : 0.85);
      c.setLineDash([]);
      if (p.magT > 0) {
        // lines run inward to the feet while the magnet pulls; the first moment glows white: that is the perfect block
        const perfect = p.magArm > 0;
        c.save();
        c.setLineDash(calm ? [] : [26, 20]);
        c.lineDashOffset = -now * 60;
        for (let i = 0; i < 3; i++) {
          const k = calm ? (i + 1) / 3 : 1 - ((now * 1.6 + i / 3) % 1);
          c.globalAlpha = 0.75 * (1 - k * 0.7);
          c.beginPath();
          c.arc(0, 0, PLAYER_R + 20 + k * (TUNE.magnetR * 0.62), 0, TAU);
          glowLine(c, perfect ? 6 : 3.5, perfect ? '#ffffff' : hc);
        }
        c.restore();
        if (perfect) {
          c.beginPath();
          c.arc(0, 0, PLAYER_R + 22, 0, TAU);
          glowLine(c, 8, '#ffffff');
        }
      }
      if (local) {
        // the outer ring is the boost that is left
        const R = PLAYER_R + 13,
          u = clamp(p.energy / 100, 0, 1),
          low = p.energy < 20,
          col = low ? '#ff6a4a' : p.boosting ? '#ffffff' : '#6ee8ff';
        c.lineCap = 'round';
        c.globalAlpha = 0.5;
        c.strokeStyle = '#060a18';
        c.lineWidth = 8;
        c.beginPath();
        c.arc(0, 0, R, 0, TAU);
        c.stroke();
        c.globalAlpha = low && !calm ? 0.6 + 0.4 * Math.sin(now * 12) : 1;
        if (u > 0.01) {
          c.strokeStyle = col;
          c.lineWidth = 5;
          c.beginPath();
          c.arc(0, 0, R, TAU / 4 - u * Math.PI, TAU / 4 + u * Math.PI);
          c.stroke();
        }
        if (p.charging && p.charge > 0) this.drawCharge(b, p, R + 12);
        if (p.contactT > 0 && !a.landed) {
          // the swing is ready and waits for the core
          c.globalAlpha = 1;
          c.beginPath();
          c.arc(0, 0, R + 11, -TAU / 4, -TAU / 4 + clamp(p.contactT / TUNE.armTicks, 0, 1) * TAU);
          glowLine(c, 5, '#ffffff');
        }
      } else if (p.charging && p.charge > 0) {
        c.beginPath();
        c.arc(0, 0, PLAYER_R + 13, -TAU / 4, -TAU / 4 + clamp(p.charge / TUNE.chargeMax, 0, 1) * TAU);
        glowLine(c, 4, hc);
      }
      c.restore();
      if (local && live && this.view.opts.showHints) this.drawAim(b, rv, p, o.aimOf?.(p) ?? { x: p.aimX, y: p.aimY }, tc);
      if (p !== me && p.disconnected) {
        c.save();
        c.globalAlpha = 0.8;
        c.fillStyle = '#fff';
        c.font = `700 ${12 * px}px ${UI_FONT}`;
        c.textAlign = 'center';
        c.fillText('AWAY', p.x, p.y + 52);
        c.restore();
      }
    }
  }
  /** The held strike: the ring runs round once, and its bright mark near the top is the moment to let go. Past the mark it dulls. */
  private drawCharge({ c, now, calm }: Brush, p: PV, r: number) {
    const all = 0.86,
      on = (v: number) => -TAU / 4 + clamp(v / all, 0, 1) * TAU,
      h = p.heldT,
      ripe = h >= TUNE.sweetFrom && h <= TUNE.sweetTo,
      stale = h > TUNE.staleFrom;
    c.save();
    c.lineCap = 'butt';
    c.globalAlpha = 0.55;
    c.strokeStyle = '#060a18';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();
    c.globalAlpha = 1;
    c.beginPath();
    c.arc(0, 0, r, on(0), on(Math.min(h, all)));
    glowLine(c, 5.5, stale ? '#9a7a5a' : h > TUNE.sweetTo ? '#ff9a4a' : '#ffd36a');
    c.beginPath();
    c.arc(0, 0, r, on(TUNE.sweetFrom), on(TUNE.sweetTo));
    if (ripe) glowLine(c, 12, '#ffffff');
    else {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 9;
      c.globalAlpha = h < TUNE.sweetFrom ? 0.92 : 0.4;
      c.stroke();
    }
    if (ripe && !calm) {
      c.globalAlpha = 0.6 + 0.4 * Math.sin(now * 40);
      c.beginPath();
      c.arc(0, 0, r + 11, 0, TAU);
      glowLine(c, 2.5, '#ffffff');
    }
    c.restore();
  }
  /** the shock an athlete pushes ahead of them at supersonic speed, and the bright wake behind */
  private drawSonic({ c, now, calm, plain }: Brush, p: PV, path: Pt[], col: string) {
    const a = Math.atan2(p.vy, p.vx);
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (!plain) {
      ribbon(c, path, 92, col, 0.55);
      ribbon(c, path, 34, '#ffffff', 0.75);
    }
    c.translate(p.x, p.y - 20);
    c.rotate(a);
    const n = calm || plain ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const u = calm ? 0 : (now * 3.2 + i / n) % 1,
        r = 50 + u * 26;
      c.globalAlpha = (1 - u) * 0.95;
      c.beginPath();
      c.ellipse(14 - u * 58, 0, r * 0.62, r, 0, -1.15 + u * 0.35, 1.15 - u * 0.35);
      glowLine(c, 5 * (1 - u) + 1.5, i % 2 ? col : '#ffffff');
    }
    c.restore();
  }
  private drawSlide({ c, plain }: Brush, p: PV, col: string) {
    const a = Math.atan2(p.slideDy, p.slideDx);
    c.save();
    c.translate(p.x, p.y + 6);
    c.rotate(a);
    c.beginPath();
    c.ellipse(8, 0, 58, 26, 0, -1.2, 1.2);
    glowLine(c, 4.5, '#ffffff');
    c.globalAlpha = 0.6;
    for (const s of [-1, 1]) {
      const g = c.createLinearGradient(-150, 0, 10, 0);
      g.addColorStop(0, `${col}00`);
      g.addColorStop(1, col);
      c.strokeStyle = g;
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(-150, s * 15);
      c.lineTo(10, s * 20);
      c.stroke();
    }
    c.restore();
    if (!plain) this.view.fx.grind(p, a);
  }
  /** what hangs overhead: its shadow on the pitch and a thin thread up to it */
  private drawBeneath(b: Brush, x: number, y: number, alt: number, col: string, r: number) {
    this.view.lift(b, 0);
    const c = b.c,
      top = this.view.seen(x, y - 10, alt, 0),
      k = clamp(alt * 4, 0, 1);
    c.save();
    c.globalAlpha = 0.5 * k;
    c.fillStyle = '#02040c';
    c.beginPath();
    c.ellipse(x, y + 5, r * (1.15 - alt * 0.35), r * (0.6 - alt * 0.2), 0, 0, TAU);
    c.fill();
    c.globalAlpha = 0.85 * k;
    c.setLineDash([9, 8]);
    c.strokeStyle = col;
    c.lineWidth = Math.max(2.4, b.px * 1.8);
    c.beginPath();
    c.ellipse(x, y + 5, r * 1.15, r * 0.62, 0, 0, TAU);
    c.stroke();
    c.setLineDash([]);
    if (b.up < 0.6) {
      const g = c.createLinearGradient(x, y, top.x, top.y);
      g.addColorStop(0, col);
      g.addColorStop(1, `${col}00`);
      c.globalAlpha = 0.6 * k * (1 - b.up / 0.6);
      c.strokeStyle = g;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(top.x, top.y);
      c.stroke();
    }
    c.restore();
  }
  /** seen from the Sky Arena: whoever is down on the pitch, and above all the core, marked over the haze */
  drawBelow(b: Brush, rv: RView, cores: RView[], a: number) {
    const c = b.c,
      cb = this.view.opts.colorblind;
    this.view.lift(b, 1);
    c.save();
    c.globalAlpha = a * 0.8;
    for (const p of rv.players) {
      if (!p.active || p.alt >= 0.5) continue;
      const q = this.view.seen(p.x, p.y, p.alt, 1);
      c.strokeStyle = TEAM_COL(p.team, cb);
      c.lineWidth = Math.max(3, b.px * 2);
      if (p.team === 1) c.setLineDash([10, 6]);
      c.beginPath();
      c.ellipse(q.x, q.y, 26, 18, 0, 0, TAU);
      c.stroke();
      c.setLineDash([]);
    }
    for (const v of cores) {
      const w = v.core;
      if (w.alt >= 0.5) continue;
      const q = this.view.seen(w.x, w.y, w.alt, 1),
        im = this.view.imgs.cores[this.view.opts.coreSkin % 4],
        r = CORE_R * 0.95;
      light(c, q.x, q.y, 90, '#ffd36a', 0.7 * a);
      if (im) c.drawImage(im, q.x - r, q.y - r, r * 2, r * 2);
      c.beginPath();
      c.arc(q.x, q.y, r + 9 + (b.calm ? 0 : 3 * Math.sin(b.now * 6)), 0, TAU);
      glowLine(c, 3.5, '#ffd36a');
    }
    c.restore();
  }
  /** where a moving core will roll, and the first place on that line you can reach in time */
  private drawCorePath({ c, px, now, calm }: Brush, rv: RView, me: PV) {
    const q = rv.core;
    if (Math.hypot(q.vx, q.vy) < 170 || Math.hypot(q.x - me.x, q.y - me.y) < 90) return;
    const path = predictSamples(q.x, q.y, q.vx, q.vy, 0.05, 1.1, q.lively, factorsOf(rv.rule).drag, q.deck === 1),
      run = me.energy > 10 ? TUNE.boostSpeed : TUNE.baseSpeed,
      meet = path.findIndex((s, i) => i > 1 && Math.hypot(s.x - me.x, s.y - me.y) - PLAYER_R - CORE_R <= run * i * 0.05);
    c.save();
    c.fillStyle = '#fff1b8';
    const shift = calm ? 0 : (now * 5) % 1;
    for (let i = 1; i < path.length - 1; i++) {
      if (meet > 0 && i > meet) break;
      const s = path[i],
        n = path[i + 1];
      c.globalAlpha = 0.62 * (1 - i / path.length);
      c.beginPath();
      c.arc(s.x + (n.x - s.x) * shift, s.y + (n.y - s.y) * shift, Math.max(4.5, 2.4 * px), 0, TAU);
      c.fill();
    }
    if (meet > 0 && path[meet].x > 0 && path[meet].x < FIELD.w) {
      const s = path[meet],
        r = 30 + (calm ? 0 : 3 * Math.sin(now * 9));
      c.translate(s.x, s.y + 3);
      c.scale(1, 0.78);
      c.globalAlpha = 0.95;
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      glowLine(c, Math.max(3, px * 2), '#ffd36a');
      c.globalAlpha = 0.16;
      c.fillStyle = '#ffd36a';
      c.fill();
    }
    c.restore();
  }
  /** where you aim, how far a held strike has grown, and, once the core is in reach, exactly where it would go and who a pass would find */
  private drawAim(b: Brush, rv: RView, p: PV, aim: Pt, tc: string) {
    const { c, px } = b,
      d = Math.hypot(aim.x, aim.y) || 1,
      ax = aim.x / d,
      ay = aim.y / d,
      core = rv.core,
      dx = core.x - p.x,
      dy = core.y - p.y,
      gap = Math.hypot(dx, dy),
      near =
        level(p, core) &&
        gap <= strikeReach(this.view.opts.aimHelp, formMods(p.hero, p.form).reach) &&
        (dx * ax + dy * ay) / (gap || 1) >= strikeArc(this.view.opts.aimHelp, TUNE.arcCos),
      hot = p.charging ? clamp(p.charge / TUNE.chargeMax, 0, 1) : 0;
    const beam = (x: number, y: number, ux: number, uy: number, from: number, len: number, w: number, col: string, a: number) => {
      const g = c.createLinearGradient(x + ux * from, y + uy * from, x + ux * (from + len), y + uy * (from + len));
      g.addColorStop(0, col);
      g.addColorStop(1, `${col}00`);
      c.save();
      c.globalAlpha = a;
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x + ux * from - uy * w, y + uy * from + ux * w);
      c.lineTo(x + ux * (from + len), y + uy * (from + len));
      c.lineTo(x + ux * from + uy * w, y + uy * from - ux * w);
      c.closePath();
      c.fill();
      c.restore();
    };
    const R = PLAYER_R + 24,
      tipx = p.x + ax * R,
      tipy = p.y + 3 + ay * R * 0.86,
      col = hot >= 1 ? '#ffffff' : hot > 0 ? '#ffd36a' : tc;
    beam(p.x, p.y, ax, ay, R, 130 + hot * 170, 5 + hot * 7, col, 0.42 + hot * 0.3);
    c.save();
    c.translate(tipx, tipy);
    c.rotate(Math.atan2(ay, ax));
    c.fillStyle = col;
    c.strokeStyle = 'rgba(4,6,18,0.75)';
    c.lineWidth = Math.max(2, px * 1.4);
    c.beginPath();
    c.moveTo(17, 0);
    c.lineTo(-5, -10);
    c.lineTo(0, 0);
    c.lineTo(-5, 10);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
    const to = passTarget(rv.players, p, ax, ay, core),
      mate = to >= 0 ? rv.players[to] : null;
    if (mate) {
      const at = this.view.seen(mate.x, mate.y + 3, mate.alt, p.alt);
      c.save();
      c.translate(at.x, at.y);
      c.scale(1, 0.78);
      c.globalAlpha = near ? 1 : 0.45;
      c.strokeStyle = '#ffffff';
      c.lineWidth = Math.max(2.6, px * 1.8);
      for (let i = 0; i < 4; i++) {
        const q = (i / 4) * TAU + TAU / 8 + (b.calm ? 0 : b.now * 1.4);
        c.beginPath();
        c.arc(0, 0, PLAYER_R + 15, q - 0.36, q + 0.36);
        c.stroke();
      }
      c.restore();
    }
    if (!near) {
      const reach = strikeReach(this.view.opts.aimHelp, formMods(p.hero, p.form).reach) - CORE_R;
      if (gap < reach + 190 && level(p, core)) {
        c.save();
        c.translate(p.x, p.y + 3);
        c.scale(1, 0.86);
        c.globalAlpha = 0.5 * clamp((reach + 190 - gap) / 120, 0, 1);
        c.strokeStyle = '#ffffff';
        c.lineWidth = Math.max(2, px * 1.3);
        c.setLineDash([9, 11]);
        c.beginPath();
        c.arc(0, 0, reach, 0, TAU);
        c.stroke();
        c.restore();
      }
      return;
    }
    const [ux, uy] = this.view.opts.aimHelp ? helpAim(p.team, ax, ay, core, core.deck === 1) : [ax, ay];
    beam(core.x, core.y - core.z, ux, uy, CORE_R + 6, 330 + hot * 260, 8, '#fff1b8', 0.6);
    c.save();
    c.beginPath();
    c.arc(core.x, core.y - core.z, CORE_R + 11, 0, TAU);
    glowLine(c, 4, '#fff1b8');
    c.translate(core.x, core.y - core.z);
    c.rotate(b.calm ? TAU / 8 : b.now * 2.4);
    c.strokeStyle = '#ffffff';
    c.lineCap = 'round';
    c.lineWidth = Math.max(4, px * 2.4);
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(0, 0, CORE_R + 21, (i * TAU) / 4 - 0.3, (i * TAU) / 4 + 0.3);
      c.stroke();
    }
    c.restore();
  }
  drawCoreGround(b: Brush, rv: RView, sky: boolean) {
    const c = b.c,
      q = rv.core;
    if (!sky && q.alt > 0.02) this.drawFall(b, rv);
    if (q.alt >= 0.5 !== sky) return;
    this.view.lift(b, q.alt);
    const up = q.z / 110,
      heat = HEAT_COLS[q.heat];
    light(c, q.x, q.y, heat ? 260 : 190, heat ? heat[0] : CORE_COLS[this.view.opts.coreSkin % 4], heat ? 0.38 : 0.42);
    c.save();
    c.fillStyle = `rgba(2,4,12,${0.6 - 0.2 * Math.min(1, up)})`;
    c.beginPath();
    c.ellipse(q.x, q.y + 6, CORE_R * (1.35 - 0.45 * Math.min(1, up)), CORE_R * (0.95 - 0.4 * Math.min(1, up)), 0, 0, TAU);
    c.fill();
    if (q.z > 4) {
      // the landing mark: it closes on the shadow as the core comes down
      c.translate(q.x, q.y + 6);
      c.scale(1, 0.72);
      c.beginPath();
      c.arc(0, 0, CORE_R + 6 + q.z * 0.42, 0, TAU);
      glowLine(c, Math.max(2.4, b.px * 1.7), '#ffffff', 0.85);
    }
    c.restore();
    const own = rv.players[q.holder];
    if (own && level(own, q) && this.view.opts.localSeats.includes(own.idx)) {
      // the core is yours: a cord of light from your feet
      c.save();
      c.lineCap = 'round';
      c.globalAlpha = 0.75;
      c.beginPath();
      c.moveTo(own.x, own.y + 3);
      c.lineTo(q.x, q.y + 3);
      glowLine(c, 5, heat ? heat[0] : heroCol(own.hero));
      c.restore();
    }
  }
  /** a core overhead: its shadow, and once it falls the spot it falls to, closing as it comes */
  private drawFall(b: Brush, rv: RView) {
    const c = b.c,
      q = rv.core,
      soon = q.deck === 1 && q.alt >= 1 && q.skyT < 60 && q.holder < 0;
    this.drawBeneath(b, q.x, q.y, q.alt, '#ffd36a', CORE_R * 1.3);
    if (q.deck === 1 && !soon) return;
    const to = q.deck === 1 ? { x: q.x, y: q.y } : landing(q, factorsOf(rv.rule).drag),
      wait = q.deck === 1 ? 1 : q.alt;
    c.save();
    c.translate(to.x, to.y + 4);
    c.scale(1, 0.78);
    light(c, 0, 0, 120, '#ffd36a', 0.5);
    c.globalAlpha = soon && !b.calm ? 0.45 + 0.4 * Math.sin(b.now * 14) : 1;
    c.beginPath();
    c.arc(0, 0, CORE_R + 10, 0, TAU);
    glowLine(c, 4, '#ffd36a');
    c.beginPath();
    c.arc(0, 0, CORE_R + 14 + 70 * wait, 0, TAU);
    glowLine(c, Math.max(3, b.px * 2), '#ffffff', 0.9);
    c.strokeStyle = '#ffd36a';
    c.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4 + TAU / 8;
      c.beginPath();
      c.moveTo(Math.cos(a) * (CORE_R + 16), Math.sin(a) * (CORE_R + 16));
      c.lineTo(Math.cos(a) * (CORE_R + 34), Math.sin(a) * (CORE_R + 34));
      c.stroke();
    }
    c.restore();
  }
}
