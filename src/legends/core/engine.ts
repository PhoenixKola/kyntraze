/** Fracture Legends duel engine: createMatch and applyAction. Each call returns a new state and the ordered events that produced it; a rejected action changes nothing and consumes no randomness. Deterministic, replayable, no DOM, no clocks. */
import { CARD, CONTENT_VERSION, isDeckable, isUnitCard } from '../content/cards';
import { pveSnap } from './view';
import { deckProblem } from '../content/decks';
import {
  allUnits,
  boosted,
  championOf,
  clashes,
  defId,
  defOf,
  findUnit,
  payment,
  problem,
  refUnit,
  specsOf,
  stats,
  targetsFor,
  unitsOf,
} from './board';
import { next, shuffle } from './rng';
import {
  MARK_CAP,
  RULES,
  other,
  type Action,
  type Allegiance,
  type CardDef,
  type CardInst,
  type Condition,
  type Effect,
  type EventBody,
  type GameEvent,
  type GoalOn,
  type Mark,
  type Outcome,
  type Player,
  type PveSetup,
  type Side,
  type Snap,
  type StackItem,
  type State,
  type Unit,
  type When,
} from './types';

interface Pending {
  when: When;
  side: Side;
  slot: number;
  iid: number;
  card: string;
  effects: Effect[] /** the wearer or unit the effects speak of */;
  self: number | null;
  targets: string[];
  struck?: number | null;
}
/** What a resolving Technique touched, for champion progress and "when your Technique…" passives. */
interface Facts {
  side: Side;
  allies: Set<number>;
  enemies: Set<number>;
  damaged: boolean;
  hurtUnit: boolean;
  changed: boolean;
}
interface Ctx {
  s: State;
  events: GameEvent[];
  queue: Pending[];
  fired: number /** the current resolution group: one combat, Technique or trigger */;
  group: string;
  groups: number;
  credits: { iid: number; on: GoalOn; key: string }[];
  facts: Facts | null;
}
class MatchError extends Error {}
const context = (s: State): Ctx => ({ s, events: [], queue: [], fired: 0, group: '', groups: 0, credits: [], facts: null });
const nextGroup = (c: Ctx) => {
  c.group = `${c.s.revision}.${++c.groups}`;
};

export function snap(s: State): Snap {
  return {
    ...(s.pve ? { pve: pveSnap(s) } : {}),
    round: s.round,
    phase: s.phase,
    priority: s.priority,
    token: s.token,
    tokenUsed: s.tokenUsed,
    stack: s.stack.map(i => ({ ...i, targets: [...i.targets] })),
    attack: s.attack ? { side: s.attack.side, lanes: s.attack.lanes.map(l => ({ ...l })) } : null,
    players: s.players.map(p => ({
      core: p.core,
      energy: p.energy,
      maxEnergy: p.maxEnergy,
      reserve: p.reserve,
      handCount: p.hand.length,
      deckCount: p.deck.length,
      field: p.field ? { ...p.field } : null,
      fused: p.fused ? { slot: p.fused.slot, card: p.fused.beast.card, champion: p.fused.champion, until: p.fused.until } : null,
      fusedOnce: [...p.fusedOnce],
      units: p.units.map(u => {
        if (!u) return null;
        const innate = Object.fromEntries((defOf(u).innate ?? []).map(k => [k, 'permanent' as const]));
        return {
          ...u,
          keywords: { ...u.keywords, ...innate },
          marks: { ...u.marks },
          progress: structuredClone(u.progress),
          hurtBy: [...u.hurtBy],
          uses: { ...u.uses },
          relic: u.relic ? { ...u.relic } : null,
          def: defId(u),
          ...stats(s, u),
        };
      }),
    })),
  };
}
const emit = (c: Ctx, e: EventBody) => {
  c.events.push({ ...e, seq: ++c.s.seq, rev: c.s.revision, snap: snap(c.s) });
};

/* ------------------------------------------------------------------ champion progress */
const credit = (c: Ctx, iid: number | null | undefined, on: GoalOn, key: string = c.group) => {
  if (iid !== null && iid !== undefined) c.credits.push({ iid, on, key });
};
/** Counted only after a group has been cleaned up: a champion that did not survive it earns nothing. */
function commit(c: Ctx) {
  for (const { iid, on, key } of c.credits.splice(0)) {
    const u = findUnit(c.s, iid);
    if (!u || u.overdrive || c.s.phase === 'over') continue;
    const goal = defOf(u).goals?.find(g => g.on === on);
    if (!goal) continue;
    const list = u.progress[on] ?? [];
    if (list.length >= goal.need || list.includes(key)) continue;
    u.progress[on] = [...list, key];
    emit(c, { type: 'progress', side: u.owner, unit: u.iid, goal: on, count: list.length + 1, need: goal.need });
  }
}

/* ------------------------------------------------------------------ triggers and cleanup */
/** Triggers born at the same moment run initiator's side first, then by slot and instance; later ones queue behind. */
function enqueue(c: Ctx, batch: Pending[]) {
  c.queue.push(
    ...batch.sort((a, b) => Number(a.side !== c.s.initiator) - Number(b.side !== c.s.initiator) || a.slot - b.slot || a.iid - b.iid),
  );
}
interface Match {
  struck?: number | null;
  targets?: string[];
  relicOnly?: boolean;
  nth?: number;
  conditions?: Set<Condition>;
}
/** The triggers of a unit (and its relic) that answer this moment. Per-round limits are spent here. */
function pendingOf(u: Unit, when: When, o: Match = {}): Pending[] {
  const sources = [...(o.relicOnly ? [] : [defId(u)]), ...(u.relic ? [u.relic.card] : [])];
  return sources.flatMap(card =>
    (CARD[card].triggers ?? []).flatMap((t, i) => {
      if (t.when !== when || (t.nth !== undefined && t.nth !== o.nth) || (t.cond && !o.conditions?.has(t.cond))) return [];
      if (t.perRound !== undefined) {
        const key = `${card}:${i}`;
        if ((u.uses[key] ?? 0) >= t.perRound) return [];
        u.uses[key] = (u.uses[key] ?? 0) + 1;
      }
      return [
        {
          when,
          side: u.owner,
          slot: u.slot,
          iid: u.iid,
          card,
          effects: t.effects,
          self: u.iid,
          targets: o.targets ?? [],
          struck: o.struck ?? null,
        },
      ];
    }),
  );
}
function fieldPending(s: State, side: Side, when: When): Pending[] {
  const f = s.players[side].field,
    passive = side === 1 && s.pve?.passive ? s.pve.passive : null;
  const own = f
    ? (CARD[f.card].triggers ?? [])
        .filter(t => t.when === when)
        .map(t => ({ when, side, slot: -1, iid: f.iid, card: f.card, effects: t.effects, self: null, targets: [] }))
    : [];
  const boss = passive
    ? (CARD[passive].triggers ?? [])
        .filter(t => t.when === when)
        .map(t => ({ when, side, slot: -2, iid: 0, card: passive, effects: t.effects, self: null, targets: [] }))
    : [];
  return [...boss, ...own];
}
const boardPending = (s: State, when: When) =>
  ([0, 1] as Side[]).flatMap(side => [...fieldPending(s, side, when), ...unitsOf(s, side).flatMap(u => pendingOf(u, when))]);
/** Takes a unit off the board; its relic is discarded. */
function lift(c: Ctx, u: Unit) {
  const p = c.s.players[u.owner];
  p.units[u.slot] = null;
  if (u.relic) p.discard.push(u.relic);
}
/** A champion leaving while fused takes its familiar with it: one discard, no death of its own, the slot released. */
function loseFusion(c: Ctx, u: Unit) {
  const p = c.s.players[u.owner];
  if (p.fused?.champion !== u.iid) return;
  const { beast, slot } = p.fused;
  p.fused = null;
  p.discard.push({ iid: beast.iid, card: beast.card });
  emit(c, { type: 'fusionLost', side: u.owner, card: beast.card, slot });
}
function cleanup(c: Ctx) {
  for (;;) {
    const dead = allUnits(c.s).filter(u => stats(c.s, u).health <= 0);
    if (!dead.length) return;
    const born: Pending[] = [];
    for (const u of dead) born.push(...pendingOf(u, 'defeated'));
    // those who watch an enemy fall answer if they are still standing
    for (const u of dead) {
      for (const id of u.hurtBy) credit(c, id, 'harvest', `u${u.iid}`);
      for (const w of unitsOf(c.s, other(u.owner)))
        if (!dead.includes(w))
          born.push(...pendingOf(w, 'enemyDefeated', { conditions: new Set<Condition>(u.marks.brand ? ['branded'] : []) }));
    }
    for (const u of dead) {
      lift(c, u);
      c.s.players[u.owner].discard.push({ iid: u.iid, card: u.card });
    }
    for (const u of dead) emit(c, { type: 'death', unit: u.iid, side: u.owner, card: u.card });
    for (const u of dead) loseFusion(c, u);
    enqueue(c, born);
  }
}
function finish(c: Ctx, outcome: Outcome) {
  c.s.outcome = outcome;
  c.s.phase = 'over';
  c.queue = [];
  c.credits = [];
  emit(c, { type: 'outcome', outcome });
}
/** Victory is judged at group boundaries only. When both Cores break at the same moment the Core that is less broken wins, and only an exact tie (or a simultaneous deck-out) is a draw; in an adventure encounter a tie goes to you. */
function judge(c: Ctx) {
  if (c.s.phase === 'over') return;
  const [a, b] = c.s.players,
    dead = [a.core <= 0 || a.deckedOut, b.core <= 0 || b.deckedOut];
  if (!dead[0] && !dead[1]) return;
  const bothCores = a.core <= 0 && b.core <= 0,
    closer: Side | null = bothCores && a.core !== b.core ? (a.core > b.core ? 0 : 1) : null;
  finish(c, {
    winner: dead[0] && dead[1] ? (c.s.pve ? 0 : closer) : dead[0] ? 1 : 0,
    reason: a.core <= 0 || b.core <= 0 ? 'core' : 'deckout',
  });
}
/** An encounter's next phase begins the moment its Core has fallen to the threshold and it still stands. */
function phaseCheck(c: Ctx) {
  const s = c.s,
    pve = s.pve;
  if (!pve || s.phase === 'over') return;
  for (;;) {
    const ph = pve.phases[pve.phase],
      boss = s.players[1];
    if (!ph || boss.core <= 0 || boss.core > ph.at) return;
    pve.phase++;
    pve.passive = ph.passive;
    if (ph.restore) boss.core = Math.min(pve.start, boss.core + ph.restore);
    if (ph.energy) {
      boss.energy = Math.min(RULES.energyMax, boss.energy + ph.energy);
    }
    nextGroup(c);
    emit(c, { type: 'phase', phase: pve.phase, name: ph.name, text: ph.text, passive: ph.passive });
    for (const u of ph.units ?? []) {
      if (boss.units[u.slot]) continue;
      const unit = fresh({ iid: ++s.nextId, card: u.card }, 1, u.slot);
      boss.units[u.slot] = unit;
      emit(c, { type: 'summon', side: 1, unit: unit.iid, slot: u.slot, card: u.card });
    }
    for (const e of ph.effects ?? []) run(c, e, { side: 1, self: null, targets: [], struck: null, champion: null, hero: 'neutral' });
    cleanup(c);
  }
}
function settle(c: Ctx) {
  if (c.s.phase === 'over') return;
  cleanup(c);
  phaseCheck(c);
  judge(c);
  commit(c);
  const group = c.group,
    facts = c.facts;
  c.facts = null;
  while (c.queue.length && (c.s.phase as string) !== 'over') {
    const t = c.queue.shift()!;
    if (++c.fired > RULES.triggers) throw new MatchError('Trigger limit exceeded');
    const self = t.self === null ? null : findUnit(c.s, t.self);
    // a strike already made, and a defeat, still answer after the unit itself is gone
    if (t.self !== null && !self && t.when !== 'defeated' && t.when !== 'strike' && t.when !== 'strikeCore') continue;
    nextGroup(c);
    emit(c, { type: 'trigger', unit: t.self, side: t.side, card: t.card });
    const source = self && CARD[self.card].kind === 'champion' ? self.iid : null;
    for (const e of t.effects)
      run(c, e, {
        side: t.side,
        self: t.self,
        targets: t.targets,
        struck: t.struck ?? null,
        champion: source,
        hero: CARD[t.card].allegiance,
      });
    cleanup(c);
    phaseCheck(c);
    judge(c);
    commit(c);
  }
  c.group = group;
  c.facts = facts;
}

/* ------------------------------------------------------------------ effects */
/** `champion` is who gets the credit for damage these effects deal. */
interface Scope {
  side: Side;
  self: number | null;
  targets: string[];
  struck: number | null;
  champion: number | null /** whose champion "your champion" means */;
  hero: Allegiance;
}
function touch(c: Ctx, u: Unit) {
  const f = c.facts;
  if (!f) return;
  f.changed = true;
  (u.owner === f.side ? f.allies : f.enemies).add(u.iid);
}
const isChampion = (u: Unit) => CARD[u.card].kind === 'champion';
/** One damage instance: Barrier stops all of it, Brand adds one, Guard soaks what it can. Returns what landed. */
function damageUnit(c: Ctx, u: Unit, amount: number, combat: boolean, by: { side: Side; champion: number | null }): number {
  if (amount <= 0) return 0;
  if (isChampion(u) && by.side !== u.owner) credit(c, u.iid, 'weather');
  touch(c, u);
  if (u.keywords.barrier) {
    delete u.keywords.barrier;
    if (isChampion(u)) credit(c, u.iid, 'prevent');
    emit(c, { type: 'barrier', unit: u.iid, combat });
    return 0;
  }
  let dealt = amount + (u.marks.brand ? 1 : 0);
  const soaked = Math.min(u.guard, dealt);
  if (soaked > 0) {
    u.guard -= soaked;
    dealt -= soaked;
    if (isChampion(u)) credit(c, u.iid, 'prevent');
    emit(c, { type: 'prevent', unit: u.iid, amount: soaked, combat });
  }
  if (dealt <= 0) return 0;
  u.damage += dealt;
  if (by.side !== u.owner) {
    if (by.champion !== null) {
      if (!u.hurtBy.includes(by.champion)) u.hurtBy.push(by.champion);
      credit(c, by.champion, 'impact');
    }
    if (c.facts) c.facts.hurtUnit = c.facts.damaged = true;
  }
  emit(c, { type: 'damage', unit: u.iid, amount: dealt, combat });
  return dealt;
}
function damageCore(c: Ctx, side: Side, amount: number, combat: boolean, champion: number | null) {
  if (amount <= 0) return;
  c.s.players[side].core -= amount;
  credit(c, champion, 'impact');
  if (c.facts && side !== c.facts.side) {
    c.facts.damaged = true;
    c.facts.changed = true;
  }
  emit(c, { type: 'core', side, amount, combat });
}
function draw(c: Ctx, side: Side, n: number) {
  const p = c.s.players[side];
  for (let i = 0; i < n; i++) {
    const inst = p.deck.pop();
    if (!inst) {
      p.deckedOut = true;
      emit(c, { type: 'deckout', side });
      return;
    }
    if (p.hand.length >= RULES.handMax) {
      p.discard.push(inst);
      emit(c, { type: 'burn', side, inst });
    } else {
      p.hand.push(inst);
      emit(c, { type: 'draw', side, inst });
    }
  }
}
function who(c: Ctx, e: { who: string }, sc: Scope): Unit[] {
  const pick = (refs: string[]) => refs.map(r => refUnit(c.s, r)).filter((u): u is Unit => !!u),
    one = (id: number | null) => {
      const u = id === null ? null : findUnit(c.s, id);
      return u ? [u] : [];
    };
  const foes = () => unitsOf(c.s, other(sc.side)),
    best = (score: (u: Unit) => number) =>
      foes()
        .sort((a, b) => score(b) - score(a) || a.slot - b.slot)
        .slice(0, 1);
  switch (e.who) {
    case 'target':
      return pick(sc.targets.slice(0, 1));
    case 'second':
      return pick(sc.targets.slice(1, 2));
    case 'targets':
      return pick(sc.targets);
    case 'self':
      return one(sc.self);
    case 'struck':
      return one(sc.struck);
    case 'champion': {
      const u = championOf(c.s, sc.side, sc.hero);
      return u ? [u] : [];
    }
    case 'weakest':
      return best(u => -stats(c.s, u).health);
    case 'strongest':
      return best(u => stats(c.s, u).attack);
    case 'allies':
      return unitsOf(c.s, sc.side);
    case 'enemies':
      return foes();
    case 'units':
      return allUnits(c.s);
    default:
      return [];
  }
}
function run(c: Ctx, e: Effect, sc: Scope) {
  if (c.s.phase === 'over') return;
  const by = { side: sc.side, champion: sc.champion };
  if (e.op === 'core') damageCore(c, other(sc.side), e.amount, false, sc.champion);
  else if (e.op === 'draw') draw(c, sc.side, e.amount);
  else if (e.op === 'reserve') {
    const p = c.s.players[sc.side],
      add = Math.min(e.amount, RULES.reserveMax - p.reserve);
    if (add > 0) {
      p.reserve += add;
      emit(c, { type: 'reserve', side: sc.side, amount: add });
    }
  } else if (e.op === 'counter') {
    const id = Number((sc.targets[0] ?? '').slice(2)),
      at = c.s.stack.findIndex(i => i.id === id);
    if (at < 0) return;
    const [item] = c.s.stack.splice(at, 1);
    c.s.players[item.side].discard.push(item.inst);
    if (c.facts) c.facts.changed = true;
    emit(c, { type: 'countered', side: item.side, item: item.id, card: item.inst.card });
  } else if (e.op === 'mimic') {
    const self = sc.self === null ? null : findUnit(c.s, sc.self);
    if (!self) return;
    const best = Math.max(0, ...unitsOf(c.s, other(sc.side)).map(u => stats(c.s, u).attack)),
      gain = best - stats(c.s, self).attack;
    if (gain > 0) {
      self.atk += gain;
      emit(c, { type: 'buff', unit: self.iid, atk: gain, hp: 0 });
    }
  } else if (e.op === 'damage') {
    const source = e.amount === 'power' ? refUnit(c.s, sc.targets[0] ?? '') : null;
    if (e.amount === 'power' && !source) return;
    const amount = e.amount === 'power' ? stats(c.s, source!).attack : e.amount,
      list = who(c, e, sc);
    // a champion who lends their strength to a Technique is the one who deals it
    const hitter = source && isChampion(source) ? { side: sc.side, champion: source.iid } : by;
    for (const u of list) damageUnit(c, u, amount + (e.plus && u.marks[e.plus.mark] ? e.plus.amount : 0), false, hitter);
    if (e.finish && list.some(u => stats(c.s, u).health <= 0)) damageCore(c, other(sc.side), e.finish, false, sc.champion);
  } else
    for (const u of who(c, e, sc)) {
      if (e.op === 'heal') {
        const n = Math.min(u.damage, e.amount);
        if (n > 0) {
          u.damage -= n;
          touch(c, u);
          emit(c, { type: 'heal', unit: u.iid, amount: n });
        }
      } else if (e.op === 'buff') {
        const atk = e.atk ?? 0,
          hp = e.hp ?? 0;
        if (e.until === 'round') {
          u.roundAtk += atk;
          u.roundHp += hp;
        } else {
          u.atk += atk;
          u.hp += hp;
        }
        touch(c, u);
        emit(c, { type: 'buff', unit: u.iid, atk, hp });
      } else if (e.op === 'keyword') {
        if (u.keywords[e.keyword] !== 'permanent') u.keywords[e.keyword] = e.until;
        touch(c, u);
        emit(c, { type: 'keyword', unit: u.iid, keyword: e.keyword });
      } else if (e.op === 'guard') {
        u.guard += e.amount;
        touch(c, u);
        emit(c, { type: 'guard', unit: u.iid, amount: e.amount });
      } else if (e.op === 'mark') {
        if (u.owner === sc.side) continue;
        const had = u.marks[e.mark] ?? 0,
          n = Math.min(MARK_CAP[e.mark], had + e.n);
        if (n > had) {
          u.marks[e.mark] = n;
          touch(c, u);
          emit(c, { type: 'mark', unit: u.iid, mark: e.mark, n });
        }
      } else if (e.op === 'consume') {
        const n = u.marks[e.mark] ?? 0;
        if (!n || u.owner === sc.side) continue;
        delete u.marks[e.mark];
        touch(c, u);
        emit(c, { type: 'consume', unit: u.iid, mark: e.mark, n });
        damageUnit(c, u, n * e.per, false, by);
      } else if (e.op === 'exhaust') {
        if (!u.exhausted) {
          u.exhausted = true;
          touch(c, u);
          emit(c, { type: 'exhaust', unit: u.iid });
        }
      } else if (e.op === 'defeat') {
        u.damage = Math.max(u.damage, stats(c.s, u).maxHealth);
        touch(c, u);
        if (sc.champion !== null && u.owner !== sc.side && !u.hurtBy.includes(sc.champion)) u.hurtBy.push(sc.champion);
      } else if (e.op === 'return') {
        const p = c.s.players[u.owner],
          inst: CardInst = { iid: u.iid, card: u.card };
        touch(c, u);
        lift(c, u);
        emit(c, { type: 'return', unit: u.iid, side: u.owner, card: u.card });
        loseFusion(c, u);
        if (p.hand.length >= RULES.handMax) {
          p.discard.push(inst);
          emit(c, { type: 'burn', side: u.owner, inst });
        } else p.hand.push(inst);
      }
    }
}

/* ------------------------------------------------------------------ rounds */
/** The encounter's signature unit enters on its round with its Summon: a targeted Summon takes the strongest of your units. */
function arrive(c: Ctx) {
  const s = c.s,
    a = s.pve?.arrive;
  if (!a || a.done || s.round < a.round) return;
  const boss = s.players[1],
    slot = boss.units[a.unit.slot] ? boss.units.findIndex(u => !u) : a.unit.slot;
  if (slot < 0) return;
  a.done = true;
  const unit = fresh({ iid: ++s.nextId, card: a.unit.card }, 1, slot);
  unit.damage = a.unit.damage ?? 0;
  boss.units[slot] = unit;
  emit(c, { type: 'arrive', unit: unit.iid, card: unit.card, name: s.pve!.name });
  emit(c, { type: 'summon', side: 1, unit: unit.iid, slot, card: unit.card });
  const top = unitsOf(s, 0).sort((x, y) => stats(s, y).attack - stats(s, x).attack || x.slot - y.slot)[0];
  enqueue(
    c,
    pendingOf(unit, 'summon', {
      targets: top && CARD[unit.card].triggers?.some(t => t.when === 'summon' && t.target) ? [`u:${top.iid}`] : [],
    }),
  );
}
function startRound(c: Ctx, round: number) {
  const s = c.s;
  s.round = round;
  s.token = ((s.first + round - 1) % 2) as Side;
  s.tokenUsed = false;
  s.mainPasses = 0;
  s.initiator = s.token;
  s.priority = s.token;
  s.phase = 'main';
  for (const p of s.players) {
    p.maxEnergy = p.showcase ? RULES.energyMax : Math.min(RULES.energyMax, round);
    p.energy = p.maxEnergy;
    p.techUsed = false;
    p.techCount = 0;
    p.aimed = { ally: false, foe: false };
  }
  if (s.pve?.energy) {
    const b = s.players[1];
    b.maxEnergy = Math.min(RULES.energyMax, b.maxEnergy + s.pve.energy);
    b.energy = b.maxEnergy;
  }
  for (const u of allUnits(s)) {
    u.exhausted = false;
    u.uses = {};
  }
  nextGroup(c);
  emit(c, { type: 'round', round, token: s.token });
  arrive(c);
  enqueue(c, boardPending(s, 'roundStart'));
  settle(c);
  if ((s.phase as string) === 'over') return;
  if (round > 1) {
    draw(c, 0, 1);
    draw(c, 1, 1);
    settle(c);
  }
  if (round >= RULES.surge && (s.phase as string) !== 'over') {
    nextGroup(c);
    for (const side of [0, 1] as const) damageCore(c, side, round - RULES.surge + 1, false, null);
    settle(c);
  }
}
/** The Overdrive ends: the champion returns to its highest form keeping its damage, and a survivor's familiar re-forms in its held slot. */
function unfuse(c: Ctx, side: Side) {
  const p = c.s.players[side],
    f = p.fused;
  if (!f) return;
  const u = findUnit(c.s, f.champion);
  if (!u) return;
  const from = defId(u);
  u.overdrive = false;
  emit(c, { type: 'revert', side, unit: u.iid, card: defId(u), from });
  cleanup(c);
  if (!p.fused) return;
  const beast: Unit = {
    ...p.fused.beast,
    exhausted: true,
    guard: 0,
    roundAtk: 0,
    roundHp: 0,
    keywords: Object.fromEntries(Object.entries(p.fused.beast.keywords).filter(([, d]) => d === 'permanent')),
  };
  const slot = p.fused.slot;
  p.units[slot] = beast;
  p.fused = null;
  emit(c, { type: 'reform', side, unit: beast.iid, card: beast.card, slot, champion: u.iid });
}
function endRound(c: Ctx) {
  const s = c.s;
  nextGroup(c);
  enqueue(c, boardPending(s, 'roundEnd'));
  settle(c);
  if ((s.phase as string) === 'over') return;
  for (const side of [0, 1] as Side[]) if (s.players[side].fused && s.round >= s.players[side].fused!.until) unfuse(c, side);
  settle(c);
  if ((s.phase as string) === 'over') return;
  for (const u of allUnits(s)) {
    u.roundAtk = 0;
    u.roundHp = 0;
    u.guard = 0;
    for (const k of ['barrier', 'ward', 'breach'] as const) if (u.keywords[k] === 'round') delete u.keywords[k];
    for (const m of ['trace', 'oath', 'weight'] as Mark[])
      if (u.marks[m]) {
        if (--u.marks[m]! <= 0) delete u.marks[m];
      }
  }
  settle(c);
  if ((s.phase as string) === 'over') return;
  for (const side of [0, 1] as Side[]) {
    const p = s.players[side],
      add = Math.min(p.energy, RULES.reserveMax - p.reserve);
    p.energy = 0;
    if (add > 0) {
      p.reserve += add;
      emit(c, { type: 'bank', side, amount: add });
    }
  }
  if (s.round >= RULES.rounds) finish(c, { winner: null, reason: 'rounds' });
  else startRound(c, s.round + 1);
}

/* ------------------------------------------------------------------ the stack and combat */
function cast(c: Ctx, side: Side, inst: CardInst, targets: string[]) {
  const s = c.s,
    p = s.players[side],
    id = ++s.nextId;
  p.techUsed = true;
  p.techCount++;
  s.stack.push({ id, side, inst, targets });
  emit(c, { type: 'cast', side, item: id, card: inst.card, targets });
  enqueue(
    c,
    unitsOf(s, side).flatMap(u => pendingOf(u, 'technique', { nth: p.techCount })),
  );
  settle(c);
}
/** After a Technique: what its champion learned from it, and which passives answer. */
function aftermath(c: Ctx, side: Side, card: CardDef, f: Facts) {
  const s = c.s,
    p = s.players[side],
    champ = championOf(s, side, card.allegiance),
    enemyTouched = f.enemies.size > 0;
  p.aimed = { ally: p.aimed.ally || f.allies.size > 0, foe: p.aimed.foe || enemyTouched };
  if (champ && CARD[champ.card].hero === card.allegiance) {
    const item = c.group;
    credit(c, champ.iid, 'distinct', card.id);
    if (f.allies.size || enemyTouched) credit(c, champ.iid, 'affect', item);
    if (f.allies.size) credit(c, champ.iid, 'allyAimed', item);
    if (enemyTouched) {
      credit(c, champ.iid, 'foeAimed', item);
      credit(c, champ.iid, 'offensive', card.id);
    }
    if (f.damaged) {
      credit(c, champ.iid, 'offensiveDamage', card.id);
      credit(c, champ.iid, 'impact', item);
      if (card.signature) credit(c, champ.iid, 'signature', item);
    }
    if (card.timing === 'reactive' && f.changed) credit(c, champ.iid, 'reaction', item);
  }
  commit(c);
  const conditions = new Set<Condition>();
  if (f.hurtUnit) conditions.add('damagedEnemy');
  if (enemyTouched) conditions.add('hitEnemy');
  if (card.timing === 'reactive' && f.changed) conditions.add('reactive');
  if (p.aimed.ally && p.aimed.foe) conditions.add('both');
  const struck = [...f.enemies].find(id => findUnit(s, id)) ?? null;
  enqueue(
    c,
    unitsOf(s, side).flatMap(u => pendingOf(u, 'resolved', { conditions, struck })),
  );
  settle(c);
}
function resolveItem(c: Ctx, item: StackItem) {
  const s = c.s,
    card = CARD[item.inst.card],
    specs = specsOf(card),
    base = { side: item.side, item: item.id, card: card.id };
  nextGroup(c);
  s.players[item.side].discard.push(item.inst);
  // each chosen target is judged again; the ones that no longer qualify are dropped, keeping their positions
  const live = item.targets.map((t, i) => (targetsFor(s, item.side, specs[Math.min(i, specs.length - 1)]).includes(t) ? t : ''));
  if (specs.length && !live.some(Boolean)) {
    emit(c, { type: 'fizzle', ...base, reason: 'targets' });
    return;
  }
  const only = item.targets.length === 1 ? refUnit(s, live[0]) : null;
  if (only && only.owner !== item.side && only.keywords.ward) {
    delete only.keywords.ward;
    if (isChampion(only) && card.effects?.some(e => e.op === 'damage' || e.op === 'defeat' || e.op === 'consume')) {
      credit(c, only.iid, 'prevent');
      credit(c, only.iid, 'weather');
    }
    emit(c, { type: 'fizzle', ...base, reason: 'ward' });
    commit(c);
    return;
  }
  const strong = boosted(s, item.side, card),
    champ = card.allegiance === 'neutral' ? null : championOf(s, item.side, card.allegiance),
    mine = champ?.iid ?? null;
  emit(c, { type: 'resolve', ...base, targets: live.filter(Boolean), boosted: strong });
  const facts: Facts = { side: item.side, allies: new Set(), enemies: new Set(), damaged: false, hurtUnit: false, changed: false };
  // a chosen unit counts as touched even if the effect had nothing to change on it
  for (const t of live) {
    const u = refUnit(s, t);
    if (u) (u.owner === item.side ? facts.allies : facts.enemies).add(u.iid);
  }
  for (const e of [...(card.effects ?? []), ...(strong ? card.boost!.effects : [])]) {
    c.facts = facts;
    run(c, e, { side: item.side, self: null, targets: live, struck: null, champion: mine, hero: card.allegiance });
    settle(c);
    c.facts = null;
    if ((s.phase as string) === 'over') return;
  }
  aftermath(c, item.side, card, facts);
}
function resolveAttack(c: Ctx) {
  const s = c.s,
    att = s.attack!,
    def = other(att.side),
    lanes = clashes(s);
  nextGroup(c);
  emit(c, { type: 'clash', side: att.side, lanes });
  const struck: Pending[] = [];
  // every amount was taken from the board before any strike landed
  const hits = lanes.map(l => ({ l, a: findUnit(s, l.attacker)!, d: l.blocker === null ? null : findUnit(s, l.blocker)! }));
  const strike = (from: Unit, to: Unit, amount: number) => {
    const champion = isChampion(from) ? from.iid : null;
    const dealt = damageUnit(c, to, amount, true, { side: from.owner, champion });
    if (dealt > 0 && champion !== null) credit(c, champion, 'strikeDamage');
  };
  for (const { l, a, d } of hits) {
    for (const u of [a, ...(d ? [d] : [])]) if (isChampion(u)) credit(c, u.iid, 'combat');
    if (d) {
      strike(a, d, l.toBlocker);
      strike(d, a, l.toAttacker);
      if (l.toBlocker > 0) struck.push(...pendingOf(a, 'strike', { struck: d.iid }));
      if (l.toAttacker > 0) struck.push(...pendingOf(d, 'strike', { struck: a.iid }));
    }
    if (l.toCore > 0) {
      const champion = isChampion(a) ? a.iid : null;
      damageCore(c, def, l.toCore, true, champion);
      credit(c, champion, 'strikeDamage');
      if (!d) struck.push(...pendingOf(a, 'strike'));
      struck.push(...pendingOf(a, 'strikeCore'));
    }
  }
  cleanup(c);
  enqueue(c, struck);
  s.attack = null;
  settle(c);
}
function closeWindow(c: Ctx) {
  const s = c.s;
  while (s.stack.length && (s.phase as string) !== 'over') resolveItem(c, s.stack.pop()!);
  if (s.attack && (s.phase as string) !== 'over') resolveAttack(c);
  if ((s.phase as string) === 'over') return;
  s.attack = null;
  s.phase = 'main';
  s.priority = other(s.initiator);
  s.windowPasses = 0;
}

/* ------------------------------------------------------------------ actions */
const fresh = (inst: CardInst, owner: Side, slot: number): Unit => ({
  iid: inst.iid,
  card: inst.card,
  owner,
  slot,
  damage: 0,
  atk: 0,
  hp: 0,
  roundAtk: 0,
  roundHp: 0,
  keywords: Object.fromEntries((CARD[inst.card].keywords ?? []).map(k => [k, 'permanent'])),
  exhausted: false,
  relic: null,
  marks: {},
  guard: 0,
  form: 0,
  overdrive: false,
  progress: {},
  hurtBy: [],
  uses: {},
});
function play(c: Ctx, a: Extract<Action, { type: 'play' }>) {
  const s = c.s,
    p = s.players[a.side],
    at = p.hand.findIndex(x => x.iid === a.card),
    inst = p.hand[at],
    card = CARD[inst.card],
    targets = a.targets ?? [],
    pay = payment(s, a.side, card);
  p.reserve -= pay.reserve;
  p.energy -= pay.energy;
  p.hand.splice(at, 1);
  const inWindow = s.phase === 'window';
  if (!inWindow) {
    s.mainPasses = 0;
    s.initiator = a.side;
  }
  nextGroup(c);
  emit(c, { type: 'play', side: a.side, inst, targets });
  if (card.kind === 'technique') {
    cast(c, a.side, inst, targets);
    if ((s.phase as string) === 'over') return;
    s.phase = 'window';
    s.windowPasses = 0;
    s.priority = other(a.side);
    return;
  }
  if (isUnitCard(card)) {
    const u = fresh(inst, a.side, a.slot!);
    p.units[a.slot!] = u;
    emit(c, { type: 'summon', side: a.side, unit: u.iid, slot: u.slot, card: card.id });
    enqueue(c, pendingOf(u, 'summon', { targets }));
  } else if (card.kind === 'relic') {
    const u = refUnit(s, targets[0])!;
    if (u.relic) p.discard.push(u.relic);
    u.relic = inst;
    emit(c, { type: 'equip', side: a.side, unit: u.iid, card: card.id });
    enqueue(c, pendingOf(u, 'summon', { relicOnly: true }));
  } else {
    if (p.field) p.discard.push(p.field);
    p.field = inst;
    emit(c, { type: 'field', side: a.side, card: card.id });
  }
  s.priority = other(a.side);
  settle(c);
}
function awaken(c: Ctx, a: Extract<Action, { type: 'awaken' }>) {
  const s = c.s,
    p = s.players[a.side],
    u = findUnit(s, a.unit)!,
    from = defId(u);
  s.mainPasses = 0;
  s.initiator = a.side;
  nextGroup(c);
  u.form++;
  p.energy -= defOf(u).cost;
  u.progress = {};
  for (const x of allUnits(s)) x.hurtBy = x.hurtBy.filter(id => id !== u.iid);
  emit(c, { type: 'awaken', side: a.side, unit: u.iid, card: defId(u), from });
  s.priority = other(a.side);
  settle(c);
}
function fuse(c: Ctx, a: Extract<Action, { type: 'fuse' }>) {
  const s = c.s,
    p = s.players[a.side],
    u = findUnit(s, a.unit)!,
    beast = findUnit(s, a.beast)!;
  s.mainPasses = 0;
  s.initiator = a.side;
  nextGroup(c);
  p.energy -= RULES.fusion;
  if (beast.relic) p.discard.push(beast.relic);
  p.units[beast.slot] = null;
  p.fused = { champion: u.iid, beast: { ...beast, relic: null }, slot: beast.slot, until: s.round + 1 };
  u.overdrive = true;
  p.fusedOnce.push(u.card);
  emit(c, { type: 'fuse', side: a.side, unit: u.iid, card: defId(u), beast: beast.iid, beastCard: beast.card, slot: beast.slot });
  enqueue(c, pendingOf(u, 'fuse'));
  s.priority = other(a.side);
  settle(c);
}
function execute(c: Ctx, a: Action) {
  const s = c.s;
  switch (a.type) {
    case 'concede':
      finish(c, { winner: other(a.side), reason: 'concede' });
      return;
    case 'mulligan': {
      const p = s.players[a.side];
      p.pick = [...a.cards];
      p.mulliganed = true;
      if (!s.players.every(x => x.mulliganed)) return;
      for (const side of [0, 1] as Side[]) {
        const q = s.players[side],
          back = q.hand.filter(x => q.pick!.includes(x.iid));
        q.hand = q.hand.filter(x => !q.pick!.includes(x.iid));
        q.pick = null;
        for (let i = 0; i < back.length; i++) q.hand.push(q.deck.pop()!);
        if (back.length) {
          const [rng, deck] = shuffle(s.rng, [...q.deck, ...back]);
          s.rng = rng;
          q.deck = deck;
        }
        emit(c, { type: 'mulligan', side, count: back.length });
      }
      startRound(c, 1);
      return;
    }
    case 'play':
      play(c, a);
      return;
    case 'awaken':
      awaken(c, a);
      return;
    case 'fuse':
      fuse(c, a);
      return;
    case 'attack': {
      s.mainPasses = 0;
      s.initiator = a.side;
      s.tokenUsed = true;
      s.attack = { side: a.side, lanes: a.attackers.map(attacker => ({ attacker, blocker: null, blocked: false })) };
      for (const id of a.attackers) findUnit(s, id)!.exhausted = true;
      nextGroup(c);
      emit(c, { type: 'attack', side: a.side, attackers: [...a.attackers] });
      enqueue(
        c,
        a.attackers.flatMap(id => pendingOf(findUnit(s, id)!, 'attack')),
      );
      settle(c);
      if ((s.phase as string) === 'over') return;
      s.phase = 'block';
      s.priority = other(a.side);
      return;
    }
    case 'block': {
      for (const [att, blk] of a.blocks) {
        const lane = s.attack!.lanes.find(l => l.attacker === att)!;
        lane.blocker = blk;
        lane.blocked = true;
        findUnit(s, blk)!.exhausted = true;
      }
      s.phase = 'window';
      s.windowPasses = 0;
      s.priority = a.side;
      emit(c, { type: 'block', side: a.side, blocks: a.blocks.map(p => [p[0], p[1]]) });
      return;
    }
    case 'pass': {
      emit(c, { type: 'pass', side: a.side });
      if (s.phase === 'window') {
        if (++s.windowPasses >= 2) closeWindow(c);
        else s.priority = other(a.side);
        return;
      }
      if (++s.mainPasses >= 2) endRound(c);
      else s.priority = other(a.side);
    }
  }
}

export type Result = { ok: true; state: State; events: GameEvent[] } | { ok: false; error: string };
export function applyAction(state: State, action: Action): Result {
  const why = problem(state, action);
  if (why) return { ok: false, error: why };
  const c = context(structuredClone(state));
  c.s.revision++;
  try {
    execute(c, action);
  } catch (e) {
    if (e instanceof MatchError) return { ok: false, error: e.message };
    throw e;
  }
  return { ok: true, state: c.s, events: c.events };
}
/** `showcase` (the unlock-all demonstration duel only): that side opens with its champion and familiar, full energy, and no awakening conditions. */
export interface Setup {
  seed: number;
  decks: [string[], string[]];
  showcase?: [boolean, boolean] /** an adventure encounter (B50); absent in every standard duel */;
  pve?: PveSetup;
}
export function createMatch({ seed, decks, showcase, pve }: Setup): { state: State; events: GameEvent[] } {
  if (pve) {
    for (const d of decks) {
      const bad = d.find(id => !CARD[id] || !isDeckable(CARD[id]));
      if (bad) throw new Error(`Unknown or non-deck card ${bad}`);
    }
  } else
    for (const d of decks) {
      const why = deckProblem(d);
      if (why) throw new Error(why);
    }
  let rng = seed >>> 0,
    nextId = 0;
  const players = decks.map((list, side) => {
    const [after, deck] = shuffle(
      rng,
      list.map(card => ({ iid: ++nextId, card })),
    );
    rng = after;
    // Champion call: your champion and its familiar always lie within the first RULES.call cards you will see (the opening hand counts), so a deck's identity shows up in most duels
    const star = (x: CardInst) => CARD[x.card].kind === 'champion' || CARD[x.card].kind === 'familiar',
      near = Math.max(0, deck.length - RULES.call);
    for (let i = 0; i < near; i++)
      if (star(deck[i])) {
        const free: number[] = [];
        for (let k = near; k < deck.length; k++) if (!star(deck[k])) free.push(k);
        if (!free.length) break;
        const [after, r] = next(rng);
        rng = after;
        const j = free[Math.floor(r * free.length)];
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
    if (showcase?.[side]) {
      const stars = deck.filter(x => CARD[x.card].kind === 'champion' || CARD[x.card].kind === 'familiar');
      deck.splice(0, deck.length, ...deck.filter(x => !stars.includes(x)), ...stars);
    }
    const p: Player = {
      core: RULES.core,
      energy: 0,
      maxEnergy: 0,
      reserve: 0,
      units: Array<Unit | null>(RULES.slots).fill(null),
      field: null,
      hand: deck.splice(deck.length - RULES.hand),
      discard: [],
      techUsed: false,
      techCount: 0,
      aimed: { ally: false, foe: false },
      mulliganed: false,
      fused: null,
      fusedOnce: [],
      showcase: !!showcase?.[side],
      deck,
      pick: null,
      deckedOut: false,
    };
    return p;
  }) as [Player, Player];
  const [after, order] = shuffle(rng, [0, 1] as Side[]);
  rng = after;
  const first = order[0];
  const state: State = {
    rules: RULES.version,
    content: CONTENT_VERSION,
    seed: seed >>> 0,
    rng,
    round: 0,
    phase: 'mulligan',
    priority: first,
    token: first,
    tokenUsed: false,
    stack: [],
    attack: null,
    players,
    outcome: null,
    revision: 0,
    first,
    initiator: first,
    mainPasses: 0,
    windowPasses: 0,
    nextId,
    seq: 0,
  };
  if (pve) {
    players[0].core = pve.core[0];
    players[1].core = pve.core[1];
    players[0].reserve = Math.min(RULES.reserveMax, pve.reserve ?? 0);
    for (const u of pve.start ?? []) {
      const unit = fresh({ iid: ++state.nextId, card: u.card }, 1, u.slot);
      unit.damage = u.damage ?? 0;
      players[1].units[u.slot] = unit;
    }
    state.pve = {
      version: 1,
      boss: pve.boss,
      name: pve.name,
      phase: 0,
      passive: pve.passive ?? null,
      start: pve.core[1],
      phases: pve.phases ?? [],
      energy: pve.energy ?? 0,
      arrive: pve.arrive ? { ...pve.arrive, done: false } : null,
    };
  }
  const c = context(state);
  emit(c, { type: 'start', first });
  return { state, events: c.events };
}
export interface Record1 extends Setup {
  rules: number;
  content: string;
  actions: Action[];
}
/** A match is its setup plus the accepted actions. */
export function replay(r: Record1): State {
  if (r.rules !== RULES.version || r.content !== CONTENT_VERSION) throw new Error('This record was made with different rules or cards');
  let { state } = createMatch(r);
  for (const a of r.actions) {
    const res = applyAction(state, a);
    if (!res.ok) throw new Error(`Replay rejected an action: ${res.error}`);
    state = res.state;
  }
  return state;
}
