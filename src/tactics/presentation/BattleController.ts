/** Glue between the pure engine and everything that shows it. Owns the battle, hands the presenter ordered events in batches, runs the timing windows on the presenter's monotonic clock (frame-driven, frozen by pause / blur), and keeps a *display* model that the scene advances as each event lands so the HUD never runs ahead of the animation. No Phaser, no DOM. */
import { ABILITIES, STATUSES } from '../content';
import { createBattle, preview, projectQueue, react, submit, type PreviewTarget } from '../core/engine';
import { createDrill, nextBlow, type DrillMove } from '../core/drill';
import { restore, serialize } from '../core/save';
import { abilitiesOf, extraAbilities, needsTarget, whyNot } from '../core/options';
import { blankTiming, noteTiming, type Timing } from './timing';
import { actorOf, type BattleOptions } from '../core/actors';
import { RULES, gradeAttack, gradeReaction, timingScale } from '../core/rules';
import type { BattleEvent, BattleState, Command, Grade, ReactionKind, TimingGrade } from '../core/types';

export type BattlePace = 'cinematic' | 'standard' | 'quick';
export interface TacticsSettings {
  timing: 'standard' | 'extended' | 'auto';
  quick: boolean;
  reduced: boolean /** presentation speed; older saves only carry `quick` */;
  pace?: BattlePace;
}
export const DEFAULT_SETTINGS: TacticsSettings = { timing: 'standard', quick: false, reduced: false, pace: 'standard' };
export const paceOf = (s: TacticsSettings): BattlePace => s.pace ?? (s.quick ? 'quick' : 'standard');
/** Multiplier on every presentation duration. Standard is deliberately a little slower than the raw choreography so each action can be read. */
export const PACE_SCALE: Record<BattlePace, number> = { cinematic: 1.45, standard: 1.2, quick: 0.62 };
export type UiMode = 'loading' | 'presenting' | 'command' | 'timing' | 'reaction' | 'over';
export interface ActorView {
  id: string;
  hp: number;
  maxHp: number;
  energy: number;
  drive: number;
  od: number;
  /** Overdrive actions left */ odLeft: number;
  ult: number;
  arts: boolean;
  form: number;
  guard: boolean;
  ko: boolean;
  statuses: { id: string; turns: number; stacks: number }[];
  brk: { cur: number; max: number; exposed: boolean } | null;
  intent: { ability: string; targets: string[] } | null;
}
/** One timed press. `centre` is the moment the blow lands: the presenter opens the window `lead` ms before that and reports the real contact with `meet`. */

export interface Prompt {
  kind: 'reaction' | 'attack';
  live: boolean;
  elapsed: number;
  total: number;
  centre: number;
  lead: number;
  scale: number;
  kinds: ReactionKind[];
  cmd?: Command;
  targets: string[] /** pressed, waiting for the blow to land */;
  answer?: Answer /** the blow is landing now */;
  met?: () => void;
}
export interface Answer {
  kind: ReactionKind | 'strike';
  grade: Grade | TimingGrade /** which side of the beat a press fell on; none = no press at all */;
  off: 'early' | 'late' | 'on' | 'none';
}
/** how long after contact a press still counts */
const LATE = { attack: RULES.window.attackPerfect / 2, reaction: 120 } as const;
/** A screen-space moment the HUD draws over the stage: a portrait cut-in or the verdict on a timed press. Presentation only. */
export interface Overlay {
  n: number;
  kind: 'cutin' | 'stamp';
  title: string;
  sub?: string;
  hero?: string;
  form?: number;
  tint?: string;
  grade?: 'perfect' | 'good' | 'miss';
  ms: number;
}
export interface Result {
  outcome: 'won' | 'lost';
  turns: number;
  damageDealt: number;
  damageTaken: number;
  perfects: number;
  /** how the answers to blows were timed */ timing: Timing;
  seed: number;
}

export interface ControllerHooks {
  onSafe?: (json: string, state: BattleState) => void;
  onOver?: (r: Result, state: BattleState) => void;
}
export class BattleController {
  state: BattleState;
  mode: UiMode = 'loading';
  prompt: Prompt | null = null;
  result: Result | null = null;
  message = '';
  paused = false;
  display: {
    actors: Record<string, ActorView>;
    queue: { actor: string; tick: number }[];
    activeId: string | null;
    link: number;
    items: Record<string, number>;
  } = { actors: {}, queue: [], activeId: null, link: 0, items: {} };
  cutin: Overlay | null = null;
  stamp: Overlay | null = null;
  private readonly timing = blankTiming();
  private overlays = 0;
  /** the presenter marks a hero action as skippable; a skip only hurries the animation: every event still lands in order and no prompt is skipped */
  skippable = false;
  skipping = false;
  version = 0;
  private cueSeen = false;
  /** a scene plays the blow and reports its contact; without one a press resolves at once */ staged = false;
  /** the presenter's reaction to a press, the moment it happens */ onAnswer: ((a: Answer, targets: string[]) => void) | null = null;
  /** what the armed command would do to each foe, drawn on their bars */ aim: Record<string, PreviewTarget> = {};
  /** enemies the UI is aiming at (the scene draws the reticle) */ hoverTargets: string[] = [];
  /** where each fighter stands on the 1280 x 720 stage (feet), so targets can be picked on the fighters themselves */ spots: Record<
    string,
    { x: number; y: number; w: number; h: number }
  > = {};
  private cursor = 0;
  private listeners = new Set<() => void>();
  private lastAt = 0;
  private overSent = false;
  /** the timing trainer: which attack comes, and how the last answer fell */
  drill: (DrillMove & { blows: number; beats: number; last: { ms: number; kind: ReactionKind; grade: Grade } | null }) | null = null;
  constructor(
    readonly encounter: string,
    readonly seed: number,
    public settings: TacticsSettings,
    opts: BattleOptions & { restore?: BattleState; drill?: DrillMove } = {},
    private hooks: ControllerHooks = {},
  ) {
    if (opts.drill) this.drill = { ...opts.drill, blows: 0, beats: 0, last: null };
    this.state =
      opts.restore ??
      (opts.drill ? createDrill(encounter, seed, opts.party?.[0] ?? 'kai', opts.drill) : createBattle(encounter, seed, opts));
    if (opts.restore) this.cursor = this.state.evSeq;
    for (const a of this.state.actors) this.display.actors[a.id] = this.viewOf(a.id);
    this.display.link = this.state.link;
    this.display.items = { ...this.state.items };
  }
  /** Snapshot of one actor straight from the engine (used at the start and to resync after a restore). */
  viewOf(id: string): ActorView {
    const a = actorOf(this.state, id);
    return {
      id,
      hp: a.hp,
      maxHp: a.maxHp,
      energy: a.energy,
      drive: a.drive,
      od: a.od,
      odLeft: a.odLeft,
      ult: a.ult,
      arts: a.arts,
      form: a.form,
      guard: a.guard,
      ko: a.ko,
      statuses: a.statuses.map(s => ({ id: s.id, turns: s.turns, stacks: s.stacks })),
      brk: a.brk ? { cur: a.brk.cur, max: a.brk.max, exposed: a.brk.exposed } : null,
      intent: a.intent ? { ...a.intent } : null,
    };
  }
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  touch() {
    this.version++;
    for (const l of this.listeners) l();
  }
  announce(o: Omit<Overlay, 'n'>): number {
    const full = { ...o, n: ++this.overlays };
    if (o.kind === 'cutin') this.cutin = full;
    else this.stamp = full;
    this.touch();
    return full.n;
  }
  clearAnnounce(n: number) {
    let hit = false;
    if (this.cutin?.n === n) {
      this.cutin = null;
      hit = true;
    }
    if (this.stamp?.n === n) {
      this.stamp = null;
      hit = true;
    }
    if (hit) this.touch();
  }
  setSkippable(on: boolean) {
    if (this.skippable === on && (on || !this.skipping)) return;
    this.skippable = on;
    if (!on) this.skipping = false;
    this.touch();
  }
  requestSkip() {
    const early = this.mode === 'timing' && !this.prompt?.live;
    if ((this.mode !== 'presenting' && !early) || !this.skippable || this.skipping || this.paused) return;
    this.skipping = true;
    this.cutin = null;
    this.touch();
  }
  /** The scene calls this once its assets are ready: the opening events start playing. */
  ready() {
    if (this.mode !== 'loading') return;
    this.mode = 'presenting';
    this.touch();
  }
  /** Events not yet played, oldest first. */
  pull(): BattleEvent[] {
    const out = this.state.events.filter(e => e.seq >= this.cursor);
    if (out.length) this.cursor = out[out.length - 1].seq + 1;
    return out;
  }
  hasEvents() {
    return this.state.events.some(e => e.seq >= this.cursor);
  }
  /** events the presenter has not taken yet (without taking them) */
  unseen(): BattleEvent[] {
    return this.state.events.filter(e => e.seq >= this.cursor);
  }
  /** The scene finished playing a batch: decide what the player may do next. */
  presented() {
    if (this.mode !== 'presenting' || this.hasEvents()) return;
    const s = this.state;
    if (s.outcome) {
      this.mode = 'over';
      if (!this.overSent) {
        this.overSent = true;
        this.result = {
          outcome: s.outcome,
          turns: s.stats.turns,
          damageDealt: s.stats.damageDealt,
          damageTaken: s.stats.damageTaken,
          perfects: s.stats.perfects,
          timing: this.timing,
          seed: this.seed,
        };
        this.hooks.onOver?.(this.result, s);
      }
      this.touch();
      return;
    }
    if (this.drill && s.phase === 'command') {
      nextBlow(s, this.drill.ability);
      for (const a of s.actors) this.display.actors[a.id] = this.viewOf(a.id);
      this.touch();
      return;
    }
    this.display.queue = projectQueue(s);
    this.display.activeId = s.active;
    if (s.phase === 'reaction' && s.pending) {
      const sc = timingScale(this.settings.timing === 'extended' ? 'extended' : 'standard');
      this.mode = 'reaction';
      this.prompt = {
        kind: 'reaction',
        live: false,
        elapsed: 0,
        total: RULES.window.total * sc,
        centre: (RULES.window.total * sc) / 2,
        lead: (RULES.window.total * sc) / 2,
        scale: sc,
        kinds: s.pending.kinds,
        targets: s.pending.targets,
      };
    } else {
      this.mode = 'command';
      this.prompt = null;
      this.hooks.onSafe?.(serialize(s), s);
    }
    this.touch();
    if (this.mode === 'reaction' && this.cueSeen) {
      this.cueSeen = false;
      this.cueStarted();
    }
  }
  /** The cue became visible: the window opens, `lead` ms before the blow lands (auto mode answers at once with the standard defence). */
  cueStarted(lead?: number) {
    if (this.mode !== 'timing') {
      this.skippable = false;
      this.skipping = false;
    }
    if (this.mode === 'presenting' && this.state.phase === 'reaction') {
      this.cueSeen = true;
      return;
    } // the cue played inside the batch that is still being shown
    const p = this.prompt;
    if ((this.mode !== 'reaction' && this.mode !== 'timing') || !p || p.live) return;
    if (p.kind === 'reaction' && this.settings.timing === 'auto' && !this.drill) {
      this.resolveReaction('standard', 'standard');
      return;
    }
    p.live = true;
    p.lead = lead ?? p.centre;
    p.elapsed = p.centre - p.lead;
    this.lastAt = performance.now();
    this.touch();
  }
  /** Frame clock from the presenter. Paused or hidden games do not advance a window. */
  tick(dtMs: number) {
    this.lastAt = performance.now();
    const p = this.prompt;
    if (!p?.live || this.paused) return;
    p.elapsed += Math.min(dtMs, 50);
    if (this.staged) {
      if (!p.met) p.elapsed = Math.min(p.elapsed, p.centre);
      else if (p.elapsed > p.centre + LATE[p.kind] * p.scale)
        this.answer({ kind: p.kind === 'attack' ? 'strike' : 'dodge', grade: p.kind === 'attack' ? 'ok' : 'miss', off: 'none' });
      return;
    }
    if (p.kind === 'reaction' && p.elapsed > p.total + 90) this.resolveReaction('dodge', 'miss');
    else if (p.kind === 'attack' && p.elapsed > p.total + 160) this.finishAttackPrompt('ok');
  }
  private elapsedNow(): number {
    const p = this.prompt!,
      t = p.elapsed + (this.paused ? 0 : Math.min(performance.now() - this.lastAt, 50));
    return this.staged && !p.met ? Math.min(t, p.centre) : t;
  }
  /** The presenter's blow is touching its target. `then` runs as soon as the press is known: at once if it was already made, else after a short hold. */
  meet(then: () => void) {
    const p = this.prompt;
    if (!p || p.met) return then();
    if (!p.live) this.cueStarted(0);
    p.met = then;
    p.elapsed = p.centre;
    this.lastAt = performance.now();
    if (p.answer) this.settle(p.answer);
  }
  /** What the pending action does with a plain press, played on a copy: the presenter stages the blow from this before the real result exists. */
  forecast(): BattleEvent[] {
    const s = structuredClone(this.state),
      from = s.evSeq,
      cmd = this.prompt?.cmd;
    if (cmd) submit(s, { ...cmd, timing: 'ok' });
    else react(s, { kind: 'dodge', grade: 'miss' });
    return s.events.filter(e => e.seq >= from);
  }
  private answer(a: Answer) {
    const p = this.prompt;
    if (!p || p.answer) return;
    p.answer = a;
    noteTiming(this.timing, a);
    if (this.drill) {
      this.drill.blows++;
      if (a.off === 'on') this.drill.beats++;
      this.drill.last =
        a.off === 'none' ? null : { ms: Math.round(this.elapsedNow() - p.centre), kind: a.kind as ReactionKind, grade: a.grade as Grade };
    }
    this.onAnswer?.(a, p.targets);
    this.touch();
    if (p.met || !this.staged) this.settle(a);
  }
  private settle(a: Answer) {
    const p = this.prompt,
      then = p?.met;
    if (!p) return;
    if (p.kind === 'attack') this.finishAttackPrompt(a.grade === 'perfect' ? 'perfect' : 'ok');
    else this.resolveReaction(a.kind as ReactionKind, a.grade as Grade);
    then?.();
  }
  pressReaction(kind: ReactionKind) {
    const p = this.prompt;
    if (this.mode !== 'reaction' || !p || !p.live || this.paused) return;
    const t = this.elapsedNow(),
      grade = gradeReaction(t, p.scale);
    this.answer({ kind, grade, off: grade === 'perfect' ? 'on' : t < p.centre ? 'early' : 'late' });
  }
  private resolveReaction(kind: ReactionKind | 'standard', grade: Grade | 'standard') {
    if (this.mode !== 'reaction') return;
    this.prompt = null;
    this.mode = 'presenting';
    react(this.state, { kind, grade });
    this.touch();
  }
  /** The player picked a command. Damaging ones open the (optional, never punishing) attack timing ring first. */
  choose(cmd: Command): string | null {
    if (this.mode !== 'command' || !this.state.active) return 'Not your turn';
    const a = actorOf(this.state, this.state.active),
      ab = ABILITIES[cmd.ability];
    if (!ab) return 'Unknown command';
    const why = whyNot(this.state, a, ab, cmd.target, cmd.form) ?? (needsTarget(ab) && !cmd.target ? 'Needs a target' : null);
    if (why) {
      this.message = why;
      this.touch();
      return why;
    }
    const dmg =
      (ab.hits.length > 0 || (ab.status ?? []).some(x => STATUSES[x.id].delayed)) &&
      (ab.kind === 'attack' || ab.kind === 'technique' || ab.kind === 'signature' || ab.kind === 'ultimate' || ab.kind === 'link');
    if (dmg && this.settings.timing !== 'auto') {
      const sc = timingScale(this.settings.timing === 'extended' ? 'extended' : 'standard');
      this.mode = 'timing';
      this.prompt = {
        kind: 'attack',
        live: !this.staged,
        elapsed: 0,
        total: RULES.window.attackClose * sc,
        centre: RULES.window.attackClose * sc,
        lead: RULES.window.attackClose * sc,
        scale: sc,
        kinds: [],
        cmd,
        targets: cmd.target ? [cmd.target] : [],
      };
      this.lastAt = performance.now();
      this.touch();
      return null;
    }
    this.commit({ ...cmd, timing: 'ok' });
    return null;
  }
  pressAttack() {
    const p = this.prompt;
    if (this.mode !== 'timing' || !p?.live || this.paused) return;
    const t = this.elapsedNow(),
      grade = gradeAttack(t, p.scale);
    this.answer({ kind: 'strike', grade, off: grade === 'perfect' ? 'on' : t < p.centre ? 'early' : 'late' });
  }
  private finishAttackPrompt(g: TimingGrade) {
    const p = this.prompt;
    if (this.mode !== 'timing' || !p?.cmd) return;
    this.prompt = null;
    this.commit({ ...p.cmd, timing: g });
  }
  private commit(cmd: Command) {
    const r = submit(this.state, cmd);
    if (!r.ok) {
      this.message = r.reason ?? 'Illegal command';
      this.mode = 'command';
      this.prompt = null;
      this.touch();
      return;
    }
    this.mode = 'presenting';
    this.prompt = null;
    this.message = '';
    this.touch();
  }
  setPaused(p: boolean) {
    this.paused = p;
    this.lastAt = performance.now();
    this.touch();
  }
  abilities() {
    const s = this.state;
    return s.active ? abilitiesOf(s, actorOf(s, s.active)) : [];
  }
  /** the learned Ultimate, supplies and team techniques of whoever is choosing */
  extras() {
    const s = this.state;
    return s.active ? extraAbilities(s, actorOf(s, s.active)) : [];
  }
  preview(abilityId: string, target?: string, form?: number) {
    return this.state.active ? preview(this.state, this.state.active, abilityId, target, form) : null;
  }
  json() {
    return serialize(this.state);
  }
  static fromSnapshot(json: string, seed: number, settings: TacticsSettings, hooks: ControllerHooks) {
    const st = restore(json);
    return st ? new BattleController(st.encounter, seed, settings, { restore: st }, hooks) : null;
  }
}
