/** What a hit, a defence and a timed press feel like: the converging cue ring, the danger telegraph, the verdict stamp, parry clashes, barriers, dodges, hit-stop and each hero's own impact. It only dresses results the engine already decided. */
import { RULES } from '../core/rules';
import type { BattleEvent } from '../core/types';
import type { Answer, BattleController } from './BattleController';
import type { BattleScene } from './BattleScene';
import { hitKey } from './choreo';
import { MOMENT } from './sound';
import type { DodgeEv, HitEv, Pt } from './moves';
import type { HeroView } from './views';

type Reaction = Extract<BattleEvent, { t: 'reaction' }>;
const GOLD = 0xffd05a,
  TEAL = 0x4ff0dc,
  RED = 0xff5a4a;
export const RING = { from: 340, at: 104, past: 62 } as const;
/** The state of a timing press at `ms`: the same windows the rules grade with (presentation reads them, never the reverse). */
export function windowAt(kind: 'reaction' | 'attack', ms: number, scale: number): 'perfect' | 'good' | 'early' | 'late' {
  const w = RULES.window,
    centre = kind === 'reaction' ? (w.total * scale) / 2 : w.attackClose * scale,
    d = Math.abs(ms - centre);
  if (d <= ((kind === 'reaction' ? w.perfect : w.attackPerfect) * scale) / 2) return 'perfect';
  if (kind === 'reaction' && d <= (w.good * scale) / 2) return 'good';
  return ms < centre ? 'early' : 'late';
}

export class Feedback {
  private rings = new Map<string, { ring: Phaser.GameObjects.Sprite; mark: Phaser.GameObjects.Sprite }>();
  private warns: Phaser.GameObjects.Sprite[] = [];
  /** the player's answer to the strike now being shown */ private answer: (Reaction & { shown: Set<string> }) | null = null;
  private opening = false;
  constructor(
    private readonly sc: BattleScene,
    private readonly ctl: BattleController,
  ) {}

  /** the telegraph: a danger sigil under every hero in the line of fire */
  cue(e: Extract<BattleEvent, { t: 'reaction_prompt' }>) {
    this.clearWarnings();
    this.sc.say(MOMENT.cue);
    for (const id of e.targets) {
      const h = this.sc.heroes.get(id);
      if (!h) continue;
      const w = this.sc.fx.img('tf/fx_warn', h.x, h.y + 6, { w: 210, a: 0, depth: 4, keep: true });
      w.scaleY *= 0.3;
      this.warns.push(w);
      this.sc.tweens.add({ targets: w, alpha: { from: 0.95, to: 0.45 }, duration: this.sc.T(260), yoyo: true, repeat: -1 });
      this.sc.screen.float(h.x, h.y - 150, '!', { color: '#ff6a5a', size: 46, ms: 760 });
      void this.sc.fx.pulse('tf/fx_perfect', h.x + 8, h.y - 150, { w0: 40, w1: 150, ms: 420, tint: RED });
    }
  }
  private clearWarnings() {
    for (const w of this.warns) {
      this.sc.tweens.killTweensOf(w);
      w.destroy();
    }
    this.warns = [];
  }

  /** the converging ring, every frame of a live window: white while early, teal in the good beat, gold (and larger) on the perfect one */
  update() {
    const p = this.ctl.prompt,
      ids = !p?.live || p.answer ? [] : p.targets;
    for (const [id, r] of this.rings)
      if (!ids.includes(id)) {
        r.ring.destroy();
        r.mark.destroy();
        this.rings.delete(id);
      }
    if (!p) return;
    for (const id of ids) {
      const h = this.sc.heroes.get(id),
        f = this.sc.foes.get(id);
      if (h ? h.ko : !f || f.ko) continue;
      let r = this.rings.get(id);
      if (!r) {
        r = {
          ring: this.sc.fx.img('tf/fx_cue_ring', 0, 0, { w: RING.from, depth: 55, keep: true }),
          mark: this.sc.fx.img('tf/fx_cue_target', 0, 0, { w: RING.at, depth: 54, keep: true }),
        };
        this.rings.set(id, r);
      }
      const k = 1 + (p.elapsed - p.centre) / Math.max(1, p.lead),
        big = f ? Math.max(1, Math.min(1.9, f.cfg.w / 105)) : 1,
        size = big * (k <= 1 ? RING.from + (RING.at - RING.from) * k : Math.max(RING.past, RING.at + (RING.past - RING.at) * (k - 1) * 2));
      const state = windowAt(p.kind, p.elapsed, p.scale),
        c = h ? h.chest : f!.center;
      r.ring
        .setPosition(c.x, c.y)
        .setScale(size / r.ring.width)
        .setTint(state === 'perfect' ? GOLD : state === 'good' ? TEAL : 0xffffff)
        .setAlpha(state === 'late' ? Math.max(0, 1 - (k - 1) * 1.6) : Math.min(1, 0.45 + k * 0.55))
        .setAngle(k * 40);
      const pop = state === 'perfect' ? 1.22 : 1;
      r.mark
        .setPosition(c.x, c.y)
        .setScale((RING.at * big * pop) / r.mark.width)
        .setAlpha(state === 'perfect' ? 1 : 0.7)
        .setAngle(state === 'perfect' ? 45 : 0);
    }
  }

  /** the strike being shown carries this answer */
  verdict(e: Reaction) {
    this.clearWarnings();
    this.answer = { ...e, shown: new Set() };
    if (e.grade === 'standard') {
      this.sc.screen.stamp('GUARDED', 'damage ×0.7', 'good');
      this.sc.say(MOMENT.good);
    }
  }
  /** the verdict on a press, and the body's answer to it, the moment it is made */
  pressed(a: Answer, targets: string[]) {
    if (a.kind === 'strike') {
      if (a.grade === 'perfect') {
        this.perfectStrike(targets[0]);
        return;
      }
      if (a.off === 'none') return;
      const p = this.sc.viewPos(targets[0]);
      this.sc.screen.float(p.x, p.y - 74, a.off === 'early' ? 'EARLY' : 'LATE', { color: '#cfe3ea', size: 20, ms: 800 });
      return;
    }
    const perfect = a.grade === 'perfect',
      good = a.grade === 'good',
      parry = a.kind === 'parry';
    const title = perfect
      ? parry
        ? 'PERFECT PARRY'
        : 'PERFECT DODGE'
      : good
        ? parry
          ? 'PARRY'
          : 'DODGE'
        : a.off === 'none'
          ? 'HIT'
          : a.off === 'early'
            ? 'TOO EARLY'
            : 'TOO LATE';
    const sub = perfect
      ? parry
        ? 'damage ×0.25 · counter'
        : 'no damage'
      : good
        ? `damage ×0.7 · ${a.off === 'early' ? 'a little early' : 'a little late'}`
        : 'full damage';
    this.sc.screen.stamp(title, sub, perfect ? 'perfect' : good ? 'good' : 'miss');
    this.sc.say(perfect ? MOMENT.perfect : good ? MOMENT.good : MOMENT.miss);
    if (a.kind === 'dodge' && a.off !== 'none')
      for (const id of targets) {
        const h = this.sc.heroes.get(id);
        if (h && !h.ko) void this.sc.outcomes.dodgeHop(h);
      }
    for (const id of targets) {
      const h = this.sc.heroes.get(id);
      if (!h || h.ko) continue;
      if (perfect) {
        void this.sc.fx.pulse('tf/fx_cue_target', h.chest.x, h.chest.y, { w0: 110, w1: 300, ms: 360, tint: GOLD });
        this.sc.fx.blip('tf/fx_perfect', h.chest.x, h.chest.y, { w: 170 }, 320);
      }
      if (parry && a.off !== 'none') this.guardUp(h);
    }
  }
  /** the parry pose: the form's own guard clip where its rig has one (Vex), else the Tactics guard */
  private guardUp(h: HeroView) {
    if (h.has('Guard')) void h.play('Guard', { fps: 30, stopAt: h.contact('Guard') });
    else if (h.has('TxGuard')) void h.play('TxGuard', { fps: 22 }).then(() => h.idle());
  }
  /** a hero whose parry connected holds the guard instead of flinching */
  get parrying() {
    return this.answer?.kind === 'parry' && (this.answer.grade === 'perfect' || this.answer.grade === 'good');
  }
  /** the strike is over */
  settle() {
    this.answer = null;
    this.opening = false;
    this.clearWarnings();
  }
  /** a perfectly timed command: its first blow bites harder (to the eye; the damage is the engine's) */
  private perfectStrike(target: string) {
    const p = this.sc.viewPos(target);
    this.opening = true;
    this.sc.screen.stamp('PERFECT STRIKE', 'damage ×1.15', 'perfect');
    this.sc.say(MOMENT.strikePerfect);
    this.sc.fx.blip('tf/fx_perfect', p.x, p.y, { w: 220 }, 360);
    void this.sc.fx.pulse('tf/fx_cue_target', p.x, p.y, { w0: 100, w1: 280, ms: 340, tint: GOLD });
  }

  /** a hit landing: numbers are the scene's; this is the body language */
  hit(h: HitEv) {
    const foe = this.sc.foes.get(h.target),
      hero = this.sc.heroes.get(h.target),
      from = this.sc.heroes.get(h.source),
      tp = this.sc.viewPos(h.target),
      heavy = h.dmg >= 60;
    if (foe && h.immune) {
      this.sc.say(MOMENT.shielded);
      void this.sc.fx.pulse('bf/shield-block', tp.x - 20, tp.y, { w0: 50, w1: 150, ms: 340 });
      return;
    }
    if (foe) {
      this.sc.say(
        h.crit ? MOMENT.crit : foe.boss ? MOMENT.hitBoss : heavy ? MOMENT.hitHeavy : MOMENT.hitLight,
        1,
        0.96 + (h.seq % 5) * 0.02,
      );
      if (from && !h.dot) {
        const key = hitKey(from.hero),
          w = h.crit ? 190 : heavy ? 150 : 96;
        void this.sc.fx.pulse(key, tp.x + ((h.seq * 13) % 29) - 14, tp.y + ((h.seq * 7) % 31) - 15, {
          w0: w * 0.45,
          w1: w,
          ms: 240,
          rot: from.hero === 'vex' ? ((h.seq % 2) * 2 - 1) * 0.6 : ((h.seq % 7) - 3) * 0.25,
        });
        if (from.hero === 'ren' && heavy)
          void this.sc.fx.pulse('tf/fx_dust', foe.x, foe.y + 12, { w0: 90, w1: 210, ms: 380, a: 0.6, oy: 0.92, depth: 36 });
      }
      if (h.crit) {
        this.sc.fx.blip('tf/fx_perfect', tp.x, tp.y, { w: 170 }, 260);
        this.sc.screen.hitstop(70);
      } else if (heavy && !h.dot) this.sc.screen.hitstop(45);
      if (this.opening && from && !h.dot) {
        this.opening = false;
        void this.sc.fx.pulse('tf/fx_perfect', tp.x, tp.y, { w0: 90, w1: 300, ms: 340, tint: GOLD });
        this.sc.screen.hitstop(130);
        this.sc.screen.shake(180, 0.008);
      }
      if (!h.killed) foe.hurt(heavy ? 380 : 260);
      return;
    }
    if (!hero) return;
    const a = this.answer,
      first = !!a && !a.shown.has(h.target);
    a?.shown.add(h.target);
    const attacker = this.sc.foes.get(h.source),
      clash: Pt = { x: hero.chest.x + 52, y: hero.chest.y - 4 };
    if (a?.kind === 'parry' && (a.grade === 'perfect' || a.grade === 'good') && first) {
      const perfect = a.grade === 'perfect';
      this.sc.say(perfect ? MOMENT.parryPerfect : MOMENT.parryGood);
      this.sc.say(MOMENT.block);
      void this.sc.fx.pulse('tf/fx_parry', clash.x, clash.y, { w0: perfect ? 130 : 80, w1: perfect ? 400 : 220, ms: perfect ? 460 : 300 });
      this.sc.screen.hitstop(perfect ? 190 : 80);
      this.sc.screen.shake(220, perfect ? 0.01 : 0.005);
      if (perfect) {
        this.sc.screen.camFlash(110, 255, 230, 180);
        if (attacker) {
          attacker.hurt(420, true);
          void this.sc.tw(attacker.spr, { x: attacker.spr.x + 70, angle: 8 }, 150).then(() => this.sc.tw(attacker.spr, { angle: 0 }, 200));
        }
      }
      return;
    }
    if ((h.guard || a?.kind === 'standard') && first) {
      this.sc.say(MOMENT.block);
      void this.sc.fx.pulse('tf/fx_barrier', clash.x, hero.chest.y, { w0: 90, w1: 130, ms: 420 });
      this.sc.screen.hitstop(60);
    } else {
      this.sc.say(h.dot ? MOMENT.hitLight : MOMENT.hurt);
      if (!h.dot) void this.sc.fx.pulse('ef-hit-spark', hero.chest.x + 16, hero.chest.y, { w0: 50, w1: heavy ? 150 : 100, ms: 240 });
      if (a?.grade === 'miss' && first) {
        this.sc.screen.hitstop(80);
        this.sc.screen.hurtVignette();
      }
    }
  }
  /** a strike that found nothing */
  dodged(d: DodgeEv) {
    const h = this.sc.heroes.get(d.target);
    if (!h || d.idx > 0) return;
    const perfect = this.answer?.grade === 'perfect' || d.evade;
    this.sc.say(MOMENT.dodge);
    if (perfect) {
      for (let i = 0; i < 3; i++) this.sc.time.delayedCall(this.sc.T(i * 60), () => this.sc.fx.ghost(h, 380, 0x9fe8ff));
      this.sc.fx.streak({ x: h.x + 40, y: h.y - 70 }, { x: h.x - 190, y: h.y - 70 }, { w: 70, tint: 0x9fe8ff, ms: 300 });
      this.sc.screen.hitstop(130);
    }
  }
}
