import type { GameState } from './GameState';
import type { AbilityEventKind } from './abilityEvents';
import { RULES } from '../core/Rules';
import { COMET } from '../content/cometheart';
import { APEX } from '../content/stillfire';
import { isBoss } from '../content/enemies';
import { slideMove } from './CollisionSystem';
import { cancelCast } from './castControl';
import { ASCEND } from '../content/heroKits';
import { VEX_REVEAL } from '../content/vexCombat';
import { ASH } from '../content/renEclipse';
import { SERA } from '../content/soraSeraph';
import { clearHero } from './HeroSystem';
import { b22Emit } from '../b22/state';
import { activeRegistry } from '../characters/resolve';
/** Rush form policy per hero: which forms may start now, the reveal timing / event ids / knock-back of each form, how Drive drains, how a form ends and
 * how many reveals the player has seen. A hero registers one policy (this module and `registerFormPolicy` are the local extension point); an
 * unregistered hero fails loudly instead of inheriting Kai's or Vex's rules. Forms are ordered authored stages 1..n; there is no fixed ceiling. */
export interface FormTiming {
  dur: number;
  breakAt: number;
  commitAt: number;
}
export interface FormEvents {
  start: AbilityEventKind;
  break: AbilityEventKind;
  commit: AbilityEventKind;
  end: AbilityEventKind;
}
export interface FormKnock {
  knockRadius: number;
  knockPush: number;
  stagger: number;
}
export interface FormPolicy {
  choices(state: GameState): number[];
  revealKey(form: number): string;
  /** reveal timing of the cinematic that ends in `form` */
  cinema(form: number, first: boolean): FormTiming;
  events(form: number): FormEvents;
  knock(form: number): FormKnock;
  /** Drive per second while `form` is active */ drain(form: number): number;
  /** the form commits at once with no reveal (Kai's Flarebound) */ instant?(form: number): boolean;
  /** the first reveal of this form also plays an omen beat at 0.9 s */ omen?(form: number): boolean;
  /** how many reveals of `form` have been played (drives the first / repeat cinematic) */ seen: {
    get(s: GameState, form: number): number;
    bump(s: GameState, form: number): void;
  };
  /** the form runs out: presentation event, cooldown, local clean-up */ end(s: GameState): void;
}
const POLICIES = new Map<string, FormPolicy>();
export function registerFormPolicy(hero: string, p: FormPolicy) {
  if (POLICIES.has(hero)) throw new Error(`form policy for "${hero}" is already registered`);
  POLICIES.set(hero, p);
}
export const hasFormPolicy = (hero: string) => POLICIES.has(hero);
/** a bare test state has no hero: it is Kai, as GameState defaults */
export const policyOf = (hero: string | undefined): FormPolicy => {
  const p = POLICIES.get(hero ?? 'kai');
  if (!p) throw new Error(`Rush: no form policy registered for hero "${hero}"`);
  return p;
};
/** B23: one reveal event per form at the real commit moment (same frame as the sprite / stats change); the renderer and audio read it by id (advancedFx / b22Sfx). */
export const emitReveal = (s: GameState) => {
  const k = policyOf(s.hero).revealKey(s.player.form);
  if (k) b22Emit(s.b22, `reveal_${k}`, s.player.x, s.player.y, { n: 150 });
};

function emit(s: GameState, kind: AbilityEventKind, x: number, y: number, n?: number) {
  s.abilityEvents.push({ id: s.nextId++, kind, x, y, n });
  if (s.abilityEvents.length > 24) s.abilityEvents.splice(0, s.abilityEvents.length - 24);
}
/** Every form F could start right now (ascending). Flarebound needs 65 % Drive, Cometheart a FULL gauge after the Warden, Stillfire Apex a FULL gauge when the save has it (no time gate). */
export function formChoices(state: GameState): number[] {
  const p = state.player;
  if (state.phase !== 'running' || state.cinema || p.formCooldown > 0 || p.hp <= 0) return [];
  return policyOf(state.hero).choices(state);
}
/** The forms a plain tap can pick between: Flarebound drops out when a full-Drive form is available (the B12 rule), but stays in the selector. */
const primary = (c: number[]) => (c.some(f => f > 1) ? c.filter(f => f > 1) : c);
/** The form a tap would start: the explicit pick if it is ready, else the highest ready one; null if nothing is ready. */
export function selectedForm(state: GameState): number | null {
  const c = formChoices(state);
  if (!c.length) return null;
  const pk = state.selector.pick;
  return pk && c.includes(pk) ? pk : primary(c).at(-1)!;
}
export function activateForm(state: GameState, want?: number) {
  const p = state.player,
    pol = policyOf(state.hero); /** an explicit stage that is not offered right now is refused, never substituted by another form */
  const offered = formChoices(state);
  if (want && !offered.includes(want)) return false;
  const which = want || selectedForm(state);
  if (!which) return false;
  state.selector.pick = which;
  state.selector.open = false;
  if (pol.instant?.(which)) {
    p.form = which;
    p.invulnerable = Math.max(p.invulnerable, 0.5);
    emitReveal(state);
    state.impacts.push({ id: state.nextId++, kind: 'form', x: p.x, y: p.y, ttl: 0.5, life: 0.5 });
    return true;
  }
  // the whole sim freezes for the reveal; the form itself commits at `commitAt` so the art, the stats and the effects agree.
  const first = pol.seen.get(state, which) === 0,
    c = pol.cinema(which, first);
  state.cinema = {
    t: 0,
    dur: c.dur,
    breakAt: c.breakAt,
    commitAt: c.commitAt,
    first,
    from: p.form,
    to: which,
    broke: false,
    committed: false,
  };
  state.cast = null;
  state.sphere = null;
  p.dashRemaining = 0;
  p.vx = 0;
  p.vy = 0;
  if (state.hero !== 'kai') clearHero(state);
  emit(state, pol.events(which).start, p.x, p.y, first ? 1 : 0);
  return true;
}
/** Seconds the selector may stay open before it cancels itself (the sim is frozen meanwhile). */
export const SELECTOR_MAX = 4;
/** F: one ready form starts at once; several open the selector immediately (the sim freezes while it is open). A press while it is open confirms the highlighted card, so a quick double-tap of F starts the remembered form. Only press edges matter. */
export function formInput(s: GameState, down: boolean, wasDown: boolean) {
  if (!down || wasDown) return;
  const c = formChoices(s);
  if (!c.length) return;
  if (s.selector.open) {
    activateForm(s, s.selector.pick || undefined);
    return;
  }
  if (c.length === 1) {
    activateForm(s);
    return;
  }
  s.selector.open = true;
  s.selector.held = 0;
  s.selector.step = 0;
  s.selector.pick = selectedForm(s) ?? c.at(-1)!;
}
export interface SelectorCmd {
  pick?: number;
  move?: number;
  confirm?: boolean;
  cancel?: boolean;
  fEdge?: boolean;
}
/** One tick while the selector is open: only its own input runs, the run itself does not advance. */
export function updateSelector(s: GameState, dt: number, cmd: SelectorCmd) {
  const sel = s.selector,
    c = formChoices(s);
  if (c.length < 2) {
    sel.open = false;
    return;
  }
  sel.held += dt;
  if (cmd.cancel || sel.held >= SELECTOR_MAX) {
    sel.open = false;
    return;
  }
  if (cmd.pick && cmd.pick >= 1 && cmd.pick <= c.length) {
    activateForm(s, c[cmd.pick - 1]);
    return;
  }
  if (cmd.move) {
    const cur = Math.max(0, c.indexOf(sel.pick));
    sel.pick = c[(cur + (cmd.move > 0 ? 1 : -1) + c.length) % c.length];
    sel.held = 0;
  }
  if (cmd.confirm || cmd.fEdge) activateForm(s, sel.pick || undefined);
}
/** The id a used form is recorded under in run statistics. The four shipped heroes keep their historical ids (Kai 1-3, Ren 10, Sora 11, Vex 12-13); a hero authored later records `1000 + 10 x release order + form`, which can never collide with them. */
export function formRecordId(hero: string, f: number): number {
  if (hero === 'kai') return f;
  if (hero === 'ren') return 10;
  if (hero === 'sora') return 11;
  if (hero === 'vex') return 11 + f;
  return 1000 + 10 * (activeRegistry().get(hero)?.order ?? 0) + f;
}
/** a played reveal counts as seen (also used when a reveal is skipped by a stage transfer) */
export function finishReveal(s: GameState, to: number) {
  policyOf(s.hero).seen.bump(s, to);
}
/** One frozen-world tick of the cinematic. Nothing else in the sim advances while this runs (see Simulation.step). */
export function updateCinema(s: GameState, dt: number) {
  const c = s.cinema;
  if (!c) return;
  const p = s.player,
    pol = policyOf(s.hero),
    K = pol.knock(c.to),
    ev = pol.events(c.to);
  c.t += dt;
  if (pol.omen?.(c.to) && c.first && !c.broke && c.t >= 0.9 && c.t - dt < 0.9) emit(s, 'form3_omen', p.x, p.y);
  if (!c.broke && c.t >= c.breakAt) {
    c.broke = true;
    emit(s, ev.break, p.x, p.y);
    for (const e of s.enemies) {
      if (e.hp <= 0 || isBoss(e.kind)) continue;
      const dx = e.x - p.x,
        dy = e.y - p.y,
        d = Math.hypot(dx, dy);
      if (d > K.knockRadius + e.radius) continue;
      const k = 1 - (d / (K.knockRadius + e.radius)) * 0.6,
        dir = d < 1 ? { x: 0, y: 1 } : { x: dx / d, y: dy / d };
      for (let i = 0; i < 5; i++) slideMove(e, dir.x * K.knockPush * k * 4, dir.y * K.knockPush * k * 4, 0.05);
      e.stagger = Math.max(e.stagger, K.stagger);
    }
  }
  if (!c.committed && c.t >= c.commitAt) {
    c.committed = true;
    p.form = c.to;
    p.drive = 100;
    emit(s, ev.commit, p.x, p.y);
    emitReveal(s);
  }
  if (c.t >= c.dur - 1e-9) {
    if (!c.committed) {
      c.committed = true;
      p.form = c.to;
      p.drive = 100;
    }
    s.cinema = null;
    pol.seen.bump(s, c.to);
    p.invulnerable = Math.max(p.invulnerable, 0.5);
  }
}

// ---- the four shipped policies (logic moved verbatim from the former hero ladder) ----
const KAI_EV = (f: number): FormEvents =>
  f === 3
    ? { start: 'form3_start', break: 'form3_break', commit: 'form3_commit', end: 'form3_end' }
    : { start: 'form2_start', break: 'form2_break', commit: 'form2_commit', end: 'form2_end' };
const ASC_EV: FormEvents = { start: 'ascend_start', break: 'ascend_break', commit: 'ascend_commit', end: 'ascend_end' };
const clearBuild = (s: GameState) => {
  s.hx.brands = [];
  s.hx.traces = [];
};
const timing = (c: { cinemaFirst: FormTiming; cinemaRepeat: FormTiming }, first: boolean) => (first ? c.cinemaFirst : c.cinemaRepeat);
registerFormPolicy('kai', {
  revealKey: f => ['', 'flare', 'comet', 'still'][f] ?? '',
  choices(state) {
    const p = state.player,
      r: number[] = [];
    if (p.form === 0 && p.drive >= RULES.formCharge) r.push(1);
    if (state.cometUnlocked && p.form < 2 && p.drive >= COMET.charge - 1e-6) r.push(2);
    if (state.apexUnlocked && p.form !== 3 && state.time >= state.apexGate && p.drive >= APEX.charge - 1e-6) r.push(3);
    return r;
  },
  cinema: (f, first) => timing(f === 3 ? APEX : COMET, first),
  events: KAI_EV,
  knock: f => (f === 3 ? APEX : COMET),
  drain: f => (f === 3 ? APEX.drainPerSecond : f === 2 ? COMET.drainPerSecond : RULES.formDrainPerSecond),
  instant: f => f === 1,
  omen: f => f === 3,
  seen: {
    get: (s, f) => (f === 3 ? s.apexSeen : s.cometSeen),
    bump: (s, f) => {
      if (f === 3) s.apexSeen++;
      else s.cometSeen++;
    },
  },
  end(s) {
    const p = s.player;
    if (p.form === 1) {
      p.form = 0;
      p.formCooldown = RULES.formCooldown * s.mods.formCd;
      return;
    }
    if (p.form === 3) {
      emit(s, 'form3_end', p.x, p.y);
      p.form = 0;
      p.formCooldown = APEX.cooldown * s.mods.formCd;
      p.vx = 0;
      p.vy = 0;
      if (s.cast && s.cast.kind === 'rift' && !s.cast.released) cancelCast(s); // an unreleased charge dies with the form (its cooldown stays spent)
      return;
    }
    emit(s, 'form2_end', p.x, p.y);
    p.form = 0;
    p.formCooldown = COMET.cooldown * s.mods.formCd;
  },
});
registerFormPolicy('vex', {
  revealKey: f => `vex${f}`, // B22: Vex has Riftbound and Voidheart Exile
  choices(state) {
    const p = state.player,
      r: number[] = [],
      f = state.b22.vex.forms;
    if (p.form === 0 && p.drive >= ASCEND.charge - 1e-6) {
      if (f[0]) r.push(1);
      if (f[1]) r.push(2);
    }
    return r;
  },
  cinema: (f, first) => (f === 2 && first ? VEX_REVEAL.first : timing(ASCEND, first)),
  events: () => ASC_EV,
  knock: () => ASCEND,
  drain: f => ASCEND.vex.drain[Math.min(1, f - 1)],
  seen: {
    get: (s, f) => s.vexSeen[f - 1],
    bump: (s, f) => {
      s.vexSeen[f - 1]++;
      s.heroFormSeen++;
    },
  },
  end(s) {
    const p = s.player;
    emit(s, 'ascend_end', p.x, p.y);
    p.form = 0;
    p.formCooldown = ASCEND.cooldown * s.mods.formCd;
    clearBuild(s);
  },
});
/** B19: Ren / Sora have Base + one transformation (+ a second once earned) */
const oneAscension =
  (second: (s: GameState) => boolean): FormPolicy['choices'] =>
  state => {
    const p = state.player,
      r: number[] = [];
    if (state.heroFormUnlocked && p.form === 0 && p.drive >= ASCEND.charge - 1e-6) {
      r.push(1);
      if (second(state)) r.push(2);
    }
    return r;
  };
interface EclipseKit {
  cinemaFirst: FormTiming;
  cinemaRepeat: FormTiming;
  knockRadius: number;
  knockPush: number;
  stagger: number;
  drain: number;
  cooldown: number;
}
function twoAscension(
  key: string,
  base: { drain: number },
  K2: EclipseKit,
  f2: (s: GameState) => boolean,
  ev2: FormEvents,
  seen2: { get(s: GameState): number; bump(s: GameState): void },
): FormPolicy {
  return {
    revealKey: f => (f === 2 ? `${key}2` : key),
    choices: oneAscension(f2),
    cinema: (f, first) => timing(f === 2 ? K2 : ASCEND, first),
    events: f => (f === 2 ? ev2 : ASC_EV),
    knock: f => (f === 2 ? K2 : ASCEND),
    drain: f => (f === 2 ? K2.drain : base.drain),
    seen: {
      get: (s, f) => (f === 2 ? seen2.get(s) : s.heroFormSeen),
      bump: (s, f) => {
        if (f === 2) seen2.bump(s);
        else s.heroFormSeen++;
      },
    },
    end(s) {
      const p = s.player,
        two = p.form === 2;
      emit(s, (two ? ev2 : ASC_EV).end, p.x, p.y);
      p.form = 0;
      p.formCooldown = (two ? K2.cooldown : ASCEND.cooldown) * s.mods.formCd;
      clearBuild(s);
    },
  };
}
registerFormPolicy(
  'ren',
  twoAscension(
    'ren',
    ASCEND.ren,
    ASH,
    s => s.renF2,
    { start: 'ash_start', break: 'ash_break', commit: 'ash_commit', end: 'ash_end' },
    {
      get: s => s.renSeen2,
      bump: s => {
        s.renSeen2++;
      },
    },
  ),
);
registerFormPolicy(
  'sora',
  twoAscension(
    'sora',
    ASCEND.sora,
    SERA,
    s => s.soraF2,
    { start: 'sera_start', break: 'sera_break', commit: 'sera_commit', end: 'sera_end' },
    {
      get: s => s.soraSeen2,
      bump: s => {
        s.soraSeen2++;
      },
    },
  ),
);

/** The default ordered-transformation policy for a hero authored after B64: stages 1..n in order, `unlocked(state, n)` gates each stage, reveal progress is keyed by hero and stage in `state.formSeen` (no per-hero GameState field), the generic ascend reveal events and the shared cinema timing. A hero with other timing or events passes a full custom FormPolicy instead. */
export interface AscensionSpec {
  hero: string;
  forms: number;
  revealKey?(form: number): string;
  unlocked?(s: GameState, form: number): boolean;
  drain: number | readonly number[];
  cooldown: number;
  /** authored reveal timing per form (default: the shared ascension timing) */ timing?(
    form: number,
    first: boolean,
  ): FormTiming /** presentation events per form (default: the shared ascend_* events) */;
  events?(form: number): FormEvents;
  knock?(form: number): FormKnock;
  omen?(form: number): boolean;
}
export function ascensionPolicy(spec: AscensionSpec): FormPolicy {
  const key = (f: number) => `${spec.hero}:${f}`;
  return {
    revealKey: spec.revealKey ?? (f => `${spec.hero}${f}`),
    choices(state) {
      const p = state.player,
        r: number[] = [];
      if (p.form === 0 && p.drive >= ASCEND.charge - 1e-6)
        for (let f = 1; f <= spec.forms; f++) if (!spec.unlocked || spec.unlocked(state, f)) r.push(f);
      return r;
    },
    cinema: (f, first) => spec.timing?.(f, first) ?? timing(ASCEND, first),
    events: f => spec.events?.(f) ?? ASC_EV,
    knock: f => spec.knock?.(f) ?? ASCEND,
    ...(spec.omen ? { omen: spec.omen } : {}),
    drain: f => (typeof spec.drain === 'number' ? spec.drain : spec.drain[Math.min(spec.drain.length - 1, f - 1)]),
    seen: {
      get: (s, f) => s.formSeen[key(f)] ?? 0,
      bump: (s, f) => {
        s.formSeen[key(f)] = (s.formSeen[key(f)] ?? 0) + 1;
      },
    },
    end(s) {
      const p = s.player,
        f = p.form;
      emit(s, spec.events?.(f).end ?? 'ascend_end', p.x, p.y);
      p.form = 0;
      p.formCooldown = spec.cooldown * s.mods.formCd;
      clearBuild(s);
    },
  };
}
