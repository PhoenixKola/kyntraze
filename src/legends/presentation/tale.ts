/** The duel told as a story for the log: rounds, what each side did, and under every step what it changed. Built from the public events alone, so it reads the same online, continued or local. */
import { CARD } from '../content/cards';
import type { GameEvent, Side, Snap } from '../core/types';

/** What one step did to one unit or Core. */
export interface Fact {
  /** a unit's id, or -1 and -2 for the two Cores */ id: number;
  side: Side;
  /** null for a Core */ card: string | null;
  /** health before and after, when it changed */ from: number | null;
  to: number | null;
  fate: 'falls' | 'returns' | null;
  notes: string[];
}
export interface Step {
  key: number;
  kind: 'play' | 'attack' | 'pass' | 'grow' | 'effect';
  side: Side;
  card: string | null;
  /** what was done, without naming who did it */ title: string;
  on: string;
  facts: Fact[];
  words: string[];
  item?: number;
}
export interface Chapter {
  round: number;
  token: Side;
  drew: string[];
  foeDrew: number;
  steps: Step[];
}
const MARKS = { brand: 'Ash Brand', trace: 'Star Trace', oath: 'Oath Mark', weight: 'Gravity Weight' } as const;
const YOU: Side = 0;
const short = (card: string) => CARD[card].name;
const own = (side: Side, card: string) => `${side === YOU ? 'your' : 'enemy'} ${short(card)}`;
const VERB: Partial<Record<string, string>> = { technique: 'cast', relic: 'equipped', fracture: 'opened the field' };

export class Tale {
  chapters: Chapter[] = [];
  private now = 0;
  private keys = 0;

  save() {
    return structuredClone({ chapters: this.chapters, now: this.now, keys: this.keys });
  }
  load(s: ReturnType<Tale['save']>) {
    this.chapters = s.chapters;
    this.now = s.now;
    this.keys = s.keys;
  }
  private get last(): Chapter {
    if (!this.chapters.length) this.chapters.push({ round: 0, token: YOU, drew: [], foeDrew: 0, steps: [] });
    return this.chapters[this.chapters.length - 1];
  }
  private step(kind: Step['kind'], side: Side, card: string | null, title: string, on = ''): Step {
    const s: Step = { key: ++this.keys, kind, side, card, title, on, facts: [], words: [] };
    this.last.steps.push(s);
    this.now = s.key;
    return s;
  }
  private find(test: (s: Step) => boolean): Step | undefined {
    return this.chapters
      .slice(-2)
      .flatMap(c => c.steps)
      .reverse()
      .find(test);
  }
  private current(combat = false): Step {
    return (
      (combat ? this.find(s => s.kind === 'attack') : this.find(s => s.key === this.now)) ??
      this.step('effect', this.last.token, null, 'Start of the round')
    );
  }
  private fact(s: Step, id: number, side: Side, card: string | null): Fact {
    let f = s.facts.find(x => x.id === id);
    if (!f) {
      f = { id, side, card, from: null, to: null, fate: null, notes: [] };
      s.facts.push(f);
    }
    return f;
  }
  private unit(snap: Snap, iid: number, combat = false): Fact | null {
    for (const p of snap.players) for (const u of p.units) if (u?.iid === iid) return this.fact(this.current(combat), iid, u.owner, u.def);
    return null;
  }
  tell(e: GameEvent) {
    const snap = e.snap,
      combat = 'combat' in e && e.combat,
      note = (iid: number, text: string) => {
        const f = this.unit(snap, iid, combat);
        if (f && !f.notes.includes(text)) f.notes.push(text);
      },
      named = (ref: string) => {
        const id = Number(ref.slice(2));
        if (ref.startsWith('s:')) {
          const waiting = snap.stack.find(i => i.id === id);
          return waiting ? short(waiting.inst.card) : 'a Technique';
        }
        const u = snap.players.flatMap(p => p.units).find(x => x?.iid === id);
        return u ? own(u.owner, u.def) : 'a unit';
      };
    switch (e.type) {
      case 'round':
        this.chapters.push({ round: e.round, token: e.token, drew: [], foeDrew: 0, steps: [] });
        this.now = 0;
        break;
      case 'draw':
        if (this.now && this.last.steps.length)
          this.current().words.push(e.inst ? `You drew ${short(e.inst.card)}` : 'Opponent drew a card');
        else if (e.inst) this.last.drew.push(e.inst.card);
        else this.last.foeDrew++;
        break;
      case 'burn':
        this.current().words.push(e.inst ? `Your hand was full: ${short(e.inst.card)} is lost` : 'Their hand was full: a card is lost');
        break;
      case 'play': {
        const c = CARD[e.inst.card];
        this.step('play', e.side, e.inst.card, VERB[c.kind] ?? 'summoned', e.targets.map(named).join(' and '));
        break;
      }
      case 'summon': {
        // a champion that comes back stands in the form it had reached
        const s = this.find(x => x.kind === 'play' && x.card === e.card),
          def = snap.players[e.side].units[e.slot]?.def;
        if (s && def) s.card = def;
        break;
      }
      case 'cast': {
        const s = this.find(x => x.kind === 'play' && x.side === e.side && x.card === e.card && x.item === undefined);
        if (s) s.item = e.item;
        break;
      }
      case 'resolve': {
        const s = this.find(x => x.item === e.item);
        if (s) this.now = s.key;
        break;
      }
      case 'countered':
      case 'fizzle': {
        const s = this.find(x => x.item === e.item) ?? this.current();
        s.words.push(
          e.type === 'countered' ? 'It was countered' : e.reason === 'ward' ? 'It was stopped by Ward' : 'It found no target any more',
        );
        break;
      }
      case 'trigger':
        this.step('effect', e.side, e.card, 'took effect');
        break;
      case 'awaken':
        this.step('grow', e.side, e.card, 'awakened', `from ${short(e.from)}`);
        break;
      case 'fuse':
        this.step('grow', e.side, e.card, 'fused into', `with ${short(e.beastCard)}`);
        break;
      case 'revert':
        this.step('effect', e.side, e.card, 'ended Overdrive');
        break;
      case 'reform':
        this.step('effect', e.side, e.card, 'came back, Exhausted');
        break;
      case 'fusionLost':
        this.current().words.push(`${short(e.card)} is lost with its champion`);
        break;
      case 'attack': {
        const names = e.attackers.map(i => snap.players[e.side].units.find(u => u?.iid === i)?.def).filter((x): x is string => !!x);
        this.step('attack', e.side, names[0] ?? null, 'attacked', `with ${names.map(short).join(', ')}`);
        break;
      }
      case 'block': {
        const s = this.current(true);
        if (e.blocks.length) for (const [a, b] of e.blocks) s.words.push(`${cap(named(`u:${b}`))} blocked ${named(`u:${a}`)}`);
        else s.words.push('Nobody blocked');
        break;
      }
      case 'clash':
        {
          const s = this.current(true);
          // cards answered the attack: its blows are told after them, in the order they happened
          if (this.last.steps.filter(x => x.kind !== 'pass').at(-1) === s) this.now = s.key;
          else this.step('attack', s.side, s.card, 'struck', s.on);
        }
        break;
      case 'damage': {
        const f = this.unit(snap, e.unit, combat),
          left = Math.max(0, snap.players.flatMap(p => p.units).find(u => u?.iid === e.unit)?.health ?? 0);
        if (f) {
          f.from ??= left + e.amount;
          f.to = left;
        }
        break;
      }
      case 'heal': {
        const f = this.unit(snap, e.unit),
          now = snap.players.flatMap(p => p.units).find(u => u?.iid === e.unit)?.health ?? 0;
        if (f) {
          f.from ??= now - e.amount;
          f.to = now;
        }
        break;
      }
      case 'core': {
        const f = this.fact(this.current(combat), -1 - e.side, e.side, null),
          left = Math.max(0, snap.players[e.side].core);
        f.from ??= left + e.amount;
        f.to = left;
        break;
      }
      case 'barrier':
        note(e.unit, 'Barrier took the blow');
        break;
      case 'prevent':
        note(e.unit, `Guard stopped ${e.amount}`);
        break;
      case 'guard':
        note(e.unit, `Guard +${e.amount}`);
        break;
      case 'buff': {
        const gain = [e.atk ? `${sign(e.atk)} attack` : '', e.hp ? `${sign(e.hp)} health` : ''].filter(Boolean).join(', ');
        if (gain) note(e.unit, gain);
        break;
      }
      case 'keyword':
        note(e.unit, `gained ${cap(e.keyword)}`);
        break;
      case 'mark':
        note(e.unit, `${MARKS[e.mark]} ${e.n}`);
        break;
      case 'consume':
        note(e.unit, `${MARKS[e.mark]} used up`);
        break;
      case 'exhaust':
        note(e.unit, 'Exhausted');
        break;
      case 'steady':
        note(e.unit, 'Unshaken: cannot be exhausted');
        break;
      case 'death':
      case 'return': {
        // a fall belongs to the step that wounded it
        const s = this.find(x => x.facts.some(f => f.id === e.unit)) ?? this.current();
        this.fact(s, e.unit, e.side, e.card).fate = e.type === 'death' ? 'falls' : 'returns';
        break;
      }
      case 'recall':
        this.current().words.push(`${short(e.card)} went back into ${e.side === YOU ? 'your' : 'their'} deck`);
        break;
      case 'bank':
        this.current().words.push(`${e.side === YOU ? 'You' : 'Opponent'} kept ${e.amount} energy in reserve`);
        break;
      case 'pass':
        this.step('pass', e.side, null, 'passed');
        break;
      case 'arrive':
        this.step('effect', 1, e.card, 'arrived', e.name);
        break;
      case 'phase':
        this.step('effect', 1, null, e.name, e.text);
        break;
      case 'deckout':
        this.current().words.push(`${e.side === YOU ? 'Your' : 'Their'} deck ran out`);
        break;
    }
  }
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sign = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
