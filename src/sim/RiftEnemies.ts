/** Behaviours of the Rift host (content/riftEnemies.ts). Every attack is a simulated hazard with a warning, a release and an opening; the renderer only reads what is written here. */
import type { Enemy, GameState, Hazard } from './GameState';
import { ENEMIES, groundDy, isBoss, PLAYER_FOOT_DY, type MobKind } from '../content/enemies';
import { RIFT_RULES as R, RIFT_TIPS, isRiftKind, type RiftKind } from '../content/riftEnemies';
import { RULES } from '../core/Rules';
import { blocked, slideMove } from './CollisionSystem';
import { steerAround } from './Navigation';
import { addEnemy, pushEnemyEvent } from './EntityRegistry';
import { attackSlotFree } from './attackSlots';
import { circle, cone, lane } from './bosses/kit';
import { feetInCircle } from './Ground';

/** Warnings that vanish when their owner falls first (shells and fire already in the air stay). */
export const RIFT_TAGS = ['chain_hook', 'chain_slam', 'brood_bite', 'burrow_erupt', 'mender_ring', 'herald_ring', 'herald_toll'] as const;

const ex = (e: Enemy) => (e.ex ??= {});
/** the fighter a Chain Warden has on its chain */
export const heldSlot = (e: Enemy): number | null => ((e.ex?.teth ?? 0) > 0 ? (e.ex!.who ?? 0) : null);
const side = (e: Enemy) => (e.id % 2 === 0 ? 1 : -1);
const rad = (deg: number) => (deg * Math.PI) / 180;
const inWorld = (x: number, y: number) => x > 80 && y > 80 && x < RULES.worldWidth - 80 && y < RULES.worldHeight - 80;

function walk(e: Enemy, state: GameState, mx: number, my: number, v: { x: number; y: number }, k: number, dt: number) {
  const sp = e.speed * k * (e.stagger > 0 ? 0.45 : 1),
    h = steerAround(e, state.player, mx, my, v, sp * dt, dt);
  slideMove(e, (h ? h.x : mx) * sp, (h ? h.y : my) * sp, dt);
}
function begin(state: GameState, e: Enemy, t: number, v: { x: number; y: number }, tag?: string) {
  e.mode = 'windup';
  e.modeT = t;
  e.aimX = v.x;
  e.aimY = v.y;
  pushEnemyEvent(state, 'enemy_telegraph', e, v.x, v.y, tag);
}
function release(state: GameState, e: Enemy, t: number, tag?: string) {
  e.mode = 'strike';
  e.modeT = t;
  pushEnemyEvent(state, 'enemy_strike', e, e.aimX, e.aimY, tag);
}
function rest(e: Enemy, t: number) {
  e.mode = 'recover';
  e.modeT = t;
}
const endRest = (e: Enemy, cooldown: number) => {
  e.mode = 'move';
  e.modeT = 0;
  e.attackCd = cooldown * (0.85 + (e.id % 5) * 0.075);
};
const sweep = (state: GameState, e: Enemy, tags: readonly string[]) => {
  state.hazards = state.hazards.filter((h: Hazard) => h.owner !== e.id || h.fired || !tags.includes(h.tag));
};

/** The first of its kind in a run is introduced in one line, when no other banner is up. */
function introduce(state: GameState, e: Enemy) {
  const tip = RIFT_TIPS[e.kind as RiftKind],
    key = `rift.met.${e.kind}`;
  if (!tip || state.b22.m[key]) return;
  if (state.announce && state.time - state.announce.at < 7) return;
  state.b22.m[key] = 1;
  state.announce = { id: `foe_${e.kind}`, text: ENEMIES[e.kind as MobKind].name.toUpperCase(), sub: tip, at: state.time };
}

export function updateRiftEnemy(state: GameState, e: Enemy, dt: number) {
  const def = ENEMIES[e.kind as MobKind],
    a = def.attack,
    p = state.player,
    X = ex(e),
    dx = p.x - e.x,
    dy = p.y - e.y,
    dist = Math.hypot(dx, dy) || 1,
    v = { x: dx / dist, y: dy / dist },
    gy = e.y + groundDy(e.radius),
    ready = e.mode === 'move' && e.attackCd <= 0 && dist <= a.range && dist >= a.minRange;
  e.touchCooldown = Math.max(0, e.touchCooldown - dt);
  e.attackCd = Math.max(0, e.attackCd - dt);
  e.stagger = Math.max(0, e.stagger - dt);
  if (dist < 460) introduce(state, e);
  if (e.mode !== 'move' && e.mode !== 'blink') e.modeT -= dt;
  const over = e.modeT <= 0;
  switch (e.kind as RiftKind) {
    case 'cinder_mortar': {
      for (let i = 0; i < R.mortar.shells; i++) {
        if (!((X[`t${i}`] ?? 0) > 0)) continue;
        X[`t${i}`] -= dt;
        if (X[`t${i}`] > 0) continue;
        circle(state, X[`x${i}`], X[`y${i}`], R.mortar.fire.r, 0.01, R.mortar.fire.dmg, e.id, 'mortar_fire', { active: R.mortar.fire.for });
      }
      if (e.mode === 'move') {
        const near = dist < a.minRange,
          far = dist > 430,
          k = near ? 0.9 : far ? 1 : 0.4;
        walk(e, state, near ? -v.x : far ? v.x : -v.y * side(e), near ? -v.y : far ? v.y : v.x * side(e), v, k, dt);
        e.aimX = v.x;
        e.aimY = v.y;
        if (ready && attackSlotFree(state)) begin(state, e, a.windup, v);
      } else if (e.mode === 'windup' && over) {
        // the first shell on the player, the second ahead of the way they run, the third beside them
        const fx = p.x,
          fy = p.y + PLAYER_FOOT_DY,
          vx = (fx - (X.px ?? fx)) / Math.max(dt, a.windup),
          vy = (fy - (X.py ?? fy)) / Math.max(dt, a.windup),
          turn = side(e) * 1.4 + Math.atan2(vy, vx || 0.001);
        const at = [
          { x: fx, y: fy },
          { x: fx + vx * R.mortar.lead, y: fy + vy * R.mortar.lead },
          { x: fx + Math.cos(turn) * a.radius * 1.7, y: fy + Math.sin(turn) * a.radius * 1.7 },
        ];
        at.forEach((q, i) => {
          const t = R.mortar.first + i * R.mortar.gap,
            clear = i === 0 || Math.hypot(q.x - fx, q.y - fy) > 40,
            x = clear ? q.x : fx - Math.cos(turn) * a.radius * 1.7,
            y = clear ? q.y : fy - Math.sin(turn) * a.radius * 1.7;
          if (!inWorld(x, y)) return;
          circle(state, x, y, a.radius, t, a.damage, e.id, 'mortar_shell');
          X[`x${i}`] = x;
          X[`y${i}`] = y;
          X[`t${i}`] = t;
        });
        release(state, e, a.strike);
      } else if (e.mode === 'strike' && over) rest(e, a.recover);
      else if (e.mode === 'recover' && over) endRest(e, a.cooldown);
      if (e.mode === 'move' || (X.px === undefined && e.mode === 'windup')) {
        X.px = p.x;
        X.py = p.y + PLAYER_FOOT_DY;
      }
      return;
    }
    case 'chain_warden': {
      const T = X.teth ?? 0;
      if (T > 0) {
        if (state.party && state.party.cur !== X.who) {
          // the one on the chain went down: let go and turn to the other
          X.teth = 0;
          pushEnemyEvent(state, 'enemy_strike', e, v.x, v.y, 'chain_snap');
          rest(e, a.recover);
          return;
        }
        X.teth = T - dt;
        e.aimX = v.x;
        e.aimY = v.y;
        const snapped = p.dashRemaining > 0 || dist > R.chain.snap || (X.hpAt ?? e.hp) - e.hp >= Math.max(R.chain.breakHit, e.maxHp * 0.16);
        if (snapped) {
          X.teth = 0;
          pushEnemyEvent(state, 'enemy_strike', e, v.x, v.y, 'chain_snap');
          rest(e, a.recover + 0.5);
        } else if (dist < R.chain.reel || X.teth <= 0) {
          X.teth = 0;
          X.slam = 1;
          cone(
            state,
            e.x,
            gy,
            R.chain.slam.r,
            Math.atan2(v.y, v.x),
            rad(R.chain.slam.arc),
            R.chain.slam.windup,
            R.chain.slam.dmg,
            e.id,
            'chain_slam',
          );
          begin(state, e, R.chain.slam.windup, v, 'chain_slam');
        } else slideMove(p, -v.x * R.chain.pull, -v.y * R.chain.pull, dt);
        return;
      }
      if (e.mode === 'move') {
        walk(e, state, dist < 120 ? -v.y * side(e) : v.x, dist < 120 ? v.x * side(e) : v.y, v, 1, dt);
        e.aimX = v.x;
        e.aimY = v.y;
        if (ready && attackSlotFree(state)) {
          X.locked = 0;
          X.slam = 0;
          begin(state, e, a.windup, v);
        }
      } else if (e.mode === 'windup') {
        if (!X.slam) {
          if (e.modeT > a.windup * 0.5) {
            e.aimX = v.x;
            e.aimY = v.y;
          } else if (!X.locked) {
            X.locked = 1;
            lane(
              state,
              e.x,
              gy,
              Math.atan2(e.aimY, e.aimX),
              a.range,
              a.radius * 2,
              Math.max(0.05, e.modeT),
              a.damage,
              e.id,
              'chain_hook',
              0.12,
            );
          }
        }
        if (over) {
          X.hook = X.slam ? 0 : 0.25;
          release(state, e, a.strike, X.slam ? 'chain_slam' : 'chain_hook');
        }
      } else if (e.mode === 'strike') {
        X.hook = Math.max(0, (X.hook ?? 0) - dt);
        const L = state.lastHit;
        if (X.hook > 0 && L?.src === 'chain_hook' && state.time - L.t < 0.2) {
          X.hook = 0;
          X.teth = R.chain.hold;
          X.who = L.who ?? 0;
          X.hpAt = e.hp;
          pushEnemyEvent(state, 'enemy_strike', e, v.x, v.y, 'chain_caught');
          return;
        }
        if (over) rest(e, a.recover);
      } else if (over) {
        X.slam = 0;
        endRest(e, a.cooldown);
      }
      return;
    }
    case 'shard_brood': {
      if (e.mode === 'move') {
        walk(e, state, v.x, v.y, v, 1, dt);
        e.aimX = v.x;
        e.aimY = v.y;
        if (ready && attackSlotFree(state)) {
          cone(state, e.x, gy, a.radius, Math.atan2(v.y, v.x), rad(86), a.windup, a.damage, e.id, 'brood_bite');
          begin(state, e, a.windup, v);
        }
      } else if (e.mode === 'windup' && over) release(state, e, a.strike);
      else if (e.mode === 'strike' && over) rest(e, a.recover);
      else if (e.mode === 'recover' && over) endRest(e, a.cooldown);
      return;
    }
    case 'shardling': {
      if (e.mode === 'intro') {
        slideMove(e, (X.vx ?? 0) * Math.max(0, e.modeT / R.brood.safe), (X.vy ?? 0) * Math.max(0, e.modeT / R.brood.safe), dt);
        if (over) e.mode = 'move';
      } else if (e.mode === 'move') {
        const wave = Math.sin(state.time * 4 + e.id * 1.7) * 0.6;
        walk(e, state, v.x - v.y * wave, v.y + v.x * wave, v, 1, dt);
        e.aimX = v.x;
        e.aimY = v.y;
        if (ready && attackSlotFree(state)) begin(state, e, a.windup, v);
      } else if (e.mode === 'windup' && over) release(state, e, a.strike);
      else if (e.mode === 'strike') {
        slideMove(e, e.aimX * a.speed, e.aimY * a.speed, dt);
        if (over) rest(e, a.recover);
      } else if (e.mode === 'recover' && over) endRest(e, a.cooldown);
      return;
    }
    case 'rift_burrower': {
      if (e.mode === 'move') {
        walk(e, state, dist < 150 ? -v.y * side(e) : v.x, dist < 150 ? v.x * side(e) : v.y, v, dist < 150 ? 0.6 : 1, dt);
        e.aimX = v.x;
        e.aimY = v.y;
        if (ready && attackSlotFree(state)) {
          X.up = 0;
          begin(state, e, a.windup, v);
        }
      } else if (e.mode === 'windup') {
        if (!over) return;
        if (X.up) {
          X.under = 0;
          X.up = 0;
          release(state, e, a.strike, 'burrow_up');
          return;
        }
        X.under = 1;
        e.mode = 'blink';
        e.modeT = R.burrow.most;
        pushEnemyEvent(state, 'enemy_strike', e, v.x, v.y, 'burrow_down');
      } else if (e.mode === 'blink') {
        e.modeT -= dt;
        const fy = p.y + PLAYER_FOOT_DY - groundDy(e.radius),
          tx = p.x - e.x,
          ty = fy - e.y,
          d = Math.hypot(tx, ty) || 1;
        if (d > 14 && e.modeT > 0) {
          e.x += (tx / d) * Math.min(d, a.speed * dt);
          e.y += (ty / d) * Math.min(d, a.speed * dt);
          e.aimX = tx / d;
          e.aimY = ty / d;
          return;
        }
        if (blocked(e.x, e.y, e.radius) || !inWorld(e.x, e.y)) freeSpot(e);
        X.up = 1;
        circle(state, e.x, e.y + groundDy(e.radius), a.radius, R.burrow.mark, a.damage, e.id, 'burrow_erupt');
        begin(state, e, R.burrow.mark, v, 'burrow_mark');
      } else if (e.mode === 'strike' && over) rest(e, a.recover);
      else if (e.mode === 'recover' && over) endRest(e, a.cooldown);
      return;
    }
    case 'pulse_mender': {
      const pal = state.enemies.find(o => o.id === X.link && o.hp > 0);
      if (e.stagger > 0.05 && (e.mode === 'windup' || e.mode === 'strike')) {
        if (X.link) pushEnemyEvent(state, 'enemy_strike', e, 0, 0, 'mend_cut');
        X.link = 0;
        sweep(state, e, ['mender_ring']);
        rest(e, a.recover);
        return;
      }
      if (e.mode === 'move') {
        const hurt = woundedAlly(state, e, a.range),
          shy = dist < 250,
          to = hurt && !shy ? norm(hurt.x - e.x, hurt.y - e.y) : null,
          gap = hurt ? Math.hypot(hurt.x - e.x, hurt.y - e.y) : 0;
        const mx = shy ? -v.x : to && gap > 150 ? to.x : -v.y * side(e),
          my = shy ? -v.y : to && gap > 150 ? to.y : v.x * side(e);
        walk(e, state, mx, my, v, shy ? 1 : to ? 0.9 : dist > 380 ? 1 : 0.5, dt);
        e.aimX = v.x;
        e.aimY = v.y;
        if (e.attackCd > 0) return;
        if (hurt) {
          X.link = hurt.id;
          X.given = 0;
          begin(state, e, a.windup, v, 'mend');
        } else if (dist < 130 && attackSlotFree(state)) {
          X.link = 0;
          circle(state, e.x, gy, a.radius, a.windup + 0.15, a.damage, e.id, 'mender_ring');
          begin(state, e, a.windup + 0.15, v);
        }
      } else if (e.mode === 'windup' && over) release(state, e, X.link ? a.strike : 0.3, X.link ? 'mend' : undefined);
      else if (e.mode === 'strike') {
        if (X.link && pal) {
          const give = Math.min(pal.maxHp - pal.hp, Math.min(R.mend.most, pal.maxHp * R.mend.perSecond) * dt);
          pal.hp += give;
          X.given = (X.given ?? 0) + give;
          if (pal.hp >= pal.maxHp - 0.01 || Math.hypot(pal.x - e.x, pal.y - e.y) > a.range * 1.25) e.modeT = 0;
        } else if (X.link) e.modeT = 0;
        if (e.modeT <= 0) {
          X.link = 0;
          rest(e, a.recover);
        }
      } else if (e.mode === 'recover' && over) endRest(e, a.cooldown);
      return;
    }
    case 'null_herald': {
      if ((X.dome ?? 0) > 0) {
        X.dome -= dt;
        X.toll = (X.toll ?? 0.8) - dt;
        if (X.toll <= 0 && X.dome > 0.9) {
          X.toll = R.dome.toll;
          circle(state, e.x, gy, R.dome.tollR, R.dome.tollWarn, a.damage, e.id, 'herald_toll');
          pushEnemyEvent(state, 'enemy_telegraph', e, e.aimX, e.aimY, 'herald_toll');
        }
        for (const o of state.enemies)
          if (o.hp > 0 && !isBoss(o.kind) && !o.part && Math.hypot(o.x - X.cx, o.y + groundDy(o.radius) - X.cy) <= a.radius) {
            ex(o).domeT = 0.12;
            ex(o).domeBy = e.id;
          }
        if (X.dome <= 0) {
          pushEnemyEvent(state, 'enemy_strike', e, 0, 0, 'dome_end');
          rest(e, a.recover);
        }
        return;
      }
      if (e.mode === 'move') {
        const k = dist > 300 ? 1 : dist < 140 ? 0.5 : 0.6;
        walk(e, state, dist > 300 ? v.x : -v.y * side(e), dist > 300 ? v.y : v.x * side(e), v, k, dt);
        e.aimX = v.x;
        e.aimY = v.y;
        if (ready && attackSlotFree(state)) {
          circle(state, e.x, gy, 70, a.windup, a.damage, e.id, 'herald_ring');
          begin(state, e, a.windup, v);
        }
      } else if (e.mode === 'windup' && over) {
        X.dome = R.dome.life;
        X.toll = 0.9;
        X.cx = e.x;
        X.cy = gy;
        release(state, e, a.strike, 'dome');
      } else if (e.mode === 'recover' && over) endRest(e, a.cooldown);
      return;
    }
  }
}
const norm = (x: number, y: number) => {
  const d = Math.hypot(x, y) || 1;
  return { x: x / d, y: y / d };
};
function freeSpot(e: Enemy) {
  for (let r = 24; r <= 200; r += 24)
    for (let k = 0; k < 8; k++) {
      const x = e.x + Math.cos(k * 0.785) * r,
        y = e.y + Math.sin(k * 0.785) * r;
      if (blocked(x, y, e.radius) || !inWorld(x, y)) continue;
      e.x = x;
      e.y = y;
      return;
    }
}
function woundedAlly(state: GameState, e: Enemy, range: number): Enemy | null {
  let best: Enemy | null = null,
    worst = 0.85;
  for (const o of state.enemies) {
    if (o === e || o.hp <= 0 || o.part || isBoss(o.kind) || o.kind === 'pulse_mender' || o.kind === 'halo_sigil' || o.kind === 'shardling')
      continue;
    const f = o.hp / o.maxHp;
    if (f >= worst || Math.hypot(o.x - e.x, o.y - e.y) > range) continue;
    if (state.enemies.some(m => m !== e && m.hp > 0 && m.kind === 'pulse_mender' && m.ex?.link === o.id)) continue;
    worst = f;
    best = o;
  }
  return best;
}

/** What the special rules make of a hit; `blocked` shows the shield spark. Null: the enemy cannot be reached at all (underground, or still hatching). */
export function riftArmor(state: GameState, e: Enemy, dmg: number): { dmg: number; blocked: boolean } | null {
  const X = e.ex;
  if (!X) return { dmg, blocked: false };
  if (X.under || (e.kind === 'shardling' && e.mode === 'intro')) return null;
  if (e.kind === 'rift_burrower' && e.mode === 'recover') dmg *= R.burrow.stunned;
  if ((X.domeT ?? 0) > 0) {
    const by = state.enemies.find(o => o.id === X.domeBy && o.hp > 0 && (o.ex?.dome ?? 0) > 0);
    if (by && !feetInCircle(state, by.ex!.cx, by.ex!.cy, ENEMIES.null_herald.attack.radius))
      return { dmg: dmg * R.dome.outside, blocked: true };
  }
  return { dmg, blocked: false };
}
/** The brood's last act: its eggs hatch and jump apart, safe for a moment so one blow cannot take the whole family. */
export function riftDeath(state: GameState, e: Enemy) {
  if (e.kind !== 'shard_brood') return;
  const d = ENEMIES.shardling,
    a0 = Math.atan2(e.y - state.player.y, e.x - state.player.x),
    hp = d.hp + Math.floor(state.time / 60) * d.hpPerMinute;
  for (let i = 0; i < R.brood.young && state.enemies.length < RULES.maxEnemies + 12; i++) {
    const a = a0 + (i - 1) * 1.15;
    const young = addEnemy(state, {
      kind: 'shardling',
      x: e.x,
      y: e.y,
      hp,
      maxHp: hp,
      radius: d.radius,
      speed: d.moveSpeed,
      damage: d.damage,
      touchCooldown: 0.6,
      attackCd: 0.7 + i * 0.35,
      aimX: Math.cos(a),
      aimY: Math.sin(a),
      ex: { vx: Math.cos(a) * 330, vy: Math.sin(a) * 330 },
    });
    young.mode = 'intro';
    young.modeT = R.brood.safe;
    pushEnemyEvent(state, 'enemy_strike', young, Math.cos(a), Math.sin(a), 'hatch');
  }
}
/** Marks that wear off when their source is gone. */
export function tickRiftMarks(state: GameState, dt: number) {
  for (const e of state.enemies)
    if (e.ex) {
      if ((e.ex.domeT ?? 0) > 0) e.ex.domeT -= dt;
      if ((e.ex.barrierT ?? 0) > 0) e.ex.barrierT -= dt;
    }
}
export const isRift = (e: Enemy) => isRiftKind(e.kind);
