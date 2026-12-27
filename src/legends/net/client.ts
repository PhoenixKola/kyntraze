/** The browser side of a Legends friend duel: a table lobby and a duel feed. It sends typed intents with request ids and decides nothing. */
import { serverAddress } from '../../net/address';
import { RoomLink, linkWords, type Link } from '../../net/link';
import type { Action } from '../core/types';
import { LEGENDS_PATH, LEGENDS_PROTOCOL, contentHash, type IntentBody, type RoomInfo, type ServerMsg } from './protocol';

export type { Link } from '../../net/link';
export const { defaultServer, savedServer, savedName, remember, checkServer } = serverAddress('legends', LEGENDS_PATH);

const SPEC = {
  protocol: LEGENDS_PROTOCOL,
  contentHash,
  pingMs: 5000,
  fatal: ['version', 'content'],
  words: linkWords('Legends', 'table', {
    content: 'This server has a different card pool or rules. Update the game (or the server) so they match.',
    server_full: 'The server has no free tables right now.',
  }),
};
type Msg<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>;
export interface DuelFeed {
  start(m: Msg<'start'>): void;
  update(m: Msg<'update'>): void;
  sync(m: Msg<'sync'>): void;
  over(m: Msg<'over'>): void;
  /** the other seat said one of the fixed lines */ say(k: number): void;
  link(l: Link, foe: boolean): void;
}
export class LegendsNet extends RoomLink<object, ServerMsg, RoomInfo> {
  seat: 0 | 1 = 0;
  rev = 0;
  foeHere = true;
  feed: DuelFeed | null = null;
  private readonly tag = Math.random().toString(36).slice(2, 8);
  private rid = 0;
  private pendingIntent: { rid: string; body: IntentBody } | null = null;
  constructor(url: string, name: string, Socket?: typeof WebSocket) {
    super(SPEC, url, name, Socket);
  }
  protected canResume() {
    return super.canResume() && this.room?.state !== 'over';
  }
  protected onLink() {
    this.feed?.link(this.link, this.foeHere);
  }
  protected onRoom(room: RoomInfo) {
    this.seat = room.seat;
    this.foeHere = !!room.players[room.seat === 0 ? 1 : 0]?.connected;
    this.feed?.link(this.link, this.foeHere);
  }
  protected receive(m: ServerMsg): undefined {
    if ('rev' in m && m.t !== 'reject') this.rev = m.rev;
    switch (m.t) {
      case 'start':
        this.pendingIntent = null;
        this.feed?.start(m);
        break;
      case 'update':
        if (m.rid && this.pendingIntent?.rid === m.rid) this.pendingIntent = null;
        this.feed?.update(m);
        break;
      case 'sync':
        this.feed?.sync(m);
        break;
      case 'over':
        this.pendingIntent = null;
        this.feed?.over(m);
        break;
      case 'say':
        this.feed?.say(m.k);
        break;
      case 'reject': {
        const p = this.pendingIntent;
        if (p?.rid !== m.rid) break;
        this.pendingIntent = null;
        if (m.code === 'stale' && p.body.type === 'mulligan') this.intent(p.body, m.rev);
        break;
      }
    }
  }
  create() {
    this.send({ t: 'create' });
  }
  join(code: string) {
    this.send({ t: 'join', code: code.trim().toUpperCase() });
  }
  setDeck(cards: string[]) {
    this.send({ t: 'deck', cards });
  }
  ready(ready: boolean) {
    this.send({ t: 'ready', ready });
  }
  say(k: number) {
    this.send({ t: 'say', k });
  }
  /** Send what the player chose, as a typed intent: the id and the revision it was made against. Nothing about results or timing ever leaves here. */
  intent(body: IntentBody, rev = this.rev): string | null {
    if (this.link !== 'open') return 'Reconnecting to the server…';
    const rid = `${this.tag}-${++this.rid}`;
    this.pendingIntent = { rid, body };
    this.send({ t: 'intent', rid, rev, body });
    return null;
  }
  /** The duel screen's actions are `Action`s from seat 0's point of view; the server needs only the intent. */
  act(a: Action): string | null {
    const { side: _s, ...body } = a as Action & { side: unknown };
    return this.intent(body as unknown as IntentBody);
  }
}
