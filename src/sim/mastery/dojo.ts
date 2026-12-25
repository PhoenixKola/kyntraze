/** B69 Mastery Dojo: ten short lessons plus free practice, run by the real simulation. A lesson succeeds only when the real rules resolve the matching event (a genuine link, evade, counter, chain finisher or air hit); nothing is scripted. Practice plans write no rewards, marks or unlocks. */
import type { GameState } from '../GameState';
import { addEnemy } from '../EntityRegistry';
import { ENEMIES } from '../../content/enemies';
import { tickOf } from './rules';
import { blankChain, type MasteryEv, type MasteryState } from './state';

export interface Lesson {
  id: string;
  n: number;
  title: string;
  goal: string;
  hint: string;
  hero?: string;
  setup: 'dummy' | 'striker' | 'pack';
  test: (e: MasteryEv) => boolean;
}
export const LESSONS: readonly Lesson[] = [
  {
    id: 'recovery',
    n: 1,
    title: 'Commitment and escape',
    goal: 'Land a move, then dash out during its final recovery.',
    hint: 'Hit the dummy with E, then tap dash just before the cast ends. A missed move cannot link.',
    setup: 'dummy',
    test: e => e.k === 'link',
  },
  {
    id: 'evade',
    n: 2,
    title: 'Perfect evade',
    goal: "Dash through the striker's lunge just as it lands.",
    hint: 'Wait for its wind-up flash, then dash toward the strike. Dashing early or late is still a normal, safe dodge.',
    setup: 'striker',
    test: e => e.k === 'evade',
  },
  {
    id: 'counter',
    n: 3,
    title: 'Counter strike',
    goal: 'After a perfect evade, answer with a move that hits.',
    hint: 'The opening lasts about a second and goes to the next move you start after the evade.',
    setup: 'striker',
    test: e => e.k === 'counter',
  },
  {
    id: 'chain',
    n: 4,
    title: 'Chain and finisher',
    goal: 'Hit with Q, E and R in any order: the third is the finisher.',
    hint: 'Three different moves, each connecting within about two seconds of the last. The hit that completes the set gains +15%.',
    setup: 'dummy',
    test: e => e.k === 'finisher',
  },
  {
    id: 'launch',
    n: 5,
    title: 'Launch and follow-up',
    goal: 'Lift an ordinary foe, then hit it while it hangs.',
    hint: 'Only ordinary foes lift. Bosses and rivals resist. Relaunch has a cooldown.',
    setup: 'pack',
    test: e => e.k === 'air',
  },
  {
    id: 'kai',
    n: 6,
    title: 'Kai: momentum',
    goal: 'Link a landed move into a dash, then strike with the momentum.',
    hint: 'Land E, dash in its last 0.2 s, then start Q or E within a second.',
    hero: 'kai',
    setup: 'dummy',
    test: e => e.k === 'counter' && e.tag === 'momentum',
  },
  {
    id: 'ren',
    n: 7,
    title: 'Ren: retaliation',
    goal: 'Perfect-evade a strike, then retaliate.',
    hint: 'Ash Brands add to the answer. Evade first, then start your move.',
    hero: 'ren',
    setup: 'striker',
    test: e => e.k === 'counter' && e.tag === 'retaliation',
  },
  {
    id: 'sora',
    n: 8,
    title: 'Sora: precision',
    goal: 'Release E on a Star-Traced foe while aimed at it.',
    hint: 'Mark with Q, line up inside 15 degrees, then release.',
    hero: 'sora',
    setup: 'dummy',
    test: e => e.k === 'precision',
  },
  {
    id: 'vex',
    n: 9,
    title: 'Vex: reversal',
    goal: 'Parry the striker in the perfect window, then riposte.',
    hint: 'Q at the instant the lunge lands opens the reversal; your next move hits harder.',
    hero: 'vex',
    setup: 'striker',
    test: e => e.k === 'counter' && e.tag === 'reversal',
  },
  {
    id: 'astra',
    n: 10,
    title: 'Astra: gravity',
    goal: 'Lift with Q, then hit the hanging foe with E.',
    hint: 'Ordinary foes only; the air hit must come from E.',
    hero: 'astra',
    setup: 'pack',
    test: e => e.k === 'air' && e.tag === 'e',
  },
];
export interface DojoState {
  lesson: number;
  done: Record<string, true>;
  goal: string;
  result: '' | 'success' | 'wrong-hero';
  evSeen: number;
  passAt: number;
  cmd: string;
  ids: number[];
  spawnedAt: number;
}
const blankDojo = (): DojoState => ({ lesson: 1, done: {}, goal: '', result: '', evSeen: 0, passAt: -1, cmd: '', ids: [], spawnedAt: -1 });
const lessonOf = (n: number) => LESSONS.find(l => l.n === n) ?? null;

function clearTargets(s: GameState, d: DojoState) {
  for (const id of d.ids) {
    const e = s.enemies.find(x => x.id === id);
    if (e) {
      e.hp = 0;
      e.lift = undefined;
    }
  }
  d.ids = [];
}
function spawn(s: GameState, d: DojoState, kind: 'dummy' | 'striker' | 'pack') {
  const p = s.player,
    def = ENEMIES.pursuer,
    n = kind === 'pack' ? 4 : 1;
  for (let i = 0; i < n; i++) {
    const a = (i / Math.max(1, n)) * Math.PI * 2,
      r = kind === 'pack' ? 60 : 0,
      x = p.x + (kind === 'striker' ? 300 : 170) + Math.cos(a) * r,
      y = p.y + Math.sin(a) * r;
    const hp = kind === 'striker' ? 900 : 600;
    const e = addEnemy(s, {
      kind: 'pursuer',
      x,
      y,
      hp,
      maxHp: hp,
      radius: def.radius,
      speed: kind === 'striker' ? def.moveSpeed : 1,
      damage: kind === 'striker' ? 6 : 0,
      touchCooldown: 0,
      attackCd: kind === 'striker' ? 1.2 : 1e9,
      aimX: -1,
      aimY: 0,
    });
    d.ids.push(e.id);
  }
  d.spawnedAt = s.time;
}
function reset(s: GameState, d: DojoState) {
  clearTargets(s, d);
  const p = s.player;
  p.hp = p.maxHp;
  p.qCooldown = 0;
  p.beamCooldown = 0;
  p.sphereCooldown = 0;
  p.dragonCooldown = 0;
  p.cometCooldown = 0;
  p.riftCooldown = 0;
  p.reversalCooldown = 0; // explicit reset only
  const m = s.mastery!;
  m.rip = null;
  m.chain = blankChain();
  m.cur = null;
  d.result = '';
  d.passAt = -1;
  d.evSeen = m.nid - 1;
  s.cast = null;
  s.hx.act = null;
}
export function dojoCommand(s: GameState, cmd: string) {
  const d = s.mastery?.dojo;
  if (d) d.cmd = cmd;
}
export function updateDojo(s: GameState, _dt: number) {
  const m: MasteryState | undefined = s.mastery;
  if (!m) return;
  const d = (m.dojo ??= blankDojo());
  if (d.cmd) {
    const c = d.cmd;
    d.cmd = '';
    if (c.startsWith('sel:')) {
      const n = Number(c.slice(4));
      if (Number.isInteger(n) && n >= 0 && n <= LESSONS.length) {
        d.lesson = n;
        reset(s, d);
      }
    } else if (c === 'reset') reset(s, d);
    else if (c === 'next') {
      d.lesson = Math.min(LESSONS.length, d.lesson + 1);
      reset(s, d);
    }
  }
  const l = lessonOf(d.lesson),
    p = s.player;
  if (p.hp < p.maxHp * 0.5) p.hp = p.maxHp; // practice: a mistake never ends the lesson
  for (const e of s.enemies) if (d.ids.includes(e.id) && e.hp < e.maxHp * 0.4) e.hp = e.maxHp;
  d.ids = d.ids.filter(id => s.enemies.some(e => e.id === id && e.hp > 0));
  if (!l) {
    d.goal = 'Free practice: every ability is available. Reset restores health and cooldowns.';
    d.result = '';
    if (!d.ids.length) {
      spawn(s, d, 'dummy');
      spawn(s, d, 'striker');
    }
    return;
  }
  if (l.hero && l.hero !== s.hero) {
    d.goal = `Switch to ${l.hero[0].toUpperCase()}${l.hero.slice(1)} to practise this lesson.`;
    d.result = 'wrong-hero';
    clearTargets(s, d);
    return;
  }
  if (d.result === 'wrong-hero') {
    d.result = '';
    reset(s, d);
  }
  d.goal = l.goal;
  if (!d.ids.length && (d.passAt < 0 || tickOf(s.time) - d.passAt > 90)) spawn(s, d, l.setup);
  for (const ev of m.ev) {
    if (ev.id <= d.evSeen) continue;
    d.evSeen = ev.id;
    if (d.result !== 'success' && l.test(ev)) {
      d.result = 'success';
      d.done[l.id] = true;
      d.passAt = tickOf(s.time);
    }
  }
}
