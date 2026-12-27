/** What the table would look like if you played one card (or nothing) and nobody answered: the same rules as the duel, run on public knowledge alone. */
import { CARD } from '../content/cards';
import { defId, findUnit, stats, unitsOf } from '../core/board';
import { applyAction } from '../core/engine';
import type { Action, GameEvent, Side, Unit, View } from '../core/types';
import { imagine } from './baseline';

export interface Change {
  iid: number;
  owner: Side;
  name: string;
  attack: [number, number];
  health: [number, number];
  /** damage it takes on the way, beyond what it has left */ hurt: number;
  fate: 'stays' | 'falls' | 'leaves';
  /** it would have fallen without your card */ saved: boolean;
  /** states it gains or loses */ gains: string[];
  loses: string[];
}
export interface Ahead {
  /** every unit in the fight or changed by what happens */ units: Change[];
  /** Core lost by [you, the opponent]; negative when healed */ core: [number, number];
  /** what becomes of the cards involved, when they do not simply work */ notes: string[];
}
const statesOf = (u: Unit): string[] => [
  ...Object.keys(u.keywords),
  ...(u.guard ? ['guard'] : []),
  ...Object.entries(u.marks).flatMap(([m, n]) => (n ? [m] : [])),
  ...(u.exhausted ? ['exhausted'] : []),
];

function run(v: View, first: Action | null) {
  let s = imagine(v);
  s.players.forEach((p, i) => {
    p.discard = structuredClone(v.players[i].discard);
  });
  const events: GameEvent[] = [];
  const act = (a: Action) => {
    const r = applyAction(s, a);
    if (!r.ok) return false;
    s = r.state;
    events.push(...r.events);
    return true;
  };
  if (first && !act(first)) return null;
  // both sides decline to answer, so everything waiting resolves
  for (let i = 0; i < 2 && s.phase === 'window'; i++) if (!act({ type: 'pass', side: s.priority })) return null;
  return { s, events };
}

export function lookAhead(v: View, first: Action | null): Ahead | null {
  const now = run(v, first);
  if (!now) return null;
  const before = [...unitsOf(v, 0), ...unitsOf(v, 1)],
    fighting = new Set((v.attack?.lanes ?? []).flatMap(l => (l.blocker === null ? [] : [l.attacker, l.blocker]))),
    without = first && v.phase === 'window' ? run(v, null) : null,
    deaths = (events: GameEvent[]) => new Set(events.flatMap(e => (e.type === 'death' ? [e.unit] : []))),
    fell = deaths(now.events),
    doomed = without ? deaths(without.events) : new Set<number>();
  const units = before.flatMap((x): Change[] => {
    const after = findUnit(now.s, x.iid),
      a = stats(v, x),
      b = after ? stats(now.s, after) : { attack: 0, health: 0 },
      hurt = now.events.reduce((n, e) => n + (e.type === 'damage' && e.unit === x.iid ? e.amount : 0), 0),
      had = statesOf(x),
      has = after ? statesOf(after) : [],
      gains = has.filter(k => !had.includes(k)),
      loses = after ? had.filter(k => !has.includes(k)) : [],
      saved = !!after && doomed.has(x.iid);
    const same = after && a.attack === b.attack && a.health === b.health && !gains.length && !loses.length;
    if (same && !fighting.has(x.iid) && !saved) return [];
    return [
      {
        iid: x.iid,
        owner: x.owner,
        name: CARD[defId(x)].name,
        attack: [a.attack, b.attack],
        health: [a.health, b.health],
        hurt,
        fate: after ? 'stays' : fell.has(x.iid) ? 'falls' : 'leaves',
        saved,
        gains,
        loses,
      },
    ];
  });
  const notes = now.events.flatMap(e =>
    e.type === 'countered'
      ? [`${CARD[e.card].name} is countered`]
      : e.type === 'fizzle'
        ? [`${CARD[e.card].name} ${e.reason === 'ward' ? 'is stopped by Ward' : 'finds no target'}`]
        : [],
  );
  const lost = (i: Side) => v.players[i].core - now.s.players[i].core;
  return { units, core: [lost(0), lost(1)], notes };
}
