import { TEAM_COL, heroCol, CORE_COLS, HEAT_COLS } from './colours';
import { formIdOf } from '../../../presentation/forms/forms';
import { UI_FONT } from '../../../ui/fonts';
import { HEROES, TUNE } from '../../content/kits';
import { CALLS, answers } from '../../core/calls';
import { CORE_R, STRIKE_KIND, type HeroId, type Team } from '../../core/types';
import { clipOf, hasClip, heroPack, loadFam, loadHeroPack, type Clip, type Dir, type FamSheet } from '../assets';
import { TAU, clamp, glowLine, light, ribbon, type Brush } from '../paint';
import type { PV, RView } from '../snapshot';
import { Wear, formColour } from '../wear';
import type { ArenaView, Pt, DrawOpts } from '../view';

interface Anim {
  dir: Dir;
  strikeAt: number;
  landed: boolean;
  cast: { clip: Clip; until: number } | null;
  winding: boolean;
  form: number;
  xform: number;
  joy: number;
  /** leaving the ground for a spike */ hop: number;
  path: Pt[];
  wear: Wear;
  fam: { x: number; y: number } | null;
}

const TRAIL_COLS = ['#ffe9a8', '#ff8a4a', '#6ff0e4', '#c79cff'];

const BODY = 0.94;

const STAGE_BODY = 1.08;

const CALL_S = TUNE.pingCd;

/** The heroes, their companions and the core. */
export class ArenaActors {
  constructor(private readonly view: ArenaView) {}

  private anims = new Map<number, Anim>();
  private famImg = new Map<string, { img: HTMLImageElement; meta: FamSheet } | null>();
  anim(p: PV): Anim {
    let a = this.anims.get(p.idx);
    if (!a) {
      a = {
        dir: p.team === 0 ? 'east' : 'west',
        strikeAt: -9,
        landed: false,
        cast: null,
        winding: false,
        form: 0,
        xform: -9,
        joy: 0,
        hop: -9,
        path: [],
        wear: new Wear(),
        fam: null,
      };
      this.anims.set(p.idx, a);
    }
    return a;
  }
  /** the swing meets the core: the punch lands now, however long the arm was cocked */
  struck(p: PV, hop = false) {
    const a = this.anim(p);
    if (hop) a.hop = this.view.clock - 0.1;
    a.strikeAt = this.view.clock - 0.05;
    a.landed = true;
  }
  private poseFor(p: PV, a: Anim, rv: RView): { clip: Clip; frame: number; loop: boolean } {
    const now = this.view.clock,
      sp = Math.hypot(p.vx, p.vy),
      pack = heroPack(p.hero, p.form),
      won =
        (rv.phase === 'goal' || rv.phase === 'replay' || rv.phase === 'ended') &&
        (rv.phase === 'ended' ? rv.winner === p.team : rv.score[p.team] > 0 && this.view.lastScorer === p.team),
      since = now - a.strikeAt;
    if (p.stagger > 0) return { clip: 'Hurt', frame: Math.floor((0.45 - p.stagger) * 20), loop: false };
    if (a.xform > now && pack && hasClip(pack, a.dir, 'Transform'))
      return { clip: 'Transform', frame: Math.floor((0.9 - (a.xform - now)) * 20), loop: false };
    if (p.abilT > 0 && /solar_drive|ember_pounce|comet_feint|gravity_drive/.test(p.abilKind))
      return { clip: 'Dash', frame: Math.floor(since * 22), loop: false };
    if (a.cast && a.cast.until > now) return { clip: a.cast.clip, frame: Math.floor((0.5 - (a.cast.until - now)) * 40), loop: false };
    const swing: Clip = p.strikeKind === STRIKE_KIND.dash && pack && hasClip(pack, a.dir, 'Lunge') ? 'Lunge' : 'BasicPunch';
    const waiting = p.contactT > 0 && !a.landed && since > 0.16;
    if (!waiting && (p.windT > 0 || p.contactT > 0 || (since < 0.3 && a.strikeAt > 0)))
      return { clip: swing, frame: 2 + Math.floor(since * 38), loop: false };
    if (p.dashT > 0) return { clip: 'Dash', frame: Math.floor((8 - p.dashT) * 1.4), loop: false };
    if (p.magT > 0) return { clip: 'TxGuard', frame: Math.min(4, Math.floor(p.magT / 2)), loop: false };
    if (p.charging) return { clip: 'TxWindup', frame: Math.floor(Math.min(1, p.charge / 0.7) * 7), loop: false };
    if (won && pack && hasClip(pack, a.dir, 'Victory')) return { clip: 'Victory', frame: Math.floor((now - a.joy) * 10), loop: true };
    if (sp > 45) return { clip: 'Run', frame: Math.floor(now * clamp(sp / 28, 8, 20)), loop: true };
    return { clip: 'Idle', frame: Math.floor(now * 9), loop: true };
  }
  private facing(p: PV, a: Anim): Dir {
    const sp = Math.hypot(p.vx, p.vy),
      busy = p.charging || p.windT > 0 || p.contactT > 0 || p.abilT > 0 || a.cast !== null,
      vx = busy || sp < 60 ? p.fx : p.vx,
      vy = busy || sp < 60 ? p.fy : p.vy,
      ax = Math.abs(vx),
      ay = Math.abs(vy),
      horiz = a.dir === 'east' || a.dir === 'west';
    return horiz
      ? ay > ax * 1.25
        ? vy < 0
          ? 'north'
          : 'south'
        : vx < 0
          ? 'west'
          : 'east'
      : ax > ay * 1.25
        ? vx < 0
          ? 'west'
          : 'east'
        : vy < 0
          ? 'north'
          : 'south';
  }
  drawActors(b: Brush, rv: RView, _o: DrawOpts) {
    const { c, now, px } = b,
      cb = this.view.opts.colorblind,
      list = rv.players.filter(p => p.active).sort((x, y) => x.y - y.y);
    for (const g of this.view.ghosts) g.t -= b.dt;
    this.view.ghosts = this.view.ghosts.filter(g => g.t > 0);
    for (const p of list) {
      const a = this.anim(p),
        local = this.view.opts.localSeats.includes(p.idx),
        tc = TEAM_COL(p.team, cb),
        id = p.form > 0 ? formIdOf(p.hero, p.form) : null,
        winding = p.windT > 0 || p.contactT > 0;
      if (winding && !a.winding) {
        a.strikeAt = now;
        a.landed = false;
      }
      a.winding = winding;
      if (p.abilT > 0 && a.strikeAt < now - 0.4) a.strikeAt = now;
      if (a.cast && a.cast.until <= now) a.cast = null;
      if (p.form !== a.form) {
        a.form = p.form;
        if (p.form > 0) void loadHeroPack(p.hero, p.form);
      }
      if (p.resonance >= (HEROES[p.hero].forms[p.tier + 1]?.threshold ?? 999) * 0.7) void loadHeroPack(p.hero, p.tier + 1);
      a.dir = this.facing(p, a);
      if (a.joy === 0 || rv.phase === 'live') a.joy = now;
      const k = BODY * (id ? STAGE_BODY : 1),
        dur = Math.max(1, (HEROES[p.hero].forms[p.form]?.mods.dur ?? 10) * 60),
        gathering = this.view.rises.some(r => r.idx === p.idx && !r.landed);
      a.wear.update({
        dt: b.dt,
        id: gathering ? null : id,
        left: Math.min(1, p.formT / dur),
        x: p.x,
        y: p.y + 6,
        k,
        dir: a.dir,
        vx: p.vx,
        vy: p.vy,
        dashing: p.dashT > 0,
        striking: winding,
        calm: b.calm,
      });
      if (local || p.form > 0) this.drawCompanion(b, p, a);
      const air = b.calm ? 0 : Math.max(0, now - a.hop) < 0.36 ? 46 * Math.sin((Math.PI * (now - a.hop)) / 0.36) : 0;
      a.wear.draw(c, false);
      for (const g of this.view.ghosts)
        if (g.idx === p.idx) {
          c.save();
          c.globalAlpha = Math.min(0.55, g.t * 2.4);
          this.sprite(c, p, a, rv, g.x + (p.x - g.x) * (1 - g.t / 0.3) * 0.7, g.y + (p.y - g.y) * (1 - g.t / 0.3) * 0.7, k, true);
          c.restore();
        }
      this.sprite(c, p, a, rv, p.x, p.y - air, k, false);
      a.wear.draw(c, true);
      if (id && !b.plain && Math.random() < b.dt * (16 + p.form * 8))
        this.view.fx.add({
          x: p.x + (Math.random() - 0.5) * 60,
          y: p.y - 8,
          vx: (Math.random() - 0.5) * 30,
          vy: -100 - Math.random() * 90,
          life: 0.9,
          size: 2.5 + Math.random() * 2.5,
          col: Math.random() < 0.3 ? '#ffffff' : formColour(id),
          kind: 'spark',
        });
      const y = p.y - 150 * k - (b.calm || !local ? 0 : 3 * Math.sin(now * 4)),
        z = Math.max(local ? 17 : 7, px * (local ? 12 : 5));
      c.save();
      c.translate(p.x, y);
      c.fillStyle = local ? '#ffffff' : tc;
      c.strokeStyle = local ? tc : 'rgba(4,6,18,0.8)';
      c.lineWidth = Math.max(local ? 6 : 2.5, px * (local ? 4 : 2));
      c.lineJoin = 'round';
      c.globalAlpha = local ? 1 : 0.85;
      c.beginPath();
      if (p.team === 0) {
        c.moveTo(0, z);
        c.lineTo(-z, -z * 0.5);
        if (local) c.lineTo(0, -z * 0.1);
        c.lineTo(z, -z * 0.5);
      } else {
        c.moveTo(0, z);
        c.lineTo(-z * 0.85, 0);
        c.lineTo(0, -z);
        c.lineTo(z * 0.85, 0);
      }
      c.closePath();
      c.stroke();
      c.fill();
      if (local) {
        const mark = this.view.opts.localSeats.length > 1 ? `P${this.view.opts.localSeats.indexOf(p.idx) + 1}` : 'YOU';
        c.font = `800 ${Math.max(17, 13 * px)}px ${UI_FONT}`;
        c.textAlign = 'center';
        c.lineWidth = 5;
        c.strokeStyle = 'rgba(4,6,18,0.85)';
        c.strokeText(mark, 0, -z + 1);
        c.fillStyle = '#fff';
        c.fillText(mark, 0, -z + 1);
      }
      c.restore();
    }
  }
  /** what your own side is calling, over whoever calls, and a tick over the computer teammate who heard it */
  drawCalls(b: Brush, rv: RView) {
    if (rv.phase !== 'live') return;
    const team = rv.players[this.view.opts.localSeats[0]]?.team;
    for (const p of rv.players) {
      if (p.team !== team || !p.active || p.pingAge <= 0) continue;
      const since = CALL_S - p.pingAge,
        fade = Math.min(1, p.pingAge / 0.3),
        pop = b.calm ? 1 : 1 + 0.25 * Math.max(0, 1 - since / 0.14),
        to = rv.players[answers(rv.players, rv.core, p, p.lastPing)];
      this.plate(b, p.x, p.y, CALLS[p.lastPing] ?? '', TEAM_COL(p.team, this.view.opts.colorblind), fade, pop);
      if (to && !to.human && since > 0.25) this.plate(b, to.x, to.y, 'On it', '#ffffff', fade * 0.92, 1);
    }
  }
  private plate(b: Brush, x: number, y: number, text: string, col: string, alpha: number, k: number) {
    const { c, px } = b,
      size = Math.max(19, 15 * px) * k;
    c.save();
    c.globalAlpha = alpha;
    c.font = `800 ${size}px ${UI_FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = c.measureText(text).width + size * 1.3,
      h = size * 1.7,
      top = y - 150 * BODY - Math.max(46, 34 * px) - h;
    c.fillStyle = 'rgba(5,8,20,0.88)';
    c.strokeStyle = col;
    c.lineWidth = Math.max(2.5, 2 * px);
    c.beginPath();
    c.roundRect(x - w / 2, top, w, h, h * 0.3);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(x - h * 0.22, top + h);
    c.lineTo(x, top + h * 1.28);
    c.lineTo(x + h * 0.22, top + h);
    c.fillStyle = col;
    c.fill();
    c.fillStyle = '#ffffff';
    c.fillText(text, x, top + h * 0.53);
    c.restore();
  }
  /** the companion keeps to its hero's shoulder; the signature moves borrow it (drawFams) */
  private drawCompanion(b: Brush, p: PV, a: Anim) {
    const fam = this.famOf(p.hero, p.form),
      side = a.dir === 'west' ? 1 : -1,
      tx = p.x + side * 58,
      ty = p.y - 128,
      f = (a.fam ??= { x: tx, y: ty });
    if (Math.hypot(tx - f.x, ty - f.y) > 260) {
      f.x = tx;
      f.y = ty;
    }
    const e = 1 - Math.exp(-b.dt * 7);
    f.x += (tx - f.x) * e;
    f.y += (ty - f.y) * e;
    if (!fam || this.view.rv?.fams.some(q => q.owner === p.idx && q.t < q.dur + 6)) return;
    const m = fam.meta,
      c = b.c,
      k = 0.42 * (256 / Math.max(m.fw, m.fh)),
      fr = Math.floor(b.now * 7) % m.cols;
    c.save();
    c.translate(f.x, f.y + (b.calm ? 0 : Math.sin(b.now * 2.6 + p.idx) * 5));
    if (side > 0) c.scale(-1, 1);
    c.drawImage(fam.img, fr * m.fw, 0, m.fw, m.fh, -m.px * k, -m.py * k, m.fw * k, m.fh * k);
    c.restore();
  }
  private famOf(hero: HeroId, form: number) {
    const k = `${hero}:${form}`;
    if (!this.famImg.has(k)) {
      this.famImg.set(k, null);
      void loadFam(hero, form).then(v => this.famImg.set(k, v));
    }
    return this.famImg.get(k) ?? null;
  }
  private sprite(c: CanvasRenderingContext2D, p: PV, a: Anim, rv: RView, x: number, y: number, k: number, ghost: boolean) {
    const pack = heroPack(p.hero, p.form) ?? heroPack(p.hero, 0);
    if (!pack) {
      void loadHeroPack(p.hero, p.form);
      c.fillStyle = heroCol(p.hero);
      c.beginPath();
      c.arc(x, y - 30, 24, 0, TAU);
      c.fill();
      return;
    }
    const pose = this.poseFor(p, a, rv),
      clip = clipOf(pack, a.dir, pose.clip);
    if (!clip) return;
    const { info, img } = clip,
      n = info.frames,
      f = pose.loop ? ((pose.frame % n) + n) % n : clamp(pose.frame, 0, n - 1),
      w = info.frame_width,
      h = info.frame_height;
    c.save();
    if (ghost) c.globalCompositeOperation = 'lighter';
    c.imageSmoothingEnabled = true;
    c.drawImage(img, f * w, 0, w, h, x - info.origin_px[0] * k, y + 6 - info.origin_px[1] * k, w * k, h * k);
    c.restore();
  }
  drawFams(b: Brush, rv: RView) {
    const c = b.c;
    for (const f of rv.fams) {
      const own = rv.players[f.owner],
        col = own ? heroCol(own.hero) : '#ffffff',
        tele = f.wind > 0;
      if (tele || f.t < f.dur) {
        c.save();
        c.globalAlpha = tele ? 0.55 + 0.25 * Math.sin(b.now * 14) : 0.3;
        c.lineCap = 'round';
        if (tele) c.setLineDash([16, 13]);
        c.beginPath();
        c.moveTo(f.px, f.py);
        if (f.kind === 'fox' || f.kind === 'serpent') c.quadraticCurveTo(f.cx, f.cy, f.ex, f.ey);
        else c.lineTo(f.ex, f.ey);
        glowLine(c, f.kind === 'phoenix' ? f.width * 0.9 : 8, col);
        c.restore();
      }
      if (tele || f.t >= f.dur + 6 || !own) continue;
      const fam = this.famOf(own.hero, own.tier),
        ang = Math.atan2(f.dy, f.dx),
        back = Math.cos(ang) < 0;
      light(c, f.x, f.y, 150, col, 0.7);
      c.save();
      c.globalAlpha = Math.min(1, (f.dur + 6 - f.t) / 6);
      if (fam) {
        const m = fam.meta,
          k = (f.kind === 'phoenix' ? 1.1 : 0.95) * (256 / Math.max(m.fw, m.fh)),
          fr = Math.floor(b.now * 14) % m.cols;
        c.translate(f.x, f.y);
        c.rotate(back ? ang - Math.PI : ang);
        if (back) c.scale(-1, 1);
        c.drawImage(fam.img, fr * m.fw, m.fh, m.fw, m.fh, -m.px * k, -m.py * k, m.fw * k, m.fh * k);
      } else {
        c.fillStyle = col;
        c.beginPath();
        c.arc(f.x, f.y, 18, 0, TAU);
        c.fill();
      }
      c.restore();
    }
  }
  drawCore(b: Brush, rv: RView) {
    const { c, px } = b,
      q = { ...rv.core, y: rv.core.y - rv.core.z },
      heat = HEAT_COLS[q.heat],
      up = 1 + rv.core.z / 420,
      sp = Math.hypot(q.vx, q.vy),
      ang = Math.atan2(q.vy, q.vx),
      skin = this.view.opts.coreSkin % 4,
      tail = heat ? heat[0] : this.view.lastHit >= 0 ? TEAM_COL(this.view.lastHit as Team, this.view.opts.colorblind) : CORE_COLS[skin],
      k = rv.other ? 1 : 0,
      last = this.view.trails[k][this.view.trails[k].length - 1];
    if (last && Math.hypot(q.x - last.x, q.y - last.y) > 190) this.view.trails[k] = [];
    const trail = this.view.trails[k];
    if (b.dt > 0) trail.push({ x: q.x, y: q.y });
    while (trail.length > (sp > 120 ? 20 + Math.min(14, Math.max(0, sp - 700) / 50) : 2)) trail.shift();
    this.view.squash = Math.max(0, this.view.squash - b.dt * 6.5);
    if (sp > 120) {
      const a = clamp((sp - 120) / 420, 0, 1);
      c.save();
      c.globalCompositeOperation = 'lighter';
      ribbon(c, trail, CORE_R * (q.fin ? 5.4 : heat ? 3.6 : 2.5), tail, a * (heat ? 0.85 : 0.6));
      ribbon(c, trail, CORE_R * 1.25, heat ? heat[1] : TRAIL_COLS[this.view.opts.trail % 4], a * 0.85);
      ribbon(c, trail, CORE_R * 0.5, '#ffffff', a * 0.8);
      const im = this.view.imgs.trails[this.view.opts.trail % 4];
      if (im && sp > 560 && !b.plain) {
        const L = 110 + Math.min(230, (sp - 560) * 0.28),
          h = L * 0.5;
        c.globalAlpha = clamp((sp - 560) / 420, 0, 1) * 0.9;
        c.translate(q.x, q.y);
        c.rotate(ang + Math.PI);
        c.drawImage(im, -CORE_R, -h / 2, L, h);
      }
      c.restore();
    }
    const run = b.calm ? 1 : 1 + Math.min(0.34, sp / 3600),
      s = b.calm ? 1 : run * (1 - 0.34 * this.view.squash),
      r = CORE_R * 1.2 * up,
      im = this.view.imgs.cores[skin];
    light(c, q.x, q.y, 58 + Math.min(40, sp / 24), CORE_COLS[skin], heat ? 0.3 : 0.75);
    if (heat && q.fin) {
      light(c, q.x, q.y, 190, heat[0], 0.75);
      this.burn(b, q, heat, r * 1.7, ang, sp);
    } else if (heat) this.burn(b, q, heat, r, ang, sp);
    c.save();
    c.translate(q.x, q.y);
    c.rotate(ang);
    c.scale(s, 1 / s);
    c.beginPath();
    c.arc(0, 0, r + 4.5, 0, TAU);
    c.fillStyle = 'rgba(4,5,16,0.85)';
    c.fill();
    c.save();
    c.rotate(-ang + (b.calm ? 0 : q.spin));
    if (im) c.drawImage(im, -r, -r, r * 2, r * 2);
    else {
      c.fillStyle = '#ffe9a8';
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.fill();
    }
    c.restore();
    c.strokeStyle = heat ? heat[1] : '#ffffff';
    c.lineWidth = Math.max(2.6, px * 1.8);
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();
    c.restore();
  }
  /** tongues of the element around the core, swept back by its pace, with sparks shed on the way */
  private burn(b: Brush, q: Pt, heat: [string, string], r: number, ang: number, sp: number) {
    const c = b.c,
      back = sp > 60 ? ang + Math.PI : -TAU / 4,
      pull = Math.min(1, sp / 700);
    light(c, q.x, q.y, 105, heat[0], 0.4);
    c.save();
    c.translate(q.x, q.y);
    for (const [col, size, n] of [
      ['rgba(10,4,16,0.55)', 1.55, 11],
      [heat[0], 1.4, 11],
      [heat[1], 0.78, 8],
    ] as const) {
      c.fillStyle = col;
      c.globalAlpha = 0.95;
      for (let i = 0; i < n; i++) {
        const off = ((i + 0.5) / n - 0.5) * (TAU * (1 - 0.45 * pull)),
          at = back + off,
          lick = b.calm ? 1 : 0.8 + 0.35 * Math.sin(b.now * 17 + i * 2.3),
          len = r * size * (0.95 - 0.25 * pull + 2 * pull * Math.max(0, Math.cos(off)) + (0.7 - 0.45 * pull) * Math.cos(off)) * lick,
          lean = back + off * (0.55 - 0.3 * pull),
          w = 0.4;
        c.beginPath();
        c.moveTo(Math.cos(at - w) * r * 0.9, Math.sin(at - w) * r * 0.9);
        c.quadraticCurveTo(
          Math.cos(at) * r * 1.35,
          Math.sin(at) * r * 1.35,
          Math.cos(at) * r + Math.cos(lean) * len,
          Math.sin(at) * r + Math.sin(lean) * len,
        );
        c.quadraticCurveTo(Math.cos(at) * r * 1.15, Math.sin(at) * r * 1.15, Math.cos(at + w) * r * 0.9, Math.sin(at + w) * r * 0.9);
        c.fill();
      }
    }
    c.restore();
    if (!b.plain && Math.random() < b.dt * 46)
      this.view.fx.add({
        x: q.x + (Math.random() - 0.5) * r * 1.6,
        y: q.y + (Math.random() - 0.5) * r * 1.6,
        vx: Math.cos(back) * 90 + (Math.random() - 0.5) * 90,
        vy: Math.sin(back) * 90 - 40 - Math.random() * 70,
        life: 0.35 + Math.random() * 0.35,
        size: 2.6 + Math.random() * 3,
        col: Math.random() < 0.4 ? heat[1] : heat[0],
        kind: 'spark',
      });
  }
}
