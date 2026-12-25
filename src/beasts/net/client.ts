/** Browser side of a Fracture Beasts friend duel: a table lobby, then the turns of the duel. */
import { serverAddress } from '../../net/address';
import { RoomLink, linkWords } from '../../net/link';
import { BEASTS_PATH, BEASTS_PROTOCOL, contentHash, type ClientMsg, type RoomInfo, type ServerMsg } from './protocol';

export const { savedServer, savedName, remember, checkServer } = serverAddress('beasts', BEASTS_PATH);

const SPEC = {
  protocol: BEASTS_PROTOCOL,
  contentHash,
  pingMs: 5000,
  fatal: ['version', 'content', 'rate_limit'],
  words: linkWords('Beasts', 'table', {
    content: 'This server has a different creature or technique pool. Update the game or the server.',
    server_full: 'The server is busy or has duels switched off.',
  }),
};

export class Mailbox<T> {
  private q: T[] = [];
  private w: ((v: T) => void)[] = [];
  push(v: T) {
    const f = this.w.shift();
    if (f) f(v);
    else this.q.push(v);
  }
  next(): Promise<T> {
    return new Promise(r => {
      const v = this.q.shift();
      if (v !== undefined) r(v);
      else this.w.push(r);
    });
  }
  clear() {
    this.q = [];
  }
}

type Msg<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>;
export class BeastsNet extends RoomLink<ClientMsg, ServerMsg, RoomInfo> {
  names: [string, string] = ['You', 'Rival'];
  deadline: number | null = null;
  duel: { onStart(m: Msg<'start'> | Msg<'sync'>): void; onUpdate(m: Msg<'update'>): void } | null = null;
  /** the last choice made while the link was down: delivered once the seat is back */ private pending: ClientMsg[] = [];
  constructor(url: string, name: string, Socket?: typeof WebSocket) {
    super(SPEC, url, name, Socket);
  }
  protected onRoom() {
    const held = this.pending;
    this.pending = [];
    for (const m of held) this.send(m);
  }
  protected receive(m: ServerMsg): undefined {
    if (m.t === 'start' || m.t === 'sync') {
      this.names = m.names;
      this.deadline = m.deadline;
      this.duel?.onStart(m);
    }
    if (m.t === 'update') {
      this.deadline = m.deadline;
      this.duel?.onUpdate(m);
    }
  }
  send(m: ClientMsg) {
    const sent = super.send(m);
    if (!sent && this.token && (m.t === 'cmd' || m.t === 'replace')) this.pending = [m];
    return sent;
  }
  create() {
    this.error = null;
    this.send({ t: 'create' });
  }
  join(code: string) {
    this.error = null;
    this.send({ t: 'join', code: code.trim().toUpperCase() });
  }
  leave() {
    this.pending = [];
    super.leave();
  }
  close() {
    this.pending = [];
    super.close();
  }
}
