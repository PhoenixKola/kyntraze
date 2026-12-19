/** Glue between the pure engine and everything that shows it. Owns the battle, hands the presenter ordered events in batches, runs the timing windows on the presenter's monotonic clock (frame-driven, frozen by pause / blur), and keeps a *display* model that the scene advances as each event lands so the HUD never runs ahead of the animation. No Phaser, no DOM. */
import { ABILITIES, STATUSES } from '../content';
import { abilitiesOf, actorOf, createBattle, extraAbilities, needsTarget, preview, projectQueue, react, restore, serialize, submit, whyNot, type BattleOptions } from '../core/engine';
import { RULES, gradeAttack, gradeReaction, timingScale } from '../core/rules';
import type { BattleEvent, BattleState, Command, Grade, ReactionKind, TimingGrade } from '../core/types';

export type BattlePace = 'cinematic' | 'standard' | 'quick';
export interface TacticsSettings { timing: 'standard' | 'extended' | 'auto'; quick: boolean; reduced: boolean; /** presentation speed; older saves only carry `quick` */ pace?: BattlePace }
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
export interface Prompt { kind: 'reaction' | 'attack'; live: boolean; elapsed: number; total: number; scale: number; kinds: ReactionKind[]; cmd?: Command; targets: string[] }
/** A screen-space moment the HUD draws over the stage: a portrait cut-in or the verdict on a timed press. Presentation only. */
export interface Overlay { n: number; kind: 'cutin' | 'stamp'; title: string; sub?: string; hero?: string; form?: number; tint?: string; grade?: 'perfect' | 'good' | 'miss'; ms: number }
export interface Result { outcome: 'won' | 'lost'; turns: number; damageDealt: number; damageTaken: number; perfects: number; seed: number }

export interface ControllerHooks { onSafe?: (json: string, state: BattleState) => void; onOver?: (r: Result, state: BattleState) => void }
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
  private overlays = 0;
  /** the presenter marks a hero action as skippable; a skip only hurries the animation: every event still lands in order and no prompt is skipped */
  skippable = false;
  skipping = false;
  version = 0;
  private cueSeen = false;
  /** enemies the UI is aiming at (the scene draws the reticle) */ hoverTargets: string[] = [];
  /** where each fighter stands on the 1280 x 720 stage (feet), so targets can be picked on the fighters themselves */ spots: Record<
    string,
    { x: number; y: number; w: number; h: number }
  > = {};
  private cursor = 0;
  private listeners = new Set<() => void>();
  private lastAt = 0;
  private overSent = false;
  constructor(
    readonly encounter: string,
    readonly seed: number,
    public settings: TacticsSettings,
    opts: BattleOptions & { restore?: BattleState } = {},
    private hooks: ControllerHooks = {},
  ) {
    this.state = opts.restore ?? createBattle(encounter, seed, opts);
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
    if (this.mode !== 'presenting' || !this.skippable || this.skipping || this.paused) return;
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
          seed: this.seed,
        };
        this.hooks.onOver?.(this.result, s);
      }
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
  /** The cue became visible: the defensive window starts now (auto mode answers at once with the standard defence). */
  cueStarted() {
    this.skippable = false;
    this.skipping = false;
    if (this.mode === 'presenting' && this.state.phase === 'reaction') {
      this.cueSeen = true;
      return;
    } // the cue played inside the batch that is still being shown
    const p = this.prompt;
    if (this.mode !== 'reaction' || !p || p.live) return;
    if (this.settings.timing === 'auto') {
      this.resolveReaction('standard', 'standard');
      return;
    }
    p.live = true;
    p.elapsed = 0;
    this.lastAt = performance.now();
    this.touch();
  }
  /** Frame clock from the presenter. Paused or hidden games do not advance a window. */
  tick(dtMs: number) {
    this.lastAt = performance.now();
    const p = this.prompt;
    if (!p || !p.live || this.paused) return;
    p.elapsed += Math.min(dtMs, 50);
    if (p.kind === 'reaction' && p.elapsed > p.total + 90) this.resolveReaction('dodge', 'miss');
    else if (p.kind === 'attack' && p.elapsed > p.total + 160) this.finishAttackPrompt(null);
  }
  private elapsedNow(): number {
    const p = this.prompt!;
    return p.elapsed + (this.paused ? 0 : Math.min(performance.now() - this.lastAt, 50));
  }
  pressReaction(kind: ReactionKind) {
    const p = this.prompt;
    if (this.mode !== 'reaction' || !p || !p.live || this.paused) return;
    this.resolveReaction(kind, gradeReaction(this.elapsedNow(), p.scale));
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
        live: true,
        elapsed: 0,
        total: RULES.window.attackClose * sc,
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
    if (this.mode !== 'timing' || !this.prompt || this.paused) return;
    this.finishAttackPrompt(this.elapsedNow());
  }
  cancelTiming() {
    if (this.mode !== 'timing') return;
    this.mode = 'command';
    this.prompt = null;
    this.touch();
  }
  private finishAttackPrompt(ms: number | null) {
    const p = this.prompt;
    if (this.mode !== 'timing' || !p?.cmd) return;
    const g: TimingGrade = gradeAttack(ms, p.scale);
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
