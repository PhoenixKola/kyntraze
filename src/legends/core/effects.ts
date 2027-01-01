/** Card effects: who they reach and what they do. */
import { nextRng } from '../../core/random';
import { CALL_OF } from '../content/calls';
import {
  type Ctx,
  nextGroup,
  emit,
  fresh,
  cleanup,
  judge,
  commit,
  MatchError,
  isChampion,
  credit,
  lift,
  loseFusion,
  enqueue,
  pendingOf,
} from './context';
import { RULES, type Side, type Allegiance, type Unit, other, type Effect, MARK_CAP, type CardInst, type State } from './types';
import { findUnit, refUnit, unitsOf, championOf, stats, allUnits, defId, slotFree, unshaken } from './board';
import { CARD } from '../content/cards';

/** An encounter's next phase begins the moment its Core has fallen to the threshold and it still stands. */
export function phaseCheck(c: Ctx) {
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
export function settle(c: Ctx) {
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
export interface Scope {
  side: Side;
  self: number | null;
  targets: string[];
  struck: number | null;
  champion: number | null /** whose champion "your champion" means */;
  hero: Allegiance;
}
export function touch(c: Ctx, u: Unit) {
  const f = c.facts;
  if (!f) return;
  f.changed = true;
  (u.owner === f.side ? f.allies : f.enemies).add(u.iid);
}
/** One damage instance: Barrier stops all of it, Brand adds one, Guard soaks what it can. Returns what landed. */
export function damageUnit(c: Ctx, u: Unit, amount: number, combat: boolean, by: { side: Side; champion: number | null }): number {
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
export function damageCore(c: Ctx, side: Side, amount: number, combat: boolean, champion: number | null) {
  if (amount <= 0) return;
  c.s.players[side].core -= amount;
  credit(c, champion, 'impact');
  if (c.facts && side !== c.facts.side) {
    c.facts.damaged = true;
    c.facts.changed = true;
  }
  emit(c, { type: 'core', side, amount, combat });
}
export function draw(c: Ctx, side: Side, n: number) {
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
/** A used Technique goes to the discard; a champion call is shuffled back into the deck as its champion. */
export function spend(c: Ctx, side: Side, inst: CardInst) {
  const p = c.s.players[side],
    card = CARD[inst.card].recall;
  if (!card) {
    p.discard.push(inst);
    return;
  }
  const [r, after] = nextRng(c.s.rng);
  c.s.rng = after;
  p.deck.splice(Math.floor(r * (p.deck.length + 1)), 0, { iid: inst.iid, card });
  emit(c, { type: 'recall', side, card });
}
/** While a champion stands, its other copies in hand are its call; when it falls they are the champion again. */
export function answerCalls(s: State) {
  s.players.forEach((p, side) => {
    for (const x of p.hand) {
      const star = CARD[x.card].recall ?? x.card;
      if (CALL_OF[star]) x.card = unitsOf(s, side as Side).some(u => u.card === star) ? CALL_OF[star] : star;
    }
  });
}
export function who(c: Ctx, e: { who: string }, sc: Scope): Unit[] {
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
export function run(c: Ctx, e: Effect, sc: Scope) {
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
    spend(c, item.side, item.inst);
    if (c.facts) c.facts.changed = true;
    emit(c, { type: 'countered', side: item.side, item: item.id, card: item.inst.card });
  } else if (e.op === 'spawn') {
    const p = c.s.players[sc.side];
    for (let slot = 0, left = e.n; slot < RULES.slots && left > 0; slot++) {
      if (!slotFree(c.s, sc.side, slot)) continue;
      left--;
      const unit = fresh({ iid: ++c.s.nextId, card: e.card }, sc.side, slot);
      p.units[slot] = unit;
      if (c.facts) c.facts.changed = true;
      emit(c, { type: 'summon', side: sc.side, unit: unit.iid, slot, card: e.card });
    }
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
        if (u.owner !== sc.side && unshaken(u)) emit(c, { type: 'steady', unit: u.iid });
        else if (!u.exhausted) {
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
        if (CARD[u.card].token) {
          emit(c, { type: 'death', unit: u.iid, side: u.owner, card: u.card });
          continue;
        }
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
export function arrive(c: Ctx) {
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
/** The Overdrive ends: the champion returns to its highest form keeping its damage, and a survivor's familiar re-forms in its held slot. */
export function unfuse(c: Ctx, side: Side) {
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
