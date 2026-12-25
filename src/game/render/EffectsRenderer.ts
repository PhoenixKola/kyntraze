import { ImpactFx } from './effects/ImpactFx';
import { DashFx } from './effects/DashFx';
import { renderProfileOf } from '../../assets/heroProfile';
import { grayKey, vexTint } from './vexTint';
import type Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import { FxPool, vfxKey } from './fxPool';
import { b14Key } from './b14fx';
import { kick } from './cameraKick';
import { heroFxKey } from './heroFxView';

/** Basic-attack bolt, hit bursts, dash and Q (Impact) visuals: ImageGen sprites (cyan Base / solar Form I colour ramps), all pooled. Driven by the sim's `impacts` list; each impact is consumed once. */
const MAX_HIT_BURSTS_PER_FRAME = 8;
const DASH_TRAIL_STEP = 0.028;

/** Second forms keep their own dash / hit palette: grey-keyed Ren / Sora art multiplied by these, so no Crimson red or Sovereign blue leaks in. */
const REN_F2_TINT = { main: 0xe8a860, ghost: 0xa8683a };
const SORA_F2_TINT = { main: 0xf6c8e2, ghost: 0xc9a0cc };
export class EffectsRenderer {
  readonly impacts = new ImpactFx(this);
  readonly dashes = new DashFx(this);
  readonly pool: FxPool;
  private lastId = 0;
  private trailClock = 0;
  constructor(private readonly scene: Phaser.Scene) {
    this.pool = new FxPool(scene, 150);
  }

  render(state: GameState, reduced = false) {
    const p = state.player,
      hero = state.hero,
      mine = hero !== 'kai',
      solar = !mine && p.form >= 1 && p.form !== 3; // B20: Ren / Sora never borrow Kai's orange solar set; they have their own ImageGen dash and hit art
    this.f2Tint = hero !== 'kai' && hero !== 'vex' && p.form === 2 ? (hero === 'ren' ? REN_F2_TINT : SORA_F2_TINT) : null;
    this.vexNow = hero === 'vex' || !!this.f2Tint;
    this.vexForm = p.form;
    const rh = hero === 'vex' ? 'ren' : hero;
    const g2 = (hero === 'vex' || !!this.f2Tint) && p.form === 2,
      hk = (n: string) => {
        const key = heroFxKey(hero === 'vex' ? 'vex' : rh === 'ren' ? 'ren' : 'sora', n);
        return g2 ? grayKey(this.scene, key) : key;
      },
      hcol = hero === 'vex' ? vexTint(p.form).main : this.f2Tint ? this.f2Tint.main : rh === 'ren' ? 0xff4a3a : 0x9fe8ff; // B13: Stillfire Apex keeps the cool cyan/silver effect set
    const k = (n: string) => vfxKey(n, solar),
      still = hero === 'kai' && p.form === 3,
      silver = still ? { tint: 0xe2e5ea, fill: true } : {}; // Stillfire's dash is neutral silver: the cyan base art is painted flat over
    const registered = !!renderProfileOf(hero),
      running = state.phase === 'running' || state.phase === 'dead' || state.phase === 'victory';
    const dt = running ? Math.min(0.05, this.scene.game.loop.delta / 1000) : 0; // frozen with the sim while paused / choosing an upgrade
    const rnd = Math.random;
    let bursts = 0;
    for (const e of state.impacts) {
      if (e.id <= this.lastId) continue;
      this.lastId = e.id;
      if (e.kind === 'shot') {
        const tx = e.targetX ?? e.x,
          ty = e.targetY ?? e.y;
        const dx = tx - e.x,
          dy = ty - e.y;
        const ang = Math.atan2(dy, dx);
        const flight = 0.09,
          sc = solar ? 1.0 : 0.82;
        if (p.form >= 1 && this.impacts.shot(p.form, e.x, e.y, dx, dy, ang, reduced)) continue;
        // bolt: bright head at the sprite's right edge (origin 1,0.5), comet tail streams behind it; it travels fist -> target, then the hit burst (from the sim's 'hit') lands
        this.pool.spawn({
          key: k('bolt'),
          x: e.x,
          y: e.y,
          depth: 10.4,
          life: flight,
          blend: 'normal',
          ox: 1,
          oy: 0.5,
          rot: ang,
          vx: dx / flight,
          vy: dy / flight,
          s0: sc * 0.6,
          s1: sc,
          a0: 1,
          a1: 1,
        });
        if (!reduced) {
          this.pool.spawn({
            key: k('bolt'),
            x: e.x + dx * 0.55,
            y: e.y + dy * 0.55,
            depth: 10.3,
            life: 0.13,
            blend: 'add',
            ox: 1,
            oy: 0.5,
            rot: ang,
            s0: sc * 0.5,
            s1: sc * 0.9,
            a0: 0.55,
            a1: 0,
            delay: flight * 0.5,
          }); // fading after-glow along the path
          this.pool.spawn({
            key: k('spark'),
            x: e.x,
            y: e.y,
            depth: 10.5,
            life: 0.12,
            blend: 'add',
            s0: 0.15,
            s1: solar ? 0.62 : 0.5,
            a0: 1,
            a1: 0,
            rot: rnd() * 3,
          }); // muzzle flare at the fist
        }
      } else if (e.kind === 'hurt') {
        // Kai lost HP: a hot red-orange crack at his body and a short local kick (heavier for big hits)
        this.pool.spawn({
          key: vfxKey('hit', true),
          x: e.x,
          y: e.y - 8,
          depth: 10.6,
          life: 0.25,
          blend: 'normal',
          tint: 0xff7a6a,
          s0: e.heavy ? 0.55 : 0.4,
          s1: e.heavy ? 1.05 : 0.85,
          a0: 1,
          a1: 0,
          rot: rnd() * 6,
        });
        kick(this.scene.cameras.main, e.heavy ? 160 : 90, e.heavy ? 0.0042 : 0.0022, reduced);
      } else if (e.kind === 'block') {
        // a shield took the blow: a bright deflection glint thrown back at Kai, no burst, no debris
        if (bursts++ < MAX_HIT_BURSTS_PER_FRAME) {
          const away = Math.atan2(p.y - e.y, p.x - e.x);
          this.pool.spawn({
            key: b14Key('glint'),
            x: e.x + Math.cos(away) * 22,
            y: e.y - 10 + Math.sin(away) * 22,
            depth: 11.3,
            life: 0.16,
            blend: 'add',
            tint: 0xcfe6ff,
            s0: 0.25,
            s1: 0.7,
            a0: 1,
            a1: 0,
            rot: rnd() * 3,
          });
          if (!reduced)
            this.pool.spawn({
              key: b14Key('refract'),
              x: e.x + Math.cos(away) * 18,
              y: e.y - 10 + Math.sin(away) * 18,
              depth: 11.2,
              life: 0.14,
              blend: 'add',
              tint: 0xa8c8ff,
              rot: away + Math.PI / 2,
              s0: 0.3,
              s1: 0.6,
              a0: 0.9,
              a1: 0,
            });
        }
      } else if (e.kind === 'hit') {
        // co-op shares one camera and impacts carry no owner: kills by either fighter would buzz it, so there only heavy hits and bosses kick
        if (bursts++ < MAX_HIT_BURSTS_PER_FRAME) {
          const s = (0.5 + rnd() * 0.1) * (e.boss ? 0.8 : e.heavy ? 1.25 : 1); // bosses keep their silhouette: smaller, no debris
          if (mine) {
            const hkey = registered ? heroFxKey(hero, renderProfileOf(hero)!.hitFx) : hk(rh === 'ren' ? 'rs_impact' : 'sm_hit'),
              sc =
                (e.boss ? 0.8 : e.heavy ? 1.3 : 1) *
                (p.form ? 1.15 : 1) *
                (registered ? 325 / (this.scene.textures.get(hkey).getSourceImage().width || 325) : 1);
            this.pool.spawn({
              ...this.vtint(),
              key: hkey,
              x: e.x,
              y: e.y - 8,
              depth: 11,
              life: 0.2,
              blend: 'add',
              s0: sc * (rh === 'ren' ? 0.12 : 0.13),
              s1: sc * (rh === 'ren' ? 0.26 : 0.27),
              a0: 1,
              a1: 0,
              rot: rnd() * 6.28,
            });
            if (e.heavy || e.kill) {
              if (e.heavy || e.boss || !state.party) kick(this.scene.cameras.main, e.boss ? 120 : 80, e.boss ? 0.003 : 0.0018, reduced);
              if (e.heavy && !e.boss)
                this.pool.spawn({
                  key: b14Key('shock_ring'),
                  x: e.x,
                  y: e.y + 10,
                  depth: 3.9,
                  life: 0.26,
                  blend: 'add',
                  tint: hcol,
                  s0: 0.2,
                  s1: 0.7,
                  a0: 0.7,
                  a1: 0,
                });
            }
            continue;
          }
          if (bursts <= 3) this.impacts.hitFx(p.form, e.x, e.y - 8, Math.atan2(e.y - p.y, e.x - p.x), reduced);
          this.pool.spawn({
            key: k('hit'),
            x: e.x,
            y: e.y - 8,
            depth: 11,
            life: 0.18,
            blend: 'normal',
            s0: s * 0.5,
            s1: s * (solar ? 1.4 : 1.2),
            a0: 1,
            a1: 0,
            rot: rnd() * 6.28,
          });
          if (!reduced && !e.boss && bursts <= 3)
            for (let i = 0, n = e.heavy ? 4 : 2; i < n; i++) {
              const a = rnd() * 6.28,
                v = 90 + rnd() * 90;
              this.pool.spawn({
                key: vfxKey(`debris${(rnd() * 4) | 0}`, solar),
                x: e.x,
                y: e.y - 8,
                depth: 11,
                life: 0.28,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v - 40,
                ay: 380,
                s0: 0.45,
                s1: 0.2,
                a0: 1,
                a1: 0,
                rot: rnd() * 6,
                spin: 8,
              });
            }
          if (e.heavy || e.kill) {
            if (e.heavy || e.boss || !state.party) kick(this.scene.cameras.main, e.boss ? 120 : 80, e.boss ? 0.003 : 0.0018, reduced);
            if (e.heavy && !e.boss)
              this.pool.spawn({
                key: b14Key('shock_ring'),
                x: e.x,
                y: e.y + 10,
                depth: 3.9,
                life: 0.26,
                blend: 'add',
                tint: solar ? 0xffc83c : 0x9fe8ff,
                s0: 0.2,
                s1: 0.7,
                a0: 0.7,
                a1: 0,
              });
          }
        }
      } else if (e.kind === 'revive') {
        // Second Wind: a warm white-gold ring out to the shove radius, distinct from the cyan/solar Impact Pulse and from a damage hit
        this.pool.spawn({
          key: b14Key('shock_ring'),
          x: e.x,
          y: e.y + 10,
          depth: 5.5,
          life: 0.5,
          blend: 'add',
          tint: 0xfff0c0,
          s0: 0.2,
          s1: 1.9,
          a0: 0.9,
          a1: 0,
        });
        this.pool.spawn({
          key: b14Key('glint'),
          x: e.x,
          y: e.y - 10,
          depth: 11.3,
          life: 0.4,
          blend: 'add',
          tint: 0xfff6d8,
          s0: 0.5,
          s1: 1.4,
          a0: 1,
          a1: 0,
        });
        kick(this.scene.cameras.main, 180, 0.003, reduced);
      } else if (e.kind === 'xp') {
        this.pool.spawn({
          key: vfxKey('spark', false),
          x: e.x,
          y: e.y,
          depth: 4.5,
          life: 0.2,
          blend: 'add',
          s0: 0.15,
          s1: 0.4,
          a0: 0.9,
          a1: 0,
          rot: rnd(),
        });
      } else if (e.kind === 'pulse') {
        if (p.form === 3) this.impacts.spawnApexImpact(e.x, e.y, p.qRadius * 1.25, reduced);
        else this.impacts.spawnImpact(e.x, e.y, p.qRadius * (solar ? 1.25 : 1), solar, reduced);
      } else if (e.kind === 'dash') {
        if (registered) {
          /* a registered hero draws her own dash (silhouettes in her hair colour); never another hero's streaks */
        } else if (mine) this.dashes.spawnHeroDash(e.x, e.y, p.dashDx, p.dashDy, hk, p.form >= 1, reduced);
        else this.dashes.spawnDashStart(e.x, e.y, p.dashDx, p.dashDy, solar, reduced, still);
      }
    }
    // dash: a streak/afterimage ribbon is laid behind Kai while he moves
    if (p.dashRemaining > 0 && running && !reduced && !registered) {
      this.trailClock += dt;
      while (this.trailClock >= DASH_TRAIL_STEP) {
        this.trailClock -= DASH_TRAIL_STEP;
        const len = Math.hypot(p.dashDx, p.dashDy) || 1,
          ux = p.dashDx / len,
          uy = p.dashDy / len,
          ang = Math.atan2(uy, ux),
          side = (rnd() - 0.5) * 22;
        const cx = p.x - uy * side,
          cy = p.y - 6 + ux * side;
        if (mine) {
          this.pool.spawn({
            ...this.vtint(),
            key: hk(rh === 'ren' ? 'rs_dashlines' : 'sm_dashlines'),
            x: cx,
            y: cy,
            depth: 9.2,
            life: 0.22,
            blend: 'add',
            ox: 1,
            oy: 0.5,
            rot: ang,
            s0: p.form ? 0.2 : 0.16,
            s1: p.form ? 0.13 : 0.1,
            a0: 0.9,
            a1: 0,
          });
          if (p.form && !reduced)
            this.pool.spawn({
              ...this.vtint(),
              key: hk(rh === 'ren' ? 'rs_afterimage' : 'sm_afterimage'),
              x: cx,
              y: cy,
              depth: 9.15,
              life: 0.26,
              blend: 'add',
              ox: 1,
              oy: 0.5,
              rot: ang,
              s0: 0.17,
              s1: 0.1,
              a0: 0.8,
              a1: 0,
            });
          continue;
        }
        this.pool.spawn({
          ...silver,
          key: k('dash_lines'),
          x: cx,
          y: cy,
          depth: 9.2,
          life: 0.2,
          blend: still ? 'add' : 'normal',
          ox: 1,
          oy: 0.5,
          rot: ang,
          s0: solar ? 0.78 : 0.62,
          s1: solar ? 0.5 : 0.4,
          a0: 0.9,
          a1: 0,
        });
        if (solar)
          this.pool.spawn({
            key: vfxKey(`mote${(rnd() * 3) | 0}`, true),
            x: cx,
            y: cy,
            depth: 9.1,
            life: 0.3,
            blend: 'add',
            ox: 1,
            oy: 0.5,
            rot: ang + (rnd() - 0.5) * 0.6,
            vx: -ux * 60,
            vy: -uy * 60 - 20,
            s0: 0.9,
            s1: 0.4,
            a0: 1,
            a1: 0,
          });
      }
    } else this.trailClock = 0;
    this.pool.update(dt);
  }

  /** Ren / Sora dash start: hero-coloured crescent, speed lines and ground dust; transformed dashes are larger and add the ring/afterimage layer. */
  vexNow = false;
  private vexForm = 0;
  private f2Tint: { main: number; ghost: number } | null = null;
  tintOf() {
    return this.f2Tint ?? vexTint(this.vexForm);
  }
  vtint(): { tint?: number } {
    return this.vexNow ? { tint: this.tintOf().main } : {};
  }

  destroy() {
    this.pool.destroy();
  }
}
