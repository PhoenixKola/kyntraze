/** Fracture Tactics battle engine. Commands -> validated state transition -> ordered typed events. No Phaser, DOM, clocks or Math.random: the same seed and the same commands always give the same battle, and a snapshot restores it exactly. Animation never decides anything; the presenter only plays the events returned here. */
import { ABILITIES, ENCOUNTERS, ENEMIES, HEROES, STATUSES } from '../content';
import { nextRng, seedState } from './rng';
import { RULES, reactionMul } from './rules';
import type { AbilityDef, Actor, BattleEvent, BattleState, Command, EnemyDef, EventBody, FormDef, HeroDef, Intent, ReactionInput, Stats, StatusInst, TimingGrade } from './types';

const CAP_EVENTS = 900;
export const actorOf = (s: BattleState, id: string): Actor => { const a = s.actors.find(x => x.id === id); if (!a) throw new Error(`unknown actor ${id}`); return a; };
const heroDef = (a: Actor): HeroDef => HEROES[a.defId];
const enemyDef = (a: Actor): EnemyDef => ENEMIES[a.defId];
export const formDef = (a: Actor): FormDef | null => (a.side === 'hero' ? heroDef(a).forms[a.form] ?? null : null);
const alive = (s: BattleState, side: 'hero' | 'enemy') => s.actors.filter(a => a.side === side && !a.ko).sort((x, y) => x.slot - y.slot);
const opposing = (s: BattleState, a: Actor) => alive(s, a.side === 'hero' ? 'enemy' : 'hero');
function emit(s: BattleState, body: EventBody) { s.events.push({ seq: s.evSeq++, tick: s.tick, ...body } as BattleEvent); if (s.events.length > CAP_EVENTS) s.events.splice(0, s.events.length - CAP_EVENTS); }
function rand(s: BattleState): number { const [v, n] = nextRng(s.rng); s.rng = n; return v; }
const statusMul = (a: Actor, key: 'spdMul' | 'dmgMul' | 'basicMul'): number => a.statuses.reduce((m, st) => m * (STATUSES[st.id][key] ?? 1), 1);
export const effSpd = (a: Actor): number => Math.max(1, a.stats.spd * (formDef(a)?.spd ?? 1) * statusMul(a, 'spdMul'));
const delayTo = (a: Actor, delay: number): number => Math.max(1, Math.ceil((RULES.tickBase * delay) / effSpd(a)));
const clampRes = (v: number, max: number) => Math.max(0, Math.min(max, v));
const half = (a: Actor, v: number) => (a.form > 0 ? Math.floor(v / 2) : v);

export function createBattle(encounterId: string, seed: number, opts: { training?: boolean } = {}): BattleState {
  const enc = ENCOUNTERS[encounterId]; if (!enc) throw new Error(`unknown encounter ${encounterId}`);
  const actors: Actor[] = [];
  enc.heroes.forEach((id, slot) => { const d = HEROES[id]; actors.push(mkActor(`h${slot}`, 'hero', slot, id, d.name, d.maxHp, d.stats, null, opts.training ? 100 : enc.trainingDrive ?? 0)); });
  const counts: Record<string, number> = {};
  enc.enemies.forEach((id, slot) => { const d = ENEMIES[id]; counts[id] = (counts[id] ?? 0) + 1; const same = enc.enemies.filter(x => x === id).length; actors.push(mkActor(`e${slot}`, 'enemy', slot, id, same > 1 ? `${d.name} ${String.fromCharCode(64 + counts[id])}` : d.name, d.maxHp, d.stats, d.breakMax, 0)); });
  const s: BattleState = { v: 1, encounter: encounterId, seed, rng: seedState(seed), tick: 0, actors, phase: 'command', active: null, actionSeq: 0, pending: null, evSeq: 0, events: [], outcome: null, stats: { turns: 0, damageDealt: 0, damageTaken: 0, perfects: 0 }, training: !!opts.training };
  emit(s, { t: 'battle_start', encounter: encounterId });
  for (const a of s.actors) if (a.side === 'enemy') chooseIntent(s, a);
  advance(s); return s;
}
function mkActor(id: string, side: 'hero' | 'enemy', slot: number, defId: string, name: string, maxHp: number, stats: Stats, breakMax: number | null, drive: number): Actor {
  const a: Actor = { id, side, slot, defId, name, maxHp, hp: maxHp, stats: { ...stats }, energy: side === 'hero' ? RULES.startEnergy : 0, drive, od: 0, shield: 0, nextAct: 0, ko: false, statuses: [], cooldowns: {}, form: 0, formLeft: 0, guard: false, intent: null, brk: breakMax ? { max: breakMax, cur: breakMax, exposed: false, exposeTurns: 0, resist: 0 } : null, phase: 0, stagger: false, focus: null };
  a.nextAct = Math.ceil(RULES.tickBase / effSpd(a)); return a;
}

/* ------------------------------------------------------------------ queries */
export function abilitiesOf(_s: BattleState, a: Actor): AbilityDef[] {
  if (a.side === 'hero') return (formDef(a)?.abilities ?? []).map(id => ABILITIES[id]);
  return enemyDef(a).abilities.map(id => ABILITIES[id]).filter(ab => !ab.phases || ab.phases.includes(a.phase));
}
export const legalTargets = (s: BattleState, a: Actor, ab: AbilityDef): string[] => ab.target === 'self' ? [a.id] : ab.target === 'ally' ? alive(s, a.side).map(x => x.id) : ab.target === 'all' ? opposing(s, a).map(x => x.id) : opposing(s, a).map(x => x.id);
export function whyNot(s: BattleState, a: Actor, ab: AbilityDef, target?: string): string | null {
  if (a.ko) return 'Down';
  if (!abilitiesOf(s, a).some(x => x.id === ab.id)) return 'Not available in this form';
  if ((a.cooldowns[ab.id] ?? 0) > 0) return `Recharging: ${a.cooldowns[ab.id]} more turn${a.cooldowns[ab.id] === 1 ? '' : 's'}`;
  if (a.energy < ab.cost) return `Needs ${ab.cost} Energy`;
  if (ab.kind === 'transform') { const next = heroDef(a).forms[a.form + 1]; if (!next) return 'No higher form'; if (a.drive < next.entry) return `Needs ${next.entry} Drive`; }
  if (ab.kind === 'revert' && a.form === 0) return 'Already in base form';
  if (target !== undefined && ab.target !== 'self' && ab.target !== 'all' && !legalTargets(s, a, ab).includes(target)) return 'Invalid target';
  return null;
}
/** Neighbours (by slot order among the living) of a primary target. */
function neighbours(s: BattleState, primary: Actor): Actor[] { const row = alive(s, primary.side), i = row.findIndex(x => x.id === primary.id); return [row[i - 1], row[i + 1]].filter((x): x is Actor => !!x); }
function resolveTargets(s: BattleState, a: Actor, ab: AbilityDef, target?: string): string[] {
  if (ab.target === 'self') return [a.id];
  if (ab.target === 'all') return opposing(s, a).map(x => x.id);
  const p = actorOf(s, target ?? legalTargets(s, a, ab)[0]);
  return ab.target === 'adjacent' ? [p.id, ...neighbours(s, p).map(x => x.id)] : [p.id];
}
const hitTargets = (ab: AbilityDef, targets: string[], on?: 'primary' | 'adjacent'): string[] => (ab.target !== 'adjacent' ? targets : on === 'adjacent' ? targets.slice(1) : targets.slice(0, 1));

/* ------------------------------------------------------------------ hit math */
interface Mods { crit: boolean; timing: TimingGrade; guard: boolean; react: number }
const weakness = (tgt: Actor, element: AbilityDef['element']): number => { if (tgt.side !== 'enemy') return 1; const d = enemyDef(tgt); return d.weak.includes(element) ? RULES.weak : d.resist.includes(element) ? RULES.resist : 1; };
/** One hit: max(1, round(stat * coef * 100/(100+DEF) * form * weakness * crit * timing * guard * reaction * exposed * statuses)). */
export function calcHit(src: Actor, tgt: Actor, ab: AbilityDef, coef: number, m: Mods): number {
  const stat = ab.stat === 'atk' ? src.stats.atk : src.stats.pow;
  const v = stat * coef * (100 / (100 + Math.max(0, tgt.stats.def))) * (formDef(src)?.dmg ?? 1) * weakness(tgt, ab.element) * (m.crit ? RULES.crit : 1) * (m.timing === 'perfect' ? RULES.perfectAttack : 1) * (m.guard ? RULES.guard.mul : 1) * m.react * (tgt.brk?.exposed ? RULES.expose : 1) * (ab.kind === 'attack' ? statusMul(src, 'basicMul') : 1) * statusMul(src, 'dmgMul');
  return Math.max(1, Math.round(v));
}
function damage(s: BattleState, src: Actor, tgt: Actor, ab: AbilityDef, coef: number, m: Mods, idx: number, of: number, extra: { counter?: boolean; dot?: boolean; reaction?: string } = {}): number {
  if (tgt.ko) return 0;
  const raw = calcHit(src, tgt, ab, coef, m), exposed = !!tgt.brk?.exposed, weak = weakness(tgt, ab.element);
  const absorbed = Math.min(tgt.shield, raw); tgt.shield -= absorbed; const dmg = raw - absorbed;
  tgt.hp = Math.max(0, tgt.hp - dmg); const killed = tgt.hp <= 0;
  if (src.side === 'hero') s.stats.damageDealt += dmg; else s.stats.damageTaken += dmg;
  emit(s, { t: 'hit', source: src.id, target: tgt.id, dmg: raw, hp: tgt.hp, maxHp: tgt.maxHp, crit: m.crit, weak: weak > 1 ? 1 : weak < 1 ? -1 : 0, idx, of, guard: m.guard, exposed, killed, ...extra });
  if (killed) knockOut(s, tgt);
  return dmg;
}
function knockOut(s: BattleState, a: Actor) {
  a.ko = true; a.hp = 0; a.statuses = []; a.intent = null; a.guard = false; a.stagger = false;
  if (a.form > 0) { emit(s, { t: 'form', actor: a.id, op: 'exit', form: 0, reason: 'ko' }); a.form = 0; a.formLeft = 0; }
  emit(s, { t: 'ko', actor: a.id });
}
function breakHit(s: BattleState, tgt: Actor, ab: AbilityDef) {
  const b = tgt.brk; if (!b || tgt.ko || ab.breakPower <= 0 || b.exposed) return;
  if (b.resist > 0) return;
  const weak = weakness(tgt, ab.element) > 1, amount = Math.round(ab.breakPower * (weak ? RULES.breakWeak : 1));
  b.cur = Math.max(0, b.cur - amount); emit(s, { t: 'break_dmg', actor: tgt.id, amount, cur: b.cur, max: b.max, weak });
  if (b.cur > 0) return;
  b.exposed = true; b.exposeTurns = 1; emit(s, { t: 'break', actor: tgt.id });
  // the break interrupts what it was about to do; ordinary foes also lose their next turn, bosses only lose the plan
  tgt.intent = null; if (!enemyDef(tgt).boss) { tgt.stagger = true; emit(s, { t: 'stagger', actor: tgt.id }); } else chooseIntent(s, tgt);
}
function applyStatus(s: BattleState, src: Actor, to: Actor, id: string, actionId: number) {
  const d = STATUSES[id]; const ex = to.statuses.find(x => x.id === id);
  const power = d.dot ? (d.dot.stat === 'atk' ? src.stats.atk : src.stats.pow) : 0;
  if (ex) { ex.turns = d.turns; ex.source = src.id; ex.appliedAt = actionId; ex.power = power; ex.stacks = Math.min(d.maxStacks, ex.stacks + 1); emit(s, { t: 'status', actor: to.id, id, op: 'apply', stacks: ex.stacks, turns: ex.turns }); return; }
  const inst: StatusInst = { id, source: src.id, turns: d.turns, stacks: 1, appliedAt: actionId, power }; to.statuses.push(inst); emit(s, { t: 'status', actor: to.id, id, op: 'apply', stacks: 1, turns: d.turns });
}
function checkPhase(s: BattleState, a: Actor) {
  if (a.side !== 'enemy' || a.ko) return; const phases = enemyDef(a).phases; if (!phases) return;
  while (a.phase < phases.length && a.hp / a.maxHp <= phases[a.phase].at) {
    const p = phases[a.phase]; a.phase++; if (p.spdMul) a.stats.spd *= p.spdMul;
    if (p.resetBreak && a.brk) { a.brk.cur = a.brk.max; a.brk.exposed = false; a.brk.exposeTurns = 0; a.brk.resist = 1; }
    a.stagger = false; a.intent = null; emit(s, { t: 'phase', actor: a.id, phase: a.phase, id: p.id, text: p.text }); chooseIntent(s, a);
  }
}
function emitResource(s: BattleState, a: Actor) { if (a.side === 'hero') emit(s, { t: 'resource', actor: a.id, energy: a.energy, drive: a.drive, od: a.od }); }

/* ------------------------------------------------------------------ enemy intent */
function pickTarget(s: BattleState, a: Actor, ab: AbilityDef): string[] {
  const row = opposing(s, a); if (!row.length) return [];
  if (ab.target === 'all') return row.map(x => x.id);
  if (ab.pick === 'lowestHp') return [row.reduce((b, x) => (x.hp / x.maxHp < b.hp / b.maxHp ? x : b)).id];
  if (ab.pick === 'focus' && a.focus && row.some(x => x.id === a.focus)) return [a.focus];
  const t = row[Math.min(row.length - 1, Math.floor(rand(s) * row.length))].id; return [t];
}
export function chooseIntent(s: BattleState, a: Actor, retarget = false) {
  if (a.ko || !opposing(s, a).length) { a.intent = null; return; }
  let pool = abilitiesOf(s, a).filter(ab => (a.cooldowns[ab.id] ?? 0) === 0); if (!pool.length) pool = abilitiesOf(s, a).slice(0, 1);
  const total = pool.reduce((t, ab) => t + (ab.weight ?? 1), 0); let r = rand(s) * total, ab = pool[pool.length - 1];
  for (const c of pool) { r -= c.weight ?? 1; if (r < 0) { ab = c; break; } }
  const targets = pickTarget(s, a, ab); a.focus = targets[0] ?? a.focus; a.intent = { ability: ab.id, targets }; emit(s, { t: 'intent', actor: a.id, ability: ab.id, targets, ...(retarget ? { retarget } : {}) });
}

/* ------------------------------------------------------------------ turn flow */
const pickNext = (s: BattleState): Actor | null => { let best: Actor | null = null; for (const a of s.actors) { if (a.ko) continue; if (!best || a.nextAct < best.nextAct || (a.nextAct === best.nextAct && (effSpd(a) > effSpd(best) || (effSpd(a) === effSpd(best) && a.id < best.id)))) best = a; } return best; };
function settle(s: BattleState): boolean {
  if (s.outcome) return true;
  const heroes = alive(s, 'hero').length, foes = alive(s, 'enemy').length;
  if (foes === 0 && heroes > 0) { s.outcome = 'won'; s.phase = 'won'; } else if (heroes === 0) { s.outcome = 'lost'; s.phase = 'lost'; } else return false;
  s.active = null; s.pending = null; emit(s, { t: 'end', outcome: s.outcome }); return true;
}
/** Runs the clock forward until a decision is needed (a hero command or a defensive reaction) or the battle is decided. */
export function advance(s: BattleState): void {
  for (let guard = 0; guard < 2000; guard++) {
    if (settle(s)) return;
    const a = pickNext(s); if (!a) return;
    s.tick = Math.max(s.tick, a.nextAct); s.stats.turns++; emit(s, { t: 'turn_start', actor: a.id });
    if (a.side === 'hero') { if (a.guard) { a.guard = false; emit(s, { t: 'guard', actor: a.id, on: false }); } s.active = a.id; s.phase = 'command'; s.stats.rounds = (s.stats.rounds ?? 0) + 1; emitResource(s, a); return; }
    if (!enemyTurn(s, a)) return;
  }
  throw new Error('battle did not settle');
}
function enemyTurn(s: BattleState, a: Actor): boolean {
  if (a.stagger) { a.stagger = false; emit(s, { t: 'stagger', actor: a.id }); finishAction(s, a, null, RULES.staggerDelay); return true; }
  let intent: Intent | null = a.intent; if (!intent) { chooseIntent(s, a); intent = a.intent; } if (!intent) return true;
  let ab = ABILITIES[intent.ability], targets = intent.targets.filter(id => !actorOf(s, id).ko);
  if (!targets.length || (ab.target !== 'all' && targets.length !== intent.targets.length)) { targets = pickTarget(s, a, ab); a.intent = { ability: ab.id, targets }; emit(s, { t: 'intent', actor: a.id, ability: ab.id, targets, retarget: true }); }
  if (ab.target === 'all') targets = opposing(s, a).map(x => x.id);
  if (!targets.length) return true;
  s.actionSeq++; const crit = rand(s) < a.stats.crit;
  emit(s, { t: 'action', actor: a.id, ability: ab.id, targets, kind: ab.kind, actionId: s.actionSeq });
  if (ab.reaction && ab.reaction.length) { s.pending = { actor: a.id, ability: ab.id, targets, crit, actionId: s.actionSeq, kinds: ab.reaction }; s.phase = 'reaction'; emit(s, { t: 'reaction_prompt', actor: a.id, ability: ab.id, targets, kinds: ab.reaction }); return false; }
  resolveEnemy(s, a, ab, targets, crit, { kind: 'none', grade: 'none' }); finishAction(s, a, ab); void ab; return true;
}
function resolveEnemy(s: BattleState, a: Actor, ab: AbilityDef, targets: string[], crit: boolean, r: ReactionInput) {
  const eligible = r.kind === 'standard' || r.kind === 'none' || (ab.reaction ?? []).includes(r.kind);
  const kind = eligible ? r.kind : 'none', grade = eligible ? r.grade : 'none', mul = reactionMul(kind, grade);
  const tgts = targets.map(id => actorOf(s, id));
  if (ab.reaction?.length) emit(s, { t: 'reaction', kind, grade, mul, targets });
  const hurt = new Set<string>(), guarded = new Set<string>();
  ab.hits.forEach((h, i) => {
    for (const t of tgts) {
      if (t.ko) continue; if (t.guard) guarded.add(t.id);
      if (mul === 0) { emit(s, { t: 'dodged', source: a.id, target: t.id, idx: i }); continue; }
      const d = damage(s, a, t, ab, h.coef, { crit, timing: 'ok', guard: t.guard, react: mul }, i, ab.hits.length, kind === 'none' ? {} : { reaction: `${kind}:${grade}` }); if (d > 0) hurt.add(t.id);
    }
  });
  for (const id of guarded) { const t = actorOf(s, id); if (t.guard) { t.guard = false; emit(s, { t: 'guard', actor: t.id, on: false }); } }
  for (const id of hurt) { const t = actorOf(s, id); if (!t.ko) { t.drive = clampRes(t.drive + half(t, RULES.hitDrive), RULES.driveMax); emitResource(s, t); } }
  if (kind === 'parry' && grade === 'perfect' && !a.ko) { const c = tgts.find(t => !t.ko); if (c) { const atk = abilitiesOf(s, c)[0]; if (atk && atk.kind === 'attack') { damage(s, c, a, atk, RULES.react.counterCoef, { crit: false, timing: 'ok', guard: false, react: 1 }, 0, 1, { counter: true }); breakHit(s, a, { ...atk, breakPower: Math.round(atk.breakPower * 0.5) }); checkPhase(s, a); } } }
  void hurt;
}
/** The player's (or an auto-mode) answer to a telegraphed hostile action. Resolves it and runs the clock on to the next decision. */
export function react(s: BattleState, r: ReactionInput): boolean {
  const p = s.pending; if (s.phase !== 'reaction' || !p) return false;
  const a = actorOf(s, p.actor), ab = ABILITIES[p.ability]; s.pending = null; s.phase = 'command';
  const targets = p.targets.filter(id => !actorOf(s, id).ko);
  resolveEnemy(s, a, ab, targets, p.crit, r); finishAction(s, a, ab); advance(s); return true;
}

/** End-of-action bookkeeping shared by heroes and foes: delay, cooldowns, statuses, form drain, break exposure, next intent. */
function finishAction(s: BattleState, a: Actor, ab: AbilityDef | null, delayOverride?: number, entering = false) {
  const delay = delayOverride ?? ab?.delay ?? 1;
  if (a.ko) { settle(s); return; }
  // cooldowns: the one just set does not tick on its own cast
  for (const k of Object.keys(a.cooldowns)) if (k !== ab?.id && a.cooldowns[k] > 0) { a.cooldowns[k]--; if (a.cooldowns[k] === 0) emit(s, { t: 'cooldown', actor: a.id, ability: k, n: 0 }); }
  if (ab && ab.cooldown > 0) { a.cooldowns[ab.id] = ab.cooldown; emit(s, { t: 'cooldown', actor: a.id, ability: ab.id, n: ab.cooldown }); }
  // statuses count the owner's own turns, never the turn they were applied in
  for (const st of [...a.statuses]) {
    const d = STATUSES[st.id]; if (st.appliedAt === s.actionSeq && st.source === a.id) continue;
    if (d.dot) { const dmg = Math.max(1, Math.round(st.power * d.dot.coef * (100 / (100 + a.stats.def)))); a.hp = Math.max(0, a.hp - dmg); s.stats.damageDealt += a.side === 'enemy' ? dmg : 0; emit(s, { t: 'hit', source: st.source, target: a.id, dmg, hp: a.hp, maxHp: a.maxHp, crit: false, weak: 0, idx: 0, of: 1, guard: false, exposed: false, killed: a.hp <= 0, dot: true }); if (a.hp <= 0) { knockOut(s, a); settle(s); return; } emit(s, { t: 'status', actor: a.id, id: st.id, op: 'tick', stacks: st.stacks, turns: st.turns - 1 }); }
    st.turns--; if (st.turns <= 0) { a.statuses = a.statuses.filter(x => x !== st); emit(s, { t: 'status', actor: a.id, id: st.id, op: 'expire', stacks: 0, turns: 0 }); }
  }
  if (a.brk) {
    if (a.brk.resist > 0) a.brk.resist--;
    if (a.brk.exposed) { a.brk.exposeTurns--; if (a.brk.exposeTurns <= 0) { a.brk.exposed = false; a.brk.cur = a.brk.max; a.brk.resist = enemyDef(a).boss ? 1 : 0; emit(s, { t: 'expose_end', actor: a.id }); } }
  }
  if (a.form > 0 && !entering) {
    const f = formDef(a); if (f) { a.drive = clampRes(a.drive - f.drain, RULES.driveMax); a.formLeft--; if (a.drive <= 0 || a.formLeft <= 0) { emit(s, { t: 'form', actor: a.id, op: 'exit', form: 0, reason: a.formLeft <= 0 ? 'limit' : 'drain' }); a.form = 0; a.formLeft = 0; } }
  }
  a.nextAct = s.tick + delayTo(a, delay); emitResource(s, a);
  if (a.side === 'enemy') { a.intent = null; chooseIntent(s, a); }
  settle(s);
}

/* ------------------------------------------------------------------ hero commands */
export interface CommandResult { ok: boolean; reason?: string }
export function submit(s: BattleState, cmd: Command): CommandResult {
  if (s.phase !== 'command' || !s.active) return { ok: false, reason: 'Not accepting commands' };
  const a = actorOf(s, s.active), ab = ABILITIES[cmd.ability]; if (!ab) return { ok: false, reason: 'Unknown command' };
  const why = whyNot(s, a, ab, cmd.target); if (why) return { ok: false, reason: why };
  if ((ab.target === 'single' || ab.target === 'adjacent' || ab.target === 'ally') && !cmd.target) return { ok: false, reason: 'Needs a target' };
  if (ab.kind === 'attack' || ab.kind === 'technique' || ab.kind === 'signature') if (ab.target !== 'self' && !resolveTargets(s, a, ab, cmd.target).length) return { ok: false, reason: 'No target' };
  perform(s, a, ab, cmd); advance(s); return { ok: true };
}
function perform(s: BattleState, a: Actor, ab: AbilityDef, cmd: Command) {
  s.actionSeq++; const targets = resolveTargets(s, a, ab, cmd.target), timing: TimingGrade = cmd.timing === 'perfect' ? 'perfect' : 'ok';
  emit(s, { t: 'action', actor: a.id, ability: ab.id, targets, kind: ab.kind, timing, actionId: s.actionSeq });
  a.energy = clampRes(a.energy - ab.cost, RULES.energyMax); let entering = false;
  if (ab.kind === 'guard') { a.guard = true; emit(s, { t: 'guard', actor: a.id, on: true }); }
  if (ab.kind === 'transform') { const next = heroDef(a).forms[a.form + 1]; a.drive = clampRes(a.drive - RULES.transform.cost, RULES.driveMax); a.form = next.id; a.formLeft = next.maxActs; entering = true; emit(s, { t: 'form', actor: a.id, op: 'enter', form: next.id, reason: 'manual' }); }
  if (ab.kind === 'revert') { emit(s, { t: 'form', actor: a.id, op: 'exit', form: 0, reason: 'manual' }); a.form = 0; a.formLeft = 0; }
  const dmgKind = ab.kind === 'attack' || ab.kind === 'technique' || ab.kind === 'signature';
  if (dmgKind && ab.hits.length) {
    const crit = rand(s) < a.stats.crit, tgts = targets.map(id => actorOf(s, id)); if (timing === 'perfect') s.stats.perfects++;
    ab.hits.forEach((h, i) => { for (const id of hitTargets(ab, targets, h.on)) { const t = actorOf(s, id); if (t.ko) continue; damage(s, a, t, ab, h.coef, { crit, timing, guard: false, react: 1 }, i, ab.hits.length); } });
    for (const t of tgts) { if (t.ko) continue; breakHit(s, t, ab); checkPhase(s, t); }
    for (const st of ab.status ?? []) for (const t of st.to === 'self' ? [a] : st.to === 'all' ? tgts : tgts.slice(0, 1)) if (!t.ko) applyStatus(s, a, t, st.id, s.actionSeq);
  } else for (const st of ab.status ?? []) applyStatus(s, a, a, st.id, s.actionSeq);
  // resources: Charge gives no Drive while transformed; every Drive gain is halved in a form
  const g = ab.gain; a.energy = clampRes(a.energy + (g.energy ?? 0), RULES.energyMax);
  const dr = ab.kind === 'charge' && a.form > 0 ? 0 : g.drive ?? 0; if (dr) a.drive = clampRes(a.drive + half(a, dr), RULES.driveMax);
  finishAction(s, a, ab, undefined, entering);
}

/* ------------------------------------------------------------------ previews (the same math as the resolver) */
export interface Preview { ok: boolean; reason: string | null; cost: number; delay: number; cooldown: number; legalTargets: string[]; needsTarget: boolean; critChance: number; breakPower: number; targets: { id: string; perHit: number[]; total: number; weak: number; lethal: boolean }[]; status: string[] }
export function preview(s: BattleState, actorId: string, abilityId: string, target?: string): Preview {
  const a = actorOf(s, actorId), ab = ABILITIES[abilityId], legal = legalTargets(s, a, ab), needs = ab.target === 'single' || ab.target === 'adjacent' || ab.target === 'ally';
  const why = whyNot(s, a, ab, needs ? target : undefined), out: Preview['targets'] = [];
  if (ab.hits.length && (!needs || target)) {
    const ids = resolveTargets(s, a, ab, target);
    for (const id of ids) { const t = actorOf(s, id), per: number[] = []; ab.hits.forEach(h => { if (hitTargets(ab, ids, h.on).includes(id)) per.push(calcHit(a, t, ab, h.coef, { crit: false, timing: 'ok', guard: false, react: 1 })); }); const total = per.reduce((x, y) => x + y, 0); if (per.length) out.push({ id, perHit: per, total, weak: weakness(t, ab.element), lethal: total >= t.hp }); }
  }
  return { ok: !why, reason: why, cost: ab.cost, delay: ab.delay, cooldown: ab.cooldown, legalTargets: legal, needsTarget: needs, critChance: a.stats.crit, breakPower: ab.breakPower, targets: out, status: (ab.status ?? []).map(x => STATUSES[x.id].name) };
}
/** The next `n` actors the clock will reach, assuming ordinary delays (an estimate: a heavy move or a speed change reorders it). */
export function projectQueue(s: BattleState, n: number = RULES.queueLen): { actor: string; tick: number }[] {
  const sim = s.actors.filter(a => !a.ko).map(a => ({ id: a.id, at: a.nextAct, spd: effSpd(a) })), out: { actor: string; tick: number }[] = [];
  for (let i = 0; i < n && sim.length; i++) {
    sim.sort((x, y) => x.at - y.at || y.spd - x.spd || (x.id < y.id ? -1 : 1)); const f = sim[0]; out.push({ actor: f.id, tick: f.at }); f.at += Math.max(1, Math.ceil(RULES.tickBase / f.spd));
  }
  return out;
}

/* ------------------------------------------------------------------ snapshots */
export const serialize = (s: BattleState): string => JSON.stringify({ ...s, events: [] });
export function restore(json: string): BattleState | null {
  try {
    const o = JSON.parse(json) as BattleState;
    if (!o || o.v !== 1 || !ENCOUNTERS[o.encounter] || !Array.isArray(o.actors) || typeof o.rng !== 'number' || typeof o.tick !== 'number') return null;
    for (const a of o.actors) { if (typeof a.id !== 'string' || !Number.isFinite(a.hp) || !(a.side === 'hero' ? HEROES[a.defId] : ENEMIES[a.defId])) return null; }
    o.events = []; return o;
  } catch { return null; }
}
