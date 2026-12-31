/** The working state of one action in a duel, and the bookkeeping every rule needs. */
import {
  type When,
  type Side,
  type Effect,
  type State,
  type GameEvent,
  type GoalOn,
  type Snap,
  type EventBody,
  type Condition,
  type Unit,
  other,
  type Outcome,
  type CardInst,
} from './types';
import { pveSnap } from './view';
import { defOf, defId, stats, findUnit, unitsOf, allUnits } from './board';
import { CARD } from '../content/cards';

export interface Pending {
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
export interface Facts {
  side: Side;
  allies: Set<number>;
  enemies: Set<number>;
  damaged: boolean;
  hurtUnit: boolean;
  changed: boolean;
}
export interface Ctx {
  s: State;
  events: GameEvent[];
  queue: Pending[];
  fired: number /** the current resolution group: one combat, Technique or trigger */;
  group: string;
  groups: number;
  credits: { iid: number; on: GoalOn; key: string }[];
  facts: Facts | null;
}
export class MatchError extends Error {}
export const context = (s: State): Ctx => ({ s, events: [], queue: [], fired: 0, group: '', groups: 0, credits: [], facts: null });
export const nextGroup = (c: Ctx) => {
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
export const emit = (c: Ctx, e: EventBody) => {
  c.events.push({ ...e, seq: ++c.s.seq, rev: c.s.revision, snap: snap(c.s) });
};
/* ------------------------------------------------------------------ champion progress */
export const credit = (c: Ctx, iid: number | null | undefined, on: GoalOn, key: string = c.group) => {
  if (iid !== null && iid !== undefined) c.credits.push({ iid, on, key });
};
/** Counted only after a group has been cleaned up: a champion that did not survive it earns nothing. */
export function commit(c: Ctx) {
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
export function enqueue(c: Ctx, batch: Pending[]) {
  c.queue.push(
    ...batch.sort((a, b) => Number(a.side !== c.s.initiator) - Number(b.side !== c.s.initiator) || a.slot - b.slot || a.iid - b.iid),
  );
}
export interface Match {
  struck?: number | null;
  targets?: string[];
  relicOnly?: boolean;
  nth?: number;
  conditions?: Set<Condition>;
}
/** The triggers of a unit (and its relic) that answer this moment. Per-round limits are spent here. */
export function pendingOf(u: Unit, when: When, o: Match = {}): Pending[] {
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
export function fieldPending(s: State, side: Side, when: When): Pending[] {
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
export const boardPending = (s: State, when: When) =>
  ([0, 1] as Side[]).flatMap(side => [...fieldPending(s, side, when), ...unitsOf(s, side).flatMap(u => pendingOf(u, when))]);
/** Takes a unit off the board; its relic is discarded. */
export function lift(c: Ctx, u: Unit) {
  const p = c.s.players[u.owner];
  p.units[u.slot] = null;
  if (u.relic) p.discard.push(u.relic);
}
/** A champion leaving while fused takes its familiar with it: one discard, no death of its own, the slot released. */
export function loseFusion(c: Ctx, u: Unit) {
  const p = c.s.players[u.owner];
  if (p.fused?.champion !== u.iid) return;
  const { beast, slot } = p.fused;
  p.fused = null;
  p.discard.push({ iid: beast.iid, card: beast.card });
  emit(c, { type: 'fusionLost', side: u.owner, card: beast.card, slot });
}
export function cleanup(c: Ctx) {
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
      if (!CARD[u.card].token) c.s.players[u.owner].discard.push({ iid: u.iid, card: u.card });
    }
    for (const u of dead) emit(c, { type: 'death', unit: u.iid, side: u.owner, card: u.card });
    for (const u of dead) loseFusion(c, u);
    enqueue(c, born);
  }
}
export function finish(c: Ctx, outcome: Outcome) {
  c.s.outcome = outcome;
  c.s.phase = 'over';
  c.queue = [];
  c.credits = [];
  emit(c, { type: 'outcome', outcome });
}
/** Victory is judged at group boundaries only. When both Cores break at the same moment the Core that is less broken wins, and only an exact tie (or a simultaneous deck-out) is a draw; in an adventure encounter a tie goes to you. */
export function judge(c: Ctx) {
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
export const isChampion = (u: Unit) => CARD[u.card].kind === 'champion';
/* ------------------------------------------------------------------ actions */
export const fresh = (inst: CardInst, owner: Side, slot: number): Unit => ({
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
