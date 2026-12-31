/** Event presentation shared by offline and online sessions: HUD feed, goal banner, sound cues and the goal replay ring buffer. Presentation only; nothing here can change a rules outcome. */
import { GUESTS, GUEST_TEXT } from '../core/guests';
import { FULL_CHAIN, TRICKS, TRICK_TEXT } from '../core/chain';
import { BIG_KINDS, STRIKE_KIND, type Ev, type Team } from '../core/types';
import { onPost } from '../core/geometry';
import type { ArenaAudio } from './audio';
import { blend, goalFirst, inFront, type RView } from './snapshot';

export interface FeedItem {
  id: number;
  text: string;
  kind: 'pass' | 'save' | 'shot' | 'form' | 'info' | 'goal' | 'skill';
  team: Team | -1;
  t: number /** the athletes it is about */;
  who: number[];
  form?: number;
}
export type GoalBanner = { ev: Extract<Ev, { t: 'goal' }>; t: number } | null;
/** a goal and the frames that led to it */
export interface Reel {
  ev: Extract<Ev, { t: 'goal' }>;
  frames: RView[];
}
export interface Combo {
  /** counts every trick, so the picture knows when to play again */ key: number;
  last: number;
  list: number[];
}
export interface Who {
  name: string;
  team: Team;
}

const LOUD: ReadonlySet<string> = new Set(['parry', 'wallpass', 'meteor', 'ground', 'snatch', 'double', 'dribble', 'reset']);

export class Presenter {
  feed: FeedItem[] = [];
  /** the tricks each local athlete has strung together, for the counter on the HUD */ readonly tricks = new Map<number, Combo>();
  goalBanner: GoalBanner = null;
  private feedId = 0;
  readonly reel: Reel[] = [];
  private ring: RView[] = [];
  private replay: { frames: RView[]; at: number; spare: boolean } | null = null;
  constructor(
    private audio: ArenaAudio | null,
    private who: (i: number) => Who | undefined,
    private replaysOn: boolean,
    private practice: boolean,
    private mine: (i: number) => boolean = () => false,
  ) {}
  get replaying() {
    return this.replay !== null;
  }
  /** the goal being replayed (true event data for the replay's caption) and how far through the replay we are, 0..1 */
  lastGoal: Extract<Ev, { t: 'goal' }> | null = null;
  get replayProgress() {
    return this.replay ? Math.min(1, this.replay.at / Math.max(1, this.replay.frames.length - 1)) : 0;
  }
  get replayLeft() {
    return this.replay ? Math.max(0, (this.replay.frames.length - this.replay.at) / 30) : 0;
  }
  timers(dt: number) {
    for (const f of this.feed) f.t -= dt;
    this.feed = this.feed.filter(f => f.t > 0);
    if (this.goalBanner && (this.goalBanner.t -= dt) <= 0) this.goalBanner = null;
  }
  record(rv: RView) {
    if (rv.tick % 2 === 0) {
      this.ring.push(rv);
      if (this.ring.length > 330) this.ring.shift();
    }
  }
  private nm(i: number) {
    return this.who(i)?.name ?? '?';
  }
  private note(text: string, kind: FeedItem['kind'], who: number[], form?: number) {
    this.feed.push({ id: ++this.feedId, text, kind, team: this.who(who[0])?.team ?? -1, t: kind === 'form' ? 3.6 : 2.8, who, form });
    if (this.feed.length > 4) this.feed.shift();
  }
  /** Returns what the session must react to (replay start, match end). */
  events(evs: Ev[]): { replay: boolean; end: boolean } {
    let replay = false,
      end = false;
    for (const e of evs) {
      this.sound(e);
      switch (e.t) {
        case 'goal':
          this.goalBanner = { ev: e, t: 3.2 };
          this.lastGoal = e;
          if (!this.practice) this.reel.push({ ev: e, frames: this.ring.slice(-130) });
          break;
        case 'save':
          this.note(`Save · ${this.nm(e.p)}`, 'save', [e.p]);
          break;
        case 'pass':
          this.note(`Pass · ${this.nm(e.from)} → ${this.nm(e.to)}`, 'pass', [e.from, e.to]);
          break;
        case 'shot':
          if (e.on) this.note(`Shot on target · ${this.nm(e.p)}`, 'shot', [e.p]);
          break;
        case 'over':
          this.note(`Over the top · ${this.nm(e.p)}`, 'shot', [e.p, e.over]);
          break;
        case 'ko':
          this.note(`Knocked out ${this.nm(e.on)}`, 'skill', [e.p, e.on]);
          break;
        case 'trick':
          // the everyday ones would fill the list; the knockout has its own line
          if (this.mine(e.p)) {
            const was = this.tricks.get(e.p);
            this.tricks.set(e.p, {
              key: (was?.key ?? 0) + 1,
              last: e.trick,
              list: e.fresh ? [...(was && e.n > 1 ? was.list : []), e.trick] : (was?.list ?? [e.trick]),
            });
          }
          if (e.fresh && LOUD.has(TRICKS[e.trick])) this.note(TRICK_TEXT[TRICKS[e.trick]].name, 'skill', [e.p]);
          break;
        case 'guest':
          if (e.what === 'fall' && e.p >= 0) this.note(`Sent ${GUEST_TEXT[GUESTS[e.kind]].name} home`, 'skill', [e.p]);
          break;
        case 'finisher':
          this.note('Finisher', 'skill', [e.p]);
          break;
        case 'tackle':
          this.note(`Stolen · ${this.nm(e.p)}`, 'save', [e.p, e.on]);
          break;
        case 'form':
          if (e.on) this.note(`${this.nm(e.p)} awakens`, 'form', [e.p], e.form);
          break;
        case 'phase':
          if (e.phase === 'replay') replay = true;
          break;
        case 'end':
          end = true;
          break;
        case 'countdown':
          this.audio?.sfx(e.n === 0 ? 'go' : 'tick');
          break;
        case 'kickoff':
          this.audio?.sfx('go');
          break;
      }
    }
    return { replay, end };
  }
  intensity(live: boolean, closing: boolean) {
    this.audio?.setIntensity(live ? Math.min(1, 0.3 + (closing ? 0.5 : 0)) : 0.2);
  }
  private guestSound(e: Extract<Ev, { t: 'guest' }>) {
    const a = this.audio!,
      kind = GUESTS[e.kind];
    if (e.what === 'act') a.sfx(`guest_${kind}`);
    else if (e.what === 'fall') {
      a.sfx('guest_fall');
      a.crowdRise(0.8);
    } else if (e.what === 'pop' || e.what === 'hurt' || e.what === 'cub') a.sfx('guest_hit', e.p < 0 || this.mine(e.p) ? 1 : 0.5);
    else if (e.what === 'gift') {
      if (this.mine(e.p)) a.sfx('guest_gift');
    } else if (e.what !== 'go') a.sfx(e.what === 'come' ? 'guest_come' : 'guest_warn');
  }
  private sound(e: Ev) {
    const a = this.audio;
    if (!a) return;
    switch (e.t) {
      case 'strike':
        a.sfx(e.charged || BIG_KINDS.has(e.kind) ? 'charged' : 'strike');
        if (e.kind === STRIKE_KIND.flip) a.sfx('flick', 1.2);
        a.thump(Math.min(1, Math.max(0, e.speed - 450) / 1000));
        break;
      case 'touch':
        if (e.speed > 140) a.sfx('touch', Math.min(1, e.speed / 600));
        break;
      case 'whiff':
        a.sfx('whiff');
        break;
      case 'wall':
        if (onPost(e.x, e.y) && e.speed > 260) {
          a.sfx('post', Math.min(1, 0.5 + e.speed / 1400));
          a.crowdRise(0.7);
        } else a.sfx('wall', Math.min(1, e.speed / 900));
        break;
      case 'pad':
        a.sfx('pad');
        break;
      case 'dash':
        a.sfx('dash');
        break;
      case 'sonic':
        a.sfx('sonic', this.mine(e.p) ? 1 : 0.35);
        break;
      case 'slide':
        a.sfx('slide', this.mine(e.p) ? 1 : 0.4);
        break;
      case 'fly':
        a.sfx(e.fast ? 'flyfast' : 'fly', this.mine(e.p) ? 1 : 0.35);
        break;
      case 'land':
        a.sfx('land', this.mine(e.p) ? 1 : 0.3);
        break;
      case 'dive':
        a.sfx('dive', this.mine(e.p) ? 1 : 0.5);
        break;
      case 'slam':
        a.sfx('slam', e.n > 0 ? 1 : 0.6);
        if (e.n > 0) a.crowdRise(0.6);
        break;
      case 'ko':
        a.sfx('ko');
        a.crowdRise(0.9);
        break;
      case 'crash':
        a.sfx('clash');
        a.crowdRise(0.6);
        break;
      case 'corerise':
        a.sfx('corerise');
        break;
      case 'coreland':
        a.sfx('coreland');
        break;
      case 'launchpad':
        a.sfx('launchpad');
        break;
      case 'trick':
        // each new trick of a chain rings one step higher
        if (this.mine(e.p) && e.fresh) a.trick(e.n, e.n >= FULL_CHAIN);
        if (e.n >= FULL_CHAIN && e.fresh) a.crowdRise(1);
        break;
      case 'guest':
        this.guestSound(e);
        break;
      case 'stagger':
        a.sfx('stagger');
        break;
      case 'flick':
        a.sfx('flick', 1 + 0.12 * Math.min(4, e.n - 1));
        break;
      case 'over':
        a.sfx('over');
        a.crowdRise(0.6);
        break;
      case 'parry':
        a.sfx('parry');
        a.crowdRise(0.8);
        break;
      case 'trap':
      case 'fake':
      case 'bank':
        a.sfx(e.t);
        break;
      case 'wallpass':
        a.sfx('over', 0.8);
        break;
      case 'clash':
        a.sfx('clash');
        a.crowdRise(0.7);
        break;
      case 'finarm':
        a.sfx('arm');
        break;
      case 'finisher':
        a.sfx('signature');
        a.crowdRise(0.9);
        break;
      case 'tackle':
        a.sfx('tackle');
        a.crowdRise(0.4);
        break;
      case 'shot':
        if (e.on) a.crowdRise(0.5);
        break;
      case 'save':
        a.sfx('save');
        a.crowdRise(0.8);
        break;
      case 'pass':
        a.sfx('pass');
        break;
      case 'ability':
        a.sfx(e.slot === 2 && !e.kind.endsWith('_hit') ? 'signature' : e.kind.endsWith('_hit') ? 'strike' : 'ability');
        break;
      case 'form':
        if (e.on) a.sfx('form');
        break;
      case 'goal':
        a.sfx(e.own ? 'ownGoal' : 'goal');
        if (e.points > 1 && !e.own) a.sfx('skygoal');
        a.crowdRise(1.4);
        break;
      case 'end':
        a.sfx('whistle');
        break;
      case 'ping':
        a.sfx('ping');
        break;
      default:
        break;
    }
  }
  startReplay(): boolean {
    if (!this.replaysOn || this.practice) return false;
    const frames = this.ring.slice(Math.max(0, this.ring.length - 1 - Math.round(3.2 * 30)));
    if (frames.length < 20) return false;
    this.replay = {
      frames: frames.concat(frames.slice(-1).flatMap(f => [f, f, f, f, f, f])),
      at: 0,
      spare: !!goalFirst(frames[frames.length - 1]).other,
    };
    return true;
  }
  /** Advances the replay; `done` means it finished (or was skipped) and the live feed resumes. */
  replayFrame(dt: number, skip: boolean): { rv: RView; done: boolean } | null {
    const r = this.replay;
    if (!r) return null;
    r.at += dt * 30;
    const i = Math.min(r.frames.length - 1, Math.floor(r.at)),
      rv = inFront(blend(r.frames[i], r.frames[Math.min(r.frames.length - 1, i + 1)], r.at - i), r.spare),
      done = r.at >= r.frames.length - 1 || skip;
    if (done) this.replay = null;
    return { rv, done };
  }
  endReplay() {
    this.replay = null;
  }
}
