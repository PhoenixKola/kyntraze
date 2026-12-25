/** Combat report: every number and every sentence is derived from the recorded events and tally of one fight, never estimated. Pure. */
import type { BattleResult } from './battle/shared';
import { defOf } from '../content/units';
import { HERO_FORMS, OVERDRIVE, type HeroId } from '../content/forms';

export interface ReportUnit {
  uid: number;
  def: string;
  side: 0 | 1;
}
export interface UnitLine {
  uid: number;
  def: string;
  name: string;
  side: 0 | 1;
  dealt: number;
  taken: number;
  healed: number;
  shielded: number;
  casts: number;
  kills: number;
  diedAt: number | null;
  killer: number | null;
}
export interface TimelineItem {
  tick: number;
  kind: 'form' | 'fusion' | 'return' | 'out' | 'death';
  uid: number;
  side: 0 | 1;
  text: string;
}
export interface Report {
  lines: UnitLine[];
  timeline: TimelineItem[];
  topDamage: UnitLine | null;
  topShield: UnitLine | null;
  topHeal: UnitLine | null;
  why: string[];
  seconds: number;
}

const sec = (t: number) => `${(t / 20).toFixed(1)} s`;
export function buildReport(r: BattleResult, units: readonly ReportUnit[], you: 0 | 1 = 0): Report {
  const by = new Map<number, UnitLine>(),
    nameOf = (uid: number) => by.get(uid)?.name ?? 'a unit';
  for (const u of units) {
    const t = r.tally[u.uid];
    by.set(u.uid, {
      uid: u.uid,
      def: u.def,
      name: defOf(u.def).name,
      side: u.side,
      dealt: t?.dealt ?? 0,
      taken: t?.taken ?? 0,
      healed: t?.healed ?? 0,
      shielded: 0,
      casts: t?.casts ?? 0,
      kills: t?.kills ?? 0,
      diedAt: null,
      killer: null,
    });
  }
  const timeline: TimelineItem[] = [],
    lastHit = new Map<number, number>();
  for (const e of r.events) {
    const a = by.get(e.actor),
      t = by.get(e.target);
    if (e.kind === 'hit') lastHit.set(e.target, e.actor);
    else if (e.kind === 'shield' && a && e.amount > 0) a.shielded += e.amount;
    else if (e.kind === 'death' && a) {
      a.diedAt = e.tick;
      a.killer = lastHit.get(e.actor) ?? null;
      timeline.push({ tick: e.tick, kind: 'death', uid: a.uid, side: a.side, text: `${a.name} fell` });
    } else if (e.kind === 'form' && a && e.dur > 0) {
      const h = defOf(a.def).hero as HeroId;
      timeline.push({ tick: e.tick, kind: 'form', uid: a.uid, side: a.side, text: `${a.name} awakened: ${HERO_FORMS[h][e.amount].name}` });
    } else if (e.kind === 'merge' && t) {
      const h = defOf(t.def).hero as HeroId;
      timeline.push({
        tick: e.tick,
        kind: 'fusion',
        uid: t.uid,
        side: t.side,
        text: `${nameOf(e.actor)} fused into ${t.name}: ${OVERDRIVE[h].name}`,
      });
    } else if (e.kind === 'reform' && a)
      timeline.push({
        tick: e.tick,
        kind: e.ability === 'absent' ? 'out' : 'return',
        uid: a.uid,
        side: a.side,
        text:
          e.ability === 'absent'
            ? `${a.name} stayed out (no free cell)`
            : e.ability === 'eject'
              ? `${a.name} was ejected when its hero fell`
              : `${a.name} returned to the board`,
      });
  }
  const lines = [...by.values()],
    best = (k: 'dealt' | 'shielded' | 'healed') => {
      const x = lines.reduce<UnitLine | null>((m, l) => (l[k] > (m?.[k] ?? 0) ? l : m), null);
      return x;
    };
  const why: string[] = [],
    lost = r.winner === null ? null : r.winner === you ? null : you,
    mine = lines.filter(l => l.side === you),
    foe = lines.filter(l => l.side !== you);
  if (lost !== null) {
    const fallen = mine.filter(l => l.diedAt !== null).sort((a, b) => a.diedAt! - b.diedAt!),
      first = fallen[0];
    if (first)
      why.push(
        `${first.name} was the first to fall, at ${sec(first.diedAt!)}${first.killer !== null ? `, to ${nameOf(first.killer)}` : ''}.`,
      );
    const mute = fallen.filter(l => l.casts === 0);
    if (mute.length) why.push(`${mute.map(l => l.name).join(', ')} fell before casting once.`);
    const carry = [...mine].sort((a, b) => defOf(b.def).atk - defOf(a.def).atk)[0];
    if (carry && carry.diedAt !== null && !mute.includes(carry))
      why.push(
        `${carry.name}, your hardest hitter, fell at ${sec(carry.diedAt)} after ${carry.casts} cast${carry.casts === 1 ? '' : 's'}.`,
      );
    const mineDealt = mine.reduce((s, l) => s + l.dealt, 0),
      foeDealt = foe.reduce((s, l) => s + l.dealt, 0);
    why.push(`Your side dealt ${mineDealt} damage and took ${foeDealt}.`);
    const foeAwake = timeline.filter(i => i.side !== you && (i.kind === 'form' || i.kind === 'fusion'));
    if (foeAwake.length)
      why.push(`The rival awakened ${foeAwake.length === 1 ? 'once' : `${foeAwake.length} times`}: ${foeAwake[0].text}.`);
    if (r.reason === 'cap') why.push('Time ran out, so the decision came from remaining health.');
  }
  return {
    lines,
    timeline: timeline.sort((a, b) => a.tick - b.tick),
    topDamage: best('dealt'),
    topShield: best('shielded'),
    topHeal: best('healed'),
    why,
    seconds: r.ticks / 20,
  };
}
