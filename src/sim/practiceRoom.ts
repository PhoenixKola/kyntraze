/** The practice room: any form, card, path and legend of the chosen hero against targets that never fall, with the damage measured. A plan with `room` opens it; it is solo and earns nothing. */
import { ENEMIES } from '../content/enemies';
import { HERO_BY_ID } from '../content/heroes';
import { baseMods, UPGRADES, UPGRADE_BY_ID, type UpgradeId } from '../content/upgrades';
import { BRANCH_BY_ID, type BranchId } from '../b22/branches';
import { LEGENDARY_BY_ID, LEGENDARY_CAP, type LegendaryId, recipeProgress } from '../b22/legendary';
import { ULTIMATE_RULES } from '../b22/mastery';
import { applyBranch } from './BranchSystem';
import { addEnemy } from './EntityRegistry';
import { emitReveal, policyOf } from './FormSystem';
import { type GameState, makeState } from './GameState';
import { clearHero } from './HeroSystem';
import { applyHero } from './RunConfig';

export type Targets = 'one' | 'group' | 'walkers';
export interface Room {
  targets: Targets;
  /** cooldowns are cleared as soon as nothing is being cast */ free: boolean;
  posts: { id: number; x: number; y: number }[];
  /** damage of the last seconds, for the running number */ log: { t: number; n: number }[];
  total: number;
  /** seconds spent fighting: the clock stands still when nothing is hit */ active: number;
  lastHit: number;
  best: number;
  /** the average before the last change of build, to compare with */ before: number | null;
}
export type RoomCmd =
  | { do: 'form'; form: number }
  | { do: 'card'; id: UpgradeId; stacks: number }
  | { do: 'branch'; id: BranchId }
  | { do: 'legend'; id: LegendaryId }
  | { do: 'targets'; targets: Targets }
  | { do: 'free'; on: boolean }
  | { do: 'clear' }
  | { do: 'reset' };

const WINDOW = 5,
  REST = 2,
  HP = 1e6;
/** on the left of the hero, away from the meter */
const POSTS: Record<Targets, readonly (readonly [number, number])[]> = {
  one: [[190, 0]],
  group: [
    [190, 0],
    [120, -95],
    [250, -95],
    [120, 95],
    [250, 95],
    [310, 0],
  ],
  walkers: [
    [320, 0],
    [260, -200],
    [260, 200],
  ],
};
const blankMeter = () => ({ log: [], total: 0, active: 0, lastHit: -1e9, best: 0 });

function place(s: GameState, r: Room) {
  for (const { id } of r.posts) {
    const e = s.enemies.find(x => x.id === id);
    if (e) {
      e.hp = 0;
      e.lift = undefined;
    }
  }
  const walk = r.targets === 'walkers',
    def = ENEMIES.pursuer;
  r.posts = POSTS[r.targets].map(([dx, dy]) => {
    const x = s.player.x - dx,
      y = s.player.y + dy,
      { id } = addEnemy(s, {
        kind: 'pursuer',
        x,
        y,
        hp: HP,
        maxHp: HP,
        radius: def.radius,
        speed: walk ? def.moveSpeed : 1,
        damage: walk ? 6 : 0,
        touchCooldown: 0,
        attackCd: walk ? 1.2 : 1e9,
        aimX: 1,
        aimY: 0,
      });
    return { id, x, y };
  });
}
export const averageOf = (r: Room) => r.total / Math.max(1, r.active);
export const nowOf = (r: Room) => r.log.reduce((n, l) => n + l.n, 0) / Math.min(WINDOW, Math.max(1, r.active));

function clearMeter(s: GameState, r: Room) {
  Object.assign(r, blankMeter());
  s.dealtBy = {};
}
/** a new build is measured afresh, next to what the old one did */
function changed(s: GameState, r: Room) {
  if (r.active >= 3) r.before = averageOf(r);
  clearMeter(s, r);
}
/** Cards and paths change numbers one way only, so every change builds the hero again from the ground up. */
function rebuild(s: GameState) {
  const fresh = makeState(1);
  applyHero(fresh, s.hero, true);
  const { maxHp, speed, attackDamage, attackPeriod, attackRange, targets, qDamage, qRadius, pickupRadius } = fresh.player;
  Object.assign(s.player, { maxHp, speed, attackDamage, attackPeriod, attackRange, targets, qDamage, qRadius, pickupRadius });
  s.mods = baseMods();
  for (const u of UPGRADES) for (let i = 0; i < (s.upgradeStacks[u.id] ?? 0); i++) u.apply(s);
  for (const id of s.b22.branches) applyBranch(s, id);
  s.player.hp = s.player.maxHp;
  s.b22.legendary = s.b22.legendary.filter(id => recipeProgress(LEGENDARY_BY_ID[id], s.upgradeStacks).ready);
  const u = s.b22.ult;
  u.unlocked = s.b22.branches.length >= ULTIMATE_RULES.needsBranches;
  if (!u.unlocked) u.charge = 0;
}
function setCard(s: GameState, id: UpgradeId, stacks: number) {
  const def = UPGRADE_BY_ID[id],
    n = Math.max(0, Math.min(def.maxStacks, stacks));
  s.upgradeStacks[id] = n;
  if (n && def.requires && !s.upgradeStacks[def.requires]) setCard(s, def.requires, 1);
  if (!n) for (const u of UPGRADES) if (u.requires === id && s.upgradeStacks[u.id]) setCard(s, u.id, 0);
}
function setForm(s: GameState, form: number) {
  const p = s.player;
  if (form === p.form || !(form in HERO_BY_ID[s.hero].forms)) return false;
  s.cinema = null;
  s.selector.open = false;
  s.cast = null;
  s.sphere = null;
  if (p.form) policyOf(s.hero).end(s);
  if (s.hero !== 'kai') clearHero(s);
  p.form = form as typeof p.form;
  p.formCooldown = 0;
  p.drive = 100;
  if (form) {
    s.selector.pick = form;
    emitReveal(s);
  }
  return true;
}

export function openRoom(s: GameState) {
  s.cometUnlocked = s.apexUnlocked = true;
  s.room = { targets: 'one', free: false, posts: [], before: null, ...blankMeter() };
  place(s, s.room);
}
export function roomCommand(s: GameState, c: RoomCmd) {
  const r = s.room;
  if (!r) return;
  const b = s.b22;
  switch (c.do) {
    case 'form':
      if (setForm(s, c.form)) changed(s, r);
      return;
    case 'card':
      setCard(s, c.id, c.stacks);
      break;
    case 'branch': {
      const { slot, hero } = BRANCH_BY_ID[c.id];
      if (hero !== s.hero) return;
      const on = b.branches.includes(c.id);
      b.branches = b.branches.filter(id => BRANCH_BY_ID[id].slot !== slot);
      if (!on) b.branches.push(c.id);
      break;
    }
    case 'legend': {
      const def = LEGENDARY_BY_ID[c.id];
      if (def.hero !== s.hero) return;
      if (b.legendary.includes(c.id)) b.legendary = b.legendary.filter(id => id !== c.id);
      else if (b.legendary.length < LEGENDARY_CAP) {
        for (const n of def.needs) if ((s.upgradeStacks[n.id] ?? 0) < n.stacks) setCard(s, n.id, n.stacks);
        b.legendary.push(c.id);
      }
      break;
    }
    case 'clear':
      s.upgradeStacks = {};
      b.branches = [];
      b.legendary = [];
      break;
    case 'targets':
      r.targets = c.targets;
      place(s, r);
      changed(s, r);
      return;
    case 'free':
      r.free = c.on;
      changed(s, r);
      return;
    case 'reset':
      r.before = null;
      clearMeter(s, r);
      place(s, r);
      return;
  }
  rebuild(s);
  changed(s, r);
}
export function updateRoom(s: GameState, dt: number) {
  const r = s.room;
  if (!r) return;
  const p = s.player;
  p.drive = 100;
  if (p.hp < p.maxHp * 0.5) p.hp = p.maxHp;
  if (r.free && !s.cast && !s.sphere && !s.hx.act) {
    p.qCooldown = p.beamCooldown = p.sphereCooldown = p.sigCd = p.formCooldown = 0;
    p.dragonCooldown = p.cometCooldown = p.riftCooldown = p.reversalCooldown = p.evadeCooldown = 0;
    p.dashCooldown = p.dashUsed = p.flyCd = s.b22.ult.cd = 0;
  }
  if (r.posts.some(o => !s.enemies.some(e => e.id === o.id && e.hp > 0))) place(s, r);
  for (const o of r.posts) {
    const e = s.enemies.find(x => x.id === o.id)!;
    e.hp = e.maxHp;
    if (r.targets === 'walkers' || e.lift || e.stagger > 0) continue;
    // a dummy that was knocked away walks back to its post
    const k = Math.min(1, dt * 3);
    e.x += (o.x - e.x) * k;
    e.y += (o.y - e.y) * k;
  }
  const total = Object.values(s.dealtBy ?? {}).reduce((a, n) => a + n, 0),
    fresh = total - r.total;
  if (fresh > 0) {
    r.log.push({ t: s.time, n: fresh });
    r.total = total;
    r.lastHit = s.time;
  }
  if (s.time - r.lastHit < REST) r.active += dt;
  r.log = r.log.filter(l => s.time - l.t < WINDOW);
  if (r.active >= WINDOW) r.best = Math.max(r.best, nowOf(r));
}
