/** Exact search for "win this round" positions: the other side has no cards, so all it can do is choose its blocks. Pure; used by the puzzles' defender and by the test that proves each puzzle. */
import { CARD } from '../content/cards';
import { legalActions } from '../core/board';
import { applyAction } from '../core/engine';
import type { Action, State } from '../core/types';

const ME = 0;
/** the same position reached in another order is the same position */
function key(s: State): string {
  const slot = new Map<number, string>();
  for (const p of s.players) for (const u of p.units) if (u) slot.set(u.iid, `${u.owner}${u.slot}`);
  const ref = (t: string) => (t.startsWith('u:') ? (slot.get(Number(t.slice(2))) ?? '-') : t);
  return JSON.stringify([
    s.phase,
    s.priority,
    s.tokenUsed,
    s.mainPasses,
    s.windowPasses,
    s.stack.map(i => [i.inst.card, i.targets.map(ref)]),
    s.attack?.lanes.map(l => [slot.get(l.attacker), l.blocker === null ? l.blocked : slot.get(l.blocker)]),
    s.players.map(p => [
      p.core,
      p.energy,
      p.reserve,
      p.techCount,
      p.aimed,
      p.fused?.slot,
      p.field?.card,
      p.hand.map(c => c.card).sort(),
      p.units.map(u =>
        u
          ? [
              u.card,
              u.damage,
              u.atk,
              u.hp,
              u.roundAtk,
              u.roundHp,
              u.keywords,
              u.exhausted,
              u.relic?.card,
              u.marks,
              u.guard,
              u.form,
              u.overdrive,
              u.uses,
              u.progress,
            ]
          : 0,
      ),
    ]),
  ]);
}
/** plays worth looking at: a unit goes to the first free place, equal cards count once, and giving up the round is no way to win it */
function options(s: State): Action[] {
  const seen = new Set<string>(),
    p = s.players[ME],
    free = p.units.findIndex((u, i) => !u && p.fused?.slot !== i);
  return legalActions(s, ME).filter(a => {
    if (a.type === 'pass') return s.phase === 'window';
    if (a.type !== 'play') return true;
    if (a.slot !== undefined && a.slot !== free) return false;
    const k = `${p.hand.find(c => c.iid === a.card)!.card}|${a.targets?.join()}`;
    return !seen.has(k) && !!seen.add(k);
  });
}
const after = (s: State, a: Action): State => {
  const r = applyAction(s, a);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
export class Solver {
  private memo = new Map<string, boolean>();
  /** positions looked at; the search gives up (and says no) past `limit` */ looked = 0;
  private readonly round: number;
  constructor(
    s: State,
    private limit = 60_000,
  ) {
    this.round = s.round;
  }
  wins(s: State): boolean {
    if (s.phase === 'over') return s.outcome?.winner === ME;
    if (s.round !== this.round || this.looked > this.limit) return false;
    if (s.priority !== ME && s.phase !== 'block') return this.wins(after(s, { type: 'pass', side: s.priority }));
    const k = key(s),
      known = this.memo.get(k);
    if (known !== undefined) return known;
    this.looked++;
    const r =
      s.phase === 'block' && s.priority !== ME
        ? legalActions(s, s.priority).every(a => this.wins(after(s, a)))
        : options(s).some(a => this.wins(after(s, a)));
    this.memo.set(k, r);
    return r;
  }
  /** the moves that keep the win */
  good(s: State): Action[] {
    return options(s).filter(a => this.wins(after(s, a)));
  }
  /** Blocks for the defender: any that stop the win, and among those (or if none do) the one that costs its Core least. */
  defend(s: State): Action {
    const all = legalActions(s, s.priority);
    if (s.phase !== 'block') return { type: 'pass', side: s.priority };
    const hold = all.filter(a => !this.wins(after(s, a))),
      pick = hold.length ? hold : all;
    return pick.reduce((a, b) => (a.type === 'block' && b.type === 'block' && b.blocks.length > a.blocks.length ? b : a));
  }
}
/** a full winning line against the longest defence, for hints */
export function line(s: State, solver = new Solver(s)): Action[] {
  const out: Action[] = [];
  for (let n = 0; n < 40 && s.phase !== 'over'; n++) {
    const a = s.priority === ME ? solver.good(s)[0] : solver.defend(s);
    if (!a) break;
    if (s.priority === ME) out.push(a);
    s = after(s, a);
  }
  return out;
}
export const tell = (s: State, a: Action): string => {
  const unit = (iid: number) => CARD[s.players.flatMap(p => p.units).find(u => u?.iid === iid)?.card ?? '']?.name ?? '?';
  if (a.type === 'play')
    return `${CARD[s.players[a.side].hand.find(c => c.iid === a.card)!.card].name}${a.targets?.length ? ` on ${a.targets.map(t => unit(Number(t.slice(2)))).join(' and ')}` : ''}`;
  if (a.type === 'attack') return `attack with ${a.attackers.map(unit).join(', ')}`;
  return a.type;
};
