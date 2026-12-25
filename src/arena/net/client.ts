/** Browser side of Fracture Arena online: a room lobby, then the match's snapshot stream. */
import { serverAddress } from '../../net/address';
import { RoomLink, linkWords } from '../../net/link';
import type { MatchResult } from '../core/results';
import {
  ARENA_PATH,
  ARENA_PROTOCOL,
  contentHash,
  type ClientMsg,
  type RoomCfg,
  type RoomInfo,
  type ServerMsg,
  type WireInput,
} from './protocol';

export type { Link } from '../../net/link';
export const { officialServer, savedServer, savedName, remember, checkServer } = serverAddress('arena', ARENA_PATH);

const SPEC = {
  protocol: ARENA_PROTOCOL,
  contentHash,
  pingMs: 2000,
  fatal: ['version', 'content', 'off', 'rate_limit'],
  words: linkWords('Arena', 'room', {
    content: 'This server has different physics or kit tuning. Update the game or the server.',
    room_full: 'That room is full or already playing.',
    off: 'Fracture Arena online is switched off on this server.',
    rate_limit: 'You are sending too fast. Reconnect to continue.',
  }),
};
type Msg<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>;
export interface Handlers {
  onStart(m: Msg<'start'>): void;
  onSnap(m: Msg<'snap'>, at: number): void;
  onEnd(r: MatchResult, id: string): void;
}
export class ArenaNet extends RoomLink<ClientMsg, ServerMsg, RoomInfo> {
  handlers: Handlers | null = null;
  constructor(url: string, name: string, Socket?: typeof WebSocket) {
    super(SPEC, url, name, Socket);
  }
  protected receive(m: ServerMsg) {
    if (m.t === 'snap') {
      this.handlers?.onSnap(m, performance.now());
      return false;
    }
    if (m.t === 'start') this.handlers?.onStart(m);
    if (m.t === 'end') this.handlers?.onEnd(m.result, m.id);
  }
  create() {
    this.error = null;
    this.send({ t: 'create' });
  }
  join(code: string) {
    this.error = null;
    this.send({ t: 'join', code: code.trim().toUpperCase() });
  }
  setHero(hero: Extract<ClientMsg, { t: 'hero' }>['hero']) {
    this.send({ t: 'hero', hero });
  }
  setTeam(team: 0 | 1) {
    this.send({ t: 'team', team });
  }
  setReady(ready: boolean) {
    this.send({ t: 'ready', ready });
  }
  setCfg(cfg: RoomCfg) {
    this.send({ t: 'cfg', cfg });
  }
  start() {
    this.error = null;
    this.send({ t: 'start' });
  }
  sendInput(frames: WireInput[]) {
    this.send({ t: 'in', frames });
  }
}

/** The live connection survives screen changes (lobby, match, results) until the player leaves online play. */
let shared: ArenaNet | null = null;
export const getNet = () => shared;
export const setNet = (n: ArenaNet | null) => {
  shared = n;
};
