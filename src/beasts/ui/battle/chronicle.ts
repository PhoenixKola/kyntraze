import type { BattleState, Ev } from '../../core/battle';
import { ITEM } from '../../content/items';
import { MOVE } from '../../content/moves';
import type { MoveAffinity, StatusId } from '../../core/types';

export interface Blow {
  side: 0 | 1;
  species: string;
  rare?: boolean;
  name: string;
  /** below zero: health lost, above zero: health gained */
  change: number;
  left: number;
  max: number;
}
export interface Tag {
  text: string;
  tone: 'crit' | 'up' | 'down' | 'good' | 'info';
}
export interface LogRow {
  id: number;
  turn: number;
  side: 0 | 1;
  species: string;
  rare?: boolean;
  name: string;
  verb: string;
  what?: string;
  aff?: MoveAffinity;
  fell?: boolean;
  blows: Blow[];
  tags: Tag[];
}
const SUFFERS: Record<StatusId, string> = {
  scorch: 'Scorched',
  snare: 'Snared',
  daze: 'Dazed',
  ward: 'Warded',
  exposed: 'Exposed',
  mend: 'Mending',
  silence: 'Silenced',
};
/** Writes one battle event into the log. An action and everything it causes share one row; `active` is who stands on each side right now. */
export function chronicle(rows: LogRow[], e: Ev, after: BattleState, active: [number, number], turn: number, target = 0): LogRow[] {
  const at = (side: 0 | 1, idx = active[side]) => after.sides[side].fighters[idx],
    foe = (side: 0 | 1): 0 | 1 => (side ? 0 : 1);
  const fresh = (side: 0 | 1, verb: string, more: Partial<LogRow> = {}, idx?: number): LogRow => ({
    id: (rows.at(-1)?.id ?? 0) + 1,
    turn,
    side,
    species: at(side, idx).species,
    rare: at(side, idx).rare,
    name: at(side, idx).nick,
    verb,
    blows: [],
    tags: [],
    ...more,
  });
  const begin = (side: 0 | 1, verb: string, more?: Partial<LogRow>, idx?: number) => [...rows, fresh(side, verb, more, idx)];
  /** adds to the action under way, or starts a row when nothing is */
  const extend = (side: 0 | 1, verb: string, change: (r: LogRow) => void, more?: Partial<LogRow>) => {
    const last = rows.at(-1),
      open = !!last && last.turn === turn && !last.fell,
      r: LogRow = open ? { ...last, blows: [...last.blows], tags: [...last.tags] } : fresh(side, verb, more);
    change(r);
    return [...(open ? rows.slice(0, -1) : rows), r];
  };
  const tag = (r: LogRow, text: string, tone: Tag['tone']) => {
    if (!r.tags.some(t => t.text === text)) r.tags.push({ text, tone });
  };
  const blow = (r: LogRow, side: 0 | 1, change: number, left: number, idx?: number) => {
    const f = at(side, idx),
      i = r.blows.findIndex(b => b.side === side && b.name === f.nick && b.change > 0 === change > 0),
      b: Blow = { side, species: f.species, rare: f.rare, name: f.nick, change: change + (r.blows[i]?.change ?? 0), left, max: f.max.hp };
    if (i < 0) r.blows.push(b);
    else r.blows[i] = b;
  };
  const move = (id: string) => ({ what: MOVE[id].name, aff: MOVE[id].aff });
  switch (e.k) {
    case 'use':
      return begin(e.side, 'used', move(e.move));
    case 'charge':
      return begin(e.side, 'gathers power for', move(e.move));
    case 'miss':
      return extend(e.side, 'used', r => tag(r, 'Missed', 'down'), move(e.move));
    case 'delay':
      return extend(e.side, 'used', r => tag(r, 'Lands later', 'info'), move(e.move));
    case 'silenced':
      return extend(e.side, 'tried', r => tag(r, 'Silenced', 'down'), move(e.move));
    case 'hit':
      return extend(
        foe(e.side),
        'landed',
        r => {
          blow(r, e.side, -e.amount, e.hp);
          if (e.crit) tag(r, 'Critical hit', 'crit');
          if (e.mul === 'advantage') tag(r, 'Super effective', 'up');
          if (e.mul === 'resisted') tag(r, 'Resisted', 'down');
          if (e.absorbed) tag(r, `Ward took ${e.absorbed}`, 'info');
          if (e.of > 1 && e.n === e.of) tag(r, `${e.of} hits`, 'info');
        },
        move(e.move),
      );
    case 'status':
      return e.on ? extend(e.side, 'is affected', r => tag(r, `${at(e.side).nick}: ${SUFFERS[e.status]}`, 'info')) : rows;
    case 'heal':
      return extend(e.side, 'recovers', r => blow(r, e.side, e.amount, e.hp, e.side === 0 ? target : undefined));
    case 'recoil':
      return extend(e.side, 'is hurt', r => {
        blow(r, e.side, -e.amount, e.hp);
        tag(r, 'Recoil', 'down');
      });
    case 'ward':
      return extend(e.side, 'raises a ward', r => tag(r, `Ward of ${e.amount}`, 'good'));
    case 'guard':
      return extend(e.side, 'guards', r => tag(r, `Next blow ${e.pct}% weaker`, 'good'));
    case 'hold':
      return extend(e.side, 'holds on', r => tag(r, `${at(e.side).nick} holds on for you`, 'good'));
    case 'immune':
      return extend(e.side, 'stands firm', r => tag(r, 'Shrugs off the daze', 'info'));
    case 'tick': {
      const mend = e.status === 'mend',
        next = fresh(e.side, mend ? 'mends' : 'burns');
      blow(next, e.side, mend ? e.amount : -e.amount, e.hp);
      return [...rows, next];
    }
    case 'daze':
      return begin(e.side, 'is dazed and acts last');
    case 'brace':
      return begin(e.side, 'braces and gathers energy');
    case 'item':
      return begin(e.side, 'is given', { what: ITEM[e.item].name }, e.side === 0 ? e.target : undefined);
    case 'faint':
      return begin(e.side, 'fainted', { fell: true }, e.idx);
    case 'switch':
      return begin(e.side, 'comes in', {}, e.to);
    case 'send':
      return begin(e.side, 'comes in', {}, e.idx);
    case 'bind': {
      const next = fresh(1, e.ok ? 'is bound by a' : 'broke free of a', { what: ITEM[e.seal].name });
      tag(next, `${Math.round(e.p * 100)}% chance`, e.ok ? 'good' : 'down');
      return [...rows, next];
    }
    case 'flee': {
      const next = fresh(0, e.ok ? 'got away' : 'could not get away');
      tag(next, `${Math.round(e.p * 100)}% chance`, e.ok ? 'good' : 'down');
      return [...rows, next];
    }
    default:
      return rows;
  }
}
