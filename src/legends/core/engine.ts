/** Fracture Legends duel engine: createMatch and applyAction. Each call returns a new state and the ordered events that produced it; a rejected action changes nothing and consumes no randomness. Deterministic, replayable, no DOM, no clocks. */
import { answerCalls, spend, arrive, settle, draw, damageCore, unfuse, run, damageUnit } from './effects';
import {
  type Ctx,
  nextGroup,
  emit,
  fresh,
  cleanup,
  commit,
  MatchError,
  isChampion,
  credit,
  enqueue,
  pendingOf,
  boardPending,
  finish,
  type Facts,
  type Pending,
  context,
} from './context';
import { nextRng } from '../../core/random';
import { CARD, CONTENT_VERSION, isDeckable, isUnitCard } from '../content/cards';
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
  targetsFor,
  unitsOf,
  unshaken,
} from './board';
import { shuffle } from './rng';
import {
  RULES,
  other,
  type Action,
  type CardDef,
  type CardInst,
  type Condition,
  type GameEvent,
  type Mark,
  type Player,
  type PveSetup,
  type Side,
  type StackItem,
  type State,
  type Unit,
} from './types';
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
    for (const side of [0, 1] as const) {
      draw(c, side, 1);
      // the second draw of the late rounds is a gift: it never empties a deck
      if (round >= RULES.late && s.players[side].deck.length > 1) draw(c, side, 1);
    }
    settle(c);
  }
  if (round >= RULES.surge && (s.phase as string) !== 'over') {
    nextGroup(c);
    for (const side of [0, 1] as const) damageCore(c, side, round - RULES.surge + 1, false, null);
    settle(c);
  }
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
  spend(c, item.side, item.inst);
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
/** A champion that takes its highest form, or arrives in it, has Ward. */
function stand(c: Ctx, u: Unit) {
  if (!unshaken(u) || u.keywords.ward === 'permanent') return;
  u.keywords.ward = 'permanent';
  emit(c, { type: 'keyword', unit: u.iid, keyword: 'ward' });
}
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
    const u = fresh(inst, a.side, a.slot!),
      arrival = pendingOf(u, 'summon', { targets });
    u.form = p.reached[inst.card] ?? 0;
    p.units[a.slot!] = u;
    emit(c, { type: 'summon', side: a.side, unit: u.iid, slot: u.slot, card: card.id });
    stand(c, u);
    enqueue(c, arrival);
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
  p.reached[u.card] = u.form;
  emit(c, { type: 'awaken', side: a.side, unit: u.iid, card: defId(u), from });
  stand(c, u);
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
  p.fused = { champion: u.iid, beast: { ...beast, relic: null }, slot: beast.slot, until: s.round + RULES.overdrive };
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
          s.rng = callStars(rng, deck, q.hand, RULES.call - q.hand.length);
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
  answerCalls(c.s);
  return { ok: true, state: c.s, events: c.events };
}
/** Each champion of a deck and its familiar lie among the next `n` cards of the deck, unless one is already in hand, so a deck's identity shows up in most duels. Changes `deck`, returns the random state. */
function callStars(rng: number, deck: CardInst[], hand: readonly CardInst[], n: number): number {
  const near = Math.max(0, deck.length - n),
    star = (x: CardInst) => CARD[x.card].kind === 'champion' || CARD[x.card].kind === 'familiar',
    names = [...new Set([...deck, ...hand].filter(star).map(x => x.card))].sort();
  for (const id of names) {
    if (hand.some(x => x.card === id) || deck.slice(near).some(x => x.card === id)) continue;
    const i = deck.findIndex(x => x.card === id),
      free: number[] = [];
    for (let k = near; k < deck.length; k++) if (!star(deck[k])) free.push(k);
    if (!free.length) break;
    const [r, after] = nextRng(rng);
    rng = after;
    const j = free[Math.floor(r * free.length)];
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return rng;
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
    rng = callStars(rng, deck, [], RULES.call);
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
      reached: {},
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
  /** moves taken back so far; the actions above no longer hold them */ backs?: number;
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
