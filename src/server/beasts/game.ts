/** One server-authoritative Beasts duel: simultaneous hidden commands, clocks, replacements, forfeits. */
import {
  legalCommands,
  newBattle,
  defaultRules,
  replaceFainted,
  resolveTurn,
  type BattleState,
  type Command,
  type Ev,
} from '../../beasts/core/battle';
import { CLOCK_DEFAULT, fightersFor, type ClockCfg, type NetCmd, type TeamEntry } from '../../beasts/net/protocol';

export interface GameOpts {
  clock?: Partial<ClockCfg>;
  now: () => number;
  seed: number;
  names: [string, string];
  teams: [TeamEntry[], TeamEntry[]];
  send: (seat: 0 | 1, m: { kind: 'update'; state: BattleState; events: Ev[]; deadline: number | null }) => void;
  onEnd: () => void;
}
const same = (a: Command, b: Command) => JSON.stringify(a) === JSON.stringify(b);
export class DuelGame {
  state: BattleState;
  end = false;
  deadline: number | null;
  names: [string, string];
  private pending: [Command | null, Command | null] = [null, null];
  private picks: [number | null, number | null] = [null, null];
  private gone: [number | null, number | null] = [null, null];
  private clock: ClockCfg;
  constructor(private readonly o: GameOpts) {
    this.clock = { ...CLOCK_DEFAULT, ...o.clock };
    this.names = o.names;
    const side = (i: 0 | 1) => ({
      name: o.names[i],
      fighters: fightersFor(o.teams[i], i === 0 ? 'a' : 'b'),
      items: {},
      kind: 'duel' as const,
      skill: 0,
    });
    this.state = newBattle(side(0), side(1), defaultRules({ itemLimit: 0, maxTurns: 40 }), o.seed);
    this.deadline = o.now() + this.clock.turn;
  }
  private arm() {
    this.deadline = this.o.now() + (this.state.phase === 'replace' ? this.clock.replace : this.clock.turn);
  }
  private publish(events: Ev[]) {
    if (this.state.phase === 'over') {
      this.end = true;
      this.deadline = null;
    } else this.arm();
    for (const s of [0, 1] as const) this.o.send(s, { kind: 'update', state: this.state, events, deadline: this.deadline });
    if (this.end) this.o.onEnd();
  }
  submit(seat: 0 | 1, turn: number, cmd: NetCmd): string | null {
    if (this.end) return 'The duel is over.';
    if (this.state.phase !== 'choose' || turn !== this.state.turn) return 'That turn is already settled.';
    if (this.pending[seat]) return 'Already locked in.';
    if (!legalCommands(this.state, seat).some(c => same(c, cmd))) return 'That command is not legal right now.';
    this.pending[seat] = cmd;
    this.tryResolve();
    return null;
  }
  replace(seat: 0 | 1, idx: number): string | null {
    if (this.end || this.state.phase !== 'replace' || !this.state.need[seat]) return 'Nothing to replace.';
    const f = this.state.sides[seat].fighters[idx];
    if (!f || f.fainted || idx === this.state.sides[seat].active) return 'That creature cannot be sent out.';
    this.picks[seat] = idx;
    this.tryReplace();
    return null;
  }
  private tryResolve() {
    const [a, b] = this.pending;
    if (!a || !b) return;
    this.pending = [null, null];
    const r = resolveTurn(this.state, [a, b]);
    this.state = r.state;
    this.picks = [null, null];
    this.publish(r.events);
  }
  private tryReplace() {
    const need = this.state.need;
    if ((need[0] && this.picks[0] === null) || (need[1] && this.picks[1] === null)) return;
    let evs: Ev[] = [];
    for (const s of [0, 1] as const)
      if (this.state.need[s] && this.picks[s] !== null) {
        const r = replaceFainted(this.state, s, this.picks[s]!);
        this.state = r.state;
        evs = evs.concat(r.events);
      }
    this.picks = [null, null];
    this.publish(evs);
  }
  forfeit(seat: 0 | 1, reason: 'left' | 'timeout' = 'left') {
    if (this.end) return;
    this.state = {
      ...this.state,
      phase: 'over',
      result: { winner: seat === 0 ? 1 : 0, reason: reason === 'left' ? 'forfeit' : 'timeout' },
    };
    this.publish([]);
  }
  disconnect(seat: 0 | 1) {
    if (this.gone[seat] === null) this.gone[seat] = this.o.now();
  }
  reconnect(seat: 0 | 1) {
    this.gone[seat] = null;
  }
  tick() {
    if (this.end) return;
    const t = this.o.now();
    for (const s of [0, 1] as const)
      if (this.gone[s] !== null && t - this.gone[s]! >= this.clock.grace) {
        this.forfeit(s, 'timeout');
        return;
      }
    if (this.deadline === null || t < this.deadline) return;
    if (this.state.phase === 'choose')
      for (const s of [0, 1] as const)
        if (!this.pending[s]) {
          const legal = legalCommands(this.state, s);
          this.pending[s] = (legal.find(c => c.t === 'move') ?? legal.find(c => c.t === 'brace') ?? legal[0]) as Command;
        }
    if (this.state.phase === 'choose') this.tryResolve();
    else if (this.state.phase === 'replace') {
      for (const s of [0, 1] as const)
        if (this.state.need[s] && this.picks[s] === null)
          this.picks[s] = this.state.sides[s].fighters.findIndex((f, i) => !f.fainted && i !== this.state.sides[s].active);
      this.tryReplace();
    }
  }
}
