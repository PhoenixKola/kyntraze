/** The scripted opponent. It is a real seat: same shop, same pool, same cap, same relics and doctrines, using the public match functions only, with its own derived random stream. B59 replaces this with the difficulty tiers; this one is deliberately simple and legal. */
import { UNIT } from '../content/units';
import { RELIC } from '../content/relics';
import { TRAIT, traitsOf } from '../content/synergy';
import {
  buy,
  buyXp,
  canBuy,
  canEquip,
  cap,
  choose,
  costOf,
  equip,
  fieldedDefs,
  locOf,
  place,
  reroll,
  type Match,
  type Seat,
} from './match';
import { cellId } from './hex';
import { Rng, hash32 } from './rng';

const FRONT: Record<string, number[]> = { Warden: [4], Vanguard: [4], Duelist: [5, 4], Marksman: [7, 6], Arcanist: [7, 6], Weaver: [7, 6] };
const COLS = [3, 2, 4, 1, 5, 0, 6];

export function prepareBot(m: Match, seat: Seat = 1): void {
  const s = m.seats[seat],
    rng = new Rng(hash32(m.seed, 'bot', seat, m.round, m.botSeq++));
  while (s.pending.length) {
    const p = s.pending[0];
    const i =
      p.kind === 'doctrine'
        ? 0
        : Math.max(
            0,
            p.options.findIndex(o => o.kind === 'relic'),
          );
    if (!choose(m, seat, i).ok && !choose(m, seat, 0).ok) s.pending.shift();
  }
  if (m.round >= 2 && s.level < 6 && s.aether >= 14) buyXp(m, seat);
  const own = (def: string) => Object.values(s.pieces).filter(p => p.def === def).length;
  const synergy = (def: string) => {
    const have = new Set(fieldedDefs(s));
    let n = 0;
    for (const t of traitsOf(def)) n += [...have].filter(d => traitsOf(d).includes(t)).length * (TRAIT[t].kind === 'origin' ? 1 : 0.7);
    return n;
  };
  const spend = () => {
    for (let guard = 0; guard < 14; guard++) {
      const offers = s.shop.map((def, i) => ({ def, i })).filter(o => o.def && canBuy(m, seat, o.i).ok);
      if (!offers.length) return;
      offers.sort(
        (a, b) =>
          (own(b.def!) >= 1 ? 1 : 0) - (own(a.def!) >= 1 ? 1 : 0) ||
          synergy(b.def!) - synergy(a.def!) ||
          costOf(b.def!) - costOf(a.def!) ||
          a.i - b.i,
      );
      const top = offers[0];
      if (own(top.def!) === 0 && Object.keys(s.pieces).length >= cap(s) + 2 && s.aether < 8) return;
      buy(m, seat, top.i);
    }
  };
  spend();
  if (s.aether >= 6 && rng.next() < 0.6 && s.bench.includes(null)) {
    reroll(m, seat);
    spend();
  }
  const ranked = Object.values(s.pieces).sort((a, b) => b.rank - a.rank || UNIT[b.def].tier - UNIT[a.def].tier || a.uid - b.uid);
  const want: number[] = [],
    seen = new Set<string>();
  for (const p of ranked)
    if (want.length < cap(s) && !seen.has(p.def)) {
      seen.add(p.def);
      want.push(p.uid);
    }
  for (const [, u] of Object.entries(s.board))
    if (!want.includes(u)) {
      const b = s.bench.indexOf(null);
      if (b >= 0) place(m, seat, u, { bench: b });
    }
  for (const u of want) {
    const at = locOf(s, u);
    if (at && 'cell' in at) continue;
    const role = UNIT[s.pieces[u].def].role;
    let done = false;
    for (const row of FRONT[role])
      for (const c of COLS) {
        const id = cellId(c, row);
        if (!done && s.board[id] === undefined && place(m, seat, u, { cell: id }).ok) done = true;
      }
    if (!done) for (let id = 28; id < 56 && !done; id++) if (s.board[id] === undefined && place(m, seat, u, { cell: id }).ok) done = true;
  }
  for (const inst of [...s.inventory]) {
    const r = RELIC[m.relics[inst]];
    const fielded = Object.values(s.board).map(uid => s.pieces[uid]);
    const pick = fielded
      .filter(p => canEquip(m, seat, inst, p.uid).ok)
      .sort((a, b) => a.gear.length - b.gear.length || UNIT[b.def].tier - UNIT[a.def].tier)[0];
    if (pick && (r.family !== 'support' || UNIT[pick.def].role === 'Weaver' || fielded.length > 0)) equip(m, seat, inst, pick.uid);
  }
}
