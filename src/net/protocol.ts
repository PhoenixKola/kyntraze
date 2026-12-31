/** B22.6 online co-op wire protocol, shared by the server and the browser / Electron client. Versioned: a client and server that disagree refuse each other with an explicit "update required" error instead of misbehaving. The client may only send INPUT and CHOICES; it can never send damage, health, score, rewards or results. */
import type { InputState } from '../sim/GameState';
import { HERO_IDS, type HeroId } from '../content/heroes';
import { ROOM_MODES, type RoomMode } from './roomRules';
import { RIVAL_IDS, TIERS, type RivalId, type Tier } from '../nemesis/types';
export { ROOM_MODES, type RoomMode };

/** v3 (B55): Fracture Odyssey rooms (`create` with mode 'odyssey') and the stage-epoched `ody` command (depart / stay / pick / vote / abstain / ready); snapshots carry the journey block. Legends has its own protocol and is untouched. */
/** v2 (B31B): `create` may carry the Living Fractures flag, `room` reports it and snapshots carry the shared event world. A v1 client or server is refused with an explicit update error. */
// P02: 6 - resumable seats (`welcome.resumed` / `resume_refused`, a short lobby reservation), Rival Hunt rooms (`rival`, `tier`), the Bond Arts room rule (`ba`) and per-seat companion choices (`bond`), and `rematch`; snapshots carry each fighter's companion look. Room semantics differ, so an older client or server is refused.
// B69: 5 - `create` may carry the Mastery Rules flag (`ma`), `room` reports it and snapshots carry each fighter's Mastery view and lifted foes; rules differ per room, so an older client or server is refused.
// B65: 4 - Astra joined the Rush roster and snapshots carry her extension state and the earned stage; a client without her is refused with "Update required" instead of drawing a hero it does not know.
// 8 - six new Rift enemies and twelve Technique cards; snapshots carry what those cards have built up.
export const PROTOCOL_VERSION = 8,
  MAX_MSG_BYTES = 2048;
/** a seat's companion choice: growth look 1-3 and an optional Bond Art id (the server re-validates both against the seat's hero and the room) */
export interface WireBond {
  look: 1 | 2 | 3;
  art: string | null;
}
export type ResumeRefusal = 'unknown' | 'expired' | 'left' | 'ended';
export type OdyCmd =
  | { a: 'depart' }
  | { a: 'stay' }
  | { a: 'abstain'; epoch: number }
  | { a: 'ready'; epoch: number }
  | { a: 'pick'; epoch: number; id: string }
  | { a: 'vote'; epoch: number; id: string };
export type ClientMsg =
  | {
      t: 'hello';
      v: number;
      name: string;
      token?: string;
      /** QA / owner switch (?unlock=all): everything unlocked for this player; such runs are never ranked */ unlock?: boolean;
    }
  | {
      t: 'create';
      hero: HeroId;
      mode: RoomMode;
      arena: string;
      /** B31B: opt the room into Living Fractures (Classic / Expedition only; the server decides and echoes it back) */ lf?: boolean;
      /** B69: opt the room into Mastery Rules (not Boss Rush; the server decides and echoes it back) */ ma?: boolean;
      /** P02: Bond Arts (Classic / Expedition / Odyssey only) */ ba?: boolean;
      /** P02: Rival Hunt rival and tier */ rival?: RivalId;
      tier?: Tier;
      bond?: WireBond;
    }
  | { t: 'join'; code: string; hero: HeroId; bond?: WireBond }
  | { t: 'ready'; ready: boolean; hero?: HeroId; bond?: WireBond }
  | { t: 'rematch' }
  | { t: 'input'; seq: number; i: WireInput }
  | { t: 'pick'; kind: 'upgrade' | 'branch' | 'relic' | 'legend'; id: string }
  | { t: 'ody'; c: OdyCmd }
  | { t: 'pause'; on?: boolean }
  | { t: 'leave' }
  | { t: 'ping'; n: number };
export interface WireInput {
  x: number;
  y: number;
  dash: boolean;
  q: boolean;
  f: boolean;
  beam: boolean;
  sphere: boolean;
  beamHeld: boolean;
  fHeld: boolean;
  sig?: boolean;
  sigHeld?: boolean;
  od?: boolean;
  sigAbort?: boolean;
  flyHeld?: boolean;
  flyToggle?: boolean;
  /** Form Shift pick 1-3, one-shot */ selPick?: 1 | 2 | 3;
  aimX?: number;
  aimY?: number;
  aimSrc?: 'pointer' | 'stick';
  aimDist?: number;
}
export type ServerMsg =
  | {
      t: 'welcome';
      v: number;
      id: string;
      token: string;
      serverTime: number /** P02: true when the token resumed a held seat; `ack` is the last input the server applied */;
      resumed?: boolean;
      ack?: number;
    }
  | {
      t: 'room';
      code: string;
      mode: RoomMode;
      arena: string;
      lf: boolean;
      ma: boolean;
      ba: boolean;
      rival?: RivalId;
      tier?: Tier;
      label: string;
      ranked: boolean;
      state: 'lobby' | 'running' | 'ended';
      you: number;
      players: {
        name: string;
        hero: HeroId;
        ready: boolean;
        connected: boolean;
        bond: WireBond;
        rematch: boolean /** seconds left on a disconnected seat's reservation */;
        grace?: number;
      }[];
    }
  | { t: 'snap'; tick: number; ack: number; s: unknown }
  | {
      t: 'result';
      won: boolean;
      seconds: number;
      kills: number;
      score: number;
      runId: string;
      verified: true;
      rank?: number /** P02: the rules the run was played under, and whether it could enter the boards */;
      label: string;
      ranked: boolean;
    }
  | {
      t: 'error';
      code:
        | 'version'
        | 'bad_message'
        | 'rate_limit'
        | 'no_room'
        | 'room_full'
        | 'bad_state'
        | 'forbidden'
        | 'partner_left'
        | 'server_full'
        | 'locked'
        | 'bad_options'
        | 'resume_refused';
      msg: string;
      reason?: ResumeRefusal;
    }
  | { t: 'pong'; n: number };

const fin = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export const isHero = (v: unknown): v is HeroId => typeof v === 'string' && (HERO_IDS as readonly string[]).includes(v);
const NAME = /^[\w .-]{1,24}$/,
  CODE = /^[A-Z2-9]{5}$/;
/** a bond field is optional; when present it must be exactly { look: 1|2|3, art: id or null } */
const bondOk = (b: unknown): boolean =>
  b === undefined ||
  (typeof b === 'object' &&
    b !== null &&
    !Array.isArray(b) &&
    Object.keys(b).every(k => k === 'look' || k === 'art') &&
    ((b as WireBond).look === 1 || (b as WireBond).look === 2 || (b as WireBond).look === 3) &&
    ((b as WireBond).art === null || (typeof (b as WireBond).art === 'string' && /^[a-z_]{2,32}$/.test((b as WireBond).art as string))));
const bond = (b: unknown) => (b === undefined ? {} : { bond: { look: (b as WireBond).look, art: (b as WireBond).art } });
/** Strict parse of one client message. Returns null for anything malformed, oversized, or out of range: the server never trusts a field it did not validate. */
export function parseClient(raw: string): ClientMsg | null {
  if (typeof raw !== 'string' || raw.length > MAX_MSG_BYTES) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'hello':
      return fin(o.v, 0, 1e6) &&
        typeof o.name === 'string' &&
        NAME.test(o.name) &&
        (o.token === undefined || (typeof o.token === 'string' && /^[0-9a-f]{48}$/.test(o.token))) &&
        (o.unlock === undefined || typeof o.unlock === 'boolean')
        ? {
            t: 'hello',
            v: o.v as number,
            name: o.name,
            token: o.token as string | undefined,
            ...(o.unlock === true ? { unlock: true } : {}),
          }
        : null;
    case 'create':
      return isHero(o.hero) &&
        typeof o.mode === 'string' &&
        (ROOM_MODES as readonly string[]).includes(o.mode) &&
        typeof o.arena === 'string' &&
        /^[a-z]{3,12}$/.test(o.arena) &&
        ['lf', 'ma', 'ba'].every(k => o[k] === undefined || typeof o[k] === 'boolean') &&
        (o.rival === undefined || (RIVAL_IDS as readonly unknown[]).includes(o.rival)) &&
        (o.tier === undefined || (TIERS as readonly unknown[]).includes(o.tier)) &&
        bondOk(o.bond)
        ? {
            t: 'create',
            hero: o.hero,
            mode: o.mode as RoomMode,
            arena: o.arena,
            ...(o.lf === true ? { lf: true } : {}),
            ...(o.ma === true ? { ma: true } : {}),
            ...(o.ba === true ? { ba: true } : {}),
            ...(o.rival !== undefined ? { rival: o.rival as RivalId } : {}),
            ...(o.tier !== undefined ? { tier: o.tier as Tier } : {}),
            ...bond(o.bond),
          }
        : null;
    case 'join':
      return typeof o.code === 'string' && CODE.test(o.code) && isHero(o.hero) && bondOk(o.bond)
        ? { t: 'join', code: o.code, hero: o.hero, ...bond(o.bond) }
        : null;
    case 'ready':
      return typeof o.ready === 'boolean' && (o.hero === undefined || isHero(o.hero)) && bondOk(o.bond)
        ? { t: 'ready', ready: o.ready, hero: o.hero as HeroId | undefined, ...bond(o.bond) }
        : null;
    case 'rematch':
      return { t: 'rematch' };
    case 'input': {
      const i = o.i as Record<string, unknown> | undefined;
      if (!i || typeof i !== 'object' || !fin(o.seq, 0, 2 ** 31)) return null;
      if (!fin(i.x, -1, 1) || !fin(i.y, -1, 1)) return null;
      for (const k of ['dash', 'q', 'f', 'beam', 'sphere', 'beamHeld', 'fHeld']) if (typeof i[k] !== 'boolean') return null;
      for (const k of ['sig', 'sigHeld', 'od', 'sigAbort', 'flyHeld', 'flyToggle'])
        if (i[k] !== undefined && typeof i[k] !== 'boolean') return null;
      if (i.selPick !== undefined && !(i.selPick === 1 || i.selPick === 2 || i.selPick === 3)) return null;
      const aim =
        i.aimX !== undefined
          ? fin(i.aimX, -1, 1) &&
            fin(i.aimY, -1, 1) &&
            (i.aimSrc === 'pointer' || i.aimSrc === 'stick') &&
            (i.aimDist === undefined || fin(i.aimDist, 0, 5000))
          : true;
      if (!aim) return null;
      return { t: 'input', seq: o.seq as number, i: i as unknown as WireInput };
    }
    case 'pick':
      return (o.kind === 'upgrade' || o.kind === 'branch' || o.kind === 'relic' || o.kind === 'legend') &&
        typeof o.id === 'string' &&
        /^[a-z_]{2,32}$/.test(o.id)
        ? { t: 'pick', kind: o.kind, id: o.id }
        : null;
    case 'ody': {
      const c = o.c as Record<string, unknown> | undefined;
      if (!c || typeof c !== 'object') return null;
      const ep = fin(c.epoch, 0, 1000),
        id = typeof c.id === 'string' && /^[a-z_:0-9]{2,40}$/.test(c.id);
      if (c.a === 'depart' || c.a === 'stay') return { t: 'ody', c: { a: c.a } };
      if ((c.a === 'abstain' || c.a === 'ready') && ep) return { t: 'ody', c: { a: c.a, epoch: c.epoch as number } };
      if ((c.a === 'pick' || c.a === 'vote') && ep && id) return { t: 'ody', c: { a: c.a, epoch: c.epoch as number, id: c.id as string } };
      return null;
    }
    case 'pause':
      return o.on === undefined || typeof o.on === 'boolean'
        ? { t: 'pause', ...(o.on === undefined ? {} : { on: o.on as boolean }) }
        : null;
    case 'leave':
      return { t: 'leave' };
    case 'ping':
      return fin(o.n, 0, 1e9) ? { t: 'ping', n: o.n as number } : null;
    default:
      return null;
  }
}
export const toInputState = (w: WireInput): InputState => ({
  x: w.x,
  y: w.y,
  dash: w.dash,
  q: w.q,
  f: w.f,
  beam: w.beam,
  sphere: w.sphere,
  beamHeld: w.beamHeld,
  fHeld: w.fHeld,
  ...(w.sig ? { sig: true } : {}),
  ...(w.sigHeld ? { sigHeld: true } : {}),
  ...(w.od ? { od: true } : {}),
  ...(w.sigAbort ? { sigAbort: true } : {}),
  ...(w.flyHeld ? { flyHeld: true } : {}),
  ...(w.flyToggle ? { flyToggle: true } : {}),
  ...(w.selPick ? { selPick: w.selPick } : {}),
  ...(w.aimX !== undefined
    ? { aimX: w.aimX, aimY: w.aimY, aimSrc: w.aimSrc, ...(w.aimDist !== undefined ? { aimDist: w.aimDist } : {}) }
    : {}),
});
export const fromInputState = (i: InputState): WireInput => ({
  x: i.x,
  y: i.y,
  dash: i.dash,
  q: i.q,
  f: i.f,
  beam: !!i.beam,
  sphere: !!i.sphere,
  beamHeld: !!i.beamHeld,
  fHeld: !!i.fHeld,
  ...(i.sig ? { sig: true } : {}),
  ...(i.sigHeld ? { sigHeld: true } : {}),
  ...(i.od ? { od: true } : {}),
  ...(i.sigAbort ? { sigAbort: true } : {}),
  ...(i.flyHeld ? { flyHeld: true } : {}),
  ...(i.flyToggle ? { flyToggle: true } : {}),
  ...(i.selPick === 1 || i.selPick === 2 || i.selPick === 3 ? { selPick: i.selPick } : {}),
  ...(i.aimX !== undefined
    ? { aimX: i.aimX, aimY: i.aimY, aimSrc: i.aimSrc, ...(i.aimDist !== undefined ? { aimDist: i.aimDist } : {}) }
    : {}),
});
