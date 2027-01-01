/** Pure questions about a board: stats, costs, targets, legality and combat projection. A full state and a player's view answer them identically, so the interface, the AI and the engine can never disagree. */
import { CARD, isUnitCard } from '../content/cards';
import { TOP, formId, overdriveId } from '../content/champions';
import {
  RULES,
  other,
  type Action,
  type Allegiance,
  type Board,
  type CardDef,
  type Clash,
  type Goal,
  type Keyword,
  type Side,
  type TargetSpec,
  type Unit,
} from './types';

export const unitsOf = (b: Board, side: Side): Unit[] => b.players[side].units.filter((u): u is Unit => !!u);
export const allUnits = (b: Board): Unit[] => [...unitsOf(b, 0), ...unitsOf(b, 1)];
export const findUnit = (b: Board, iid: number): Unit | null => allUnits(b).find(u => u.iid === iid) ?? null;
export const unitRef = (iid: number) => `u:${iid}`,
  stackRef = (id: number) => `s:${id}`;
export const refUnit = (b: Board, ref: string): Unit | null => (ref.startsWith('u:') ? findUnit(b, Number(ref.slice(2))) : null);
const isAttacking = (b: Board, iid: number) => !!b.attack?.lanes.some(l => l.attacker === iid);
const isCombatant = (b: Board, iid: number) => !!b.attack?.lanes.some(l => l.attacker === iid || l.blocker === iid);

/** The definition a unit shows now: its card, its awakened form, or its Overdrive state. */
export function defId(u: Unit): string {
  const hero = CARD[u.card].kind === 'champion' ? CARD[u.card].hero! : null;
  return !hero ? u.card : u.overdrive ? overdriveId(hero) : u.form ? formId(hero, u.form) : u.card;
}
export const defOf = (u: Unit): CardDef => CARD[defId(u)];
/** A champion in its highest form, or in Overdrive, cannot be exhausted by the other side. */
export const unshaken = (u: Unit): boolean => CARD[u.card].kind === 'champion' && (u.overdrive || u.form >= TOP[CARD[u.card].hero!]);
/** What a card in hand becomes on the table: a champion comes back in the highest form it has reached this duel. */
export function comesAs(b: Board, side: Side, card: string): string {
  const form = b.players[side].reached[card];
  return form ? formId(CARD[card].hero!, form) : card;
}
const hasKeyword = (u: Unit, k: Keyword) => !!u.keywords[k] || !!defOf(u).innate?.includes(k);
/** A side's champion; a mixed deck may field two, so a hero picks its own (a neutral card takes the first). */
export const championOf = (b: Board, side: Side, hero?: Allegiance): Unit | null =>
  unitsOf(b, side).find(u => CARD[u.card].kind === 'champion' && (!hero || hero === 'neutral' || CARD[u.card].hero === hero)) ?? null;

export function stats(b: Board, u: Unit): { attack: number; maxHealth: number; health: number } {
  const def = defOf(u),
    relic = u.relic ? CARD[u.relic.card] : null;
  let atk = (def.atk ?? 0) + u.atk + u.roundAtk + (relic?.grant?.atk ?? 0),
    hp = (def.hp ?? 0) + u.hp + u.roundHp + (relic?.grant?.hp ?? 0);
  const field = b.players[u.owner].field;
  const auras = [
    ...(field ? [CARD[field.card].aura] : []),
    ...unitsOf(b, u.owner).map(x => {
      const a = defOf(x).aura;
      return a && (a.scope === 'allies' || x.iid !== u.iid) ? a : undefined;
    }),
  ];
  for (const a of auras) {
    if (!a || (a.attacking && !isAttacking(b, u.iid))) continue;
    atk += a.atk ?? 0;
    hp += a.hp ?? 0;
  }
  return { attack: Math.max(0, atk - (u.marks.oath ?? 0)), maxHealth: hp, health: hp - u.damage };
}
export function costOf(b: Board, side: Side, card: CardDef): number {
  const field = b.players[side].field,
    off = card.kind === 'technique' && !b.players[side].techUsed && field ? (CARD[field.card].discount ?? 0) : 0;
  return Math.max(0, card.cost - off);
}
/** Reserve pays for Techniques only, and is spent first. */
const spendable = (b: Board, side: Side, card: CardDef) =>
  b.players[side].energy + (card.kind === 'technique' ? b.players[side].reserve : 0);
export function payment(b: Board, side: Side, card: CardDef): { reserve: number; energy: number } {
  const cost = costOf(b, side, card),
    reserve = card.kind === 'technique' ? Math.min(cost, b.players[side].reserve) : 0;
  return { reserve, energy: cost - reserve };
}
/** Whether a Technique's extra effect applies: its champion has reached the stage, and for a pair both champions stand. */
export function boosted(b: Board, side: Side, card: CardDef): boolean {
  if (!card.boost || card.allegiance === 'neutral') return false;
  const c = championOf(b, side, card.allegiance);
  return !!c && c.form >= card.boost.at && (!card.boost.with || !!championOf(b, side, card.boost.with));
}
export function targetsFor(b: Board, side: Side, spec: TargetSpec, self?: number): string[] {
  if (spec.side === 'enemy-technique') return b.stack.filter(i => i.side !== side).map(i => stackRef(i.id));
  const pool = spec.side === 'ally' ? unitsOf(b, side) : spec.side === 'enemy' ? unitsOf(b, other(side)) : allUnits(b);
  return pool
    .filter(u => {
      if (spec.other && u.iid === self) return false;
      if (spec.combatant && !isCombatant(b, u.iid)) return false;
      if (spec.marked && !u.marks[spec.marked]) return false;
      if (spec.weakened && !(u.damage > 0 || u.marks.brand)) return false;
      if (spec.maxHealth !== undefined && stats(b, u).health > spec.maxHealth) return false;
      return true;
    })
    .map(u => unitRef(u.iid));
}
const summonSpec = (card: CardDef): TargetSpec | undefined =>
  isUnitCard(card) ? card.triggers?.find(t => t.when === 'summon' && t.target)?.target : undefined;
/** The choices a card asks for when played from hand. */
export function specsOf(card: CardDef): TargetSpec[] {
  if (card.kind === 'technique') return card.targets ?? [];
  if (card.kind === 'relic') return [{ side: 'ally', label: 'the ally to equip' }];
  const s = summonSpec(card);
  return s ? [s] : [];
}
/** Which spec each chosen target answers, or null when the list does not fit the card. */
function matchTargets(b: Board, side: Side, card: CardDef, targets: string[]): TargetSpec[] | null {
  const specs = specsOf(card),
    optional = isUnitCard(card);
  if (!specs.length) return targets.length ? null : [];
  if (optional && !targets.length) return targetsFor(b, side, specs[0]).length ? null : [];
  const last = specs.length - 1,
    max = last + (specs[last].max ?? 1);
  if (targets.length < specs.length || targets.length > max || new Set(targets).size !== targets.length) return null;
  const used = targets.map((_, i) => specs[Math.min(i, last)]);
  return targets.every((t, i) => targetsFor(b, side, used[i]).includes(t)) ? used : null;
}

/* ------------------------------------------------------------------ champions */
export interface GoalState extends Goal {
  have: number;
  done: boolean;
}
export const goalsOf = (u: Unit): GoalState[] =>
  (u.overdrive ? [] : (defOf(u).goals ?? [])).map(g => {
    const have = Math.min(g.need, u.progress[g.on]?.length ?? 0);
    return { ...g, have, done: have >= g.need };
  });
/** The form a champion would awaken into, if its chain has one left. */
export function nextForm(u: Unit): CardDef | null {
  const hero = CARD[u.card].kind === 'champion' ? CARD[u.card].hero! : null;
  return hero && !u.overdrive && u.form < TOP[hero] ? CARD[formId(hero, u.form + 1)] : null;
}
export function awakenProblem(b: Board, side: Side, iid: number): string | null {
  const u = findUnit(b, iid);
  if (!u || u.owner !== side || CARD[u.card].kind !== 'champion') return 'Choose your champion';
  const next = nextForm(u);
  if (!next) return u.overdrive ? 'Already in Overdrive' : 'Already at the highest form';
  if (!b.players[side].showcase && goalsOf(u).some(g => !g.done)) return 'The awakening conditions are not met yet';
  return b.players[side].energy < next.cost ? 'Not enough energy' : null;
}
function fuseProblem(b: Board, side: Side, iid: number, beastId: number): string | null {
  const me = b.players[side],
    u = findUnit(b, iid);
  if (!u || u.owner !== side || CARD[u.card].kind !== 'champion') return 'Choose your champion';
  const hero = CARD[u.card].hero!;
  if (u.overdrive || me.fused) return 'Already in Overdrive';
  if (me.fusedOnce.includes(u.card)) return 'This champion has already fused in this duel';
  if (u.form < TOP[hero]) return 'Fusion needs the highest form';
  const beast = findUnit(b, beastId);
  if (!beast || beast.owner !== side || CARD[beast.card].kind !== 'familiar' || CARD[beast.card].hero !== hero)
    return 'Fusion needs this champion’s own familiar in play';
  return me.energy < RULES.fusion ? 'Not enough energy' : null;
}
export const slotFree = (b: Board, side: Side, slot: number) => !b.players[side].units[slot] && b.players[side].fused?.slot !== slot;

const SIDES = [0, 1];
const ints = (v: unknown): v is number[] => Array.isArray(v) && v.every(n => Number.isInteger(n));
/** Why an action is not allowed right now, or null. The single source of legality. */
export function problem(b: Board, a: Action): string | null {
  if (!a || typeof a !== 'object' || !SIDES.includes(a.side)) return 'Not an action';
  if (b.phase === 'over') return 'The duel is over';
  const me = b.players[a.side];
  if (a.type === 'concede') return null;
  if (a.type === 'mulligan') {
    if (b.phase !== 'mulligan') return 'The opening hand is already settled';
    if (me.mulliganed) return 'Already chosen';
    if (!ints(a.cards) || new Set(a.cards).size !== a.cards.length || !a.cards.every(id => me.hand.some(c => c.iid === id)))
      return 'Choose cards from your hand';
    return null;
  }
  if (b.phase === 'mulligan') return 'Choose your opening hand first';
  if (a.side !== b.priority) return 'It is not your turn to act';
  if (a.type === 'pass') return b.phase === 'main' || b.phase === 'window' ? null : 'Assign blockers first';
  if (a.type === 'awaken' || a.type === 'fuse') {
    if (b.phase !== 'main') return 'Only on your main turn';
    return a.type === 'awaken' ? awakenProblem(b, a.side, a.unit) : fuseProblem(b, a.side, a.unit, a.beast);
  }
  if (a.type === 'attack') {
    if (b.phase !== 'main') return 'An attack starts on your main turn';
    if (b.token !== a.side) return 'You do not hold the attack token';
    if (b.tokenUsed) return 'The attack token is spent this round';
    if (!ints(a.attackers) || !a.attackers.length || a.attackers.length > RULES.slots || new Set(a.attackers).size !== a.attackers.length)
      return 'Choose one to five attackers';
    for (const id of a.attackers) {
      const u = findUnit(b, id);
      if (!u || u.owner !== a.side) return 'That unit is not yours';
      if (u.exhausted) return 'An Exhausted unit cannot attack';
    }
    return null;
  }
  if (a.type === 'block') {
    if (b.phase !== 'block' || !b.attack) return 'There is nothing to block';
    if (!Array.isArray(a.blocks) || !a.blocks.every(p => ints(p) && p.length === 2)) return 'Not a block list';
    const lanes = a.blocks.map(p => p[0]),
      blockers = a.blocks.map(p => p[1]);
    if (new Set(lanes).size !== lanes.length) return 'One blocker per attacker';
    if (new Set(blockers).size !== blockers.length) return 'A unit blocks only once';
    for (const [att, blk] of a.blocks) {
      if (!b.attack.lanes.some(l => l.attacker === att) || !findUnit(b, att)) return 'That unit is not attacking';
      const u = findUnit(b, blk);
      if (!u || u.owner !== a.side) return 'That unit is not yours';
      if (u.exhausted) return 'An Exhausted unit cannot block';
    }
    return null;
  }
  if (a.type !== 'play') return 'Unknown action';
  const inst = me.hand.find(c => c.iid === a.card);
  if (!inst) return 'That card is not in your hand';
  const card = CARD[inst.card],
    targets = a.targets ?? [];
  if (!Array.isArray(targets) || !targets.every(t => typeof t === 'string')) return 'Not a target list';
  if (b.phase === 'window') {
    if (card.kind !== 'technique' || card.timing !== 'reactive') return 'Only Reactive Techniques can answer';
    if (b.stack.length >= RULES.stack) return 'The stack is full';
  } else if (b.phase !== 'main') return 'Assign blockers first';
  else if (card.kind === 'technique' && card.timing === 'reactive') return 'A Reactive Technique answers an attack or another Technique';
  if (spendable(b, a.side, card) < costOf(b, a.side, card))
    return card.kind !== 'technique' && me.energy + me.reserve >= card.cost
      ? 'Reserve energy pays only for Techniques'
      : 'Not enough energy';
  if (isUnitCard(card)) {
    if (!Number.isInteger(a.slot) || a.slot! < 0 || a.slot! >= RULES.slots) return 'Choose a slot';
    if (!slotFree(b, a.side, a.slot!)) return me.units[a.slot!] ? 'That slot is taken' : 'That slot is held for a fused familiar';
    if (card.kind === 'champion' && unitsOf(b, a.side).some(u => u.card === card.id)) return 'Your champion is already in play';
    if (card.kind === 'familiar' && (unitsOf(b, a.side).some(u => u.card === card.id) || me.fused?.beast.card === card.id))
      return 'Your familiar is already in play';
  } else if (a.slot !== undefined) return 'This card takes no slot';
  return matchTargets(b, a.side, card, targets) ? null : specsOf(card).length ? 'Choose a legal target' : 'This card takes no target';
}

function combos(pool: string[], min: number, max: number): string[][] {
  const out: string[][] = [];
  const walk = (from: number, got: string[]) => {
    if (got.length >= min) out.push(got);
    if (got.length === max) return;
    for (let i = from; i < pool.length; i++) walk(i + 1, [...got, pool[i]]);
  };
  walk(0, []);
  return out.filter(c => c.length);
}
/** Every way to play one card right now. */
export function playsFor(b: Board, side: Side, iid: number): Action[] {
  const inst = b.players[side].hand.find(c => c.iid === iid);
  if (!inst) return [];
  const card = CARD[inst.card],
    specs = specsOf(card);
  let lists: string[][] = [[]];
  if (specs.length) {
    const last = specs.length - 1;
    lists = [[]];
    for (let i = 0; i < last; i++) lists = lists.flatMap(l => targetsFor(b, side, specs[i]).map(t => [...l, t]));
    lists = lists.flatMap(l => combos(targetsFor(b, side, specs[last]), 1, specs[last].max ?? 1).map(c => [...l, ...c]));
    if (isUnitCard(card) && !targetsFor(b, side, specs[0]).length) lists = [[]];
  }
  const slots: (number | undefined)[] = isUnitCard(card) ? [0, 1, 2, 3, 4] : [undefined];
  return slots
    .flatMap(slot => lists.map(targets => ({ type: 'play' as const, side, card: iid, ...(slot === undefined ? {} : { slot }), targets })))
    .filter(a => !problem(b, a));
}
/** The awakening and fusion a side could commit to right now. */
export function championActions(b: Board, side: Side): Action[] {
  const beasts = unitsOf(b, side).filter(u => CARD[u.card].kind === 'familiar');
  const out: Action[] = unitsOf(b, side)
    .filter(u => CARD[u.card].kind === 'champion')
    .flatMap(c => [
      { type: 'awaken' as const, side, unit: c.iid },
      ...beasts.map(u => ({ type: 'fuse' as const, side, unit: c.iid, beast: u.iid })),
    ]);
  return out.filter(a => !problem(b, a));
}
function blockLists(b: Board, side: Side): [number, number][][] {
  const lanes = b.attack?.lanes ?? [],
    free = unitsOf(b, side)
      .filter(u => !u.exhausted)
      .map(u => u.iid),
    out: [number, number][][] = [];
  const walk = (i: number, got: [number, number][]) => {
    if (i === lanes.length) {
      out.push(got);
      return;
    }
    walk(i + 1, got);
    if (!findUnit(b, lanes[i].attacker)) return;
    for (const f of free) if (!got.some(p => p[1] === f)) walk(i + 1, [...got, [lanes[i].attacker, f]]);
  };
  walk(0, []);
  return out;
}
/** Every legal action for a side (conceding is always possible and left out). */
export function legalActions(b: Board, side: Side): Action[] {
  if (b.phase === 'over') return [];
  if (b.phase === 'mulligan') return b.players[side].mulliganed ? [] : [{ type: 'mulligan', side, cards: [] }];
  if (b.priority !== side) return [];
  if (b.phase === 'block') return blockLists(b, side).map(blocks => ({ type: 'block' as const, side, blocks }));
  const out: Action[] = [{ type: 'pass', side }];
  for (const c of b.players[side].hand) out.push(...playsFor(b, side, c.iid));
  if (b.phase === 'main') out.push(...championActions(b, side));
  if (b.phase === 'main' && b.token === side && !b.tokenUsed) {
    const ready = unitsOf(b, side)
      .filter(u => !u.exhausted)
      .map(u => u.iid);
    for (let m = 1; m < 1 << ready.length; m++) out.push({ type: 'attack', side, attackers: ready.filter((_, i) => m & (1 << i)) });
  }
  return out;
}

/** The strikes the current attack would deal if it resolved now: raw amounts, before Barrier, Guard and Brand. */
export function clashes(b: Board): Clash[] {
  const out: Clash[] = [];
  for (const lane of b.attack?.lanes ?? []) {
    const a = findUnit(b, lane.attacker);
    if (!a) continue;
    const mine = stats(b, a).attack,
      breach = hasKeyword(a, 'breach'),
      d = lane.blocker === null ? null : findUnit(b, lane.blocker);
    if (d) {
      const theirs = stats(b, d);
      out.push({
        attacker: a.iid,
        blocker: d.iid,
        toBlocker: mine,
        toAttacker: theirs.attack,
        toCore: breach && !d.keywords.barrier ? Math.max(0, mine - theirs.health - d.guard) : 0,
      });
    } else out.push({ attacker: a.iid, blocker: null, toBlocker: 0, toAttacker: 0, toCore: !lane.blocked || breach ? mine : 0 });
  }
  return out;
}
/** What a unit would really lose from a hit. */
export const landed = (u: Unit, amount: number) =>
  amount <= 0 || u.keywords.barrier ? 0 : Math.max(0, amount + (u.marks.brand ? 1 : 0) - u.guard);
export interface Forecast {
  lanes: (Clash & { blockerHurt: number; attackerHurt: number; blockerFalls: boolean; attackerFalls: boolean })[];
  core: number;
}
/** The preview shown while choosing attackers or blockers (and used by the AI): no responses, no triggers. */
export function forecast(b: Board, side: Side, attackers: number[], blocks: [number, number][] = []): Forecast {
  const board: Board = {
    ...b,
    attack: {
      side,
      lanes: attackers.map(attacker => {
        const blk = blocks.find(p => p[0] === attacker)?.[1] ?? null;
        return { attacker, blocker: blk, blocked: blk !== null };
      }),
    },
  };
  const lanes = clashes(board).map(c => {
    const a = findUnit(board, c.attacker)!,
      d = c.blocker === null ? null : findUnit(board, c.blocker),
      blockerHurt = d ? landed(d, c.toBlocker) : 0,
      attackerHurt = landed(a, c.toAttacker);
    return {
      ...c,
      blockerHurt,
      attackerHurt,
      blockerFalls: !!d && blockerHurt >= stats(board, d).health,
      attackerFalls: attackerHurt >= stats(board, a).health,
    };
  });
  return { lanes, core: lanes.reduce((t, l) => t + l.toCore, 0) };
}
