/** One online friend-duel session on the client: the connection, the chosen deck and, while a duel runs, the controller that shows it. Lives above the lobby screen so the link survives going into and out of the duel. */
import { DuelController } from '../presentation/controller';
import { isUnlockAll } from '../../core/profileStore';
import type { Deck } from '../content/decks';
import { deckCards } from '../content/decks';
import type { Settings } from '../save/save';
import { LegendsNet, type Link } from './client';
import { seen, seenClock } from './perspective';
import type { EndInfo } from './protocol';

const recordKey = () => {
  try {
    return isUnlockAll() ? 'kyntraze-legends-online-record-unlock' : 'kyntraze-legends-online-record';
  } catch {
    return 'kyntraze-legends-online-record';
  }
};
/** A local, unranked tally of friendly duels. It is a receipt, not a ladder: nothing verifies it and nothing is paid for it. */
export interface Receipt {
  wins: number;
  losses: number;
  draws: number;
}
export const readReceipt = (): Receipt => {
  try {
    const r = JSON.parse(localStorage.getItem(recordKey()) ?? '{}') as Partial<Receipt>;
    return { wins: Math.max(0, Number(r.wins) | 0), losses: Math.max(0, Number(r.losses) | 0), draws: Math.max(0, Number(r.draws) | 0) };
  } catch {
    return { wins: 0, losses: 0, draws: 0 };
  }
};
const writeReceipt = (r: Receipt) => {
  try {
    localStorage.setItem(recordKey(), JSON.stringify(r));
  } catch {
    /* storage blocked */
  }
};

export class OnlineSession {
  readonly net: LegendsNet;
  deck: Deck | null = null;
  ctl: DuelController | null = null;
  foe = 'Opponent';
  version = 0; /** how the last duel ended, for the result card */
  last: { end: EndInfo; won: boolean | null } | null = null;
  rematch = false;
  private listeners = new Set<() => void>();
  private counted = new Set<string>();
  constructor(
    url: string,
    readonly name: string,
    private readonly settings: () => Settings,
    private readonly onRecord: (r: Receipt) => void = () => undefined,
  ) {
    this.net = new LegendsNet(url, name);
    this.net.on(() => this.touch());
    this.net.feed = {
      start: m => {
        const deck = this.deck;
        if (!deck) return;
        this.ctl?.dispose();
        this.last = null;
        this.rematch = false;
        const foe = this.net.room?.players[m.seat === 0 ? 1 : 0]?.name;
        if (foe) this.foe = foe;
        const ctl = new DuelController(deck, 1, this.settings(), {
          remote: { start: { view: seen(m.seat, m.view), events: seen(m.seat, m.events) }, submit: a => this.net.act(a), foe: this.foe },
        });
        ctl.setClock(seenClock(m.seat, m.clock));
        ctl.foeLink = true;
        this.ctl = ctl;
        this.touch();
      },
      update: m => {
        this.ctl?.receive(seen(this.net.seat, m.view), seen(this.net.seat, m.events), seenClock(this.net.seat, m.clock));
      },
      sync: m => {
        this.ctl?.resync(seen(m.seat, m.view), seen(m.seat, m.snap), seenClock(m.seat, m.clock));
      },
      over: m => {
        const ctl = this.ctl;
        const won = m.end.winner === null ? null : m.end.winner === this.net.seat;
        this.last = { end: m.end, won };
        ctl?.finish(seen(this.net.seat, m.view), m.end);
        if (ctl && !this.counted.has(ctl.matchId)) {
          this.counted.add(ctl.matchId);
          if (m.end.reason !== 'abandoned') {
            const r = readReceipt();
            if (won === null) r.draws++;
            else if (won) r.wins++;
            else r.losses++;
            writeReceipt(r);
            this.onRecord(r);
          }
        }
        this.touch();
      },
      link: (l: Link, foe: boolean) => {
        if (this.ctl) {
          this.ctl.link = l === 'open' ? 'ok' : l === 'closed' ? 'lost' : 'reconnecting';
          this.ctl.foeLink = foe;
          this.ctl.touch();
        }
      },
    };
  }
  on(f: () => void) {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  }
  touch() {
    this.version++;
    this.listeners.forEach(f => f());
  }
  pickDeck(d: Deck) {
    this.deck = d;
    if (this.net.room) this.net.setDeck(deckCards(d));
    this.touch();
  }
  /** Back to the table lobby: the finished duel's screen goes away, the connection and seat stay. */
  toTable() {
    this.ctl?.dispose();
    this.ctl = null;
    this.rematch = false;
    this.touch();
  }
  askRematch() {
    this.rematch = true;
    this.net.ready(true);
    this.touch();
  }
  leave() {
    this.ctl?.dispose();
    this.ctl = null;
    this.net.leave();
    this.touch();
  }
  close() {
    this.ctl?.dispose();
    this.ctl = null;
    this.net.close();
  }
}
