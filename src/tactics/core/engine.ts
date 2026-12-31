/** Fracture Tactics battle engine. Commands -> validated state transition -> ordered typed events. No Phaser, DOM, clocks or Math.random: the same seed and the same commands always give the same battle, and a snapshot restores it exactly. Animation never decides anything; the presenter only plays the events returned here. */
import { perform } from './heroTurn';
import { NO_SCALE } from './save';
import { advance, resolveEnemy, finishAction, guardFactor, PLAIN, calcHit, echoScale } from './turns';
import { addParts, chooseIntent, weakness } from './effects';
import { enemyDef, whyNot, needsTarget, resolveTargets, hitPlan, legalTargets } from './options';
import {
  type BattleOptions,
  normalizeParty,
  mkActor,
  clampRes,
  effSpd,
  mkFoe,
  emit,
  formDef,
  actorOf,
  critChance,
  stacksOf,
} from './actors';
import { ABILITIES, ENCOUNTERS, ENEMIES, HEROES, STATUSES } from '../content';
import { seedState } from '../../core/random';
import { RULES } from './rules';
import { groundFactor } from './ground';
import type { Actor, BattleState, Command, ReactionInput } from './types';
export function createBattle(encounterId: string, seed: number, opts: BattleOptions = {}): BattleState {
  const enc = ENCOUNTERS[encounterId];
  if (!enc) throw new Error(`unknown encounter ${encounterId}`);
  const party = normalizeParty(opts.party),
    size = enc.sizes[party.length - 1],
    actors: Actor[] = [];
  const scale = { ...(opts.scale ?? NO_SCALE) };
  party.forEach((id, slot) => {
    const d = HEROES[id],
      u = opts.heroes?.[id],
      h = mkActor(`h${slot}`, 'hero', slot, id, d.name, u?.maxHp ?? d.maxHp, u?.stats ?? d.stats, null, opts.training ? 100 : 0);
    h.level = u?.level ?? 1;
    h.forms = u ? [...new Set([0, ...u.forms])].filter(f => d.forms[f]) : d.forms.map(f => f.id);
    h.perks = [...(u?.perks ?? [])];
    h.arts = u?.arts ?? true;
    if (u) {
      h.hp = Math.max(0, Math.min(h.maxHp, Math.round(u.hp)));
      if (h.hp <= 0) h.ko = true;
    }
    const has = (p: string) => h.perks.includes(p);
    if (has('kindled')) h.energy = clampRes(h.energy + RULES.perk.kindled, RULES.energyMax);
    if (has('surge')) h.drive = clampRes(h.drive + RULES.perk.surge, RULES.driveMax);
    if (has('zenith') && h.arts) h.ult = RULES.perk.zenith;
    if (has('warded')) h.shield = Math.round(h.maxHp * RULES.perk.warded);
    h.nextAct = Math.ceil((RULES.tickBase * (has('alert') ? RULES.perk.alert : 1)) / effSpd(h));
    if (opts.training) {
      h.od = RULES.odMax;
      if (h.arts) h.ult = RULES.ult.max;
    }
    actors.push(h);
  });
  const counts: Record<string, number> = {},
    total = (id: string) => size.enemies.filter(x => x === id).length;
  size.enemies.forEach(id => {
    counts[id] = (counts[id] ?? 0) + 1;
    actors.push(mkFoe(actors, id, size, total(id) > 1 ? counts[id] : 0, scale));
  });
  const items: Record<string, number> = {};
  for (const [k, v] of Object.entries(opts.supplies ?? {})) if (v > 0) items[k] = Math.floor(v);
  const s: BattleState = {
    v: 4,
    encounter: encounterId,
    seed,
    rng: seedState(seed),
    tick: 0,
    actors,
    phase: 'command',
    active: null,
    actionSeq: 0,
    pending: null,
    evSeq: 0,
    events: [],
    outcome: null,
    stats: { turns: 0, damageDealt: 0, damageTaken: 0, perfects: 0, rounds: 0 },
    training: !!opts.training,
    echo: null,
    link: opts.training && party.length > 1 ? RULES.link.max : 0,
    lastStriker: null,
    items,
    scale,
  };
  const field = opts.field ?? enc.field;
  if (field) s.field = field;
  for (const core of s.actors.filter(a => a.side === 'enemy' && !a.partOf)) addParts(s, core, ENEMIES[core.defId].parts ?? [], true);
  emit(s, { t: 'battle_start', encounter: encounterId });
  for (const a of s.actors) if (a.side === 'enemy') chooseIntent(s, a);
  advance(s);
  return s;
}
/** The player's (or an auto-mode) answer to a telegraphed hostile action. Resolves it and runs the clock on to the next decision. */
export function react(s: BattleState, r: ReactionInput): boolean {
  const p = s.pending;
  if (s.phase !== 'reaction' || !p) return false;
  const a = actorOf(s, p.actor),
    ab = ABILITIES[p.ability];
  s.pending = null;
  s.phase = 'command';
  const targets = p.targets.filter(id => !actorOf(s, id).ko);
  resolveEnemy(s, a, ab, targets, p.crit, r);
  finishAction(s, a, ab);
  advance(s);
  return true;
}

/* ------------------------------------------------------------------ hero commands */
export interface CommandResult {
  ok: boolean;
  reason?: string;
}
export function submit(s: BattleState, cmd: Command): CommandResult {
  if (s.phase !== 'command' || !s.active) return { ok: false, reason: 'Not accepting commands' };
  const a = actorOf(s, s.active),
    ab = ABILITIES[cmd.ability];
  if (!ab) return { ok: false, reason: 'Unknown command' };
  const why = whyNot(s, a, ab, cmd.target, cmd.form);
  if (why) return { ok: false, reason: why };
  if (needsTarget(ab) && !cmd.target) return { ok: false, reason: 'Needs a target' };
  if (ab.target !== 'self' && !resolveTargets(s, a, ab, cmd.target).length) return { ok: false, reason: 'No target' };
  perform(s, a, ab, cmd);
  advance(s);
  return { ok: true };
}

/* ------------------------------------------------------------------ previews (the same math as the resolver) */
export interface PreviewTarget {
  id: string;
  perHit: number[];
  total: number;
  weak: number;
  lethal: boolean /** extra hit from spending marks */;
  consume: number;
  execute: boolean /** share getting through armour or a boss shield (1 = all) */;
  shield: number;
}
export interface Preview {
  ok: boolean;
  reason: string | null;
  cost: number;
  delay: number;
  cooldown: number;
  legalTargets: string[];
  needsTarget: boolean;
  critChance: number;
  breakPower: number;
  targets: PreviewTarget[];
  status: { name: string; text: string }[];
}
export function preview(s: BattleState, actorId: string, abilityId: string, target?: string, form?: number): Preview {
  const a = actorOf(s, actorId),
    ab = ABILITIES[abilityId],
    legal = legalTargets(s, a, ab),
    needs = needsTarget(ab);
  const why = whyNot(s, a, ab, needs ? target : undefined, form),
    out: PreviewTarget[] = [];
  if (ab.hits.length && (!needs || target)) {
    const ids = resolveTargets(s, a, ab, target),
      plan = hitPlan(ab, ids);
    for (const id of ids) {
      const t = actorOf(s, id),
        per: number[] = [],
        through = guardFactor(s, t);
      ab.hits.forEach((h, i) => {
        if (!plan[i].includes(id)) return;
        const src = h.by ? (s.actors.find(x => x.side === 'hero' && x.defId === h.by) ?? a) : a;
        const used = h.by ? { ...ab, stat: h.stat ?? ab.stat, element: h.element ?? ab.element } : ab;
        per.push(calcHit(src, t, used, h.coef, PLAIN, through * groundFactor(s, t, used, weakness(t, used.element))));
      });
      const base = per.reduce((x, y) => x + y, 0),
        n = ab.consume ? stacksOf(t, ab.consume.id) : 0,
        spend =
          ab.consume && n >= (ab.consume.at ?? 1) && per.length
            ? calcHit(a, t, ab, ab.consume.coef * n, PLAIN, through * groundFactor(s, t, ab, weakness(t, ab.element)))
            : 0;
      let total = base + spend;
      const exec = !!ab.execute && per.length > 0 && !enemyDef(t).boss && t.hp - base > 0 && (t.hp - base) / t.maxHp <= ab.execute;
      if (exec) total = Math.max(total, t.hp);
      const hue = ab.hits.some(h => h.element && weakness(t, h.element) > 1) ? RULES.weak : weakness(t, ab.element);
      if (per.length)
        out.push({
          id,
          perHit: per,
          total,
          weak: ab.kind === 'link' ? hue : weakness(t, ab.element),
          lethal: total >= t.hp,
          consume: spend,
          execute: exec,
          shield: through,
        });
    }
  }
  return {
    ok: !why,
    reason: why,
    cost: ab.cost,
    delay: ab.delay,
    cooldown: ab.cooldown,
    legalTargets: legal,
    needsTarget: needs,
    critChance: critChance(a),
    breakPower: Math.round(ab.breakPower * (formDef(a)?.breakMul ?? 1)),
    targets: out,
    status: (ab.status ?? []).map(x => ({ name: STATUSES[x.id].name, text: STATUSES[x.id].text })),
  };
}
/** What a foe's announced move would do to each hero it is aimed at, before any dodge or parry. */
export function forecast(s: BattleState, foeId: string): { id: string; total: number; lethal: boolean }[] {
  const a = actorOf(s, foeId),
    ab = a.intent && ABILITIES[a.intent.ability];
  if (!a.intent || !ab || ab.friendly || a.stagger || !ab.hits.length || (ab.mimic && !s.echo)) return [];
  const scale = echoScale(s, ab),
    used = ab.mimic && s.echo ? { ...ab, element: s.echo.element } : ab;
  return a.intent.targets.flatMap(id => {
    const t = actorOf(s, id);
    if (t.ko || t.side === a.side) return [];
    const total = ab.hits.reduce(
      (sum, h) => sum + calcHit(a, t, used, h.coef * scale, { ...PLAIN, guard: t.guard }, groundFactor(s, t, used, 1)),
      0,
    );
    return [{ id, total, lethal: total >= t.hp }];
  });
}
/** The next `n` actors the clock will reach, assuming ordinary delays (an estimate: a heavy move or a speed change reorders it). */
export function projectQueue(s: BattleState, n: number = RULES.queueLen): { actor: string; tick: number }[] {
  const sim = s.actors.filter(a => !a.ko).map(a => ({ id: a.id, at: a.nextAct, spd: effSpd(a) })),
    out: { actor: string; tick: number }[] = [];
  for (let i = 0; i < n && sim.length; i++) {
    sim.sort((x, y) => x.at - y.at || y.spd - x.spd || (x.id < y.id ? -1 : 1));
    const f = sim[0];
    out.push({ actor: f.id, tick: f.at });
    f.at += Math.max(1, Math.ceil(RULES.tickBase / f.spd));
  }
  return out;
}
