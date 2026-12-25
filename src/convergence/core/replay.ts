/** Folds a battle's event log into per-unit end state. Used to prove the log is complete (final HP, positions and deaths agree with the simulation) and for the result breakdown. */
import type { BEvent } from './battle/shared';
export interface Folded {
  cell: number;
  hp: number;
  max: number;
  alive: boolean;
  shield: number /** riding inside its hero (Overdrive) or kept out for the round */;
  away: boolean;
}
export function foldEvents(events: readonly BEvent[]): Record<number, Folded> {
  const out: Record<number, Folded> = {},
    seen = new Set<number>();
  let last = -1;
  for (const e of events) {
    if (e.seq !== last + 1) throw new Error(`event gap at ${e.seq}`);
    last = e.seq;
    if (seen.has(e.seq)) throw new Error('event twice');
    seen.add(e.seq);
    const u = out[e.actor],
      t = out[e.target];
    switch (e.kind) {
      case 'spawn':
        out[e.actor] = { cell: e.cell, hp: e.hp, max: e.amount, alive: true, shield: 0, away: false };
        break;
      case 'move':
        u.cell = e.to;
        break;
      case 'dash':
        u.cell = e.to;
        break;
      case 'knock':
        t.cell = e.to;
        break;
      case 'summon':
        out[e.actor] = { cell: e.cell, hp: e.hp, max: e.amount, alive: true, shield: 0, away: false };
        break;
      case 'form':
        u.hp = e.hp;
        u.max = e.to;
        break;
      case 'merge':
        if (u.away) throw new Error('merged twice');
        u.away = true;
        break;
      case 'reform':
        if (e.cell >= 0) {
          u.away = false;
          u.cell = e.cell;
        }
        break;
      case 'expire':
        if (!u.alive) throw new Error(`unit ${e.actor} expired after dying`);
        u.alive = false;
        break;
      case 'hit':
        t.shield -= e.absorbed;
        t.hp = e.hp;
        break;
      case 'heal':
        t.hp = e.hp;
        break;
      case 'shield':
        t.shield = Math.max(0, t.shield + e.amount);
        break;
      case 'death':
        if (!u.alive) throw new Error(`unit ${e.actor} died twice`);
        u.alive = false;
        break;
      default:
        break;
    }
  }
  return out;
}
