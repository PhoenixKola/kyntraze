/** Everything a hit or a turn leaves behind: health, breaks, statuses, phases, joining foes and the foes' next intent. */
import type { BattleState, Actor, PartSpec, AbilityDef, HitExtra, StatusInst } from './types';
import { mkFoe, sizeOf, delayTo, emit, actorOf, statOf, formDef, clampRes, alive, opposing, rand, effSpd } from './actors';
import { enemyDef, neighbours, has, abilitiesOf } from './options';
import { RULES } from './rules';
import { STATUSES, ABILITIES, ENEMIES } from '../content/index';

/** Raises boss parts or reinforcements mid-battle. */
export function join(s: BattleState, by: Actor, id: string, n: number, part: boolean, silent: boolean): Actor {
  const a = mkFoe(s.actors, id, sizeOf(s), n, s.scale);
  if (part) a.partOf = by.id;
  else a.summoned = true;
  a.nextAct = s.tick + delayTo(a, 1);
  s.actors.push(a);
  if (!silent) {
    emit(s, { t: 'spawn', actor: a.id, by: by.id, defId: id });
    chooseIntent(s, a);
  }
  return a;
}
export function addParts(s: BattleState, core: Actor, parts: PartSpec[], silent: boolean) {
  for (const spec of parts) for (let i = 0; i < spec.count; i++) join(s, core, spec.enemy, spec.count > 1 ? i + 1 : 0, true, silent);
}
export const weakness = (tgt: Actor, element: AbilityDef['element']): number => {
  if (tgt.side !== 'enemy') return 1;
  const d = enemyDef(tgt);
  return d.weak.includes(element) ? RULES.weak : d.resist.includes(element) ? RULES.resist : 1;
};
/** Applies a final damage amount, banks it into delayed marks, and records the event. */
export function apply(
  s: BattleState,
  srcId: string,
  tgt: Actor,
  raw: number,
  info: { crit: boolean; weak: number; idx: number; of: number; guard: boolean; reaction?: string } & HitExtra,
): number {
  const exposed = !!tgt.brk?.exposed,
    absorbed = Math.min(tgt.shield, raw);
  tgt.shield -= absorbed;
  const dmg = raw - absorbed;
  tgt.hp = Math.max(0, tgt.hp - dmg);
  const held = tgt.hp <= 0 && has(tgt, 'unyielding') && !tgt.mem?.held;
  if (held) {
    tgt.hp = 1;
    tgt.mem = { ...tgt.mem, held: 1 };
  }
  const killed = tgt.hp <= 0;
  if (tgt.side === 'enemy') s.stats.damageDealt += dmg;
  else s.stats.damageTaken += dmg;
  if (!info.det)
    for (const st of tgt.statuses) {
      const feed = STATUSES[st.id].delayed?.feed;
      if (feed) st.stored += dmg * feed;
    }
  emit(s, {
    t: 'hit',
    source: srcId,
    target: tgt.id,
    dmg: raw,
    hp: tgt.hp,
    maxHp: tgt.maxHp,
    exposed,
    killed,
    ...(held ? { held } : {}),
    ...(raw === 0 ? { immune: true } : {}),
    ...info,
  });
  if (killed) knockOut(s, tgt);
  return dmg;
}
export function endOverdrive(s: BattleState, a: Actor, reason: 'spent' | 'form' | 'ko') {
  if (a.odLeft <= 0) return;
  a.odLeft = 0;
  emit(s, { t: 'overdrive', actor: a.id, on: false, form: a.form, reason });
}
/** Everything a broken or fallen actor was holding up for others goes with it. */
export function dispelFrom(s: BattleState, source: Actor) {
  for (const a of s.actors) for (const st of [...a.statuses]) if (st.source === source.id && STATUSES[st.id].bound) dropStatus(s, a, st.id);
}
export function knockOut(s: BattleState, a: Actor) {
  endOverdrive(s, a, 'ko');
  a.ko = true;
  a.queued = null;
  a.hp = 0;
  a.statuses = [];
  a.intent = null;
  a.guard = false;
  a.stagger = false;
  if (a.form > 0) {
    emit(s, { t: 'form', actor: a.id, op: 'exit', form: 0, reason: 'ko' });
    a.form = 0;
    a.formLeft = 0;
  }
  emit(s, { t: 'ko', actor: a.id });
  dispelFrom(s, a);
  if (a.side !== 'enemy') return;
  const brood = ENEMIES[a.defId].hatch;
  if (brood)
    for (let i = 0; i < brood.count && alive(s, 'enemy').length < RULES.foeCap; i++) {
      const child = join(s, a, brood.enemy, s.actors.filter(x => x.defId === brood.enemy).length + 1, false, false);
      child.hatched = true;
    }
  for (const part of s.actors.filter(x => x.partOf === a.id && !x.ko)) knockOut(s, part);
  const core = a.partOf ? actorOf(s, a.partOf) : null;
  if (!core || core.ko) return;
  // a destroyed part staggers its core open; the last one may start the next phase
  if (core.brk && !core.brk.exposed) {
    core.brk.cur = 0;
    core.brk.exposed = true;
    core.brk.exposeTurns = 1;
    core.intent = null;
    core.queued = null;
    emit(s, { t: 'break', actor: core.id });
  }
  if (!s.actors.some(x => x.partOf === core.id && !x.ko)) {
    emit(s, { t: 'shield', actor: core.id, on: false });
    checkPhase(s, core);
  }
  if (!core.intent) chooseIntent(s, core);
}
export function breakBy(s: BattleState, tgt: Actor, power: number, element: AbilityDef['element']) {
  const b = tgt.brk;
  if (!b || tgt.ko || power <= 0 || b.exposed || b.resist > 0) return;
  const weak = weakness(tgt, element) > 1,
    amount = Math.round(power * (weak ? RULES.breakWeak : 1));
  b.cur = Math.max(0, b.cur - amount);
  emit(s, { t: 'break_dmg', actor: tgt.id, amount, cur: b.cur, max: b.max, weak });
  if (b.cur > 0) return;
  b.exposed = true;
  b.exposeTurns = 1;
  emit(s, { t: 'break', actor: tgt.id });
  // the break interrupts what it was about to do; ordinary foes also lose their next turn, bosses only lose the plan
  tgt.intent = null;
  tgt.queued = null;
  dispelFrom(s, tgt);
  for (const st of [...tgt.statuses]) if (STATUSES[st.id].fragile) dropStatus(s, tgt, st.id);
  if (!enemyDef(tgt).boss) {
    tgt.stagger = true;
    emit(s, { t: 'stagger', actor: tgt.id });
  } else chooseIntent(s, tgt);
}
export function applyStatus(s: BattleState, src: Actor, to: Actor, id: string, actionId: number, stacks = 1, powerMul = 1) {
  if (to.ko) return;
  const d = STATUSES[id];
  const ex = to.statuses.find(x => x.id === id);
  const stat = d.dot?.stat ?? d.delayed?.stat ?? d.pulse?.stat;
  const power = stat ? statOf(src, stat) * (d.delayed ? (formDef(src)?.dmg ?? 1) * powerMul : 1) : 0;
  if (ex) {
    ex.turns = d.turns;
    ex.source = src.id;
    ex.appliedAt = actionId;
    ex.power = Math.max(ex.power, power);
    ex.stacks = Math.min(d.maxStacks, ex.stacks + stacks);
    emit(s, { t: 'status', actor: to.id, id, op: 'apply', stacks: ex.stacks, turns: ex.turns });
    return;
  }
  const inst: StatusInst = {
    id,
    source: src.id,
    turns: d.turns,
    stacks: Math.min(d.maxStacks, stacks),
    appliedAt: actionId,
    power,
    stored: 0,
  };
  to.statuses.push(inst);
  emit(s, { t: 'status', actor: to.id, id, op: 'apply', stacks: inst.stacks, turns: d.turns });
}
export function dropStatus(s: BattleState, a: Actor, id: string) {
  if (!a.statuses.some(x => x.id === id)) return;
  a.statuses = a.statuses.filter(x => x.id !== id);
  emit(s, { t: 'status', actor: a.id, id, op: 'expire', stacks: 0, turns: 0 });
}
/** What a delayed blow will deal to its owner right now. */
export function delayedDamage(tgt: Actor, st: StatusInst): number {
  const d = STATUSES[st.id].delayed!;
  return Math.max(
    1,
    Math.round(
      st.power * d.coef * st.stacks * (100 / (100 + tgt.stats.def)) * weakness(tgt, d.element) * (tgt.brk?.exposed ? RULES.expose : 1) +
        st.stored,
    ),
  );
}
export function detonate(s: BattleState, tgt: Actor, st: StatusInst) {
  const d = STATUSES[st.id].delayed!,
    amount = delayedDamage(tgt, st),
    near = d.splash ? neighbours(s, tgt) : [],
    weak = weakness(tgt, d.element);
  dropStatus(s, tgt, st.id);
  apply(s, st.source, tgt, amount, { crit: false, weak: weak > 1 ? 1 : weak < 1 ? -1 : 0, idx: 0, of: 1, guard: false, det: st.id });
  for (const n of near)
    if (!n.ko)
      apply(s, st.source, n, Math.max(1, Math.round(amount * d.splash!)), {
        crit: false,
        weak: 0,
        idx: 0,
        of: 1,
        guard: false,
        det: st.id,
      });
  breakBy(s, tgt, d.breakPower ?? 0, d.element);
  checkPhase(s, tgt);
}
export function checkPhase(s: BattleState, a: Actor) {
  if (a.side !== 'enemy' || a.ko) return;
  const phases = enemyDef(a).phases;
  if (!phases) return;
  while (a.phase < phases.length) {
    const p = phases[a.phase],
      due = p.partsDown ? !s.actors.some(x => x.partOf === a.id && !x.ko) : a.hp / a.maxHp <= p.at;
    if (!due) return;
    a.phase++;
    if (p.spdMul) {
      a.stats.spd *= p.spdMul;
      for (const part of s.actors) if (part.partOf === a.id) part.stats.spd *= p.spdMul;
    }
    if (p.resetBreak && a.brk) {
      a.brk.cur = a.brk.max;
      a.brk.exposed = false;
      a.brk.exposeTurns = 0;
      a.brk.resist = 1;
    }
    a.stagger = false;
    a.intent = null;
    a.queued = null;
    a.spent = [];
    emit(s, { t: 'phase', actor: a.id, phase: a.phase, id: p.id, text: p.text });
    if (p.parts) {
      addParts(s, a, p.parts, false);
      emit(s, { t: 'shield', actor: a.id, on: true });
    }
    chooseIntent(s, a);
  }
}
export function emitResource(s: BattleState, a: Actor) {
  if (a.side === 'hero') emit(s, { t: 'resource', actor: a.id, energy: a.energy, drive: a.drive, od: a.od, ult: a.ult });
}
export function addLink(s: BattleState, by: Actor, amount: number) {
  if (s.actors.filter(x => x.side === 'hero').length < 2 || s.link >= RULES.link.max) return;
  s.link = clampRes(s.link + amount + (has(by, 'link') ? RULES.perk.link : 0), RULES.link.max);
  emit(s, { t: 'link', value: s.link });
}
/* ------------------------------------------------------------------ enemy intent */
export const aimWeight = (t: Actor) => (RULES.formation[t.slot] ?? 1) * t.statuses.reduce((m, st) => m * (STATUSES[st.id].draw ?? 1), 1);
export function pickTarget(s: BattleState, a: Actor, ab: AbilityDef): string[] {
  if (ab.target === 'self' || ab.summon) return [a.id];
  const row = ab.friendly ? alive(s, a.side) : opposing(s, a);
  if (!row.length) return [];
  if (ab.target === 'all') return row.map(x => x.id);
  if (ab.friendly) {
    const others = row.filter(x => x.id !== a.id),
      list = others.length ? others : row;
    return [list.reduce((b, x) => (x.hp / x.maxHp < b.hp / b.maxHp ? x : b)).id];
  }
  if (ab.pick === 'lowestHp') return [row.reduce((b, x) => (x.hp / x.maxHp < b.hp / b.maxHp ? x : b)).id];
  if (ab.pick === 'focus' && a.focus && row.some(x => x.id === a.focus)) return [a.focus];
  let r = rand(s) * row.reduce((t, x) => t + aimWeight(x), 0);
  for (const x of row) {
    r -= aimWeight(x);
    if (r < 0) return [x.id];
  }
  return [row[row.length - 1].id];
}
/** Would choosing this move accomplish anything right now? */
export function useful(s: BattleState, a: Actor, ab: AbilityDef): boolean {
  if (ab.once && a.spent.includes(ab.id)) return false;
  if (ab.summon) {
    const alike = s.actors.filter(x => x.defId === ab.summon!.enemy && !x.ko).length;
    return alike < ab.summon.max && alive(s, 'enemy').length < RULES.foeCap;
  }
  if (ab.mimic && !s.echo) return false;
  if (ab.mend) return alive(s, a.side).some(x => x.hp < x.maxHp * 0.85);
  if (ab.friendly && ab.status?.length) {
    const others = alive(s, a.side).filter(x => x.id !== a.id);
    return others.length > 0 && others.some(x => ab.status!.some(q => !x.statuses.some(st => st.id === q.id)));
  }
  if (!ab.hits.length && ab.target === 'self' && ab.status?.length) return ab.status.some(q => !a.statuses.some(st => st.id === q.id));
  return true;
}
export function chooseIntent(s: BattleState, a: Actor, retarget = false) {
  if (a.ko || !opposing(s, a).length) {
    a.intent = null;
    return;
  }
  const kit = abilitiesOf(s, a),
    def = enemyDef(a);
  let ab: AbilityDef | undefined = a.queued ? ABILITIES[a.queued] : undefined;
  if (!ab && def.opening && a.acted < def.opening.length) ab = ABILITIES[def.opening[a.acted]];
  if (ab && !a.queued && !useful(s, a, ab)) ab = undefined;
  if (!ab) {
    const free = kit.filter(x => (x.weight ?? 1) > 0);
    let pool = free.filter(x => (a.cooldowns[x.id] ?? 0) === 0 && useful(s, a, x));
    if (!pool.length) pool = free.filter(x => useful(s, a, x));
    if (!pool.length) pool = free.slice(0, 1);
    const total = pool.reduce((t, x) => t + (x.weight ?? 1), 0);
    let r = rand(s) * total;
    ab = pool[pool.length - 1];
    for (const c of pool) {
      r -= c.weight ?? 1;
      if (r < 0) {
        ab = c;
        break;
      }
    }
  }
  const targets = pickTarget(s, a, ab);
  if (!ab.friendly && ab.target !== 'self') a.focus = targets[0] ?? a.focus;
  a.intent = { ability: ab.id, targets };
  emit(s, { t: 'intent', actor: a.id, ability: ab.id, targets, ...(retarget ? { retarget } : {}) });
}
/* ------------------------------------------------------------------ turn flow */
export const pickNext = (s: BattleState): Actor | null => {
  let best: Actor | null = null;
  for (const a of s.actors) {
    if (a.ko) continue;
    if (
      !best ||
      a.nextAct < best.nextAct ||
      (a.nextAct === best.nextAct && (effSpd(a) > effSpd(best) || (effSpd(a) === effSpd(best) && a.id < best.id)))
    )
      best = a;
  }
  return best;
};
export function settle(s: BattleState): boolean {
  if (s.outcome) return true;
  const heroes = alive(s, 'hero').length,
    foes = alive(s, 'enemy').filter(x => !x.summoned || x.hatched).length;
  if (foes === 0 && heroes > 0) {
    for (const x of alive(s, 'enemy')) knockOut(s, x);
    s.outcome = 'won';
    s.phase = 'won';
  } else if (heroes === 0) {
    s.outcome = 'lost';
    s.phase = 'lost';
  } else return false;
  s.active = null;
  s.pending = null;
  emit(s, { t: 'end', outcome: s.outcome });
  return true;
}
/** A foe's move on its own side: buffs, mending, stances, reinforcements and locked wind-ups. */
export function support(s: BattleState, a: Actor, ab: AbilityDef, targets: string[]) {
  for (const id of targets) {
    const t = actorOf(s, id);
    if (t.ko) continue;
    if (ab.mend) {
      const gain = Math.min(t.maxHp - t.hp, Math.round(t.maxHp * ab.mend));
      if (gain > 0) {
        t.hp += gain;
        emit(s, { t: 'mend', actor: t.id, amount: gain, hp: t.hp });
      }
    }
    for (const st of ab.status ?? [])
      if (st.to !== 'self' && !(ab.friendly && t.id === a.id && STATUSES[st.id].bound))
        applyStatus(s, a, t, st.id, s.actionSeq, st.stacks ?? 1);
  }
  for (const st of ab.status ?? []) if (st.to === 'self') applyStatus(s, a, a, st.id, s.actionSeq, st.stacks ?? 1);
  if (ab.summon) {
    const alike = () => s.actors.filter(x => x.defId === ab.summon!.enemy && !x.ko).length;
    for (let i = 0; i < ab.summon.count && alike() < ab.summon.max && alive(s, 'enemy').length < RULES.foeCap; i++)
      join(s, a, ab.summon.enemy, s.actors.filter(x => x.defId === ab.summon!.enemy).length + 1, !!ENEMIES[ab.summon.enemy].part, false);
    if (ab.summon && ENEMIES[ab.summon.enemy].part) emit(s, { t: 'shield', actor: a.id, on: true });
  }
  if (ab.queues) a.queued = ab.queues;
}
export function exitForm(s: BattleState, a: Actor, reason: 'manual' | 'drain' | 'limit') {
  endOverdrive(s, a, 'form');
  emit(s, { t: 'form', actor: a.id, op: 'exit', form: 0, reason });
  a.form = 0;
  a.formLeft = 0;
}
