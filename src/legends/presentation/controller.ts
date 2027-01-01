/** Runs one duel for the screen: applies actions to the pure engine, plays the resulting events on the stage in order, lets the opponent act from its own view, and keeps what the interface shows in step. Presentation never changes a result: skipping or leaving only skips pictures. */
import { think, type Tier } from '../ai/brain';
import { CARD, CONTENT_VERSION } from '../content/cards';
import { TOP } from '../content/champions';
import { DECKS, deckById, deckCards, type Deck } from '../content/decks';
import { comesAs, legalActions, problem } from '../core/board';
import { applyAction, createMatch, type Record1 } from '../core/engine';
import { snap as snapshot } from '../core/context';
import { Deeds } from '../core/deeds';
import { RULES, type Action, type GameEvent, type HeroId, type PveSetup, type Side, type Snap, type State, type View } from '../core/types';
import { eventsFor, viewFor } from '../core/view';
import type { ClockInfo, EndInfo } from '../net/protocol';
import type { Settings } from '../save/save';
import type { Fixture } from '../tutorial/fixtures';
import type { Puzzle } from '../tutorial/puzzles';
import { LessonRun, type Lesson } from '../tutorial/runner';
import { Solver } from '../tutorial/solver';
import { TableTalk } from './table-talk';
import { Tale } from './tale';

export const YOU: Side = 0,
  THEM: Side = 1;
/** how many moves of a duel against the computer may be taken back */
export const BACKS = 3;
export interface Stage {
  reset(snap: Snap): void;
  show(e: GameEvent, before: Snap): Promise<void>;
  sync(snap: Snap): void;
  skip(): void;
}
export interface Reveal {
  card: string;
  side: Side;
  key: number;
  label: string;
}
/** A card on its way from a deck to a hand. Theirs shows only its back. */
export interface Drawn {
  key: number;
  side: Side;
  card: string | null;
  iid: number | null;
  burned: boolean;
  /** what made it happen, outside the draw every round gives */ cause: string | null;
  /** how long its flight takes on screen */ ms: number;
}
/** A scripted moment of an adventure encounter: the boss arriving, a new phase, or the finisher. */
export interface Cue {
  key: number;
  kind: 'arrive' | 'phase' | 'finish';
  title: string;
  text: string;
  boss: string;
}
/** An adventure encounter: its engine setup, the encounter's deck and the label for the screen. */
export interface Adventure {
  pve: PveSetup;
  foe: string[];
  id: string;
  name: string;
}
/** One step of the duel for the history strip: who did it, the card it was about, and everything that followed from it. */
export interface Feed {
  key: number;
  kind: 'play' | 'attack' | 'pass' | 'grow' | 'round' | 'arrive';
  side: Side;
  card: string | null;
  text: string;
  more: string[];
}
const STEP: Partial<Record<GameEvent['type'], Feed['kind']>> = {
  play: 'play',
  attack: 'attack',
  pass: 'pass',
  awaken: 'grow',
  fuse: 'grow',
  round: 'round',
  arrive: 'arrive',
  phase: 'arrive',
};
const MARKS = { brand: 'Ash Brand', trace: 'Star Trace', oath: 'Oath Mark', weight: 'Gravity Weight' } as const;

/** One readable line for an event, from your side of the table. */
export function describe(e: GameEvent, snap: Snap, foe = 'Opponent'): string {
  const who = (s: Side) => (s === YOU ? 'You' : foe),
    does = (s: Side, verb: string) => `${who(s)} ${verb}${s === YOU ? '' : verb.endsWith('s') ? 'es' : 's'}`;
  const name = (iid: number) => {
    for (const p of snap.players)
      for (const u of p.units) if (u?.iid === iid) return `${u.owner === YOU ? 'Your' : 'Enemy'} ${CARD[u.card].name}`;
    return 'A unit';
  };
  const at = (targets: string[]) => {
    const names = targets.map(t => {
      const id = Number(t.slice(2)),
        waiting = snap.stack.find(i => i.id === id);
      return t.startsWith('s:')
        ? waiting
          ? CARD[waiting.inst.card].name
          : 'a Technique'
        : name(id).replace(/^[YEA]/, c => c.toLowerCase());
    });
    return names.length ? ` on ${names.join(' and ')}` : '';
  };
  switch (e.type) {
    case 'start':
      return `${e.first === YOU ? 'You hold' : 'The opponent holds'} the first attack`;
    case 'mulligan':
      return `${does(e.side, 'replace')} ${e.count} card${e.count === 1 ? '' : 's'}`;
    case 'round':
      return `Round ${e.round}: ${e.token === YOU ? 'your' : 'the opponent’s'} attack`;
    case 'draw':
      return e.inst ? `You draw ${CARD[e.inst.card].name}` : `${foe} draws a card`;
    case 'burn':
      return e.inst ? `Hand full: ${CARD[e.inst.card].name} is burned` : `${foe}’s hand is full: a card is burned`;
    case 'deckout':
      return `${e.side === YOU ? 'Your' : 'The opponent’s'} deck is empty`;
    case 'play':
      return `${does(e.side, 'play')} ${CARD[e.inst.card].name}${at(e.targets)}`;
    case 'recall':
      return `${CARD[e.card].name} returns to ${e.side === YOU ? 'your' : 'the opponent’s'} deck`;
    case 'countered':
      return `${CARD[e.card].name} is countered`;
    case 'fizzle':
      return `${CARD[e.card].name} ${e.reason === 'ward' ? 'is stopped by Ward' : 'finds no target'}`;
    case 'attack':
      return `${does(e.side, 'attack')} with ${e.attackers.length} unit${e.attackers.length === 1 ? '' : 's'}`;
    case 'block':
      return e.blocks.length ? `${e.blocks.length} attacker${e.blocks.length === 1 ? '' : 's'} blocked` : 'No blocks';
    case 'damage':
      return `${name(e.unit)} takes ${e.amount}`;
    case 'core':
      return `${e.side === YOU ? 'Your' : 'Enemy'} Core takes ${e.amount}`;
    case 'barrier':
      return `Barrier saves ${name(e.unit)}`;
    case 'death':
      return `${e.side === YOU ? 'Your' : 'Enemy'} ${CARD[e.card].name} falls`;
    case 'return':
      return `${CARD[e.card].name} returns to hand`;
    case 'bank':
      return `${does(e.side, 'bank')} ${e.amount} reserve energy`;
    case 'pass':
      return `${does(e.side, 'pass')}`;
    case 'awaken':
      return `${who(e.side)}: ${CARD[e.card].name} awakens`;
    case 'fuse':
      return `${CARD[e.beastCard].name} fuses: ${CARD[e.card].name}`;
    case 'revert':
      return `Overdrive ends: ${CARD[e.card].name}`;
    case 'reform':
      return `${CARD[e.card].name} re-forms, Exhausted`;
    case 'fusionLost':
      return `${CARD[e.card].name} is lost with its champion`;
    case 'progress':
      return `${name(e.unit)}: awakening progress ${e.count}/${e.need}`;
    case 'mark':
      return `${name(e.unit)}: ${MARKS[e.mark]} ${e.n}`;
    case 'consume':
      return `${name(e.unit)}: ${MARKS[e.mark]} consumed (${e.n})`;
    case 'prevent':
      return `${name(e.unit)}: Guard stops ${e.amount}`;
    case 'exhaust':
      return `${name(e.unit)} is locked down`;
    case 'steady':
      return `${name(e.unit)} is Unshaken and cannot be locked down`;
    case 'arrive':
      return `${e.name} arrives: ${CARD[e.card].name}`;
    case 'phase':
      return `${e.name}: ${e.text}`;
    default:
      return '';
  }
}

/** An online friend duel. The view and events are already seen from seat 0; `submit` sends a typed intent and returns an error text if it cannot be sent. */
export interface Remote {
  start: { view: View; events: GameEvent[] };
  submit(a: Action): string | null;
  /** carries one of the fixed lines to the other seat */ say?(k: number): void;
  foe: string;
}
export interface Options {
  /** how hard the opponent thinks */ tier?: Tier;
  /** an authored lesson: its position, its opponent and its steps */ lesson?: Lesson;
  /** a practice scenario's starting position */ setup?: () => Fixture;
  autoplayDelay?: number;
  onOver?: (state: State) => void;
  /** after every accepted action of a local duel */ onMove?: () => void;
  /** a duel left half way: its actions are replayed before it is shown */ resume?: { record: Record1; matchId: string };
  /** the other side's deck; chosen from the seed when left out */ opponent?: string;
  /** the unlock-all demonstration duel */ showcase?: boolean;
  /** the name over the other side of an authored position */ rival?: string;
  /** all cards, no rewards */ practice?: boolean;
  /** the unassisted graduation duel: hints stay off */ graduation?: boolean;
  /** a practice-lab duel: it keeps its own speed */ lab?: boolean;
  /** one fixed table that has to be won this round */ puzzle?: Puzzle;
  /** a Fractured Paths encounter (B50) */ adventure?: Adventure;
  /** an online friend duel (B51): the server is the table, this controller only shows it and sends intents */ remote?: Remote;
}
export class DuelController {
  state: State;
  readonly record: Record1;
  shown: Snap;
  view: View;
  version = 0;
  busy = true;
  over = false;
  readonly log: string[] = [];
  readonly feed: Feed[] = [];
  reveal: Reveal | null = null;
  lastPass: Side | null = null;
  notice = '';
  cue: Cue | null = null;
  drawn: Drawn | null = null;
  /** cards the rules have already put in your hand, whose draw has not been shown yet */ readonly coming = new Set<number>();
  /** cards that flew into the hand, so the hand does not deal them a second time */ readonly flown = new Set<number>();
  private stage: Stage | null = null;
  private queue: GameEvent[] = [];
  private listeners = new Set<() => void>();
  private timer = 0;
  private dead = false;
  private playing = false;
  private skipping = false;
  private keys = 0;
  private reported = false;
  readonly opponent: string;
  readonly tier: Tier;
  /** the lesson being taught, if any */ readonly run: LessonRun | null;
  /** what the opponent is doing, for the thinking status */ thought = '';
  /** identifies this duel so it can only ever be rewarded once */ readonly matchId: string;
  /** your heroes that reached their highest form */ readonly topped = new Set<HeroId>();
  /** what the finished duel paid, for the result panel */ rewards: string[] = [];
  /** online only: how the server ended the duel, the last clock it published, and whether the link to the server is up */ endInfo: EndInfo | null =
    null;
  clock: ClockInfo | null = null;
  clockAt = 0;
  link: 'ok' | 'reconnecting' | 'lost' = 'ok';
  foeLink = true;
  streak = 0;
  /** a puzzle's round went by without the win */ missed = false;
  private readonly solver: Solver | null = null;
  readonly talk: TableTalk;
  deeds = new Deeds();
  readonly tale = new Tale();
  /** the duel is decided and its last blow has landed: the word over the table */ finale = false;
  private readonly marks: ReturnType<DuelController['mark']>[] = [];
  constructor(
    readonly deck: Deck,
    readonly seed: number,
    public settings: Settings,
    readonly options: Options = {},
  ) {
    const rest = DECKS.filter(d => d.id !== deck.id);
    this.opponent = options.adventure?.id ?? options.opponent ?? rest[seed % rest.length].id; // a random opponent is always a starter deck
    this.matchId =
      options.resume?.matchId ?? `m${Date.now().toString(36)}-${seed.toString(36)}-${Math.floor(Math.random() * 46656).toString(36)}`;
    this.tier = options.tier ?? settings.tier ?? 'adept';
    this.talk = new TableTalk(
      () => this.touch(),
      options.remote?.say ? k => options.remote!.say!(k) : null,
      !options.remote && !options.lesson && !options.adventure && !options.puzzle,
    );
    this.run = options.lesson ? new LessonRun(options.lesson) : null;
    const fixed = options.lesson?.stage() ?? options.puzzle?.build() ?? options.setup?.();
    if (options.remote) {
      const st = options.remote.start;
      this.state = null as unknown as State;
      this.record = { seed: 0, decks: [[], []], rules: RULES.version, content: CONTENT_VERSION, actions: [] };
      this.view = st.view;
      this.shown = st.events[st.events.length - 1].snap;
      this.queue.push(...st.events);
      this.deeds.feed(st.events);
    } else if (fixed) {
      // an authored position: shown as it stands, with no opening to play out
      this.state = fixed.state;
      this.record = { seed, decks: fixed.decks, rules: RULES.version, content: CONTENT_VERSION, actions: [] };
      this.shown = snapshot(fixed.state);
      this.view = viewFor(fixed.state, YOU);
      this.busy = false;
      if (options.puzzle) this.solver = new Solver(fixed.state);
    } else if (options.resume) {
      const kept = options.resume.record,
        m = createMatch(kept);
      this.record = { ...kept, actions: [] };
      this.state = m.state;
      this.recall(m.events);
      for (const a of kept.actions) {
        const r = applyAction(this.state, a);
        if (!r.ok) break;
        this.state = r.state;
        this.record.actions.push(a);
        this.noteForms(r.events);
        this.recall(eventsFor(r.events, YOU));
      }
      this.shown = snapshot(this.state);
      this.view = viewFor(this.state, YOU);
    } else {
      const adv = options.adventure,
        decks: [string[], string[]] = [deckCards(deck), adv ? adv.foe : deckCards(deckById(this.opponent))],
        showcase: [boolean, boolean] | undefined = options.showcase ? [true, false] : undefined;
      const m = createMatch({ seed, decks, showcase, pve: adv?.pve });
      this.state = m.state;
      this.record = {
        seed,
        decks,
        showcase,
        ...(adv ? { pve: adv.pve } : {}),
        rules: RULES.version,
        content: CONTENT_VERSION,
        actions: [],
      };
      this.shown = m.events[m.events.length - 1].snap;
      this.view = viewFor(m.state, YOU);
      this.queue.push(...m.events);
      this.deeds.feed(m.events);
    }
    this.run?.settle(this.view);
  }
  /** who sits across the table, by name */
  get foeName(): string {
    const o = this.options;
    if (o.remote) return o.remote.foe;
    if (o.adventure) return o.adventure.name;
    if (o.lesson || o.rival) return o.rival ?? 'Opponent';
    const name = CARD[deckById(this.opponent).champion].name.split(',')[0];
    return this.deck.heroes[0] === deckById(this.opponent).heroes[0] ? `Rival ${name}` : name;
  }
  /** what already happened, without its pictures: the log, the history strip and the tally */
  private recall(events: GameEvent[]) {
    this.deeds.feed(events);
    for (const e of events) {
      this.note(e, describe(e, e.snap, this.foeName));
      if (e.type === 'pass') this.lastPass = e.side;
      else if (e.type === 'play' || e.type === 'attack' || e.type === 'round') this.lastPass = null;
    }
  }
  private note(e: GameEvent, line: string) {
    this.tale.tell(e);
    if (!line) return;
    this.log.push(line);
    if (this.log.length > 60) this.log.shift();
    this.step(e, line);
  }
  private noteForms(events: GameEvent[]) {
    for (const e of events)
      if (e.type === 'awaken' && e.side === YOU) {
        const c = CARD[e.card];
        if (c.stage === TOP[c.hero!]) this.topped.add(c.hero!);
      }
  }
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  };
  touch() {
    this.version++;
    this.listeners.forEach(f => f());
  }
  /** The stage is ready: show where things stand and carry on. */
  attach(stage: Stage) {
    if (this.dead) return;
    this.stage = stage;
    stage.reset(this.shown);
    void this.pump();
  }
  detach(stage: Stage) {
    if (this.stage === stage) this.stage = null;
  }
  /** Only for tests and the board preview: replaces the position outright. */
  load(state: State) {
    window.clearTimeout(this.timer);
    this.state = state;
    this.queue = [];
    this.landed();
    this.marks.length = 0;
    this.view = viewFor(state, YOU);
    this.shown = snapshot(state);
    this.busy = false;
    this.playing = false;
    this.skipping = false;
    this.stage?.reset(this.shown);
    this.touch();
    void this.pump();
  }
  /** waiting on the opponent's choice, with nothing left to show */
  get thinking() {
    return !this.options.remote && this.busy && !this.playing && !this.over && this.state.priority === THEM;
  }
  /** Online, control never waits for pictures: you may act the moment the server says it is your decision. */
  get canAct() {
    if (this.options.remote)
      return (
        !this.over &&
        !this.endInfo &&
        this.view.phase !== 'over' &&
        (this.view.phase === 'mulligan' ? !this.view.players[YOU].mulliganed : this.view.priority === YOU)
      );
    return (
      !this.busy && !this.over && (this.state.phase === 'mulligan' ? !this.state.players[YOU].mulliganed : this.state.priority === YOU)
    );
  }
  act(a: Action): string | null {
    const remote = this.options.remote;
    if (remote) {
      if (!this.canAct && a.type !== 'concede') return 'Wait for your turn';
      const why = a.type === 'concede' ? null : problem(this.view, a);
      if (why) {
        this.notice = why;
        this.touch();
        return why;
      }
      this.skip();
      this.notice = '';
      const err = remote.submit(a);
      if (err) {
        this.notice = err;
        this.touch();
      }
      return err;
    }
    if (!this.canAct && a.type !== 'concede') return 'Wait for the table';
    if (this.run && !this.run.finished) {
      const why = problem(this.view, a) ?? this.run.check(a, this.view);
      if (why) {
        if (problem(this.view, a)) this.run.tried(why);
        this.notice = why;
        this.touch();
        return why;
      }
    }
    // the last pass gives the round away, and a puzzle has only this one
    if (this.solver && a.type === 'pass' && this.state.phase === 'main') {
      this.miss();
      return null;
    }
    const mark = this.takesBack && a.type !== 'mulligan' && a.type !== 'concede' ? this.mark() : null,
      err = this.apply(a);
    if (!err && mark) {
      this.marks.push(mark);
      if (this.marks.length > BACKS) this.marks.shift();
    }
    return err;
  }
  private miss() {
    window.clearTimeout(this.timer);
    this.missed = true;
    this.busy = false;
    this.over = true;
    this.touch();
  }
  /** Taking a move back is for duels against the computer: not online, not in a lesson, not in the graduation. */
  get takesBack() {
    return !this.options.remote && !this.run && !this.options.graduation;
  }
  get backsLeft() {
    return this.takesBack ? BACKS - (this.record.backs ?? 0) : 0;
  }
  get canTakeBack() {
    return this.backsLeft > 0 && this.marks.length > 0 && !this.playing && !this.queue.length && !this.over && this.state.phase !== 'over';
  }
  private mark() {
    return {
      state: this.state,
      shown: this.shown,
      actions: this.record.actions.length,
      log: [...this.log],
      feed: structuredClone(this.feed),
      tale: this.tale.save(),
      deeds: this.deeds.copy(),
      topped: [...this.topped],
      lastPass: this.lastPass,
    };
  }
  /** Back to your last decision, with everything that followed undone. */
  takeBack() {
    if (!this.canTakeBack) return;
    const m = this.marks.pop()!;
    window.clearTimeout(this.timer);
    this.state = m.state;
    this.view = viewFor(m.state, YOU);
    this.shown = m.shown;
    this.record.actions.length = m.actions;
    this.record.backs = (this.record.backs ?? 0) + 1;
    this.log.splice(0, this.log.length, ...m.log);
    this.feed.splice(0, this.feed.length, ...m.feed);
    this.tale.load(m.tale);
    this.deeds = m.deeds;
    this.topped.clear();
    for (const h of m.topped) this.topped.add(h);
    this.lastPass = m.lastPass;
    this.reveal = null;
    this.cue = null;
    this.notice = '';
    this.thought = '';
    this.busy = false;
    this.stage?.reset(this.shown);
    this.options.onMove?.();
    this.touch();
  }
  /** The rules refused a hand card the player tried to play: a lesson may be waiting for exactly that. */
  refuse(reason: string, card?: string) {
    this.notice = reason;
    if (this.run && !this.run.finished) {
      this.run.tried(reason, card);
      this.run.settle(this.view);
    }
    this.touch();
  }
  /** "Show me": play the current lesson step for the player. */
  demo(): string | null {
    const run = this.run;
    if (!run || run.finished || this.busy || this.over) return 'Wait for the table';
    const s = run.step;
    run.assisted++;
    if (s.kind === 'try') {
      this.refuse('That card costs more energy than you have.', s.card);
      return null;
    }
    if (s.kind === 'read') {
      run.next();
      run.settle(this.view);
      this.touch();
      return null;
    }
    if (s.kind === 'ask') {
      const q = s.quiz!(this.view);
      run.choose(q.correct, this.view);
      this.touch();
      return null;
    }
    if (s.kind === 'do' && s.demo) return this.apply(s.demo(this.view));
    return null;
  }
  /** lesson controls */
  choose(i: number) {
    this.run?.choose(i, this.view);
    this.touch();
  }
  proceed() {
    const r = this.run;
    if (!r) return;
    if (r.step.kind === 'read') r.next();
    else r.continueAsked();
    r.settle(this.view);
    this.touch();
  }
  /** Online: the server accepted something. The view is true at once; the events are shown in order, and a backlog is skipped rather than made to wait. */
  receive(view: View, events: GameEvent[], clock?: ClockInfo) {
    if (this.dead) return;
    this.view = view;
    this.notice = '';
    if (clock) this.setClock(clock);
    this.enqueue(events);
    this.deeds.feed(events);
    this.busy = true;
    this.touch();
    if (this.playing && this.queue.length > 14) this.skip();
    void this.pump();
  }
  /** Online: the server restated the table (reconnect or a clock change). A different revision means pictures can no longer be trusted, so the stage is reset to the truth. */
  resync(view: View, snap: Snap, clock?: ClockInfo) {
    if (this.dead) return;
    if (clock) this.setClock(clock);
    if (/^Reconnecting/.test(this.notice)) this.notice = '';
    if (view.revision !== this.view.revision || view.phase !== this.view.phase) {
      window.clearTimeout(this.timer);
      this.queue = [];
      this.landed();
      this.view = view;
      this.shown = snap;
      this.reveal = null;
      this.stage?.reset(snap);
      this.busy = false;
      this.playing = false;
    }
    this.touch();
    void this.pump();
  }
  setClock(c: ClockInfo) {
    this.clock = c;
    this.clockAt = Date.now();
    this.touch();
  }
  /** Online: the server has ended the duel (including endings the rules alone never produce). */
  finish(view: View, end: EndInfo) {
    if (this.dead) return;
    this.view = view;
    this.endInfo = end;
    this.touch();
    void this.pump();
    this.next();
  }
  private apply(a: Action): string | null {
    const r = applyAction(this.state, a);
    if (!r.ok) {
      this.notice = r.error;
      this.touch();
      return r.error;
    }
    this.noteForms(r.events);
    this.deeds.feed(r.events);
    this.run?.record(a, r.events, a.side === YOU);
    window.clearTimeout(this.timer);
    this.notice = '';
    this.state = r.state;
    this.record.actions.push(a);
    this.view = viewFor(r.state, YOU);
    this.busy = true;
    this.enqueue(eventsFor(r.events, YOU));
    this.options.onMove?.();
    this.touch();
    void this.pump();
    return null;
  }
  private enqueue(events: GameEvent[]) {
    this.queue.push(...events);
    if (this.settings.speed !== 'instant' && !this.skipping)
      for (const e of events) if (e.type === 'draw' && e.side === YOU && e.inst) this.coming.add(e.inst.iid);
  }
  /** a card leaves a deck: the page shows it large on its way to the hand */
  fly(d: Omit<Drawn, 'key'>) {
    this.drawn = { ...d, key: ++this.keys };
    if (d.iid !== null) this.flown.add(d.iid);
    this.touch();
  }
  private landed() {
    this.coming.clear();
    this.drawn = null;
  }
  /** a blow has landed on screen: the unit's numbers fall with it instead of after the whole fight */
  wound(iid: number, hurt: number, guard = 0, barrier = false) {
    this.strikeShown(p => ({
      ...p,
      units: p.units.map(u => {
        if (u?.iid !== iid) return u;
        const { barrier: held, ...rest } = u.keywords;
        return {
          ...u,
          health: Math.max(0, u.health - hurt),
          guard: Math.max(0, u.guard - guard),
          keywords: barrier || !held ? rest : u.keywords,
        };
      }) as typeof p.units,
    }));
  }
  woundCore(side: Side, hurt: number) {
    this.strikeShown((p, i) => (i === side ? { ...p, core: Math.max(0, p.core - hurt) } : p));
  }
  private strikeShown(change: (p: Snap['players'][number], side: number) => Snap['players'][number]) {
    if (this.skipping || !this.playing) return;
    this.shown = { ...this.shown, players: this.shown.players.map(change) as unknown as Snap['players'] };
    this.touch();
  }
  skip() {
    if (this.playing) {
      this.skipping = true;
      this.landed();
      this.stage?.skip();
      this.touch();
    }
  }
  private step(e: GameEvent, line: string) {
    const kind = STEP[e.type],
      last = this.feed[this.feed.length - 1];
    if (!kind) {
      if (last && last.more.length < 6) last.more.push(line);
      return;
    }
    const card =
      e.type === 'play'
        ? e.inst.card
        : e.type === 'awaken' || e.type === 'fuse' || e.type === 'arrive'
          ? e.card
          : e.type === 'attack'
            ? (e.snap.players[e.side].units.find(x => x?.iid === e.attackers[0])?.def ?? null)
            : null;
    this.feed.push({
      key: ++this.keys,
      kind,
      side: e.type === 'round' ? e.token : 'side' in e ? (e.side as Side) : THEM,
      card,
      text: line,
      more: [],
    });
    if (this.feed.length > 24) this.feed.shift();
  }
  private async pump() {
    if (this.playing || this.dead || !this.stage) return;
    this.playing = true;
    this.busy = true;
    let latest = this.shown,
      fought = false;
    while (this.queue.length && !this.dead) {
      const e = this.queue.shift()!,
        before = this.shown,
        line = describe(e, e.type === 'death' || e.type === 'return' ? before : e.snap, this.foeName);
      // once the blows fall the attack is over on screen, though the rules keep it until every blow is counted
      if (e.type === 'clash') fought = true;
      else if (e.type === 'attack') fought = false;
      const snap = fought && e.snap.attack ? { ...e.snap, attack: null } : e.snap;
      if (e.type === 'clash') this.shown = { ...this.shown, attack: null };
      this.note(e, line);
      if (e.type === 'pass') this.lastPass = e.side;
      else if (e.type === 'play' || e.type === 'attack' || e.type === 'round' || e.type === 'awaken' || e.type === 'fuse')
        this.lastPass = null;
      const live = !this.skipping && this.settings.speed !== 'instant';
      if (live) this.talk.react(e, before);
      if (e.type === 'play' && live)
        this.reveal = {
          card: comesAs(this.view, e.side, e.inst.card),
          side: e.side,
          key: ++this.keys,
          label: e.side === THEM ? 'OPPONENT PLAYS' : '',
        };
      if ((e.type === 'awaken' || e.type === 'fuse') && live)
        this.reveal = {
          card: e.card,
          side: e.side,
          key: ++this.keys,
          label: `${e.side === YOU ? 'YOUR' : 'ENEMY'} ${e.type === 'fuse' ? 'OVERDRIVE' : 'AWAKENING'}`,
        };
      if (live && this.options.adventure) {
        if (e.type === 'arrive')
          this.cue = {
            key: ++this.keys,
            kind: 'arrive',
            title: e.name.toUpperCase(),
            text: `${CARD[e.card].name} enters`,
            boss: this.options.adventure.pve.boss,
          };
        else if (e.type === 'phase')
          this.cue = { key: ++this.keys, kind: 'phase', title: e.name, text: e.text, boss: this.options.adventure.pve.boss };
        else if (e.type === 'outcome' && e.outcome.winner === YOU)
          this.cue = {
            key: ++this.keys,
            kind: 'finish',
            title: this.options.adventure.name,
            text: '',
            boss: this.options.adventure.pve.boss,
          };
      }
      if (
        e.type === 'resolve' ||
        e.type === 'summon' ||
        e.type === 'equip' ||
        e.type === 'field' ||
        e.type === 'round' ||
        e.type === 'pass'
      )
        this.reveal = null;
      // the new numbers appear once the picture has landed; things that must exist first appear at once
      if (e.type === 'summon' || e.type === 'attack' || e.type === 'block' || e.type === 'cast' || e.type === 'round' || e.type === 'play')
        this.shown = e.snap;
      this.touch();
      const shownStage = this.stage;
      if (shownStage && !this.skipping) await shownStage.show(e, before);
      else shownStage?.sync(snap);
      latest = snap;
      if (e.type === 'draw' || e.type === 'burn') {
        if (e.inst) this.coming.delete(e.inst.iid);
        this.drawn = null;
      }
      // the blows already moved the numbers; the damage events that follow a clash only confirm them one by one
      if (e.type === 'clash' || ('combat' in e && e.combat)) continue;
      this.shown = snap;
      this.touch();
    }
    this.shown = latest;
    this.landed();
    this.touch();
    this.playing = false;
    this.skipping = false;
    this.reveal = null;
    if (this.dead) return;
    this.stage?.sync(this.shown);
    this.run?.settle(this.view);
    this.next();
  }
  /** The opponent's choice, made from its own view alone (or by the lesson's script). */
  private foeChoice(): { action: Action; note: string; nodes: number } {
    if (this.solver) return { action: this.solver.defend(this.state), note: '', nodes: 0 };
    const v = viewFor(this.state, THEM),
      lesson = this.options.lesson;
    if (lesson) {
      const scripted = lesson.foe?.(v);
      if (scripted) return { action: scripted, note: '', nodes: 0 };
      const action: Action =
        v.phase === 'mulligan'
          ? { type: 'mulligan', side: THEM, cards: [] }
          : v.phase === 'block'
            ? { type: 'block', side: THEM, blocks: [] }
            : { type: 'pass', side: THEM };
      return { action, note: '', nodes: 0 };
    }
    return think(v, { tier: this.tier, seed: this.seed * 7 + 1, deck: this.options.adventure?.foe ?? deckCards(deckById(this.opponent)) });
  }
  private next() {
    if (this.options.remote) {
      if (this.queue.length || this.playing) return;
      if (this.endInfo || this.view.phase === 'over') {
        this.busy = false;
        this.over = true;
        this.touch();
        return;
      }
      this.busy = false;
      this.touch();
      const v = this.view,
        wait = this.settings.speed === 'instant' ? 120 : 350;
      if ((v.phase === 'window' || v.phase === 'block') && v.priority === YOU && this.settings.autoPass) {
        const only = legalActions(v, YOU);
        if (only.length === 1) {
          window.clearTimeout(this.timer);
          const at = v.revision;
          this.timer = window.setTimeout(() => {
            if (!this.dead && this.view.revision === at) this.act(only[0]);
          }, wait);
        }
      }
      return;
    }
    const s = this.state,
      wait = this.settings.speed === 'instant' ? 120 : this.settings.speed === 'fast' ? 300 : (this.options.autoplayDelay ?? 650);
    const later = (f: () => void, extra = 0) => {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        if (!this.dead) f();
      }, wait + extra);
    };
    if (s.phase === 'over') {
      this.busy = false;
      this.over = true;
      if (!this.reported) {
        this.reported = true;
        this.options.onOver?.(s);
      }
      this.touch();
      return;
    }
    if (this.run?.finished) {
      this.busy = false;
      this.touch();
      return;
    }
    if (this.solver && s.phase === 'main' && s.tokenUsed && s.priority === YOU && !this.solver.wins(s)) {
      later(() => this.miss(), 500);
      return;
    }
    const theirs = s.phase === 'mulligan' ? !s.players[THEM].mulliganed : s.priority === THEM;
    if (theirs && (s.phase !== 'mulligan' || s.players[YOU].mulliganed)) {
      const choice = this.foeChoice();
      this.thought = choice.note;
      this.busy = true;
      this.touch();
      later(() => this.apply(choice.action), this.settings.speed === 'normal' ? Math.min(450, choice.nodes * 0.12) : 0);
      return;
    }
    this.busy = false;
    this.touch();
    // with auto-pass on, a window or block where one answer is the only possible one answers itself
    if ((s.phase === 'window' || s.phase === 'block') && s.priority === YOU && this.settings.autoPass && !this.run) {
      const only = legalActions(this.view, YOU);
      if (only.length === 1) {
        this.busy = true;
        this.touch();
        later(() => this.apply(only[0]));
      }
    }
  }
  dispose() {
    this.dead = true;
    this.talk.dispose();
    window.clearTimeout(this.timer);
    this.stage = null;
    this.listeners.clear();
  }
}
