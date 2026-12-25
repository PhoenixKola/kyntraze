/** Running totals of a fight up to a tick, from its recorded events: at the last tick they equal the battle's own tally. Summons count for their owner. Pure. */
import type { BEvent } from './battle/shared';

export interface MeterRow {
  dealt: number;
  taken: number;
  healed: number;
  shielded: number;
}
export function meterAt(events: readonly BEvent[], tick = Infinity): Map<number, MeterRow> {
  const out = new Map<number, MeterRow>(),
    owner = new Map<number, number>(),
    of = (uid: number) => owner.get(uid) ?? uid;
  const row = (uid: number) => {
    let r = out.get(uid);
    if (!r) out.set(uid, (r = { dealt: 0, taken: 0, healed: 0, shielded: 0 }));
    return r;
  };
  for (const e of events) {
    if (e.tick > tick) break;
    if (e.kind === 'summon') owner.set(e.actor, of(e.target));
    else if (e.kind === 'hit') {
      row(of(e.actor)).dealt += e.amount;
      row(e.target).taken += e.amount;
    } else if (e.kind === 'heal') row(of(e.actor)).healed += e.amount;
    else if (e.kind === 'shield') row(of(e.actor)).shielded += e.amount;
  }
  return out;
}
