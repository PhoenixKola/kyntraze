/** Resolving hits and running the turn order until a hero may act again. */
import type { TimingGrade, Actor, AbilityDef, BattleState, HitExtra, Intent, ReactionInput } from './types';
import { formDef, statusMul, marked, statOf, emit, actorOf, alive, opposing, rand, statusWith, clampRes, delayTo } from './actors';
import { RULES, reactionMul } from './rules';
import { driveGain, groundFactor, perfectGift } from './ground';
import { enemyDef, has, abilitiesOf } from './options';
import {
  weakness,
  apply,
  breakBy,
  settle,
  pickNext,
  detonate,
  emitResource,
  chooseIntent,
  pickTarget,
  dropStatus,
  support,
  applyStatus,
  addLink,
  checkPhase,
  endOverdrive,
  exitForm,
} from './effects';
import { STATUSES, ABILITIES } from '../content/index';

/* ------------------------------------------------------------------ hit math */
export interface Mods {
  crit: boolean;
  timing: TimingGrade;
  guard: boolean;
  react: number;
}
export const PLAIN: Mods = { crit: false, timing: 'ok', guard: false, react: 1 };
/** Everything that depends on who is striking whom: form, passives, ability bonuses and statuses. */
export function matchup(src: Actor, tgt: Actor, ab: AbilityDef): number {
  const f = formDef(src),
    aimed = !!tgt.intent?.targets.includes(src.id);
  let m =
    (f?.dmg ?? 1) *
    (formDef(tgt)?.taken ?? 1) *
    statusMul(src, 'dmgMul') *
    statusMul(tgt, 'takenMul') *
    (ab.kind === 'attack' ? statusMul(src, 'basicMul') : 1);
  if (ab.kind !== 'attack') m *= statusMul(tgt, 'techTaken');
  if (f?.passive === 'fury') m *= 1 + RULES.passive.furyMax * (1 - src.hp / src.maxHp);
  if (f?.passive === 'hunter' && (aimed || marked(tgt))) m *= RULES.passive.hunter;
  if (ab.bonus && (ab.bonus.when === 'aimedAtMe' ? aimed : marked(tgt))) m *= ab.bonus.mul;
  if (ab.bossMul && tgt.side === 'enemy' && enemyDef(tgt).boss) m *= ab.bossMul;
  if (src.side === 'hero' && src.odLeft > 0) m *= RULES.od.dmg;
  if (has(src, 'weakness') && weakness(tgt, ab.element) > 1) m *= RULES.perk.weakness;
  if (has(src, 'opener') && !src.mem?.struck) m *= RULES.perk.opener;
  if (has(src, 'executioner') && tgt.hp <= tgt.maxHp * RULES.perk.executionerAt) m *= RULES.perk.executioner;
  if (has(src, 'momentum')) m *= 1 + RULES.perk.momentum * Math.min(RULES.perk.momentumMax, src.mem?.run ?? 0);
  if (has(src, 'markmaster') && tgt.statuses.some(st => STATUSES[st.id].kind !== 'buff')) m *= RULES.perk.markmaster;
  if (has(src, 'finisher') && ab.kind === 'ultimate') m *= RULES.perk.finisher;
  if (has(tgt, 'laststand') && tgt.hp < tgt.maxHp * RULES.perk.laststandAt) m *= RULES.perk.laststand;
  return m;
}
/** What gets through a foe's armour and, for a core, the shield its living parts hold up. */
export function guardFactor(s: BattleState, tgt: Actor): number {
  if (tgt.side !== 'enemy') return 1;
  const d = enemyDef(tgt);
  const armour = d.armor && !tgt.brk?.exposed ? d.armor : 1;
  if (!s.actors.some(x => x.partOf === tgt.id && !x.ko)) return armour;
  const stages =
    (d.phases ?? [])
      .slice(0, tgt.phase)
      .reverse()
      .find(q => q.shielded !== undefined)?.shielded ??
    d.shielded ??
    1;
  return armour * stages;
}
/** One hit: max(1, round(stat * coef * 100/(100+DEF) * matchup * weakness * crit * timing * guard * reaction * exposed)). */
export function calcHit(src: Actor, tgt: Actor, ab: AbilityDef, coef: number, m: Mods, through = 1): number {
  if (through <= 0) return 0;
  const v =
    statOf(src, ab.stat) *
    coef *
    (100 / (100 + Math.max(0, tgt.stats.def))) *
    matchup(src, tgt, ab) *
    weakness(tgt, ab.element) *
    (m.crit ? (has(src, 'keen') ? RULES.perk.keen : RULES.crit) : 1) *
    (m.timing === 'perfect' ? RULES.perfectAttack * (has(src, 'precision') ? RULES.perk.precision : 1) : 1) *
    (m.guard ? (has(tgt, 'bulwark') ? RULES.perk.bulwark : RULES.guard.mul) : 1) *
    m.react *
    (tgt.brk?.exposed ? RULES.expose : 1) *
    through;
  return Math.max(1, Math.round(v));
}
export function damage(
  s: BattleState,
  src: Actor,
  tgt: Actor,
  ab: AbilityDef,
  coef: number,
  m: Mods,
  idx: number,
  of: number,
  extra: HitExtra & { reaction?: string } = {},
): number {
  if (tgt.ko) return 0;
  const weak = weakness(tgt, ab.element);
  const through = guardFactor(s, tgt) * groundFactor(s, tgt, ab, weak, m.react < 1);
  return apply(s, src.id, tgt, calcHit(src, tgt, ab, coef, m, through), {
    crit: m.crit && through > 0,
    weak: weak > 1 ? 1 : weak < 1 ? -1 : 0,
    idx,
    of,
    guard: m.guard,
    ...extra,
  });
}
export function breakHit(s: BattleState, src: Actor, tgt: Actor, ab: AbilityDef, scale = 1) {
  const open = !!tgt.brk?.exposed;
  breakBy(s, tgt, ab.breakPower * (formDef(src)?.breakMul ?? 1) * (has(src, 'breaker') ? RULES.perk.breaker : 1) * scale, ab.element);
  if (open || !tgt.brk?.exposed || src.ko || !has(src, 'afterglow')) return;
  src.energy = clampRes(src.energy + RULES.perk.afterglow, RULES.energyMax);
  src.drive = clampRes(src.drive + RULES.perk.afterglow, RULES.driveMax);
  emitResource(s, src);
}
/** Runs the clock forward until a decision is needed (a hero command or a defensive reaction) or the battle is decided. */
export function advance(s: BattleState): void {
  for (let guard = 0; guard < 2000; guard++) {
    if (settle(s)) return;
    const a = pickNext(s);
    if (!a) return;
    s.tick = Math.max(s.tick, a.nextAct);
    s.stats.turns++;
    emit(s, { t: 'turn_start', actor: a.id });
    for (const st of a.statuses.filter(x => STATUSES[x.id].delayed?.at === 'start')) if (!a.ko) detonate(s, a, st);
    if (a.ko) continue;
    if (a.side === 'hero') {
      if (a.guard) {
        a.guard = false;
        emit(s, { t: 'guard', actor: a.id, on: false });
      }
      s.active = a.id;
      s.phase = 'command';
      s.stats.rounds++;
      emitResource(s, a);
      return;
    }
    if (!enemyTurn(s, a)) return;
  }
  throw new Error('battle did not settle');
}
export function enemyTurn(s: BattleState, a: Actor): boolean {
  if (a.stagger) {
    a.stagger = false;
    emit(s, { t: 'stagger', actor: a.id });
    finishAction(s, a, null, RULES.staggerDelay);
    return true;
  }
  let intent: Intent | null = a.intent;
  if (!intent) {
    chooseIntent(s, a);
    intent = a.intent;
  }
  if (!intent) return true;
  const ab = ABILITIES[intent.ability],
    own = !!ab.friendly || ab.target === 'self' || !!ab.summon;
  let targets = intent.targets.filter(id => !actorOf(s, id).ko);
  if (!targets.length || (ab.target !== 'all' && targets.length !== intent.targets.length)) {
    targets = pickTarget(s, a, ab);
    a.intent = { ability: ab.id, targets };
    emit(s, { t: 'intent', actor: a.id, ability: ab.id, targets, retarget: true });
  }
  if (ab.target === 'all') targets = (own ? alive(s, a.side) : opposing(s, a)).map(x => x.id);
  if (!targets.length) return true;
  s.actionSeq++;
  const crit = rand(s) < a.stats.crit;
  a.acted++;
  if (a.queued === ab.id) a.queued = null;
  if (ab.once) a.spent.push(ab.id);
  emit(s, { t: 'action', actor: a.id, ability: ab.id, targets, kind: ab.kind, actionId: s.actionSeq });
  for (const id of ab.drops ?? []) dropStatus(s, a, id);
  if (!own && ab.hits.length && ab.reaction?.length) {
    s.pending = { actor: a.id, ability: ab.id, targets, crit, actionId: s.actionSeq, kinds: ab.reaction };
    s.phase = 'reaction';
    emit(s, { t: 'reaction_prompt', actor: a.id, ability: ab.id, targets, kinds: ab.reaction });
    return false;
  }
  if (own) support(s, a, ab, targets);
  else resolveEnemy(s, a, ab, targets, crit, { kind: 'none', grade: 'none' });
  finishAction(s, a, ab);
  return true;
}
/** how much harder a mimic's blow lands for copying the last thing it saw (1 = an ordinary move) */
export const echoScale = (s: BattleState, ab: AbilityDef) =>
  ab.mimic && s.echo
    ? Math.min(RULES.mimicCap, s.echo.coef * ab.mimic) /
      Math.max(
        0.01,
        ab.hits.reduce((t, h) => t + h.coef, 0),
      )
    : 1;
export function resolveEnemy(s: BattleState, a: Actor, ab: AbilityDef, targets: string[], crit: boolean, r: ReactionInput) {
  const eligible = r.kind === 'standard' || r.kind === 'none' || (ab.reaction ?? []).includes(r.kind);
  const kind = eligible ? r.kind : 'none',
    grade = eligible ? r.grade : 'none',
    mul = reactionMul(kind, grade);
  const tgts = targets.map(id => actorOf(s, id));
  if (ab.reaction?.length) emit(s, { t: 'reaction', kind, grade, mul, targets });
  // who slips this action entirely: an evade status (spent now), or the Stillfire passive when it is ready
  const evading = new Set<string>(),
    perfected = new Set<string>();
  for (const t of tgts) {
    if (t.ko) continue;
    const st = statusWith(t, 'evade');
    if (st) {
      evading.add(t.id);
      dropStatus(s, t, st.id);
    } else if (formDef(t)?.passive === 'evasion' && !((t.cooldowns._evasion ?? 0) > 0)) {
      evading.add(t.id);
      perfected.add(t.id);
      t.cooldowns._evasion = RULES.passive.evasionEvery;
    }
  }
  const hurt = new Set<string>(),
    guarded = new Set<string>(),
    reached = new Set<string>();
  // a mimic strikes with what it just watched
  const copied = echoScale(s, ab),
    used: AbilityDef = ab.mimic && s.echo ? { ...ab, element: s.echo.element } : ab;
  ab.hits.forEach((h, i) => {
    for (const t of tgts) {
      if (t.ko) continue;
      if (t.guard) guarded.add(t.id);
      if (mul === 0 || evading.has(t.id)) {
        emit(s, { t: 'dodged', source: a.id, target: t.id, idx: i, ...(evading.has(t.id) ? { evade: true } : {}) });
        continue;
      }
      reached.add(t.id);
      const d = damage(
        s,
        a,
        t,
        used,
        h.coef * copied,
        { crit, timing: 'ok', guard: t.guard, react: mul },
        i,
        ab.hits.length,
        kind === 'none' ? {} : { reaction: `${kind}:${grade}` },
      );
      if (d > 0) hurt.add(t.id);
    }
  });
  for (const id of guarded) {
    const t = actorOf(s, id);
    if (t.guard) {
      t.guard = false;
      emit(s, { t: 'guard', actor: t.id, on: false });
    }
  }
  for (const id of reached) {
    const t = actorOf(s, id);
    if (t.ko) continue;
    for (const st of ab.status ?? []) if (st.to !== 'self') applyStatus(s, a, t, st.id, s.actionSeq, st.stacks ?? 1);
    if (ab.drain) {
      t.energy = clampRes(t.energy - ab.drain, RULES.energyMax);
      emitResource(s, t);
    }
  }
  for (const st of ab.status ?? []) if (st.to === 'self' && !a.ko) applyStatus(s, a, a, st.id, s.actionSeq, st.stacks ?? 1);
  if (ab.queues && !a.ko) a.queued = ab.queues;
  for (const id of hurt) {
    const t = actorOf(s, id);
    if (t.mem?.run) t.mem.run = 0;
    if (!t.ko) {
      t.drive = clampRes(t.drive + driveGain(s, RULES.hitDrive), RULES.driveMax);
      if (t.form > 0 && t.odLeft === 0) t.od = clampRes(t.od + RULES.od.onHit, RULES.odMax);
      if (t.arts) t.ult = clampRes(t.ult + RULES.ult.onHit, RULES.ult.max);
      emitResource(s, t);
    }
  }
  if (grade === 'perfect') {
    const t = tgts.find(x => !x.ko);
    if (t) {
      addLink(s, t, RULES.link.edge);
      perfectGift(s, t);
      emitResource(s, t);
    }
  }
  counters(s, a, tgts, kind === 'parry' && grade === 'perfect', perfected);
}
/** Answers to a hostile action: each targeted hero counters at most once (its stance, or the Stillfire echo); a perfect parry grants one ordinary counter if nobody else answered it that way. Counters never trigger anything further. */
export function counters(s: BattleState, a: Actor, tgts: Actor[], parried: boolean, perfected: Set<string>) {
  let parryUsed = false;
  for (const t of tgts) {
    const edge = has(t, 'counterstrike') ? RULES.perk.counterstrike : 1;
    const st = statusWith(t, 'stance');
    if (t.ko) continue;
    const basic = abilitiesOf(s, t)[0];
    if (basic?.kind !== 'attack') continue;
    if (st) {
      const d = STATUSES[st.id].stance!;
      dropStatus(s, t, st.id);
      for (let i = 0; i < d.hits && !a.ko; i++)
        damage(s, t, a, basic, d.coef * edge * (parried ? RULES.perfectParryStance : 1), PLAIN, i, d.hits, { counter: true });
      if (!a.ko) {
        breakBy(s, a, d.breakPower * (parried ? RULES.perfectParryStance : 1), basic.element);
        if (parried && formDef(t)?.passive === 'hunter') applyStatus(s, t, a, 'oath', s.actionSeq);
        checkPhase(s, a);
      }
      parryUsed = true;
      continue;
    }
    if (a.ko) continue;
    if (perfected.has(t.id)) {
      damage(s, t, a, basic, RULES.passive.evasionCounter * edge, PLAIN, 0, 1, { counter: true });
      checkPhase(s, a);
      continue;
    }
    if (parried && !parryUsed) {
      parryUsed = true;
      damage(
        s,
        t,
        a,
        basic,
        RULES.react.counterCoef * edge * (formDef(t)?.passive === 'riposte' ? RULES.passive.riposte : 1),
        PLAIN,
        0,
        1,
        {
          counter: true,
        },
      );
      breakHit(s, t, a, basic, 0.5);
      checkPhase(s, a);
    }
  }
}
/** End-of-action bookkeeping shared by heroes and foes: cooldowns, statuses, break exposure, form drain, delay, next intent. */
export function finishAction(s: BattleState, a: Actor, ab: AbilityDef | null, delayOverride?: number, entering = false) {
  if (a.famCd > 0) a.famCd--;
  if (a.odLeft > 0 && ab?.kind !== 'overdrive') {
    if (a.odLeft === 1) endOverdrive(s, a, 'spent');
    else a.odLeft--;
  }
  const delay = delayOverride ?? ab?.delay ?? 1;
  if (a.ko) {
    settle(s);
    return;
  }
  // cooldowns: the one just set does not tick on its own cast
  for (const k of Object.keys(a.cooldowns))
    if (k !== ab?.id && a.cooldowns[k] > 0) {
      a.cooldowns[k]--;
      if (a.cooldowns[k] === 0) emit(s, { t: 'cooldown', actor: a.id, ability: k, n: 0 });
    }
  if (ab && ab.cooldown > 0) {
    a.cooldowns[ab.id] = ab.cooldown;
    emit(s, { t: 'cooldown', actor: a.id, ability: ab.id, n: ab.cooldown });
  }
  // statuses count the owner's own turns, never the turn they were applied in
  for (const st of [...a.statuses]) {
    const d = STATUSES[st.id];
    if (!a.statuses.includes(st) || (st.appliedAt === s.actionSeq && st.source === a.id)) continue;
    if (d.pulse)
      for (const f of opposing(s, a)) {
        damage(
          s,
          a,
          f,
          { ...ABILITIES[abilitiesOf(s, a)[0]?.id ?? 'guard'], kind: 'technique', stat: d.pulse.stat, element: d.pulse.element },
          d.pulse.coef,
          PLAIN,
          0,
          1,
          { pulse: true },
        );
        checkPhase(s, f);
      }
    if (d.regen && a.hp < a.maxHp) {
      const gain = Math.min(a.maxHp - a.hp, Math.round(a.maxHp * d.regen));
      a.hp += gain;
      emit(s, { t: 'mend', actor: a.id, amount: gain, hp: a.hp });
    }
    if (d.dot) {
      const dmg = Math.max(1, Math.round(st.power * d.dot.coef * (100 / (100 + a.stats.def))));
      apply(s, st.source, a, dmg, { crit: false, weak: 0, idx: 0, of: 1, guard: false, dot: true });
      if (a.ko) {
        settle(s);
        return;
      }
      emit(s, { t: 'status', actor: a.id, id: st.id, op: 'tick', stacks: st.stacks, turns: st.turns - 1 });
    }
    st.turns--;
    if (st.turns <= 0) {
      if (d.delayed?.at === 'end') {
        detonate(s, a, st);
        if (a.ko) {
          settle(s);
          return;
        }
      } else dropStatus(s, a, st.id);
    }
  }
  if (s.field === 'burning' && !a.guard && !a.partOf) {
    const share = a.side === 'enemy' && enemyDef(a).boss ? RULES.field.burnBoss : RULES.field.burn,
      dmg = Math.min(a.hp - 1, Math.round(a.maxHp * share));
    if (dmg > 0) apply(s, a.id, a, dmg, { crit: false, weak: 0, idx: 0, of: 1, guard: false, dot: true });
  }
  if (a.brk) {
    if (a.brk.resist > 0) a.brk.resist--;
    if (a.brk.exposed) {
      a.brk.exposeTurns--;
      if (a.brk.exposeTurns <= 0) {
        a.brk.exposed = false;
        a.brk.cur = a.brk.max;
        a.brk.resist = enemyDef(a).boss ? 1 : 0;
        emit(s, { t: 'expose_end', actor: a.id });
      }
    }
  }
  if (a.form > 0 && !entering) {
    const f = formDef(a);
    if (f) {
      a.drive = clampRes(a.drive - Math.round(f.drain * (has(a, 'enduring') ? 0.75 : 1)), RULES.driveMax);
      a.formLeft--;
      if (a.drive <= 0 || a.formLeft <= 0) exitForm(s, a, a.formLeft <= 0 ? 'limit' : 'drain');
    }
  }
  a.nextAct = s.tick + delayTo(a, delay);
  emitResource(s, a);
  if (a.side === 'enemy' && !a.stagger) {
    a.intent = null;
    chooseIntent(s, a);
  }
  settle(s);
}
