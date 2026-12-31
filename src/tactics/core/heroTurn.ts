/** Carrying out a hero's command. */
import type { Actor, BattleState, AbilityDef, Command, TimingGrade, HitDef } from './types';
import { resolveTargets, defaultForm, hitPlan, enemyDef, partnersOf, neighbours, abilitiesOf, has } from './options';
import {
  emit,
  clampRes,
  heroDef,
  overdriveOf,
  actorOf,
  statusWith,
  rand,
  critChance,
  formDef,
  delayTo,
  alive,
  stacksOf,
  opposing,
} from './actors';
import { RULES } from './rules';
import { exitForm, applyStatus, dropStatus, apply, checkPhase, weakness, addLink, settle, emitResource, breakBy } from './effects';
import { damage, guardFactor, breakHit, PLAIN, finishAction } from './turns';
import { driveGain } from './ground';
import { STATUSES, ABILITIES, FAMILIARS } from '../content/index';

export const half = (a: Actor, v: number) => (a.form > 0 ? Math.floor(v / 2) : v);
export function perform(s: BattleState, a: Actor, ab: AbilityDef, cmd: Command) {
  s.actionSeq++;
  const targets = resolveTargets(s, a, ab, cmd.target),
    timing: TimingGrade = cmd.timing === 'perfect' ? 'perfect' : 'ok';
  emit(s, { t: 'action', actor: a.id, ability: ab.id, targets, kind: ab.kind, timing, actionId: s.actionSeq });
  if (ab.kind === 'link') {
    performLink(s, a, ab, targets, timing);
    return;
  }
  a.energy = clampRes(a.energy - ab.cost, RULES.energyMax);
  let entering = false;
  if (ab.kind === 'ultimate') a.ult = 0;
  if (ab.supply) {
    s.items[ab.supply] = Math.max(0, (s.items[ab.supply] ?? 0) - 1);
    emit(s, { t: 'supply', id: ab.supply, left: s.items[ab.supply] });
  }
  if (ab.kind === 'guard') {
    a.guard = true;
    emit(s, { t: 'guard', actor: a.id, on: true });
    if (has(a, 'bastion')) a.shield = Math.max(a.shield, Math.round(a.maxHp * RULES.perk.bastion));
    if (has(a, 'rally'))
      mend(
        s,
        alive(s, a.side).reduce((b, x) => (x.hp / x.maxHp < b.hp / b.maxHp ? x : b)),
        RULES.perk.rally,
      );
  }
  if (ab.kind === 'transform') {
    const id = cmd.form ?? defaultForm(a)!,
      next = heroDef(a).forms[id];
    a.drive = clampRes(a.drive - RULES.transform.cost, RULES.driveMax);
    a.form = next.id;
    a.formLeft = next.maxActs + (has(a, 'enduring') ? RULES.perk.enduring : 0);
    entering = true;
    emit(s, { t: 'form', actor: a.id, op: 'enter', form: next.id, reason: 'manual' });
  }
  if (ab.kind === 'revert') exitForm(s, a, 'manual');
  if (ab.kind === 'overdrive') {
    a.od = 0;
    a.odLeft = RULES.od.actions + (has(a, 'overflow') ? RULES.perk.overflow : 0);
    emit(s, { t: 'overdrive', actor: a.id, on: true, form: a.form });
    const o = overdriveOf(a);
    if (o?.onStart) applyStatus(s, a, a, o.onStart, s.actionSeq);
  }
  const tgts = targets.map(id => actorOf(s, id)),
    consumed = new Set<string>(),
    od = overdriveOf(a),
    foes = ab.target !== 'self' && ab.target !== 'ally' && ab.target !== 'fallen';
  const earned = ab.kind === 'attack' || ab.kind === 'technique' || ab.kind === 'signature';
  if (ab.restore) restoreWith(s, a, ab, tgts);
  // a foe that has stepped out of phase lets this whole action pass through it
  const missed = new Set<string>();
  if (ab.hits.length)
    for (const t of tgts) {
      const st = t.side !== a.side && statusWith(t, 'evade');
      if (st) {
        missed.add(t.id);
        dropStatus(s, t, st.id);
      }
    }
  if (ab.hits.length) {
    const crit = rand(s) < critChance(a),
      plan = hitPlan(ab, targets),
      dealt = new Map<string, number>(),
      reflect = new Map<string, number>();
    ab.hits.forEach((h, i) => {
      for (const id of plan[i]) {
        const t = actorOf(s, id);
        if (t.ko) continue;
        if (missed.has(id)) {
          emit(s, { t: 'dodged', source: a.id, target: id, idx: i, evade: true });
          continue;
        }
        const mirror = ab.kind !== 'attack' ? statusWith(t, 'reflect') : undefined;
        const d = damage(s, a, t, ab, h.coef, { crit, timing, guard: false, react: 1 }, i, ab.hits.length);
        dealt.set(id, (dealt.get(id) ?? 0) + d);
        if (mirror && d > 0) reflect.set(id, (reflect.get(id) ?? 0) + d * STATUSES[mirror.id].reflect!);
      }
    });
    if (ab.execute)
      for (const t of tgts)
        if (!t.ko && t.side === 'enemy' && !enemyDef(t).boss && !missed.has(t.id) && t.hp / t.maxHp <= ab.execute)
          apply(s, a.id, t, t.hp, { crit: false, weak: 0, idx: ab.hits.length - 1, of: ab.hits.length, guard: false, execute: true });
    if (ab.consume)
      consumeMarks(
        s,
        a,
        ab,
        tgts.filter(t => !missed.has(t.id)),
        consumed,
      );
    for (const t of tgts) {
      if (t.ko || t.side === a.side || missed.has(t.id) || guardFactor(s, t) <= 0) continue;
      breakHit(s, a, t, ab, od?.breakMul ?? 1);
      checkPhase(s, t);
    }
    if (earned) {
      echoes(s, a, targets);
      assist(s, a, targets);
    }
    if (od) {
      for (const t of tgts)
        if (!t.ko && t.side !== a.side && od.onHit && (dealt.get(t.id) ?? 0) > 0 && !consumed.has(`${t.id}:${od.onHit}`))
          applyStatus(s, a, t, od.onHit, s.actionSeq);
      const sum = [...dealt.values()].reduce((x, y) => x + y, 0);
      if (od.leech && sum > 0 && !a.ko) {
        const gain = Math.min(a.maxHp - a.hp, Math.round(sum * od.leech));
        if (gain > 0) {
          a.hp += gain;
          emit(s, { t: 'mend', actor: a.id, amount: gain, hp: a.hp });
        }
      }
    }
    if (foes && earned) s.echo = { coef: ab.hits.reduce((t, h) => t + h.coef, 0), element: ab.element };
    const found = [...dealt].some(([id, d]) => d > 0 && weakness(actorOf(s, id), ab.element) > 1),
      total = [...dealt.values()].reduce((x, y) => x + y, 0);
    if (earned && found) addLink(s, a, RULES.link.edge * (s.field === 'resonant' ? 2 : 1));
    if (found && !a.ko && has(a, 'resonance')) a.energy = clampRes(a.energy + RULES.perk.resonance, RULES.energyMax);
    if (total > 0 && !a.ko) {
      if (has(a, 'vampiric') && ab.kind === 'attack') mend(s, a, (total * RULES.perk.vampiric) / a.maxHp);
      if (has(a, 'opener') || has(a, 'momentum')) a.mem = { ...a.mem, struck: 1, run: (a.mem?.run ?? 0) + 1 };
      if (has(a, 'precision') && timing === 'perfect') a.drive = clampRes(a.drive + half(a, RULES.perk.precisionDrive), RULES.driveMax);
    }
    // mirrors and ripostes answer last, once each
    for (const [id, back] of reflect)
      if (!a.ko) apply(s, id, a, Math.max(1, Math.round(back)), { crit: false, weak: 0, idx: 0, of: 1, guard: false, reflected: true });
    for (const t of tgts) {
      const st = !t.ko && !a.ko && (dealt.get(t.id) ?? 0) > 0 ? statusWith(t, 'riposte') : undefined;
      if (!st) continue;
      const d = STATUSES[st.id];
      dropStatus(s, t, st.id);
      damage(s, t, a, ABILITIES[enemyDef(t).abilities[0]], d.riposte!, PLAIN, 0, 1, { counter: true });
    }
    if (a.ko) {
      settle(s);
      return;
    }
  }
  if (timing === 'perfect' && (ab.hits.length || (ab.status ?? []).some(x => STATUSES[x.id].delayed))) s.stats.perfects++;
  for (const st of ab.status ?? []) {
    const to = st.to === 'self' ? [a] : st.to === 'all' ? tgts : tgts.slice(0, 1);
    for (const t of to)
      if (!consumed.has(`${t.id}:${st.id}`))
        applyStatus(s, a, t, st.id, s.actionSeq, st.stacks ?? 1, timing === 'perfect' ? RULES.perfectAttack : 1);
  }
  // resources: Charge gives no Drive while transformed; every Drive gain is halved in a form
  const g = ab.gain;
  a.energy = clampRes(a.energy + Math.round((g.energy ?? 0) * (formDef(a)?.energyMul ?? 1)), RULES.energyMax);
  const dr = ab.kind === 'charge' && a.form > 0 ? 0 : (g.drive ?? 0);
  if (dr) a.drive = clampRes(a.drive + half(a, driveGain(s, dr)), RULES.driveMax);
  const struck = earned && (ab.hits.length > 0 || (ab.status ?? []).some(x => STATUSES[x.id].delayed));
  if (a.form > 0 && a.odLeft === 0 && struck) a.od = clampRes(a.od + RULES.od.onAction, RULES.odMax);
  if (struck) {
    if (a.arts) a.ult = clampRes(a.ult + RULES.ult.onAction, RULES.ult.max);
    if (s.lastStriker && s.lastStriker !== a.id) addLink(s, a, RULES.link.relay);
    s.lastStriker = a.id;
  }
  finishAction(s, a, ab, entering && has(a, 'awaken') ? ab.delay * RULES.perk.awaken : undefined, entering);
}
function mend(s: BattleState, t: Actor, share: number) {
  const gain = Math.min(t.maxHp - t.hp, Math.round(t.maxHp * share));
  if (gain <= 0) return;
  t.hp += gain;
  emit(s, { t: 'mend', actor: t.id, amount: gain, hp: t.hp });
}
/** Healing, Energy and revival from supplies and the arts that restore. */
export function restoreWith(s: BattleState, a: Actor, ab: AbilityDef, tgts: Actor[]) {
  const r = ab.restore!;
  for (const t of tgts) {
    if (r.revive && t.ko) {
      t.ko = false;
      t.hp = Math.max(1, Math.round(t.maxHp * r.revive));
      t.statuses = [];
      t.nextAct = s.tick + delayTo(t, 1);
      emit(s, { t: 'revive', actor: t.id, hp: t.hp });
      emitResource(s, t);
      continue;
    }
    if (t.ko) continue;
    if (r.hp) mend(s, t, r.hp);
    if (r.energy) {
      t.energy = clampRes(t.energy + r.energy, RULES.energyMax);
      emitResource(s, t);
    }
  }
  if (r.party) for (const t of alive(s, a.side)) mend(s, t, r.party);
}
/** A team technique: the gauge is spent, every strike uses its own hero's strength, the partners give up part of their next wait. Builds no meter and calls no assist, echo or further link. */
export function performLink(s: BattleState, a: Actor, ab: AbilityDef, targets: string[], timing: TimingGrade) {
  const partners = partnersOf(s, a, ab);
  s.link = 0;
  s.lastStriker = null;
  emit(s, { t: 'link', value: 0 });
  for (const p of partners) emit(s, { t: 'partner', actor: p.id, with: a.id });
  const tgts = targets.map(id => actorOf(s, id)),
    missed = new Set<string>(),
    reflect = new Map<string, number>();
  for (const t of tgts) {
    const st = statusWith(t, 'evade');
    if (st) {
      missed.add(t.id);
      dropStatus(s, t, st.id);
    }
  }
  const crit = rand(s) < critChance(a),
    plan = hitPlan(ab, targets),
    hurt = new Set<string>();
  ab.hits.forEach((h: HitDef, i) => {
    const src = [a, ...partners].find(x => x.defId === h.by) ?? a,
      strike: AbilityDef = { ...ab, stat: h.stat ?? ab.stat, element: h.element ?? ab.element };
    for (const id of plan[i]) {
      const t = actorOf(s, id);
      if (t.ko) continue;
      if (missed.has(id)) {
        emit(s, { t: 'dodged', source: src.id, target: id, idx: i, evade: true });
        continue;
      }
      const mirror = statusWith(t, 'reflect');
      const d = damage(s, src, t, strike, h.coef, { crit, timing, guard: false, react: 1 }, i, ab.hits.length);
      if (d > 0) hurt.add(id);
      if (mirror && d > 0) reflect.set(id, (reflect.get(id) ?? 0) + d * STATUSES[mirror.id].reflect!);
    }
  });
  for (const t of tgts) {
    if (t.ko || missed.has(t.id) || guardFactor(s, t) <= 0) continue;
    breakHit(s, a, t, ab);
    checkPhase(s, t);
  }
  for (const st of ab.status ?? []) {
    const to = st.to === 'self' ? [a] : st.to === 'all' ? tgts : tgts.slice(0, 1);
    for (const t of to) if (!missed.has(t.id)) applyStatus(s, a, t, st.id, s.actionSeq, st.stacks ?? 1);
  }
  for (const [id, back] of reflect)
    if (!a.ko) apply(s, id, a, Math.max(1, Math.round(back)), { crit: false, weak: 0, idx: 0, of: 1, guard: false, reflected: true });
  for (const p of partners) {
    p.nextAct = Math.max(p.nextAct, s.tick + delayTo(p, ab.partnerDelay ?? 1));
    emitResource(s, p);
  }
  if (timing === 'perfect') s.stats.perfects++;
  if (a.ko) {
    settle(s);
    return;
  }
  finishAction(s, a, ab);
}
export function consumeMarks(s: BattleState, a: Actor, ab: AbilityDef, tgts: Actor[], consumed: Set<string>) {
  const c = ab.consume!;
  for (const t of tgts) {
    const n = stacksOf(t, c.id);
    if (t.ko || n < (c.at ?? 1)) continue;
    const near = c.splash ? neighbours(s, t) : [];
    consumed.add(`${t.id}:${c.id}`);
    dropStatus(s, t, c.id);
    damage(s, a, t, ab, c.coef * n, PLAIN, 0, 1, { consume: c.id });
    for (const o of near) damage(s, a, o, ab, c.coef * n * c.splash!, PLAIN, 0, 1, { consume: c.id });
  }
}
/** The owner's familiar joins one damaging action, then rests through the next. It builds no meter, never assists a counter or another assist, and is gone while merged. */
export function assist(s: BattleState, a: Actor, targets: string[]) {
  if (a.side !== 'hero' || a.famCd > 0 || a.odLeft > 0 || a.ko) return;
  const f = FAMILIARS[a.defId],
    row = opposing(s, a).filter(x => guardFactor(s, x) > 0);
  if (!f || !row.length) return;
  const hit = targets.map(id => actorOf(s, id)).filter(x => row.includes(x));
  const t =
    f.pick === 'weakest'
      ? row.reduce((b, x) => (x.hp < b.hp ? x : b))
      : f.pick === 'threat'
        ? (row.find(x => x.intent?.targets.includes(a.id)) ?? hit[0] ?? row[0])
        : (hit[0] ?? row[0]);
  const base = ABILITIES[abilitiesOf(s, a)[0].id],
    strike: AbilityDef = { ...base, element: f.element };
  a.famCd = RULES.familiar.cooldown;
  const kin = has(a, 'familiar') ? RULES.perk.familiar : 1;
  for (let i = 0; i < f.hits && !t.ko; i++) damage(s, a, t, strike, (f.coef * kin) / f.hits, PLAIN, i, f.hits, { assist: true });
  if (!t.ko) {
    breakBy(s, t, f.breakPower, f.element);
    checkPhase(s, t);
  }
}
/** Summoned copies repeat after the owner's own damaging actions (not the one that summoned them). */
export function echoes(s: BattleState, a: Actor, targets: string[]) {
  const basic = abilitiesOf(s, a)[0];
  if (!basic) return;
  for (const st of a.statuses) {
    const e = STATUSES[st.id].echo;
    if (!e || st.appliedAt === s.actionSeq) continue;
    for (let i = 0; i < e.hits; i++) {
      const id = targets.find(x => !actorOf(s, x).ko) ?? opposing(s, a)[0]?.id;
      if (!id) return;
      const t = actorOf(s, id);
      damage(s, a, t, basic, e.coef, PLAIN, i, e.hits, { echo: true });
      checkPhase(s, t);
    }
  }
}
