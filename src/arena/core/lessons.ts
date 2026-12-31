/** The drills for the newer moves. Each one sets a situation up, waits for the move itself (never for a timer) and sets it up again. */
import { FULL_CHAIN, TRICKS, type TrickId } from './chain';
import type { Drill, DrillDef } from './drills';
import { isUp } from './levels';
import type { Match } from './sim';
import { FIELD, HELD, NO_INPUT, PRESS, type Ev, type Input, type PlayerS } from './types';
import { T, hyp, unit } from './units';

const base = { mode: '1v1', opponents: 'none' } as const,
  rival = { mode: '1v1', opponents: 'idle' } as const;
export const LESSON_DEFS: DrillDef[] = [
  {
    ...rival,
    id: 'supersonic',
    group: 'ground',
    name: 'Supersonic',
    blurb: 'Break the barrier and run a rival over.',
    steps: 'Boost without a break for a second until you turn supersonic, then run straight into the rival.',
    unit: 'knockouts',
    target: 3,
    limit: 80,
    gold: 24,
    silver: 42,
  },
  {
    ...rival,
    id: 'slide',
    group: 'ground',
    name: 'Slide Tackle',
    blurb: 'Take the core off their feet.',
    steps: 'Slide (right click) through the rival who has the core.',
    unit: 'steals',
    target: 4,
    limit: 70,
    gold: 20,
    silver: 36,
  },
  {
    ...base,
    id: 'perfect',
    group: 'ground',
    name: 'Perfect Release',
    blurb: 'Let the strike go on its bright mark.',
    steps: 'Hold the strike. The ring around you closes: let go as it meets the bright mark.',
    unit: 'perfect strikes',
    target: 5,
    limit: 80,
    gold: 22,
    silver: 42,
  },
  {
    ...base,
    id: 'cancel',
    group: 'ground',
    name: 'Slide Cancel',
    blurb: 'Out of a slide at supersonic speed.',
    steps: 'Slide (right click), then dash (Space) in its last moment, just before you stand up again.',
    unit: 'cancels',
    target: 4,
    limit: 70,
    gold: 14,
    silver: 32,
  },
  {
    ...base,
    id: 'wallkick',
    group: 'ground',
    name: 'Wall Kick',
    blurb: 'Turn a wall into speed.',
    steps: 'Boost into a wall and dash (Space) the moment you touch it.',
    unit: 'wall kicks',
    target: 4,
    limit: 70,
    gold: 16,
    silver: 34,
  },
  {
    ...rival,
    id: 'snatch',
    group: 'ground',
    name: 'Last-Second Steal',
    blurb: 'Slide in while they charge.',
    steps: 'The rival charges a strike. Slide (right click) through them while the ring around them is lit.',
    unit: 'steals',
    target: 3,
    limit: 80,
    gold: 20,
    silver: 38,
  },
  {
    ...rival,
    id: 'ground',
    group: 'ground',
    name: 'Stand Your Ground',
    blurb: 'Knock out whoever runs at you.',
    steps: 'A supersonic rival comes at you. Tap the magnet (X) as they arrive. Too early does nothing.',
    unit: 'stops',
    target: 3,
    limit: 80,
    gold: 24,
    silver: 44,
  },
  {
    ...base,
    id: 'fly',
    group: 'sky',
    name: 'Take-Off',
    blurb: 'Up into the Sky Arena.',
    steps: 'Hold Space to take off and keep holding it to stay up. Fly through the lit rings.',
    unit: 'rings',
    target: 6,
    limit: 60,
    gold: 18,
    silver: 30,
  },
  {
    ...base,
    id: 'skygoal',
    group: 'sky',
    name: 'Sky Ring',
    blurb: 'A goal up there counts double.',
    steps: 'Fly up to the core (hold Space) and strike it through the ring over the right goal.',
    unit: 'sky goals',
    target: 3,
    limit: 110,
    gold: 34,
    silver: 62,
  },
  {
    ...base,
    id: 'launch',
    group: 'sky',
    name: 'Fast Take-Off',
    blurb: 'Leave the ground in a blink.',
    steps: 'Slide (right click) and hold Space before the slide ends.',
    unit: 'take-offs',
    target: 4,
    limit: 70,
    gold: 16,
    silver: 32,
  },
  {
    ...base,
    id: 'dribble',
    group: 'sky',
    name: 'Sky Dribble',
    blurb: 'Keep the core up with small lifts.',
    steps: 'Fly up to the core and lift it (V) three times in a row before it falls.',
    unit: 'dribbles',
    target: 2,
    limit: 90,
    gold: 20,
    silver: 42,
  },
  {
    ...base,
    id: 'reset',
    group: 'sky',
    name: 'Air Reset',
    blurb: 'Win your dash back up there.',
    steps: 'Stand right under the core and take off (hold Space) so that you meet it on the way up.',
    unit: 'resets',
    target: 3,
    limit: 80,
    gold: 20,
    silver: 40,
  },
  {
    ...base,
    id: 'double',
    group: 'sky',
    name: 'Double Touch',
    blurb: 'Off the wall and hit again.',
    steps: 'In the sky, strike the core into the wall and strike it again as it comes back.',
    unit: 'double touches',
    target: 2,
    limit: 100,
    gold: 24,
    silver: 48,
  },
  {
    ...base,
    id: 'meteor',
    group: 'sky',
    name: 'Meteor',
    blurb: 'Dive through the core.',
    steps: 'Fly up beside the core, aim through it and dive (right click).',
    unit: 'meteors',
    target: 3,
    limit: 90,
    gold: 22,
    silver: 44,
  },
  {
    ...rival,
    id: 'chain',
    group: 'final',
    name: 'The Full Chain',
    blurb: 'Four different tricks in one breath.',
    steps: 'Do four different tricks, each within three and a half seconds of the last. Any four will do.',
    unit: 'tricks in a row',
    target: FULL_CHAIN,
    limit: 180,
    gold: 45,
    silver: 90,
  },
];

export interface Lesson {
  setup(d: Drill, m: Match, me: PlayerS): void;
  tick(d: Drill, m: Match, me: PlayerS, evs: Ev[]): void;
  /** what the rival of this drill presses */ drive?(d: Drill, m: Match, foe: PlayerS, me: PlayerS): Input;
}
const foeOf = (m: Match) => m.players.find(p => p.team === 1)!,
  did = (evs: Ev[], me: PlayerS, id: TrickId) => evs.some(e => e.t === 'trick' && e.p === me.idx && TRICKS[e.trick] === id),
  still = (p: PlayerS) =>
    Object.assign(p, { vx: 0, vy: 0, stagger: 0, staggerImm: 0, ko: 0, koImm: 0, sonic: 0, rush: 0, slideT: 0, charging: false, heldT: 0 });

/** the core hangs in the Sky Arena and stays there until it is played */
function float(m: Match, d: Drill, x: number, y: number) {
  d.place(m, x, y);
  m.touches.length = 0;
  Object.assign(m.core, { deck: 1, alt: 1, skyT: T(60), wallBy: -1, doubles: 0, juggle: 0 });
}
const lost = (m: Match) => m.core.alt < 0.3 && m.core.deck === 0;

/** a trick that needs no more than the core, or nothing at all */
const plain = (id: TrickId, core: boolean, again = ''): Lesson => ({
  setup(d, m, me) {
    if (core) d.place(m, me.x + 60, me.y);
    else d.place(m, FIELD.w / 2, 120);
  },
  tick(d, m, me, evs) {
    if (did(evs, me, id)) d.score();
    else if (again && d.waited(2.4)) d.hint = again;
    if (core && hyp(m.core.x - me.x, m.core.y - me.y) > 260 && hyp(m.core.vx, m.core.vy) < 500)
      d.place(m, me.x + (me.x < FIELD.w / 2 ? 60 : -60), me.y);
  },
});
/** a trick with a core in the sky, put back whenever it comes down */
const aloft = (id: TrickId, at: (d: Drill, me: PlayerS) => [number, number], tip: string): Lesson => ({
  setup(d, m, me) {
    float(m, d, ...at(d, me));
  },
  tick(d, m, me, evs) {
    if (did(evs, me, id)) {
      d.score();
      d.wait = 1;
      return;
    }
    if (d.wait > 0) {
      if ((d.wait -= 1 / 60) <= 0) float(m, d, ...at(d, me));
      return;
    }
    if (lost(m) || evs.some(e => e.t === 'goal')) {
      d.hint = tip;
      d.wait = 0.5;
    }
  },
});
const inside = (v: number, most: number) => Math.max(200, Math.min(most - 200, v));
/** the rival carries the core a few steps away from you */
function carrier(d: Drill, m: Match, me: PlayerS, gap: number) {
  const q = foeOf(m),
    side = me.x < FIELD.w / 2 ? 1 : -1,
    y = inside(me.y + d.range(-160, 160), FIELD.h);
  still(q);
  Object.assign(q, { x: me.x + side * gap, y, fx: -side, fy: 0, ax: -side, ay: 0 });
  d.place(m, q.x - side * 54, y);
  m.touches.length = 0;
  m.touches.push({ p: q.idx, team: q.team, tick: m.tick, kind: 0 });
  d.markers = [{ x: q.x, y: q.y, r: 44, col: '#ff8fc0' }];
  d.beat = 0;
}
const steal = (id: TrickId | '', tip: string): Lesson => ({
  setup(d, m, me) {
    carrier(d, m, me, 380);
  },
  tick(d, m, me, evs) {
    if (d.wait > 0) {
      if ((d.wait -= 1 / 60) <= 0) carrier(d, m, me, 380);
      return;
    }
    const won = evs.some(e => e.t === 'tackle' && e.p === me.idx);
    if (won && (!id || did(evs, me, id))) {
      d.score();
      d.wait = 1;
    } else if (won || hyp(m.core.x - foeOf(m).x, m.core.y - foeOf(m).y) > 190) {
      d.hint = tip;
      d.wait = 0.8;
    }
  },
});

const RINGS: [number, number][] = [
  [900, 420],
  [1500, 300],
  [1950, 675],
  [1500, 1050],
  [900, 930],
  [450, 675],
];
export const LESSONS: Record<string, Lesson> = {
  supersonic: {
    setup(d, m, me) {
      d.place(m, FIELD.w / 2, 100);
      const q = foeOf(m),
        side = me.x < FIELD.w / 2 ? 1 : -1;
      still(q);
      Object.assign(q, { x: me.x + side * 1050, y: inside(me.y + d.range(-200, 200), FIELD.h), fx: -side, fy: 0, ax: -side, ay: 0 });
      d.markers = [{ x: q.x, y: q.y, r: 46, col: '#ff8fc0' }];
    },
    tick(d, m, me, evs) {
      if (evs.some(e => e.t === 'ko' && e.p === me.idx)) {
        d.score();
        d.wait = 1.4;
      }
      if (d.wait > 0 && (d.wait -= 1 / 60) <= 0) this.setup(d, m, me);
    },
  },
  slide: steal('', 'Slide a little closer to them.'),
  snatch: {
    ...steal('snatch', 'Wait until they charge, then slide.'),
    drive(d, _m, foe, me) {
      const [ax, ay] = unit(me.x - foe.x, me.y - foe.y);
      // holds a strike for a second and a half, then breaks it off with a fake
      const beat = Math.floor(d.beat * 60) % 150,
        lost = d.wait > 0;
      return {
        ...NO_INPUT,
        ax,
        ay,
        held: !lost && beat > 40 && beat < 140 ? HELD.STRIKE : 0,
        press: !lost && beat === 41 ? PRESS.STRIKE : foe.charging && (lost || beat === 139) ? PRESS.PASS : 0,
      };
    },
  },
  ground: {
    setup(d, m, me) {
      d.place(m, FIELD.w / 2, 100);
      const q = foeOf(m),
        side = me.x < FIELD.w / 2 ? 1 : -1;
      still(q);
      Object.assign(q, { x: me.x + side * 1150, y: inside(me.y + d.range(-160, 160), FIELD.h), energy: 100 });
      d.markers = [];
    },
    tick(d, m, me, evs) {
      if (d.wait > 0) {
        if ((d.wait -= 1 / 60) <= 0) {
          still(me);
          this.setup(d, m, me);
        }
        return;
      }
      const q = foeOf(m);
      d.markers = [{ x: q.x, y: q.y, r: 46, col: '#ff8fc0', on: q.sonic > 0 }];
      if (did(evs, me, 'ground')) {
        d.score();
        d.wait = 1.5;
      } else if (evs.some(e => e.t === 'ko' && e.on === me.idx)) {
        d.misses++;
        d.hint = 'Knocked out. Tap X just before they reach you.';
        d.wait = 1.9;
      } else if (hyp(q.x - me.x, q.y - me.y) < 120 && q.sonic <= 0) d.wait = 0.5;
    },
    drive(d, _m, foe, me) {
      if (d.wait > 0) return NO_INPUT;
      foe.energy = 100;
      const [mx, my] = unit(me.x - foe.x, me.y - foe.y);
      return { ...NO_INPUT, mx, my, ax: mx, ay: my, held: HELD.BOOST };
    },
  },
  perfect: plain('perfect', true, 'A little longer than two thirds of a second.'),
  cancel: plain('cancel', false),
  wallkick: plain('wallkick', false),
  launch: plain('launch', false),
  fly: {
    setup(d, m) {
      d.place(m, FIELD.w / 2, 100);
      d.markers = RINGS.map(([x, y], i) => ({ x, y, r: 58, col: '#8ff0ff', label: String(i + 1), on: i === 0, alt: 1 }));
    },
    tick(d, _m, me) {
      const r = d.markers[d.progress];
      if (!r) return;
      if (isUp(me) && hyp(me.x - r.x, me.y - r.y) < r.r + 14) {
        d.score();
        d.markers.forEach((k, i) => (k.on = i === d.progress));
      } else d.hint = isUp(me) || me.air ? 'Keep Space held and fly through the lit ring.' : 'Hold Space to take off.';
    },
  },
  skygoal: {
    setup(d, m) {
      float(m, d, 1350 + d.range(0, 350), 675 + d.range(-260, 260));
    },
    tick(d, m, me, evs) {
      if (d.wait > 0) {
        if ((d.wait -= 1 / 60) <= 0) this.setup(d, m, me);
        return;
      }
      if (evs.some(e => e.t === 'goal' && e.points > 1 && e.team === 0)) {
        d.score();
        d.wait = 0.2;
      } else if (lost(m)) {
        d.hint = 'It fell. Stay up with it and strike for the ring.';
        d.wait = 0.8;
      } else if (m.core.x < 300 && m.core.vx < 0) d.wait = 0.8;
    },
  },
  dribble: aloft(
    'dribble',
    (_d, me) => [inside(me.x + 120, FIELD.w), inside(me.y, FIELD.h)],
    'Lift it again sooner. It drops after about three seconds.',
  ),
  reset: aloft(
    'reset',
    (d, me) => [inside(me.x + d.range(-260, 260), FIELD.w), inside(me.y + d.range(-160, 160), FIELD.h)],
    'Stand right below the core, then take off.',
  ),
  double: aloft(
    'double',
    (d, me) => [inside(me.x + 80, FIELD.w), me.y < FIELD.h / 2 ? 190 : FIELD.h - 190 + d.range(-10, 10)],
    'Strike it at the wall gently, then again as it returns.',
  ),
  meteor: aloft(
    'meteor',
    (d, me) => [inside(me.x + 180, FIELD.w), inside(me.y + d.range(-120, 120), FIELD.h)],
    'Fly close to the core first, aim at it and dive.',
  ),
  chain: {
    setup(d, m, me) {
      carrier(d, m, me, 420);
      d.markers = [];
    },
    tick(d, m, me) {
      const q = foeOf(m);
      d.progress = me.chain;
      d.hint = me.chain ? `${me.chain} in a row. ${me.chainT.toFixed(1)} seconds for the next one.` : d.def.steps;
      // whoever has played the core far away gets it back at their feet
      if (hyp(m.core.x - me.x, m.core.y - me.y) > 700 && me.chain === 0 && hyp(m.core.vx, m.core.vy) < 120) d.place(m, me.x + 60, me.y);
      if (me.chain === 0 && hyp(q.x - me.x, q.y - me.y) > 900)
        Object.assign(still(q), { x: inside(me.x + (me.x < FIELD.w / 2 ? 420 : -420), FIELD.w), y: inside(me.y, FIELD.h) });
    },
  },
};
