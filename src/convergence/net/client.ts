/** The browser side of a Convergence online table: a lobby, then the tournament. It sends typed intents with request ids and never decides a result: everything shown comes from the server's frames. */
import { serverAddress } from '../../net/address';
import { RoomLink, linkWords } from '../../net/link';
import type { ArenaKey } from '../core/tournament';
import type { Difficulty } from '../core/ai';
import {
  CV_PATH,
  CV_PROTOCOL,
  contentHash,
  type FightMsg,
  type IntentBody,
  type OverMsg,
  type ResultMsg,
  type RoomInfo,
  type ServerMsg,
  type View,
} from './protocol';
import { ClockSync } from './clock';

export const { defaultServer, savedServer, savedName, remember, checkServer } = serverAddress('convergence', CV_PATH);

const SPEC = {
  protocol: CV_PROTOCOL,
  contentHash,
  pingMs: 5000,
  fatal: ['version', 'content', 'disabled'],
  words: linkWords('Convergence', 'table', {
    not_host: 'Only the host can do that.',
    few: 'At least two connected players are needed. Computer players fill the rest.',
    started: 'That tournament has already started.',
    disabled: 'Online Convergence is switched off on this server.',
    bad_message: 'The server did not understand that.',
    bad_state: 'That cannot be done right now.',
  }),
};
export interface RejectNote {
  rid: string;
  code: string;
  msg: string;
  n: number;
}

export class ConvergenceNet extends RoomLink<object, ServerMsg, RoomInfo> {
  view: View | null = null;
  fight: FightMsg | null = null;
  result: ResultMsg | null = null;
  over: OverMsg | null = null;
  reject: RejectNote | null = null;
  roster: Extract<ServerMsg, { t: 'roster' }>['seats'] | null = null;
  rev = 0;
  readonly sync = new ClockSync();
  readonly pending = new Map<string, IntentBody>();
  private readonly tag = Math.random().toString(36).slice(2, 8);
  private rid = 0;
  private rejects = 0;
  constructor(url: string, name: string, Socket?: typeof WebSocket) {
    super(SPEC, url, name, Socket);
  }
  serverNow() {
    return this.sync.serverNow(Date.now());
  }
  private clearTable() {
    this.view = null;
    this.fight = null;
    this.result = null;
    this.over = null;
  }
  protected onRoom(next: RoomInfo, before: RoomInfo | null) {
    if (next.state !== 'lobby' || !before || before.state === 'lobby') return;
    this.clearTable();
    this.roster = null;
    this.pending.clear();
  }
  protected receive(m: ServerMsg): undefined {
    if ('rev' in m) this.rev = Math.max(this.rev, m.rev);
    switch (m.t) {
      case 'welcome':
        this.sync.sample(m.serverTime, Date.now());
        break;
      case 'state':
        if (m.view.serverTime) this.sync.sample(m.view.serverTime, Date.now());
        if (m.rev >= this.rev) this.view = m.view;
        if (m.rid) this.pending.delete(m.rid);
        this.roster = null;
        break;
      case 'roster':
        this.roster = m.seats;
        break;
      case 'fight':
        if (!this.fight || m.rev >= this.fight.rev) this.fight = m;
        break;
      case 'result':
        if (!this.result || m.rev >= this.result.rev) {
          this.result = m;
          this.view = m.view;
        }
        this.fight = null;
        break;
      case 'over':
        this.over = m;
        this.view = m.view;
        break;
      case 'reject':
        this.pending.delete(m.rid);
        this.reject = { rid: m.rid, code: m.code, msg: m.msg, n: ++this.rejects };
        break;
    }
  }
  create(arena: ArenaKey, difficulty: Difficulty) {
    this.send({ t: 'create', arena, difficulty });
  }
  join(code: string) {
    this.send({ t: 'join', code: code.trim().toUpperCase() });
  }
  config(arena: ArenaKey, difficulty: Difficulty) {
    this.send({ t: 'config', arena, difficulty });
  }
  ready(ready: boolean) {
    this.send({ t: 'ready', ready });
  }
  start() {
    this.send({ t: 'start' });
  }
  rematch() {
    this.send({ t: 'rematch' });
  }
  resync() {
    this.send({ t: 'resync' });
  }
  leave() {
    this.clearTable();
    super.leave();
  }
  /** Send what the player chose, as a typed intent: a request id and the revision it was made against. Nothing about results, prices or timing ever leaves here. Returns an error when the link is down. */
  intent(body: IntentBody): { rid: string } | { error: string } {
    if (this.link !== 'open') return { error: 'Reconnecting to the server…' };
    const rid = `${this.tag}-${++this.rid}`;
    this.pending.set(rid, body);
    this.send({ t: 'intent', rid, rev: this.rev, body });
    return { rid };
  }
}
