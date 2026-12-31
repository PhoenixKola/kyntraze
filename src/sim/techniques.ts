/** The Technique cards: upgrades that answer how the fighter plays (dash lines, evasions, rhythm, standing ground) instead of raising one number. Every effect reads its strength from `mods`, so a run without the card runs none of it. */
import { TECH } from '../content/techniques';
import { isBoss } from '../content/enemies';
import type { AbilityEventKind } from './abilityEvents';
import type { HitOpts } from './B22Hooks';
import { slideMove } from './CollisionSystem';
import { damageEnemy } from './damage';
import type { Enemy, EnemyShot, GameState } from './GameState';
import { EVENT_CAP } from './heroCast';
import { autoDepth } from './mastery/transient';

export interface TechState {
  /** foes the current dash has already cut */ cut: number[];
  /** the follow-up strike: armed until, and when it was spent (one swing can strike several foes) */ follow: number;
  followHit: number;
  evadeCd: number;
  /** ability rhythm: the last key, the links and when they fade */ last: string;
  links: number;
  linksT: number;
  still: number;
  moved: number;
  clean: number;
  shards: number;
  bursts: { at: number; x: number; y: number; gen: number }[];
}
const blank = (): TechState => ({
  cut: [],
  follow: 0,
  followHit: -1,
  evadeCd: 0,
  last: '',
  links: 0,
  linksT: 0,
  still: 0,
  moved: 0,
  clean: 0,
  shards: 0,
  bursts: [],
});
const st = (s: GameState): TechState => (s.hx.tc ??= blank());
const alive = (e: Enemy) => e.hp > 0 && !e.ex?.under;
const power = (s: GameState) => s.player.attackDamage * (s.player.form ? 1.4 * s.mods.formPower : 1);
const basic = (o?: HitOpts) => o?.src !== 'tech' && !o?.fx && (autoDepth > 0 || o?.kill === 'auto');
/** how far down the line of bursting foes the hit being dealt is; only set while such a hit is resolved */
let generation = 0;

function say(s: GameState, kind: AbilityEventKind, x: number, y: number, n = 0) {
  s.abilityEvents.push({ id: s.nextId++, kind, x, y, n, ...(s.party ? { slot: s.party.cur } : {}) });
  if (s.abilityEvents.length > EVENT_CAP) s.abilityEvents.splice(0, s.abilityEvents.length - EVENT_CAP);
}
const strike = (s: GameState, e: Enemy, dmg: number) => damageEnemy(s, e, dmg, { area: true, fx: true, slot: 'none', src: 'tech' });
function blast(s: GameState, x: number, y: number, r: number, dmg: number, push: number) {
  for (const e of [...s.enemies]) {
    const dx = e.x - x,
      dy = e.y - y,
      d = Math.hypot(dx, dy);
    if (!alive(e) || d > r + e.radius) continue;
    strike(s, e, dmg);
    if (push && e.hp > 0 && !e.part && !isBoss(e.kind) && d > 1) slideMove(e, (dx / d) * push, (dy / d) * push, 0.12);
  }
}

export function techDash(s: GameState) {
  if (s.mods.dashCut <= 0 && s.mods.followUp <= 0) return;
  const t = st(s);
  t.cut = [];
  if (s.mods.followUp > 0) {
    t.follow = s.time + TECH.follow.secs;
    t.followHit = -1;
  }
}
/** A dash that carried the fighter through a real attack. It keeps its own clock, so it also works where the staggering perfect dodge is switched off. */
export function techEvade(s: GameState, src: string) {
  if (s.mods.evadeGift <= 0 || s.player.dashRemaining <= 0 || src === 'contact') return;
  const t = st(s),
    p = s.player;
  if (t.evadeCd > 0) return;
  t.evadeCd = TECH.evade.cd;
  p.dashUsed = Math.max(0, p.dashUsed - 1);
  if (p.dashUsed === 0) p.dashCooldown = 0;
  for (const k of [
    'qCooldown',
    'beamCooldown',
    'sphereCooldown',
    'dragonCooldown',
    'cometCooldown',
    'riftCooldown',
    'reversalCooldown',
  ] as const)
    p[k] = Math.max(0, p[k] - s.mods.evadeGift);
  say(s, 'tech:read', p.x, p.y);
}
/** An enemy shot is about to leave without having touched the fighter. */
export function techGraze(s: GameState, shot: EnemyShot) {
  const p = s.player;
  if (s.mods.graze <= 0 || shot.grazed || p.invulnerable > 0 || p.hp <= 0) return;
  const dx = shot.x - p.x,
    dy = shot.y - p.y,
    d = Math.hypot(dx, dy) - p.radius - shot.radius;
  if (d > TECH.graze.band || dx * shot.vx + dy * shot.vy < 0) return;
  shot.grazed = true;
  p.drive = Math.min(100, p.drive + s.mods.graze);
  if (p.dashUsed > 0) p.dashCooldown = Math.max(0.01, p.dashCooldown - TECH.graze.dash);
  say(s, 'tech:graze', shot.x, shot.y);
}
export function techHurt(s: GameState) {
  const t = s.hx.tc;
  if (!t) return;
  if (untouched(s) > 0) say(s, 'tech:broken', s.player.x, s.player.y);
  t.clean = 0;
}
/** every kind of ability in turn keeps the rhythm; the same one twice starts it over */
export function techCast(s: GameState, slot: string) {
  if (s.mods.cadence <= 0) return;
  const t = st(s);
  t.links = t.links > 0 && t.last !== slot ? Math.min(TECH.cadence.max, t.links + 1) : 1;
  t.last = slot;
  t.linksT = TECH.cadence.secs;
  say(s, 'tech:cadence', s.player.x, s.player.y, t.links);
}
export function techShard(s: GameState) {
  if (s.mods.harvest <= 0) return;
  const t = st(s),
    p = s.player;
  if (++t.shards < TECH.harvest.every) return;
  t.shards = 0;
  say(s, 'tech:harvest', p.x, p.y, TECH.harvest.radius);
  blast(s, p.x, p.y, TECH.harvest.radius, power(s) * s.mods.harvest, TECH.harvest.push);
}
export const untouched = (s: GameState) =>
  s.mods.untouched > 0 ? Math.min(TECH.clean.max, Math.floor((s.hx.tc?.clean ?? 0) / TECH.clean.secs)) : 0;
export const lastLight = (s: GameState) => s.mods.lastLight > 0 && s.player.hp > 0 && s.player.hp <= s.player.maxHp * TECH.light.below;
const isOpen = (e: Enemy) => e.mode === 'windup' || e.mode === 'recover' || !!e.ai?.exposed;

/** What the cards add to a hit before the target's own defences are read. */
export function techDamage(s: GameState, e: Enemy, o?: HitOpts): number {
  const m = s.mods;
  if (o?.src === 'tech') return 1;
  let k = 1;
  if (m.opening > 0 && isOpen(e)) k += m.opening;
  if (lastLight(s)) k += m.lastLight;
  const t = s.hx.tc;
  if (!t) return k;
  k += m.untouched * untouched(s);
  if (t.linksT > 0) k += m.cadence * t.links;
  if (m.followUp > 0 && basic(o)) {
    if (t.followHit < 0 && s.time <= t.follow) {
      t.followHit = s.time;
      say(s, 'tech:follow', e.x, e.y);
    }
    if (t.followHit >= 0 && s.time - t.followHit <= TECH.follow.swing) k += m.followUp;
  }
  return k;
}
/** After a hit: true when an ordinary foe is weak enough to be finished on the spot. */
export function techFinishes(s: GameState, e: Enemy, o?: HitOpts): boolean {
  if (s.mods.finisher <= 0 || e.hp <= 0 || e.part || isBoss(e.kind) || o?.src === 'fam') return false;
  if (e.hp > e.maxHp * s.mods.finisher) return false;
  say(s, 'tech:finish', e.x, e.y);
  return true;
}
export function techLanded(s: GameState, e: Enemy, o?: HitOpts) {
  const t = s.hx.tc;
  if (!t || s.mods.heldBreath <= 0 || t.still < TECH.breath.secs || !basic(o)) return;
  t.still = 0;
  const { x, y } = e;
  say(s, 'tech:breath', x, y, TECH.breath.radius);
  blast(s, x, y, TECH.breath.radius, power(s) * s.mods.heldBreath, TECH.breath.push);
}
export function techKill(s: GameState, e: Enemy) {
  const p = s.player;
  if (lastLight(s) && !s.run.noRegen) p.hp = Math.min(p.maxHp, p.hp + TECH.light.heal);
  if (s.mods.starChain <= 0 || generation >= TECH.chain.links) return;
  st(s).bursts.push({ at: s.time + TECH.chain.delay, x: e.x, y: e.y, gen: generation + 1 });
}
export function techTick(s: GameState, dt: number) {
  const m = s.mods,
    p = s.player;
  if (m.untouched > 0 || m.heldBreath > 0) st(s);
  const t = s.hx.tc;
  if (!t) return;
  t.evadeCd = Math.max(0, t.evadeCd - dt);
  t.linksT = Math.max(0, t.linksT - dt);
  if (!t.linksT) t.links = 0;
  if (m.untouched > 0) {
    const before = untouched(s);
    t.clean += dt;
    if (untouched(s) > before) say(s, 'tech:clean', p.x, p.y, untouched(s));
  }
  if (m.heldBreath > 0) {
    if (s.hx.moving || p.dashRemaining > 0) {
      t.moved += dt;
      if (t.moved > TECH.breath.slack) t.still = 0;
    } else {
      const had = t.still;
      t.moved = 0;
      t.still = Math.min(TECH.breath.secs, t.still + dt);
      if (had < TECH.breath.secs && t.still >= TECH.breath.secs) say(s, 'tech:breath_ready', p.x, p.y);
    }
  }
  if (m.dashCut > 0 && p.dashRemaining > 0)
    for (const e of [...s.enemies]) {
      if (!alive(e) || t.cut.includes(e.id) || Math.hypot(e.x - p.x, e.y - p.y) > p.radius + e.radius + TECH.cut.reach) continue;
      t.cut.push(e.id);
      say(s, 'tech:cut', e.x, e.y, Math.round(Math.atan2(p.dashDy, p.dashDx) * 100));
      strike(s, e, power(s) * m.dashCut);
    }
  if (!t.bursts.length) return;
  const due = t.bursts.filter(b => b.at <= s.time);
  if (!due.length) return;
  t.bursts = t.bursts.filter(b => b.at > s.time);
  for (const b of due) {
    say(s, 'tech:burst', b.x, b.y, b.gen);
    generation = b.gen;
    try {
      blast(s, b.x, b.y, TECH.chain.radius, power(s) * m.starChain, 0);
    } finally {
      generation = 0;
    }
  }
}
