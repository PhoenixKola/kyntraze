import { HEAT_COLS, TEAM_COL, heroCol } from './colours';
import { ASSET_BASE } from '../../../app/assetBase';
import { accentLook, beatKeys, coreKey, coreUrl, type Beat } from '../../../presentation/accents';
import { formIdOf } from '../../../presentation/forms/forms';
import { UI_FONT } from '../../../ui/fonts';
import { HEROES } from '../../content/kits';
import { strikeReach } from '../../core/aim';
import { PADS, goalX, onPost } from '../../core/geometry';
import { BIG_KINDS, FIELD, PLAYER_R, STRIKE_KIND, type Ev, type Team } from '../../core/types';
import { imgNow, loadImg } from '../assets';
import { TAU, clamp, glowLine, light, type Brush } from '../paint';
import type { PV, RView } from '../snapshot';
import { formColour, warmWear } from '../wear';
import type { ArenaView, Particle, Rise, Pt } from '../view';

/** Reacts to what happens in the match: hits, goals, abilities and forms. */
export class ArenaFx {
  constructor(private readonly view: ArenaView) {}

  private warm = new Set<string>();

  // ------------------------------------------------------------------ events -> effects
  event(e: Ev, rv: RView) {
    const P = (i: number) => rv.players[i],
      core = { x: rv.core.x, y: rv.core.y - rv.core.z },
      cb = this.view.opts.colorblind;
    switch (e.t) {
      case 'touch': {
        const p = P(e.p);
        if (p) this.view.lastHit = p.team;
        if (e.speed > 260) this.view.squash = Math.max(this.view.squash, 0.5);
        break;
      }
      case 'strike': {
        const p = P(e.p);
        if (!p) break;
        this.view.lastHit = p.team;
        this.view.actors.struck(p, e.kind === STRIKE_KIND.spike);
        this.impact(p, e.kind ?? (e.charged ? STRIKE_KIND.charged : STRIKE_KIND.quick), core, e.speed, HEAT_COLS[rv.core.heat]?.[0]);
        break;
      }
      case 'whiff': {
        const p = P(e.p);
        if (!p) break;
        this.slash(p, 0.35);
        if (this.view.opts.localSeats.includes(e.p)) {
          const far = Math.hypot(core.x - p.x, core.y - p.y) > strikeReach(this.view.opts.aimHelp, 0);
          this.word(p.x, p.y - 150, far ? 'TOO FAR' : 'AIM AT THE CORE', '#ffd9a0', 24);
        }
        break;
      }
      case 'wall':
        this.view.squash = Math.max(this.view.squash, clamp(e.speed / 1100, 0, 1));
        if (e.speed > 380) {
          this.sparks(e.x, e.y, '#fff2c0', 7, 230);
          this.ring(e.x, e.y, this.view.stage.rim, 60 + 60 * clamp((e.speed - 380) / 900, 0, 1), 0.3);
          if (e.speed > 900) this.view.shake(3.5, 0.14);
        }
        if (onPost(e.x, e.y) && e.speed > 260) {
          this.word(e.x, e.y - 70, 'OFF THE POST', '#fff2c0', 28);
          this.bloom(e.x, e.y, '#ffffff', 130);
          this.view.shake(4, 0.18);
          this.view.stage.rouse(0.5, '#fff2c0');
        }
        break;
      case 'pad': {
        const d = PADS[e.pad];
        if (d) {
          this.ring(d.x, d.y, '#9cf6ff', d.big ? 90 : 60, 0.45);
          this.bloom(d.x, d.y, '#46dcff', d.big ? 130 : 90);
          this.sparks(d.x, d.y, '#c8f8ff', d.big ? 14 : 8, 220);
        }
        break;
      }
      case 'dash': {
        const p = P(e.p);
        if (!p) break;
        const a = Math.atan2(p.vy, p.vx);
        this.ring(p.x, p.y, TEAM_COL(p.team, cb), 74, 0.28, 0.6);
        for (let i = 0; i < 4; i++) this.view.ghosts.push({ x: p.x, y: p.y, idx: p.idx, t: 0.2 + i * 0.03 });
        this.dust(p.x, p.y, a + Math.PI, 7);
        break;
      }
      case 'ability': {
        const p = P(e.p);
        if (!p) break;
        const k = e.kind,
          hit = k.endsWith('_hit');
        this.view.actors.anim(p).cast = {
          clip:
            k.startsWith('sky') || k === 'guardian_reversal'
              ? 'TxGuard'
              : /phoenix_lift|dragon_relay|nine_tail|leviathan_relay/.test(k)
                ? 'Sphere'
                : /celestial_arc|fox_trail|void_anchor|orbital_field/.test(k)
                  ? 'Beam'
                  : 'Dash',
          until: this.view.clock + 0.5,
        };
        if (hit) {
          this.view.lastHit = p.team;
          this.view.squash = 1;
          this.ring(core.x, core.y, heroCol(p.hero), 120, 0.4);
          this.accent(p, 'heavy', core.x, core.y, 200, 0.5);
          this.sparks(core.x, core.y, heroCol(p.hero), 18, 420);
          this.view.shake(5, 0.18);
        } else this.abilityFx(p, e.slot);
        break;
      }
      case 'form': {
        const p = P(e.p);
        if (!p) break;
        const a = this.view.actors.anim(p);
        if (e.on) {
          a.xform = this.view.clock + 0.9;
          this.awaken(p);
        } else {
          this.ring(p.x, p.y, heroCol(p.hero), 80, 0.35, 0.6);
          this.sparks(p.x, p.y - 40, heroCol(p.hero), 12, 160);
        }
        break;
      }
      case 'flick': {
        const p = P(e.p);
        if (!p) break;
        this.view.lastHit = p.team;
        this.view.squash = 0.8;
        this.ring(rv.core.x, rv.core.y + 6, '#ffffff', 54 + 10 * Math.min(4, e.n), 0.3, 0.6);
        this.bloom(core.x, core.y, heroCol(p.hero), 90);
        this.dust(rv.core.x, rv.core.y + 8, -TAU / 4, 5);
        if (e.n > 1) this.word(core.x, core.y - 60, `JUGGLE ×${e.n}`, heroCol(p.hero), 24 + 3 * Math.min(4, e.n));
        break;
      }
      case 'over': {
        const p = P(e.p),
          q = P(e.over);
        if (!p || !q) break;
        this.word(q.x, q.y - 165, 'OVER THE TOP', heroCol(p.hero), 32);
        this.ring(q.x, q.y, heroCol(p.hero), 84, 0.4, 0.6);
        this.sparks(core.x, core.y, heroCol(p.hero), 10, 240);
        this.view.stage.rouse(0.45, heroCol(p.hero));
        break;
      }
      case 'fake': {
        const p = P(e.p);
        if (!p) break;
        for (let i = 0; i < 3; i++)
          this.view.ghosts.push({ x: p.x - p.aimX * 26 * i, y: p.y - p.aimY * 26 * i, idx: p.idx, t: 0.2 + i * 0.04 });
        this.word(p.x, p.y - 212, 'FAKE', heroCol(p.hero), 26);
        break;
      }
      case 'parry': {
        const p = P(e.p),
          q = P(e.on);
        if (!p) break;
        const col = heroCol(p.hero);
        this.view.lastHit = p.team;
        this.view.squash = 1;
        this.word(p.x, p.y - 212, 'PERFECT BLOCK', '#ffffff', 40);
        this.ring(core.x, core.y, '#ffffff', 210, 0.4);
        this.ring(core.x, core.y, col, 150, 0.55);
        this.bloom(core.x, core.y, '#ffffff', 200);
        this.accent(p, 'heavy', core.x, core.y, 230, 0.5, q ? Math.atan2(q.y - p.y, q.x - p.x) : 0);
        this.sparks(core.x, core.y, '#ffffff', 24, 620);
        this.view.shake(8, 0.26);
        this.view.stage.rouse(0.7, col);
        break;
      }
      case 'trap': {
        const p = P(e.p);
        if (!p) break;
        this.ring(core.x, core.y, TEAM_COL(p.team, cb), 80, 0.35);
        this.sparks(core.x, core.y, '#ffffff', 8, 200);
        this.word(p.x, p.y - 212, 'STOPPED', TEAM_COL(p.team, cb), 24);
        break;
      }
      case 'bank': {
        const p = P(e.p),
          col = p ? heroCol(p.hero) : '#ffffff';
        this.ring(e.x, e.y, col, 130, 0.42);
        this.bloom(e.x, e.y, col, 110);
        this.sparks(e.x, e.y, col, 14, 420);
        break;
      }
      case 'wallpass': {
        const p = P(e.p);
        if (!p) break;
        this.word(p.x, p.y - 212, 'WALL PASS', heroCol(p.hero), 30);
        this.ring(core.x, core.y, heroCol(p.hero), 90, 0.35);
        break;
      }
      case 'clash': {
        this.word(e.x, e.y - 130, 'CLASH', '#ffffff', 46);
        for (const i of [e.p, e.on]) {
          const p = P(i);
          if (!p) continue;
          this.sparks(e.x, e.y, heroCol(p.hero), 16, 560);
          this.slash(p, 1);
        }
        this.ring(e.x, e.y, '#ffffff', 230, 0.5);
        this.add({ x: e.x, y: e.y, life: 0.5, size: 230, col: '#ffffff', kind: 'burst' });
        this.view.shake(9, 0.3);
        this.view.stage.rouse(0.7, '#ffffff');
        break;
      }
      case 'finarm': {
        const p = P(e.p);
        if (!p) break;
        const col = heroCol(p.hero);
        this.ring(p.x, p.y, col, 130, 0.5, 0.6);
        this.accent(p, 'heavy', p.x, p.y - 30, 190, 0.5);
        this.word(p.x, p.y - 212, 'FINISHER READY', col, 30);
        break;
      }
      case 'finisher': {
        const p = P(e.p);
        if (!p) break;
        const col = heroCol(p.hero);
        this.word(core.x, core.y - 130, HEROES[p.hero].finisher.toUpperCase(), col, 44);
        for (const [r, t] of [
          [280, 0.6],
          [190, 0.45],
        ])
          this.ring(core.x, core.y, col, r, t);
        this.add({ x: core.x, y: core.y, life: 0.7, size: 320, col, kind: 'burst' });
        this.accent(p, 'heavy', core.x, core.y, 300, 0.6, Math.atan2(p.aimY, p.aimX));
        this.view.shake(12, 0.4);
        this.view.stage.rouse(1, col);
        break;
      }
      case 'tackle': {
        const p = P(e.p),
          q = P(e.on);
        if (!p || !q) break;
        this.word(q.x, q.y - 150, 'STOLEN', TEAM_COL(p.team, cb), 30);
        this.ring(q.x, q.y, TEAM_COL(p.team, cb), 96, 0.35, 0.6);
        this.sparks(q.x, q.y - 20, '#ffffff', 14, 360);
        this.view.shake(4, 0.16);
        break;
      }
      case 'stagger': {
        const p = P(e.p);
        if (p) {
          this.sparks(p.x, p.y - 40, '#ffffff', 9, 240);
          this.view.shake(2, 0.1);
        }
        break;
      }
      case 'goal':
        this.goalFx(e.team);
        break;
      case 'save': {
        const p = P(e.p);
        if (!p) break;
        const col = TEAM_COL(p.team, cb);
        this.ring(core.x, core.y, col, 120, 0.45);
        this.ring(core.x, core.y, '#ffffff', 80, 0.3);
        this.sparks(core.x, core.y, col, 16, 340);
        // blocks in midfield count as saves in the statistics; only one near the goal earns the word
        if (Math.abs(p.x - goalX(p.team)) < 460) this.word(p.x, p.y - 150, 'SAVE', col);
        this.view.stage.rouse(0.4, col);
        break;
      }
      case 'pass': {
        const t = P(e.to);
        if (t) this.ring(t.x, t.y, TEAM_COL(t.team, cb), 70, 0.4, 0.6);
        break;
      }
      default:
        break;
    }
  }
  /** a strike meets the core: a flash at the contact, a crescent of the swing and sparks thrown along the shot */
  private impact(p: PV, kind: number, core: Pt, speed: number, heat?: string) {
    const col = heat ?? heroCol(p.hero),
      volley = kind === STRIKE_KIND.volley,
      big = BIG_KINDS.has(kind) || speed > 1000,
      ram = kind === STRIKE_KIND.ram,
      power = clamp((speed - 500) / 900, 0, 1),
      a = ram ? Math.atan2(p.vy, p.vx) : Math.atan2(p.aimY, p.aimX),
      pass = kind === STRIKE_KIND.pass;
    this.view.squash = big ? 1 : 0.6;
    if (!ram) this.slash(p, big ? 1 : 0.7);
    this.ring(core.x, core.y, pass ? '#ffffff' : col, big ? 120 : 62, big ? 0.38 : 0.26);
    this.bloom(core.x, core.y, col, big ? 150 : 80);
    if (!pass) this.accent(p, big ? 'heavy' : 'contact', core.x, core.y, big ? 190 : 105, big ? 0.42 : 0.28, a);
    if (!this.view.opts.reducedFx)
      for (let i = 0; i < (big ? 20 : 8); i++) {
        const q = a + (Math.random() - 0.5) * (big ? 1.1 : 0.8),
          v = (big ? 760 : 420) * (0.35 + Math.random() * 0.8);
        this.add({
          x: core.x,
          y: core.y,
          vx: Math.cos(q) * v,
          vy: Math.sin(q) * v,
          life: 0.22 + Math.random() * 0.26,
          size: 2.4 + Math.random() * (big ? 3 : 1.6),
          col: i % 3 ? col : '#ffffff',
          kind: 'spark',
        });
      }
    if (big) {
      this.ring(core.x, core.y, '#ffffff', 80, 0.22);
    }
    if (heat && big) {
      this.add({ x: core.x, y: core.y, life: 0.5, size: 150, col: heat, kind: 'burst' });
      this.ring(core.x, core.y, heat, 190, 0.5);
      this.view.stage.rouse(0.25, heat);
    }
    if (volley) this.word(core.x, core.y - 96, 'VOLLEY', col, 34);
    if (kind === STRIKE_KIND.flip) {
      this.word(core.x, core.y - 96, 'FLICK', col, 34);
      this.dust(core.x, core.y + 8, a + Math.PI, 12);
    }
    if (kind === STRIKE_KIND.spike) {
      this.word(core.x, core.y - 110, 'SPIKE', col, 42);
      this.ring(core.x, core.y + 10, '#ffffff', 200, 0.45);
      this.add({ x: core.x, y: core.y, life: 0.45, size: 190, col, kind: 'burst' });
      this.dust(core.x, core.y + 10, a, 16);
      this.view.shake(9, 0.3);
    }
    if (pass) return;
    this.view.shake(2 + 6 * power, 0.12 + 0.12 * power);
    if (!this.view.opts.localSeats.includes(p.idx)) return;
    this.view.punch(0.02 + 0.05 * power);
    // a hard shot of your own shows its pace
    if (speed > 1000) this.word(core.x, core.y - 70, `${Math.round(speed / 10)} km/h`, '#ffffff', 26 + 10 * power);
  }
  private slash(p: PV, k: number) {
    this.add({
      x: p.x,
      y: p.y - 14,
      life: 0.18 + 0.08 * k,
      size: PLAYER_R + 40 + 22 * k,
      col: heroCol(p.hero),
      kind: 'slash',
      rot: Math.atan2(p.aimY, p.aimX),
      grow: k,
    });
  }
  private goalFx(team: Team) {
    const gx = team === 0 ? FIELD.w : 0,
      gy = FIELD.h / 2,
      col = TEAM_COL(team, this.view.opts.colorblind),
      d = team === 0 ? -1 : 1;
    this.view.goalAt = 0;
    this.view.goalSide = team;
    this.view.stage.goal(team, col);
    this.add({ x: gx, y: gy, life: 1.1, size: 560, col, kind: 'burst' });
    this.ring(gx, gy, '#ffffff', 280, 0.9);
    this.ring(gx, gy, col, 430, 1.2);
    this.view.shake(11, 0.5);
    if (this.view.opts.reducedFx) return;
    for (let i = 0; i < 70; i++) {
      const a = (Math.random() - 0.5) * 2.6 + (d > 0 ? 0 : Math.PI),
        v = 220 + Math.random() * 760;
      this.add({
        x: gx + d * 20,
        y: gy + (Math.random() - 0.5) * 170,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.5 + Math.random() * 0.8,
        size: 3 + Math.random() * 4,
        col: i % 3 ? col : '#fff4c0',
        kind: 'spark',
      });
    }
    if (!this.view.opts.reducedMotion)
      for (let i = 0; i < 90; i++)
        this.add({
          x: gx + d * Math.random() * 760,
          y: -260 - Math.random() * 320,
          vx: (Math.random() - 0.5) * 90,
          vy: 210 + Math.random() * 190,
          life: 2.6 + Math.random(),
          size: 9 + Math.random() * 8,
          col: i % 4 === 0 ? '#fff4c0' : i % 4 === 1 ? '#ffffff' : col,
          kind: 'conf',
          rot: Math.random() * TAU,
        });
  }
  private awaken(p: PV) {
    const id = formIdOf(p.hero, p.form),
      col = id ? formColour(id) : heroCol(p.hero);
    this.view.rises.push({ idx: p.idx, t: 0, col, hot: '#ffffff', tier: Math.max(1, p.form), landed: false, x: p.x, y: p.y });
    this.warmHero(p.hero, p.form);
    this.accent(p, 'gather', p.x, p.y - 40, 300, 0.4);
    if (this.view.opts.reducedFx) return;
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU,
        d = 190 + Math.random() * 170;
      this.add({
        x: p.x + Math.cos(a) * d,
        y: p.y - 40 + Math.sin(a) * d,
        vx: -Math.cos(a) * d * 3.4,
        vy: -Math.sin(a) * d * 3.4,
        life: 0.34,
        size: 3 + Math.random() * 3,
        col: i % 3 ? col : '#ffffff',
        kind: 'spark',
      });
    }
  }
  /** the form arrives: everything around it is thrown back */
  private landForm(r: Rise) {
    const p = this.view.rv?.players.find(q => q.idx === r.idx);
    if (p) {
      r.x = p.x;
      r.y = p.y;
      this.accent(p, 'ground', r.x, r.y + 4, 360, 0.9);
      this.accent(p, 'finish', r.x, r.y - 50, 300, 0.7);
    }
    this.bloom(r.x, r.y - 40, r.col, 380);
    this.add({ x: r.x, y: r.y - 30, life: 0.8, size: 330 + 60 * r.tier, col: r.col, kind: 'burst' });
    this.ring(r.x, r.y, '#ffffff', 230, 0.45, 0.6);
    this.ring(r.x, r.y, r.col, 420, 0.75, 0.6);
    this.ring(r.x, r.y, r.col, 620, 1.1, 0.6);
    this.view.shake(6 + r.tier * 2, 0.4);
    this.view.stage.rouse(0.5, r.col);
    if (!this.view.opts.reducedFx)
      for (let i = 0; i < 80; i++) {
        const a = (i / 80) * TAU + Math.random() * 0.2,
          v = 300 + Math.random() * 640;
        this.add({
          x: r.x,
          y: r.y - 24,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v * 0.7 - 90,
          life: 0.5 + Math.random() * 0.7,
          size: 3 + Math.random() * 5,
          col: i % 4 ? r.col : '#ffffff',
          kind: 'spark',
        });
      }
  }
  private abilityFx(p: PV, slot: number) {
    const col = heroCol(p.hero),
      big = slot === 2,
      a = Math.atan2(p.fy ?? 0, p.fx ?? 1);
    this.ring(p.x, p.y, col, big ? 200 : 105, big ? 0.6 : 0.4, 0.6);
    this.accent(p, big ? 'heavy' : 'cast', p.x + Math.cos(a) * 34, p.y - 34 + Math.sin(a) * 34, big ? 250 : 150, big ? 0.55 : 0.4, a);
    if (big) {
      this.ring(p.x, p.y, '#ffffff', 130, 0.35, 0.6);
      this.view.shake(5, 0.22);
      this.bloom(p.x, p.y - 34, col, 260);
      this.accent(p, 'ground', p.x, p.y + 4, 250, 0.6);
      this.view.stage.rouse(0.25, col);
    }
    if (this.view.opts.reducedFx) return;
    for (let i = 0; i < (big ? 34 : 16); i++) {
      const q = a + (Math.random() - 0.5) * (big ? 2.4 : 1.4),
        v = (big ? 560 : 380) * (0.4 + Math.random() * 0.8);
      this.add({
        x: p.x,
        y: p.y - 24,
        vx: Math.cos(q) * v,
        vy: Math.sin(q) * v,
        life: 0.35 + Math.random() * 0.4,
        size: 2.5 + Math.random() * 3.5,
        col: i % 3 ? col : '#ffffff',
        kind: 'spark',
      });
    }
  }
  /** a hero's own element (Kai sparks and novas, Ren claws, Sora shards, Vex cuts, Astra blades and wells): loaded on first sight, skipped until it arrives */
  private accent(p: PV, beat: Beat, x: number, y: number, size: number, life: number, rot = 0) {
    if (this.view.opts.reducedFx) return;
    const l = accentLook(p.hero, beat),
      key = l && coreKey(p.hero, p.form, l.name);
    if (!l || !key) return;
    const url = `${ASSET_BASE}${coreUrl(key)}`,
      img = imgNow(url);
    if (!img) {
      void loadImg(url);
      return;
    }
    this.add({ x, y, life, size, col: '#ffffff', kind: 'img', img, rot, flat: l.flat ? 0.5 : 1, grow: beat === 'gather' ? -1 : 1 });
  }
  /** a hero's elements, current and next form, so the first ability and the first awakening already have them */
  warmHero(hero: string, form: number) {
    const k = `${hero}:${form}`;
    if (this.warm.has(k)) return;
    this.warm.add(k);
    warmWear(hero);
    for (const key of beatKeys(hero, [form, form + 1])) void loadImg(`${ASSET_BASE}${coreUrl(key)}`);
  }
  add(p: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'life' | 'size' | 'col' | 'kind'>) {
    this.view.parts.push({ vx: 0, vy: 0, rot: 0, grow: 1, flat: 1, max: p.life, ...p });
  }
  private ring(x: number, y: number, col: string, size: number, life: number, flat = 1) {
    this.add({ x, y, life, size, col, kind: 'ring', flat });
  }
  private bloom(x: number, y: number, col: string, size: number) {
    this.add({ x, y, life: 0.32, size, col, kind: 'bloom' });
  }
  private word(x: number, y: number, text: string, col: string, size = 34) {
    this.add({
      x: clamp(x, 130, FIELD.w - 130),
      y: Math.max(this.view.clearTop() + 30, y),
      vy: -30,
      life: 0.95,
      size,
      col,
      kind: 'word',
      text,
    });
  }
  private sparks(x: number, y: number, col: string, n: number, sp: number) {
    if (this.view.opts.reducedFx) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU,
        v = sp * (0.35 + Math.random() * 0.65);
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.3 + Math.random() * 0.3,
        size: 2.2 + Math.random() * 2.6,
        col,
        kind: 'spark',
      });
    }
  }
  dust(x: number, y: number, a: number, n: number) {
    if (this.view.opts.reducedFx) return;
    for (let i = 0; i < n; i++) {
      const q = a + (Math.random() - 0.5) * 1.2,
        v = 90 + Math.random() * 190;
      this.add({
        x: x + (Math.random() - 0.5) * 22,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(q) * v,
        vy: Math.sin(q) * v * 0.6,
        life: 0.3 + Math.random() * 0.25,
        size: 7 + Math.random() * 9,
        col: '#cfdcf2',
        kind: 'dust',
      });
    }
  }
  drawRises(b: Brush) {
    const c = b.c,
      keep: Rise[] = [];
    for (const r of this.view.rises) {
      const p = this.view.rv?.players.find(q => q.idx === r.idx);
      if (p && r.t < 0.5) {
        r.x = p.x;
        r.y = p.y;
      }
      r.t += b.dt;
      if (!r.landed && r.t >= 0.32) {
        r.landed = true;
        this.landForm(r);
      }
      if (r.t < 1.6) keep.push(r);
      if (!r.landed) {
        light(c, r.x, r.y - 50, 60 + r.t * 420, r.col, 0.9);
        continue;
      }
      const u = clamp((r.t - 0.32) / 1.28, 0, 1),
        fade = (1 - u) ** 1.5,
        H = 900 * (1 - (1 - Math.min(1, u * 4)) ** 3),
        w = (44 + 26 * r.tier) * (1 - u * 0.55),
        g = c.createLinearGradient(0, r.y - H, 0, r.y);
      g.addColorStop(0, `${r.col}00`);
      g.addColorStop(0.5, `${r.col}99`);
      g.addColorStop(1, '#ffffff');
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = fade * 0.4;
      c.fillStyle = g;
      c.fillRect(r.x - w * 1.5, r.y - H, w * 3, H);
      c.globalAlpha = fade * 0.85;
      c.fillRect(r.x - w / 2, r.y - H, w, H);
      c.beginPath();
      c.ellipse(r.x, r.y, w * 1.5, w * 0.5, 0, 0, TAU);
      c.fillStyle = '#ffffff';
      c.fill();
      if (!b.plain) {
        c.translate(r.x, r.y - 50);
        c.rotate(b.calm ? 0 : r.t * 0.5);
        c.globalAlpha = fade * 0.55;
        c.fillStyle = r.col;
        for (let i = 0; i < 16; i++) {
          c.rotate(TAU / 16);
          const L = (240 + (i % 2) * 190) * Math.min(1, u * 5);
          c.beginPath();
          c.moveTo(0, -5);
          c.lineTo(L, 0);
          c.lineTo(0, 5);
          c.fill();
        }
      }
      c.restore();
    }
    this.view.rises = keep;
  }
  drawFx(b: Brush) {
    const { c, dt, px } = b,
      keep: Particle[] = [];
    for (const p of this.view.parts) {
      p.life -= dt;
      if (p.life <= 0) continue;
      keep.push(p);
      const u = 1 - p.life / p.max;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      c.save();
      switch (p.kind) {
        case 'ring':
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = (1 - u) ** 1.4;
          c.beginPath();
          {
            const r = p.size * (0.2 + 0.8 * (1 - (1 - u) ** 2.4));
            c.ellipse(p.x, p.y, r, r * p.flat, 0, 0, TAU);
          }
          glowLine(c, Math.max(px * 1.4, 7 * (1 - u)), p.col);
          break;
        case 'bloom':
          light(c, p.x, p.y, p.size * (0.7 + u * 0.5), p.col, (1 - u) * 0.85);
          break;
        case 'img':
          if (p.img) {
            const w = p.size * (p.grow < 0 ? 1.5 - u * 1.1 : 0.55 + 0.45 * (1 - (1 - u) ** 3)),
              h = w * (p.img.height / Math.max(1, p.img.width)) * p.flat;
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = Math.min(1, (1 - u) * 1.4) * 0.92;
            c.translate(p.x, p.y);
            if (p.rot && p.flat === 1) c.rotate(p.rot);
            c.drawImage(p.img, -w / 2, -h / 2, w, h);
          }
          break;
        case 'burst':
          if (this.view.imgs.burst) {
            const r = p.size * (0.4 + u * 0.9);
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = (1 - u) * 0.75;
            c.drawImage(this.view.imgs.burst, p.x - r, p.y - r, r * 2, r * 2);
          }
          break;
        case 'slash': {
          const r = p.size,
            sweep = 1.05 * (0.5 + 0.5 * p.grow),
            open = Math.min(1, u * 3);
          c.globalCompositeOperation = 'lighter';
          c.translate(p.x, p.y);
          c.scale(1, 0.86);
          c.rotate(p.rot);
          c.globalAlpha = (1 - u) * (0.35 + 0.65 * p.grow);
          c.fillStyle = p.col;
          c.beginPath();
          c.arc(0, 0, r, -sweep, -sweep + sweep * 2 * open);
          c.arc(-r * 0.28, 0, r * 0.92, -sweep * 0.86 + sweep * 1.72 * open, -sweep * 0.86, true);
          c.closePath();
          c.fill();
          c.strokeStyle = '#ffffff';
          c.lineWidth = 3.5;
          c.beginPath();
          c.arc(0, 0, r, -sweep * 0.8, -sweep * 0.8 + sweep * 1.6 * open);
          c.stroke();
          break;
        }
        case 'conf':
          p.vx += Math.sin(this.view.clock * 3 + p.rot) * 90 * dt;
          c.globalAlpha = Math.min(1, (1 - u) * 3);
          c.translate(p.x, p.y);
          c.rotate(p.rot + u * 9);
          c.scale(1, Math.cos(u * 16 + p.rot));
          c.fillStyle = p.col;
          c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          break;
        case 'dust':
          p.vx *= 0.93;
          p.vy *= 0.93;
          c.globalAlpha = (1 - u) * 0.2;
          c.fillStyle = p.col;
          c.beginPath();
          c.ellipse(p.x, p.y, p.size * (0.6 + u), p.size * (0.4 + u * 0.6), 0, 0, TAU);
          c.fill();
          break;
        case 'word': {
          const pop = b.calm ? 1 : u < 0.12 ? 0.6 + (u / 0.12) * 0.55 : 1.15 - Math.min(0.15, (u - 0.12) * 1.2),
            z = Math.max(p.size, 17 * px);
          c.globalAlpha = Math.min(1, (1 - u) * 2.6);
          c.translate(p.x, p.y);
          c.transform(pop, 0, -0.2 * pop, pop, 0, 0);
          c.font = `800 italic ${z}px ${UI_FONT}`;
          c.textAlign = 'center';
          c.lineJoin = 'round';
          c.lineWidth = z * 0.24;
          c.strokeStyle = 'rgba(4,6,18,0.9)';
          c.strokeText(p.text ?? '', 0, 0);
          c.fillStyle = p.col;
          c.fillText(p.text ?? '', 0, 0);
          break;
        }
        default: {
          p.vx *= 1 - 4.2 * dt;
          p.vy *= 1 - 4.2 * dt;
          const v = Math.hypot(p.vx, p.vy),
            len = clamp(v * 0.045, p.size, 46),
            ux = v ? p.vx / v : 1,
            uy = v ? p.vy / v : 0;
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = Math.min(1, (1 - u) * 1.6);
          c.strokeStyle = p.col;
          c.lineCap = 'round';
          c.lineWidth = Math.max(px, p.size * (1 - u * 0.6));
          c.beginPath();
          c.moveTo(p.x, p.y);
          c.lineTo(p.x - ux * len, p.y - uy * len);
          c.stroke();
        }
      }
      c.restore();
    }
    this.view.parts = keep.length > 600 ? keep.slice(-600) : keep;
  }
}
