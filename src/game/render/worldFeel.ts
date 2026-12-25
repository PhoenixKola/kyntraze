/** Rush world feel: GPU particle emitters (hit sparks, kill debris, dash and slam dust) and the screen grade / shockwave pass (gradeFilter.ts), both driven from the sim's own event lists.
 *  Presentation only: it reads state, never writes it, and keeps its own event cursors. Reduced Effects halves the particles and turns the ripples off. */
import { FORMS, burnOf, formIdOf, gatherOf, hex, revealBeat } from '../../presentation/forms/forms';
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import { characters } from '../../characters/catalog';
import { ScreenGrade } from './gradeFilter';
import { PARTICLES, burstCount, debrisTint, type BurstKind } from '../../presentation/rush/worldParticles';

const TEX = { streak: 'wf-streak', chip: 'wf-chip', dust: 'wf-dust' } as const;

function makeTextures(scene: Phaser.Scene) {
  const T = scene.textures;
  if (!T.exists(TEX.streak)) {
    const t = T.createCanvas(TEX.streak, 24, 6);
    if (t) {
      const c = t.getContext(),
        g = c.createLinearGradient(0, 0, 24, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.75)');
      g.addColorStop(1, 'rgba(255,255,255,1)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 3);
      c.lineTo(20, 0.5);
      c.lineTo(24, 3);
      c.lineTo(20, 5.5);
      c.closePath();
      c.fill();
      t.refresh();
    }
  }
  if (!T.exists(TEX.chip)) {
    const t = T.createCanvas(TEX.chip, 10, 10);
    if (t) {
      const c = t.getContext();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(5, 0);
      c.lineTo(10, 4);
      c.lineTo(7, 10);
      c.lineTo(1, 8);
      c.lineTo(0, 3);
      c.closePath();
      c.fill();
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath();
      c.moveTo(5, 5);
      c.lineTo(10, 4);
      c.lineTo(7, 10);
      c.closePath();
      c.fill();
      t.refresh();
    }
  }
  if (!T.exists(TEX.dust)) {
    const t = T.createCanvas(TEX.dust, 32, 32);
    if (t) {
      const c = t.getContext(),
        g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,0.8)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 32, 32);
      t.refresh();
    }
  }
}

const velAngle = (p: Phaser.GameObjects.Particles.Particle) => Math.atan2(p.velocityY, p.velocityX) * 57.2958;
const hexOf = (s: string | undefined, fb: number) => (s && /^#[0-9a-f]{6}$/i.test(s) ? parseInt(s.slice(1), 16) : fb);

export class WorldFeel {
  private readonly sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly debris: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly dust: Phaser.GameObjects.Particles.ParticleEmitter;
  readonly grade: ScreenGrade;
  private impactCur = 0;
  private enemyCur = 0;
  private abilityCur = 0;
  private b22Cur = 0;
  private lastForm = -1;
  private lastHero = '';
  private deadT = 0;
  private spent = 0;
  private started = false;

  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private kickT = 0;
  private hold = 0;
  constructor(scene: Phaser.Scene) {
    makeTextures(scene);
    this.cam = scene.cameras.main;
    const P = PARTICLES;
    this.sparks = scene.add
      .particles(0, 0, TEX.streak, {
        emitting: false,
        lifespan: { min: P.spark.life[0], max: P.spark.life[1] },
        speed: { min: P.spark.speed[0], max: P.spark.speed[1] },
        gravityY: P.spark.gravity,
        scaleX: { start: 1.1, end: 0.25 },
        scaleY: { start: 0.9, end: 0.5 },
        alpha: { start: 1, end: 0 },
        blendMode: Phaser.BlendModes.ADD,
        rotate: { onEmit: () => 0, onUpdate: velAngle },
      })
      .setDepth(11.4);
    this.debris = scene.add
      .particles(0, 0, TEX.chip, {
        emitting: false,
        lifespan: { min: P.debris.life[0], max: P.debris.life[1] },
        speed: { min: P.debris.speed[0], max: P.debris.speed[1] },
        angle: { min: -165, max: -15 },
        gravityY: P.debris.gravity,
        scale: { min: 0.5, max: 1.1 },
        alpha: { start: 1, end: 0, ease: 'Quad.easeIn' },
        rotate: { start: 0, end: 540 },
      })
      .setDepth(6.2);
    this.dust = scene.add
      .particles(0, 0, TEX.dust, {
        emitting: false,
        lifespan: { min: P.dust.life[0], max: P.dust.life[1] },
        speed: { min: P.dust.speed[0], max: P.dust.speed[1] },
        scale: { start: 0.5, end: 1.6 },
        alpha: { start: 0.38, end: 0 },
        tint: 0x9aa8c8,
        gravityY: -12,
      })
      .setDepth(4.7);
    this.grade = new ScreenGrade(scene.cameras.main, scene.game);
  }

  /** QA: live particle counts, the grade and ripple state. */
  stats() {
    return {
      sparks: this.sparks.getAliveParticleCount(),
      debris: this.debris.getAliveParticleCount(),
      dust: this.dust.getAliveParticleCount(),
      ...this.grade.debug(),
    };
  }

  private burst(kind: BurstKind, x: number, y: number, reduced: boolean, o: { tint?: number; angle?: number; spread?: number } = {}) {
    const n = burstCount(kind, reduced, this.spent);
    if (n <= 0) return;
    this.spent += n;
    const e = kind === 'debris' || kind === 'heavyDebris' ? this.debris : kind === 'dust' || kind === 'slamDust' ? this.dust : this.sparks;
    if (o.tint !== undefined) e.setParticleTint(o.tint);
    else if (e === this.sparks) e.setParticleTint(0xfff2d8);
    if (e === this.sparks) {
      const a = o.angle ?? 0,
        s = o.spread ?? 70;
      e.ops.angle.loadConfig({ angle: { min: a - s, max: a + s } });
    }
    if (e === this.dust)
      e.ops.angle.loadConfig({
        angle: kind === 'slamDust' ? { min: 0, max: 360 } : { min: (o.angle ?? 0) + 120, max: (o.angle ?? 0) + 240 },
      });
    e.explode(n, x, y);
  }

  update(s: GameState, dt: number, reduced: boolean, shared: boolean) {
    this.spent = 0;
    const running = s.phase === 'running',
      p = s.player,
      mineHero = s.hero;
    if (!this.started) {
      // a scene (re)start: never replay the event backlog the sim already holds
      this.started = true;
      this.impactCur = s.impacts.reduce((m, e) => Math.max(m, e.id), 0);
      this.enemyCur = s.enemyEvents.reduce((m, e) => Math.max(m, e.id), 0);
      this.abilityCur = s.abilityEvents.reduce((m, e) => Math.max(m, e.id), 0);
      this.b22Cur = s.b22.ev.reduce((m, e) => Math.max(m, e.id), 0);
    }
    const accent = hexOf(characters.get(mineHero)?.accent, 0xffd27a),
      c = s.cinema,
      to = c ? formIdOf(mineHero, c.to) : null,
      beat = c && to ? revealBeat(c, FORMS[to].tier) : null,
      landed = beat && beat !== 'land' ? 0 : p.form,
      form = formIdOf(mineHero, landed),
      look = form ? FORMS[form] : null;
    this.kickT -= dt;
    const heavy = (x: number, y: number, big: boolean) => {
      // a transformed hero's blows land with the form's own light and a kick
      if (!look) return;
      this.burst(big ? 'heavySpark' : 'spark', x, y, reduced, {
        angle: Math.atan2(y - p.y, x - p.x) * 57.2958,
        spread: 95,
        tint: hex(look.main),
      });
      if (this.kickT <= 0 && !reduced) {
        this.kickT = big ? 0.12 : 0.2;
        this.cam.shake(big ? 110 : 70, (big ? 0.0022 : 0.0009) * look.tier);
      }
    };
    for (const e of s.impacts) {
      if (e.id <= this.impactCur) continue;
      this.impactCur = e.id;
      if (!running) continue;
      if (e.kind === 'hit' && look) heavy(e.x, e.y - 14, !!e.heavy);
      if (e.kind === 'hit' && !e.boss) {
        const a = Math.atan2(e.y - p.y, e.x - p.x) * 57.2958;
        this.burst(e.heavy ? 'heavySpark' : 'spark', e.x, e.y - 14, reduced, {
          angle: a,
          spread: e.heavy ? 80 : 55,
          tint: e.heavy ? 0xffffff : undefined,
        });
        if (e.heavy && e.kill) this.grade.ripple('heavyKill', e.x, e.y - 10, reduced);
      } else if (e.kind === 'hit' && e.boss && e.heavy)
        this.burst('heavySpark', e.x, e.y - 30, reduced, { angle: Math.atan2(e.y - p.y, e.x - p.x) * 57.2958, tint: accent });
      else if (e.kind === 'dash') this.burst('dust', e.x, e.y + 2, reduced, { angle: Math.atan2(p.dashDy, p.dashDx) * 57.2958 });
    }
    const champs = s.rhythm?.champIds ?? [];
    for (const e of s.enemyEvents) {
      if (e.id <= this.enemyCur) continue;
      this.enemyCur = e.id;
      if (!running && s.phase !== 'victory') continue;
      if (e.kind === 'enemy_death' && e.tag !== 'boss' && e.tag !== 'part') {
        const heavy = e.enemy === 'bruiser' || e.enemy === 'aegis' || champs.includes(e.enemyId);
        this.burst(heavy ? 'heavyDebris' : 'debris', e.x, e.y - 12, reduced, { tint: debrisTint(e.enemy) });
        if (champs.includes(e.enemyId)) this.grade.ripple('champion', e.x, e.y - 10, reduced);
      } else if (e.kind === 'enemy_slam') {
        this.burst('slamDust', e.x + e.dirX * 26, e.y + e.dirY * 26, reduced);
        this.grade.ripple('slam', e.x + e.dirX * 26, e.y + e.dirY * 26, reduced);
      } else if (e.kind === 'boss_defeated') this.grade.ripple('bossDeath', e.x, e.y - 20, reduced);
    }
    for (const e of s.abilityEvents) {
      if (e.id <= this.abilityCur) continue;
      this.abilityCur = e.id;
      if (running && (e.kind === 'kai_dodge' || e.kind === 'hero_dodge')) this.grade.ripple('dodge', p.x, p.y - 20, reduced);
    }
    for (const e of s.b22.ev) {
      if (e.id <= this.b22Cur) continue;
      this.b22Cur = e.id;
      if (running && (e.kind === 'ult_release' || e.kind === 'ult_cannon')) this.grade.ripple('ult', e.x, e.y - 10, reduced);
    }
    if (mineHero !== this.lastHero) {
      this.lastHero = mineHero;
      this.lastForm = p.form;
    }
    if (landed !== this.lastForm && running && look)
      this.grade.ripple((['transform', 'transform', 'transform2', 'transform3'] as const)[look.tier], p.x, p.y - 24, reduced);
    this.lastForm = landed;
    const dead = s.phase === 'dead' || p.hp <= 0;
    this.deadT = dead ? this.deadT + dt : 0;
    const storm = !!s.rhythm && s.time < s.rhythm.stormUntil && running;
    this.hold += ((look ? look.tier / 3 : 0) - this.hold) * Math.min(1, dt * 4);
    const g0 = to ? FORMS[to] : look;
    const drawn = beat === 'gather' && c && to ? gatherOf(c, FORMS[to].tier) : beat === 'paint' ? 1 : 0;
    const tone =
      g0 && !dead
        ? { tint: hex(g0.main), deep: hex(g0.deep), gather: drawn, hold: this.hold, burn: look ? burnOf(p.drive) : 0 }
        : undefined;
    this.grade.update(
      {
        form: tone,
        ult: !!s.b22.ult.act && running,
        ultColor: accent,
        storm,
        hpFrac: p.maxHp > 0 ? p.hp / p.maxHp : 1,
        dead,
        deadT: this.deadT,
        shared,
        reduced,
      },
      running || dead ? dt : 0,
    );
  }

  destroy() {
    this.sparks.destroy();
    this.debris.destroy();
    this.dust.destroy();
    this.grade.destroy();
  }
}
