/** Runs one duel for the screen: applies actions to the pure engine, plays the resulting events on the stage in order, lets the opponent act from its own view, and keeps what the interface shows in step. Presentation never changes a result: skipping or leaving only skips pictures. */
import { chooseAction } from '../ai/ai';
import { CARD, CONTENT_VERSION } from '../content/cards';
import { TOP } from '../content/champions';
import { DECKS, deckById, deckCards, type Deck } from '../content/decks';
import { legalActions } from '../core/board';
import { applyAction, createMatch, snap as snapshot, type Record1 } from '../core/engine';
import { RULES, type Action, type GameEvent, type HeroId, type Side, type Snap, type State, type View } from '../core/types';
import { eventsFor, viewFor } from '../core/view';
import type { Settings } from '../save/save';

export const YOU: Side = 0, THEM: Side = 1;
export interface Stage { reset(snap: Snap): void; show(e: GameEvent, before: Snap): Promise<void>; sync(snap: Snap): void; skip(): void }
export interface Reveal { card: string; side: Side; key: number; label: string }
const MARKS = { brand: 'Ash Brand', trace: 'Star Trace', oath: 'Oath Mark' } as const;

/** One readable line for an event, from your side of the table. */
export function describe(e: GameEvent, snap: Snap): string {
  const who = (s: Side) => (s === YOU ? 'You' : 'Opponent'), does = (s: Side, verb: string) => `${who(s)} ${verb}${s === YOU ? '' : verb.endsWith('s') ? 'es' : 's'}`;
  const name = (iid: number) => { for (const p of snap.players) for (const u of p.units) if (u?.iid === iid) return `${u.owner === YOU ? 'Your' : 'Enemy'} ${CARD[u.card].name}`; return 'A unit'; };
  switch (e.type) {
    case 'start': return `${e.first === YOU ? 'You hold' : 'The opponent holds'} the first attack`;
    case 'mulligan': return `${does(e.side, 'replace')} ${e.count} card${e.count === 1 ? '' : 's'}`;
    case 'round': return `Round ${e.round}: ${e.token === YOU ? 'your' : 'the opponent’s'} attack`;
    case 'draw': return e.inst ? `You draw ${CARD[e.inst.card].name}` : 'Opponent draws a card';
    case 'burn': return e.inst ? `Hand full: ${CARD[e.inst.card].name} is burned` : 'Opponent’s hand is full: a card is burned';
    case 'deckout': return `${e.side === YOU ? 'Your' : 'The opponent’s'} deck is empty`;
    case 'play': return `${does(e.side, 'play')} ${CARD[e.inst.card].name}`;
    case 'countered': return `${CARD[e.card].name} is countered`;
    case 'fizzle': return `${CARD[e.card].name} ${e.reason === 'ward' ? 'is stopped by Ward' : 'finds no target'}`;
    case 'attack': return `${does(e.side, 'attack')} with ${e.attackers.length} unit${e.attackers.length === 1 ? '' : 's'}`;
    case 'block': return e.blocks.length ? `${e.blocks.length} attacker${e.blocks.length === 1 ? '' : 's'} blocked` : 'No blocks';
    case 'damage': return `${name(e.unit)} takes ${e.amount}`;
    case 'core': return `${e.side === YOU ? 'Your' : 'Enemy'} Core takes ${e.amount}`;
    case 'barrier': return `Barrier saves ${name(e.unit)}`;
    case 'death': return `${e.side === YOU ? 'Your' : 'Enemy'} ${CARD[e.card].name} falls`;
    case 'return': return `${CARD[e.card].name} returns to hand`;
    case 'bank': return `${does(e.side, 'bank')} ${e.amount} reserve energy`;
    case 'pass': return `${does(e.side, 'pass')}`;
    case 'awaken': return `${who(e.side)}: ${CARD[e.card].name} awakens`;
    case 'fuse': return `${CARD[e.beastCard].name} fuses: ${CARD[e.card].name}`;
    case 'revert': return `Overdrive ends: ${CARD[e.card].name}`;
    case 'reform': return `${CARD[e.card].name} re-forms, Exhausted`;
    case 'fusionLost': return `${CARD[e.card].name} is lost with its champion`;
    case 'progress': return `${name(e.unit)}: awakening progress ${e.count}/${e.need}`;
    case 'mark': return `${name(e.unit)}: ${MARKS[e.mark]} ${e.n}`;
    case 'consume': return `${name(e.unit)}: ${MARKS[e.mark]} consumed (${e.n})`;
    case 'prevent': return `${name(e.unit)}: Guard stops ${e.amount}`;
    case 'exhaust': return `${name(e.unit)} is locked down`;
    default: return '';
  }
}

export interface Options { autoplayDelay?: number; onOver?: (state: State) => void; /** the other side's deck; chosen from the seed when left out */ opponent?: string; /** the unlock-all demonstration duel */ showcase?: boolean; /** all cards, no rewards */ practice?: boolean }
export class DuelController {
  state: State; readonly record: Record1; shown: Snap; view: View; version = 0; busy = true; over = false; readonly log: string[] = []; reveal: Reveal | null = null; lastPass: Side | null = null; notice = '';
  private stage: Stage | null = null; private queue: GameEvent[] = []; private listeners = new Set<() => void>(); private timer = 0; private dead = false; private playing = false; private skipping = false; private keys = 0; private reported = false;
  readonly opponent: string; /** identifies this duel so it can only ever be rewarded once */ readonly matchId: string; /** your heroes that reached their highest form */ readonly topped = new Set<HeroId>(); /** what the finished duel paid, for the result panel */ rewards: string[] = [];
  constructor(readonly deck: Deck, readonly seed: number, public settings: Settings, readonly options: Options = {}) {
    const rest = DECKS.filter(d => d.id !== deck.id); this.opponent = options.opponent ?? rest[seed % rest.length].id; // a random opponent is always a starter deck
    this.matchId = `m${Date.now().toString(36)}-${seed.toString(36)}-${Math.floor(Math.random() * 46656).toString(36)}`;
    const decks: [string[], string[]] = [deckCards(deck), deckCards(deckById(this.opponent))], showcase: [boolean, boolean] | undefined = options.showcase ? [true, false] : undefined;
    const m = createMatch({ seed, decks, showcase }); this.state = m.state; this.record = { seed, decks, showcase, rules: RULES.version, content: CONTENT_VERSION, actions: [] };
    this.shown = m.events[m.events.length - 1].snap; this.view = viewFor(m.state, YOU); this.queue.push(...m.events);
  }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  touch() { this.version++; this.listeners.forEach(f => f()); }
  /** The stage is ready: show where things stand and carry on. */
  attach(stage: Stage) { if (this.dead) return; this.stage = stage; stage.reset(this.shown); void this.pump(); }
  detach(stage: Stage) { if (this.stage === stage) this.stage = null; }
  /** Only for tests and the board preview: replaces the position outright. */
  load(state: State) { window.clearTimeout(this.timer); this.state = state; this.queue = []; this.view = viewFor(state, YOU); this.shown = snapshot(state); this.busy = false; this.stage?.reset(this.shown); this.touch(); }
  /** waiting on the opponent's choice, with nothing left to show */
  get thinking() { return this.busy && !this.playing && !this.over && this.state.priority === THEM; }
  get canAct() { return !this.busy && !this.over && (this.state.phase === 'mulligan' ? !this.state.players[YOU].mulliganed : this.state.priority === YOU); }
  act(a: Action): string | null {
    if (!this.canAct && a.type !== 'concede') return 'Wait for the table';
    return this.apply(a);
  }
  private apply(a: Action): string | null {
    const r = applyAction(this.state, a); if (!r.ok) { this.notice = r.error; this.touch(); return r.error; }
    for (const e of r.events) if (e.type === 'awaken' && e.side === YOU) { const c = CARD[e.card]; if (c.stage === TOP[c.hero!]) this.topped.add(c.hero!); }
    window.clearTimeout(this.timer); this.notice = ''; this.state = r.state; this.record.actions.push(a); this.view = viewFor(r.state, YOU); this.busy = true; this.queue.push(...eventsFor(r.events, YOU)); this.touch(); void this.pump(); return null;
  }
  /** Skip the pictures of everything already decided. */
  skip() { if (this.playing) { this.skipping = true; this.stage?.skip(); } }
  private async pump() {
    if (this.playing || this.dead || !this.stage) return;
    this.playing = true; this.busy = true;
    while (this.queue.length && !this.dead) {
      const e = this.queue.shift()!, before = this.shown, line = describe(e, e.type === 'death' || e.type === 'return' ? before : e.snap);
      if (line) { this.log.push(line); if (this.log.length > 60) this.log.shift(); }
      if (e.type === 'pass') this.lastPass = e.side; else if (e.type === 'play' || e.type === 'attack' || e.type === 'round' || e.type === 'awaken' || e.type === 'fuse') this.lastPass = null;
      const live = !this.skipping && this.settings.speed !== 'instant';
      if (e.type === 'play' && live) this.reveal = { card: e.inst.card, side: e.side, key: ++this.keys, label: e.side === THEM ? 'OPPONENT PLAYS' : '' };
      if ((e.type === 'awaken' || e.type === 'fuse') && live) this.reveal = { card: e.card, side: e.side, key: ++this.keys, label: `${e.side === YOU ? 'YOUR' : 'ENEMY'} ${e.type === 'fuse' ? 'OVERDRIVE' : 'AWAKENING'}` };
      if (e.type === 'resolve' || e.type === 'summon' || e.type === 'equip' || e.type === 'field' || e.type === 'round' || e.type === 'pass') this.reveal = null;
      // the new numbers appear once the picture has landed; things that must exist first appear at once
      if (e.type === 'summon' || e.type === 'attack' || e.type === 'block' || e.type === 'cast' || e.type === 'round' || e.type === 'play') this.shown = e.snap;
      this.touch();
      const shownStage = this.stage; if (shownStage && !this.skipping) await shownStage.show(e, before); else shownStage?.sync(e.snap);
      this.shown = e.snap; this.touch();
    }
    this.playing = false; this.skipping = false; this.reveal = null;
    if (this.dead) return;
    this.stage?.sync(this.shown); this.next();
  }
  private next() {
    const s = this.state, wait = this.settings.speed === 'instant' ? 120 : this.settings.speed === 'fast' ? 300 : this.options.autoplayDelay ?? 650;
    const later = (f: () => void) => { window.clearTimeout(this.timer); this.timer = window.setTimeout(() => { if (!this.dead) f(); }, wait); };
    if (s.phase === 'over') { this.busy = false; this.over = true; if (!this.reported) { this.reported = true; this.options.onOver?.(s); } this.touch(); return; }
    const theirs = s.phase === 'mulligan' ? !s.players[THEM].mulliganed : s.priority === THEM;
    if (theirs && (s.phase !== 'mulligan' || s.players[YOU].mulliganed)) { this.busy = true; this.touch(); later(() => this.apply(chooseAction(viewFor(this.state, THEM)))); return; }
    this.busy = false; this.touch();
    // with auto-pass on, a window where passing is the only possible answer passes itself
    if (s.phase === 'window' && s.priority === YOU && this.settings.autoPass && legalActions(this.view, YOU).length === 1) { this.busy = true; this.touch(); later(() => this.apply({ type: 'pass', side: YOU })); }
  }
  dispose() { this.dead = true; window.clearTimeout(this.timer); this.stage = null; this.listeners.clear(); }
}
