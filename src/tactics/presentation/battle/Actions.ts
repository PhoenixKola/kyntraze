import { extra } from './shared';
import { ABILITIES } from '../../content';
import type { AbilityDef, BattleEvent } from '../../core/types';
import { foeContact, heroContact, repeatSaves } from '../contact';
import { txCue } from '../audio';
import { enemyReset, foeStrike, foeSupport, foeWindup } from '../foeMoves';
import { retreat, type Ctx, type DodgeEv, type HitEv } from '../moves';
import { voiceFor } from '../sound';
import { heroMove } from '../stage';
import type { BattleScene } from '../BattleScene';

/** a blow whose result is still open: its hits wait here until the press is known */
interface Gate {
  open: boolean;
  asked: boolean;
  queue: (() => void)[];
  rest: BattleEvent[];
  done: Promise<void>;
  pass: (fn: () => void) => void;
}

const END_OF_GROUP = new Set(['turn_start', 'action', 'reaction_prompt', 'end', 'battle_start', 'intent']);

/** Plays one battle event after the other: moves, strikes and what they lead to. */
export class Actions {
  constructor(private readonly scene: BattleScene) {}

  /** first contacts seen, for contactTimes.ts */ readonly contacts: Record<string, number> = {};
  private carry: { ab: AbilityDef; actor: string; targets: string[] } | null = null;

  /* ------------------------------------------------------------------ playback */
  async play(evs: BattleEvent[]) {
    let i = 0;
    while (i < evs.length && !this.scene.dead) {
      const e = evs[i];
      if (e.t === 'turn_start') {
        this.scene.actingId = this.scene.foes.has(e.actor) ? e.actor : null;
        if (this.scene.foes.has(e.actor)) {
          this.scene.ctl.display.activeId = e.actor;
          this.scene.ctl.touch();
          await this.scene.wait(200);
        }
        i++;
        continue;
      }
      if (e.t === 'intent') {
        const d = this.scene.ctl.display.actors[e.actor];
        if (d) d.intent = { ability: e.ability, targets: e.targets };
        this.scene.ctl.touch();
        i++;
        continue;
      }
      if (e.t === 'reaction_prompt') {
        await this.cue(e);
        if (this.scene.ctl.settings.timing === 'auto') this.scene.ctl.cueStarted();
        i++;
        continue;
      }
      if (e.t === 'action' || e.t === 'reaction') {
        const j = this.groupEnd(evs, i + 1),
          group = evs.slice(i + 1, j);
        if (e.t === 'action') {
          await this.doAction(e, group, evs[j]?.t === 'reaction_prompt');
          if (evs[j]?.t !== 'reaction_prompt') await this.scene.wait(230);
        } else await this.doStrike(e, group);
        i = j;
        continue;
      }
      await this.scene.outcomes.applyAux(e);
      i++;
    }
  }
  private groupEnd(evs: BattleEvent[], from: number) {
    let j = from;
    while (j < evs.length && !END_OF_GROUP.has(evs[j].t)) j++;
    return j;
  }
  private readonly split = (group: BattleEvent[]) => {
    const hits = group.filter((x): x is HitEv | DodgeEv => (x.t === 'hit' && !extra(x)) || x.t === 'dodged');
    return { hits, aux: group.filter(x => !hits.includes(x as HitEv)), maxIdx: hits.reduce((m, h) => Math.max(m, h.idx), 0) };
  };
  private makeCtx(actor: string, ab: AbilityDef, targets: string[], group: BattleEvent[], gate?: Gate): Ctx {
    const h = this.scene.heroes.get(actor),
      land = (i: number | null) => {
        for (const q of ctx.hits)
          if ((i === null || q.idx === i) && !ctx.landed.has(q)) {
            ctx.landed.add(q);
            this.scene.outcomes.land(q);
          }
      },
      go = (i: number | null) => (gate ? gate.pass(() => land(i)) : land(i)),
      ctx: Ctx = {
        snd: voiceFor(ab.id, h?.hero ?? 'kai', h?.form ?? 0),
        actor,
        ab,
        targets,
        ...this.split(group),
        landed: new Set(),
        landIdx: i => go(i),
        landAll: () => go(null),
      };
    return ctx;
  }
  /** Holds a blow's hits until the press that decides them is known. `fill` puts the real result in place of the staged one. */
  private gate(kind: 'action' | 'reaction', key: string, saved: number, fill: (e: BattleEvent, group: BattleEvent[]) => void): Gate {
    const t0 = this.scene.stageT;
    let opened: () => void = () => undefined;
    const g: Gate = {
      open: false,
      asked: false,
      queue: [],
      rest: [],
      done: new Promise(res => {
        opened = res;
      }),
      pass: fn => {
        if (g.open) {
          fn();
          return;
        }
        g.queue.push(fn);
        if (g.asked) return;
        g.asked = true;
        this.contacts[key] = Math.round((this.scene.stageT - t0) / this.scene.sp + saved);
        this.scene.ctl.meet(() => {
          const evs = this.scene.ctl.pull(),
            i = evs.findIndex(e => e.t === kind),
            j = this.groupEnd(evs, i + 1);
          fill(evs[i], evs.slice(i + 1, j));
          g.rest = [...evs.slice(0, i), ...evs.slice(j)];
          g.open = true;
          for (const f of g.queue.splice(0)) f();
          opened();
        });
      },
    };
    return g;
  }
  /** opens the timing window so that its ring closes `est` scene-milliseconds from now */
  private windowIn(est: number, want: number, rise: number) {
    const t0 = this.scene.stageT,
      lead = Math.min(want, est);
    this.scene.time.delayedCall(Math.max(0, est - lead), () => {
      const p = this.scene.ctl.prompt;
      if (this.scene.dead || !p || p.live || p.met) return;
      const real = Math.max(140, est - (this.scene.stageT - t0));
      this.scene.ctl.cueStarted(real);
      if (!this.scene.ctl.paused) txCue('syn:tx_rise', rise, 600 / real);
    });
  }
  private get windowScale() {
    return this.scene.ctl.prompt?.scale ?? 1;
  }
  /** The player's strike: the move plays at once, and the press is judged on the blow itself. */
  async timedAction() {
    const evs = this.scene.ctl.forecast(),
      i = evs.findIndex(e => e.t === 'action'),
      e = evs[i] as Extract<BattleEvent, { t: 'action' }>,
      group = evs.slice(i + 1, this.groupEnd(evs, i + 1)),
      ab = ABILITIES[e.ability],
      hero = this.scene.hero(e.actor),
      again = this.scene.seen.has(`${hero.hero}:${ab.id}`),
      saved = repeatSaves(ab, again);
    const first = this.split(group).hits[0]?.target ?? e.targets.find(id => this.scene.foes.has(id)) ?? e.actor;
    this.scene.ctl.prompt!.targets = [first];
    const gate = this.gate('action', ab.id, saved, (_e, real) => Object.assign(ctx, this.split(real))),
      ctx = this.makeCtx(e.actor, ab, e.targets, group, gate);
    this.windowIn(heroContact(ab, again) * this.scene.sp, 520 * this.windowScale, 0.3);
    await this.heroAction(ctx, gate);
    await this.scene.wait(230);
    if (gate.rest.length) await this.play(gate.rest);
  }
  /** The foe's blow falls while the player answers it: the ring closes on the contact. */
  async timedStrike() {
    const c = this.carry,
      p = this.scene.ctl.prompt!;
    this.carry = null;
    if (!c) {
      this.scene.ctl.cueStarted();
      await this.scene.wait(300);
      this.scene.ctl.meet(() => undefined);
      return;
    }
    const evs = this.scene.ctl.forecast(),
      i = evs.findIndex(e => e.t === 'reaction'),
      group = evs.slice(i + 1, this.groupEnd(evs, i + 1)),
      foe = this.scene.foe(c.actor),
      key = `${this.scene.defOf(c.actor)}:${c.ab.id}`,
      est = foeContact(this.scene.defOf(c.actor), c.ab.id) * this.scene.sp,
      lead = 640 * p.scale;
    this.scene.hopping.clear();
    const at = this.scene.viewPos(p.targets[0]);
    void this.scene.screen.focus(
      (foe.x + at.x * 2) / 3,
      at.y - 10,
      this.scene.ctl.settings.reduced ? 1.03 : p.targets.length > 1 ? 1.07 : 1.15,
      lead / this.scene.sp,
    );
    this.windowIn(Math.max(est, lead), lead, 0.75);
    if (lead > est) await this.scene.wait((lead - est) / this.scene.sp);
    const gate = this.gate('reaction', key, 0, (e, real) => {
        Object.assign(ctx, this.split(real));
        this.scene.fb.verdict(e as Extract<BattleEvent, { t: 'reaction' }>);
      }),
      ctx = this.makeCtx(c.actor, c.ab, c.targets, group, gate);
    await foeStrike(this.scene, ctx);
    ctx.landAll();
    await gate.done;
    await this.finishAux(ctx);
    await this.endFoe(c.actor);
    if (gate.rest.length) await this.play(gate.rest);
  }
  private async heroAction(ctx: Ctx, gate?: Gate) {
    this.scene.actingId = ctx.actor;
    const h = this.scene.hero(ctx.actor);
    this.scene.ctl.setSkippable(true);
    await heroMove(this.scene, ctx);
    ctx.landAll();
    await gate?.done;
    await this.finishAux(ctx);
    this.scene.outcomes.endCount();
    h.airY = null;
    if (!h.ko) {
      if (Math.abs(h.spr.x - h.bx) > 4 || Math.abs(h.spr.y - h.by) > 4) await retreat(this.scene, h);
      else h.idle();
    }
    h.spr.setFlipX(false);
    await this.scene.screen.unfocus();
    this.scene.actingId = null;
    this.scene.fb.settle();
    this.scene.ctl.setSkippable(false);
  }
  private async doAction(e: Extract<BattleEvent, { t: 'action' }>, group: BattleEvent[], prompts: boolean) {
    const ab = ABILITIES[e.ability],
      ctx = this.makeCtx(e.actor, ab, e.targets, group);
    if (this.scene.heroes.has(e.actor)) {
      await this.heroAction(ctx);
      return;
    }
    this.scene.actingId = e.actor;
    await foeWindup(this.scene, ctx);
    if (prompts) {
      this.carry = { ab, actor: e.actor, targets: e.targets };
      return;
    }
    if (ab.friendly || ab.target === 'self' || ab.summon) await foeSupport(this.scene, ctx);
    else await foeStrike(this.scene, ctx);
    ctx.landAll();
    await this.finishAux(ctx);
    await this.endFoe(e.actor);
  }
  private async endFoe(id: string) {
    this.scene.outcomes.endCount();
    await enemyReset(this.scene, id);
    this.scene.fb.settle();
    this.scene.actingId = null;
  }
  /** the second half of a telegraphed foe action when defence is automatic */
  private async doStrike(e: Extract<BattleEvent, { t: 'reaction' }>, group: BattleEvent[]) {
    const c = this.carry;
    this.carry = null;
    if (!c) {
      for (const x of group) await this.scene.outcomes.applyAux(x);
      return;
    }
    this.scene.fb.verdict(e);
    const ctx = this.makeCtx(c.actor, c.ab, c.targets, group);
    await foeStrike(this.scene, ctx);
    ctx.landAll();
    await this.finishAux(ctx);
    await this.endFoe(c.actor);
  }
  private async finishAux(ctx: Ctx) {
    for (const x of ctx.aux) await this.scene.outcomes.applyAux(x);
  }

  /* ------------------------------------------------------------------ event application */
  private async cue(e: Extract<BattleEvent, { t: 'reaction_prompt' }>) {
    this.scene.fb.cue(e);
    await this.scene.wait(90);
  }
}
