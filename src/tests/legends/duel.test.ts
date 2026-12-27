import { describe, expect, it } from 'vitest';
import { chooseAction } from '../../legends/ai/ai';
import { CARD, CONTENT_VERSION } from '../../legends/content/cards';
import { TOP } from '../../legends/content/champions';
import { DECKS } from '../../legends/content/decks';
import { championOf, legalActions, stats, unitsOf } from '../../legends/core/board';
import { applyAction, createMatch, replay } from '../../legends/core/engine';
import { RULES, other, type Action, type Side, type State, type View } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';
import { decks } from './kit';

/** A player who is playing for the awakening: digs for the champion and familiar, deploys them first, grows at once, and swings with the champion only when no ready enemy could defeat it. Everything else is the ordinary AI, from the same view and the same legal actions. */
function devoted(v: View): Action {
  const me = v.you,
    mine = v.players[me],
    star = (iid: number) => {
      const k = CARD[mine.hand.find(c => c.iid === iid)!.card].kind;
      return k === 'champion' || k === 'familiar';
    };
  if (v.phase === 'mulligan') return { type: 'mulligan', side: me, cards: mine.hand.filter(c => !star(c.iid)).map(c => c.iid) };
  if (v.phase !== 'main') return chooseAction(v);
  const legal = legalActions(v, me),
    grow = legal.find(a => a.type === 'awaken') ?? legal.find(a => a.type === 'fuse');
  if (grow) return grow;
  const deploy = legal.find(a => a.type === 'play' && star(a.card));
  if (deploy) return deploy;
  const champ = championOf(v, me);
  if (
    champ &&
    !champ.exhausted &&
    unitsOf(v, other(me)).every(u => u.exhausted || stats(v, u).attack < stats(v, champ).health + champ.guard || champ.keywords.barrier)
  ) {
    const swing = legal.find(a => a.type === 'attack' && a.attackers.length === 1 && a.attackers[0] === champ.iid);
    if (swing) return swing;
  }
  const other_ = chooseAction(v);
  return other_.type === 'attack' && champ && other_.attackers.includes(champ.iid) ? { type: 'pass', side: me } : other_;
}
/** Whole duels, each side deciding from its own view only. `hero` marks sides that play for their awakening. */
function duel(seed: number, a: number, b: number, hero: [boolean, boolean] = [false, false]) {
  const setup = { seed, decks: decks(a, b) },
    actions: Action[] = [],
    seen = new Set<string>(),
    best = [0, 0],
    fused = [false, false];
  let s: State = createMatch(setup).state;
  for (let i = 0; i < 900 && s.phase !== 'over'; i++) {
    const side: Side = s.phase === 'mulligan' ? (s.players[0].mulliganed ? 1 : 0) : s.priority;
    const act = hero[side] ? devoted(viewFor(s, side)) : chooseAction(viewFor(s, side));
    expect(legalActions(s, side).length).toBeGreaterThan(0);
    const r = applyAction(s, act);
    if (!r.ok) throw new Error(`seed ${seed}: ${act.type} rejected: ${r.error}`);
    for (const e of r.events) {
      seen.add(e.type);
      if (e.type === 'awaken') best[e.side] = Math.max(best[e.side], CARD[e.card].stage!);
      if (e.type === 'fuse') fused[e.side] = true;
    }
    actions.push(act);
    s = r.state;
    for (const p of s.players) {
      expect(p.hand.length).toBeLessThanOrEqual(RULES.handMax);
      expect(p.reserve).toBeLessThanOrEqual(RULES.reserveMax);
      expect(p.energy).toBeGreaterThanOrEqual(0);
      // one familiar, wherever it is; a held slot is never occupied
      const beasts = [
        ...p.units.filter(u => u && CARD[u.card].kind === 'familiar').map(u => u!.card),
        ...(p.fused ? [p.fused.beast.card] : []),
      ];
      expect(new Set(beasts).size).toBe(beasts.length);
      if (p.fused) expect(p.units[p.fused.slot]).toBeNull();
    }
  }
  return { s, setup, actions, seen, best, fused };
}
const PAIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, 2],
  [2, 0],
  [0, 3],
  [3, 0],
  [1, 2],
  [2, 1],
  [1, 3],
  [3, 1],
  [2, 3],
  [3, 2],
];
describe('complete duels', () => {
  it('always finish, replay exactly and use the whole rule set with all four decks', () => {
    const seen = new Set<string>();
    let rounds = 0;
    PAIRS.forEach(([a, b], i) => {
      const r = duel(i + 1, a, b);
      expect(r.s.phase, `seed ${i + 1}`).toBe('over');
      rounds += r.s.round;
      expect(replay({ ...r.setup, rules: RULES.version, content: CONTENT_VERSION, actions: r.actions })).toEqual(r.s);
      r.seen.forEach(t => seen.add(t));
    });
    for (const t of [
      'summon',
      'equip',
      'field',
      'cast',
      'resolve',
      'attack',
      'block',
      'clash',
      'death',
      'core',
      'trigger',
      'bank',
      'outcome',
      'progress',
      'awaken',
      'mark',
      'guard',
    ])
      expect(seen, t).toContain(t);
    console.log(`Legends AI duels: mean rounds ${(rounds / PAIRS.length).toFixed(1)}`);
  }, 300000);
  it('plays every mixed deck through whole duels, relics, fields and reactions included', () => {
    const seen = new Set<string>();
    for (let m = 4; m < 8; m++)
      for (const [seed, foe] of [
        [900 + m, m - 4],
        [950 + m, 4 + ((m - 3) % 4)],
      ]) {
        const r = duel(seed, m, foe);
        expect(r.s.phase, `deck ${m} seed ${seed}`).toBe('over');
        expect(replay({ ...r.setup, rules: RULES.version, content: CONTENT_VERSION, actions: r.actions })).toEqual(r.s);
        r.seen.forEach(t => seen.add(t));
      }
    for (const t of ['equip', 'field', 'cast', 'resolve', 'trigger', 'summon']) expect(seen, t).toContain(t);
  }, 300000);
  it('lets every hero reach its highest form and fuse in a real duel against the computer', () => {
    // found by searching seeds with the awakening-minded player on one side; no counters or positions are set by hand
    const NATURAL: [hero: number, seed: number, foe: number][] = [
      [0, 35, 3],
      [1, 7, 3],
      [2, 21, 3],
      [3, 3, 0],
    ];
    for (const [d, seed, foe] of NATURAL) {
      const r = duel(seed, d, foe, [true, false]);
      expect([r.best[0], r.fused[0]], `${DECKS[d].id} seed ${seed}`).toEqual([TOP[DECKS[d].heroes[0]], true]);
    }
  }, 120000);
  it.runIf(process.env.LG_SEARCH)(
    'seed search for the natural awakening duels',
    () => {
      const d = Number(process.env.LG_SEARCH),
        from = Number(process.env.LG_FROM) || 1,
        to = Number(process.env.LG_TO) || 3000,
        found: string[] = [];
      for (let seed = from; seed < to && found.length < 3; seed++) {
        const foe = (d + 1 + (seed % 3)) % 4,
          r = duel(seed, d, foe, [true, false]);
        if (r.best[0] === TOP[DECKS[d].heroes[0]] && r.fused[0]) found.push(`[${d}, ${seed}, ${foe}]`);
      }
      console.log(`NATURAL hero ${d}: ${found.join(' ') || 'none'}`);
    },
    3600000,
  );
  it.runIf(process.env.LG_BALANCE)(
    'balance report',
    async () => {
      const per = Number(process.env.LG_BALANCE) || 10,
        win = [0, 0, 0, 0],
        games = [0, 0, 0, 0],
        tops = [0, 0, 0, 0],
        fuses = [0, 0, 0, 0],
        stages = DECKS.map(d => Array<number>(TOP[d.heroes[0]] + 1).fill(0));
      let rounds = 0,
        first = 0,
        decided = 0,
        n = 0,
        draws = 0;
      for (let k = 0; k < per; k++)
        for (const [a, b] of PAIRS) {
          await new Promise(r => setTimeout(r, 0));
          const r = duel(5000 + n, a, b),
            o = r.s.outcome!.winner;
          n++;
          rounds += r.s.round;
          [a, b].forEach((d, side) => {
            games[d]++;
            if (o === side) win[d]++;
            for (let st = 0; st <= r.best[side]; st++) stages[d][st]++;
            if (r.best[side] === TOP[DECKS[d].heroes[0]]) tops[d]++;
            if (r.fused[side]) fuses[d]++;
          });
          if (o === null) draws++;
          else {
            decided++;
            if (o === r.s.first) first++;
          }
        }
      console.log(
        `BALANCE n=${n} draws=${draws} first=${first}/${decided} meanRounds=${(rounds / n).toFixed(1)}\n${DECKS.map((d, i) => `${d.id}: wins ${win[i]}/${games[i]}, reached stage ${stages[i].join('/')}, top ${tops[i]}, fused ${fuses[i]}`).join('\n')}`,
      );
    },
    1200000,
  );
  it('the same seed and choices give the same duel', () => {
    const a = duel(5, 2, 3),
      b = duel(5, 2, 3);
    expect(b.actions).toEqual(a.actions);
    expect(b.s).toEqual(a.s);
  }, 120000);
});
