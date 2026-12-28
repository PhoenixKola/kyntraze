/** What each card did in a duel and where the duel turned, gathered from the public events alone, so it reads the same for a local, a continued and an online duel. */
import { CARD } from '../content/cards';
import type { GameEvent, Side, Snap } from './types';

export interface Deed {
  /** the card as it last stood */ card: string;
  side: Side;
  damage: number;
  /** of that, to the enemy Core */ core: number;
  falls: number;
}
export interface Turn {
  round: number;
  /** what the loser of that round lost */ side: Side;
  from: number;
  to: number;
  fallen: number;
}
interface Mark {
  round: number;
  core: [number, number];
  worth: number;
  fallen: [number, number];
}
/** A champion keeps one line through all its forms. */
const lineOf = (side: Side, card: string) => {
  const c = CARD[card];
  return `${side}:${c?.stage !== undefined && c.hero ? c.hero : card}`;
};
const worthOf = (s: Snap) => {
  const side = (i: number) =>
    s.players[i].core + s.players[i].units.reduce((t, u) => t + (u ? (Math.max(0, u.attack) + Math.max(0, u.health)) / 2 : 0), 0);
  return side(0) - side(1);
};
export class Deeds {
  private readonly lines = new Map<string, Deed>();
  private readonly units = new Map<number, { card: string; side: Side }>();
  private readonly marks: Mark[] = [];
  private readonly fallen: [number, number] = [0, 0];
  /** who hit whom in the clash being resolved */ private readonly foes = new Map<number, number>();
  private cause: { side: Side; card: string } | null = null;
  private last: Snap | null = null;

  copy(): Deeds {
    return Object.assign(new Deeds(), structuredClone({ ...this }));
  }
  feed(events: readonly GameEvent[]) {
    for (const e of events) this.one(e);
  }
  private line(side: Side, card: string): Deed {
    const k = lineOf(side, card);
    let d = this.lines.get(k);
    if (!d) {
      d = { card, side, damage: 0, core: 0, falls: 0 };
      this.lines.set(k, d);
    }
    d.card = card;
    return d;
  }
  private credit(by: { side: Side; card: string } | null | undefined, hurt: Side, amount: number, core: boolean) {
    // a card that wounds its own side did no deed
    if (!by || by.side === hurt || amount <= 0) return;
    const d = this.line(by.side, by.card);
    d.damage += amount;
    if (core) d.core += amount;
  }
  private one(e: GameEvent) {
    const s = e.snap;
    for (const p of s.players) for (const u of p.units) if (u) this.units.set(u.iid, { card: u.def, side: u.owner });
    switch (e.type) {
      case 'round':
        this.mark(s, e.round);
        this.cause = null;
        break;
      case 'play':
        this.cause = { side: e.side, card: e.inst.card };
        break;
      case 'resolve':
      case 'trigger':
        this.cause = { side: e.side, card: e.card };
        break;
      case 'clash':
        this.foes.clear();
        for (const l of e.lanes) {
          if (l.blocker !== null) {
            this.foes.set(l.blocker, l.attacker);
            this.foes.set(l.attacker, l.blocker);
          }
          this.credit(this.units.get(l.attacker), e.side === 0 ? 1 : 0, l.toCore, true);
        }
        break;
      case 'damage': {
        const hurt = this.units.get(e.unit),
          by = e.combat ? this.units.get(this.foes.get(e.unit) ?? -1) : this.cause;
        if (hurt) this.credit(by, hurt.side, e.amount, false);
        break;
      }
      case 'core':
        if (!e.combat) this.credit(this.cause, e.side, e.amount, true);
        break;
      case 'death':
        this.fallen[e.side]++;
        this.line(e.side, e.card).falls++;
        break;
    }
    this.last = s;
  }
  private mark(s: Snap, round: number) {
    this.marks.push({ round, core: [s.players[0].core, s.players[1].core], worth: worthOf(s), fallen: [...this.fallen] });
  }
  /** the damage your side did, the most first */
  of(side: Side, count = 4): Deed[] {
    return [...this.lines.values()]
      .filter(d => d.side === side && d.damage > 0)
      .sort((a, b) => b.damage - a.damage || b.core - a.core)
      .slice(0, count);
  }
  /** the round that moved the duel furthest towards whoever won it */
  turn(winner: Side): Turn | null {
    const s = this.last;
    if (!s || this.marks.length < 2) return null;
    const all: Mark[] = [
      ...this.marks,
      { round: s.round + 1, core: [s.players[0].core, s.players[1].core], worth: worthOf(s), fallen: this.fallen },
    ];
    const way = winner === 0 ? 1 : -1,
      loser: Side = winner === 0 ? 1 : 0;
    let best: Turn | null = null,
      most = 3;
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1],
        b = all[i],
        swing = (b.worth - a.worth) * way;
      if (swing <= most) continue;
      most = swing;
      best = {
        round: a.round,
        side: loser,
        from: Math.max(0, a.core[loser]),
        to: Math.max(0, b.core[loser]),
        fallen: b.fallen[loser] - a.fallen[loser],
      };
    }
    return best && (best.from !== best.to || best.fallen > 0) ? best : null;
  }
}
