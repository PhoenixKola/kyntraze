import { techDamage, techEvade, techFinishes, techHurt, techKill, techLanded } from './techniques';
import { riftArmor, riftDeath } from './RiftEnemies';
import { countKill } from './Streak';
import { installDamageRules } from './damage';
import { kaiFinish } from './kaiFinish';
import { noteDealt } from './dealt';
import { noteHurt } from './toll';
import { rivalHurt, nemesisDefeated, rivalDamage } from './Nemesis';
import { masteryParry, masteryRefused } from './mastery/hooks';
import type { Enemy, GameState } from './GameState';
import { hasOverdrive, overdriveOf } from './HeroOverdrive';
import { lfMul } from './lfHooks';
import { OD } from '../content/kaiCombat';
import { odGain } from './KaiCombat';
import { distanceSquared } from '../core/Math';
import { ENEMIES, isBoss, isRival, type BossKind } from '../content/enemies';
import { BOSSES } from '../content/bosses';
import { addPickup, pushEnemyEvent } from './EntityRegistry';
import { RULES } from '../core/Rules';
import { interruptOnHit } from './castControl';
import { slideMove } from './CollisionSystem';
import { tryPerfectEvasion } from './ApexSystem';
import { ASCEND, HERO_KIT } from '../content/heroKits';
import { behaviorOf } from './bosses/runner';
import { stepById } from '../b22/plan';
import { MODIFIER_RULES } from '../b22/challenges';
import { b22PostDamage, b22PreDamage, type HitOpts } from './B22Hooks';
import { noteBossKill } from './B22Mastery';
import { wardFactor, bondBossDown } from './BondRun';
import { vexIntercept } from './VexSystem';
import { vexFormIntercept } from './vexAbilities';
import { perfectDodge } from './perfectDodge';
import { downFighter, eachFighter, eachTarget } from './CoopSystem';
import { odysseyFinaleDown, odysseyGuardianDown } from './OdysseySystem';

/** `src` names what hurt Kai (contact, lunge, dash, ram, slam, bolt, orb, rupture, sweep, rush, prism, ...) so feedback and tests can tell a telegraphed ability from body contact. */
/** `by`: the id of whoever really struck, where `owner` stands in for something else (a parry's view of an ownerless shot); only the results screen uses it. */
export function damagePlayer(
  state: GameState,
  damage: number,
  src = 'contact',
  from?: { x: number; y: number },
  owner?: number,
  by = owner,
): boolean {
  const p = state.player;
  if (p.invulnerable > 0 || state.phase !== 'running' || (state.party && p.hp <= 0)) {
    if (p.invulnerable > 0) {
      masteryRefused(state, src, owner ?? state.lastHazardOwner);
      perfectDodge(state, src);
      techEvade(state, src);
    }
    return false;
  }
  if (state.hero === 'vex') {
    // B22: Parry Halo. A hit in the perfect window is refused and answered; a late hit is only softened. Arena hazards (owner 0) are never parryable.
    const g =
      vexIntercept(state, damage, from, owner ?? state.lastHazardOwner) ??
      vexFormIntercept(state, damage, from, owner ?? state.lastHazardOwner);
    if (g) {
      if (g.parried) {
        p.invulnerable = Math.max(p.invulnerable, 0.25);
        masteryParry(state);
        return false;
      }
      damage = g.dmg;
    }
  }
  if (p.form === 3 && p.evadeCooldown <= 0) {
    // B13 Perfect Evasion: the nearest attacker is the threat Kai reads; one hit refused, then a cooldown
    let from: { x: number; y: number } | undefined,
      best = Infinity;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
      if (d < best) {
        best = d;
        from = e;
      }
    }
    if (tryPerfectEvasion(state, from)) return false;
  }
  const had = p.hp;
  p.hp = Math.max(
    0,
    p.hp -
      Math.max(0, damage) *
        wardFactor(state, damage) *
        state.mods.armor *
        state.run.damageTakenMult *
        lfMul(state, 'taken') *
        (state.b22.dawnT > 0 ? 0.65 : 1),
  );
  p.invulnerable = RULES.contactInvulnerability;
  state.b22.bossHurt = true;
  state.lastHit = state.party ? { src, t: state.time, who: state.party.cur } : { src, t: state.time };
  noteHurt(state, had - p.hp, src, by);
  techHurt(state);
  if (state.nem) rivalHurt(state);
  state.impacts.push({ id: state.nextId++, kind: 'hurt', x: p.x, y: p.y, ttl: 0.4, life: 0.4, heavy: damage >= 20 });
  interruptOnHit(state);
  if (p.hp <= 0 && state.mods.revive > 0) {
    // Second Wind: the killing blow is refused once, with a protective grace window and a ring that shoves the crowd back
    state.mods.revive--;
    p.hp = p.maxHp * 0.5;
    p.invulnerable = 2.5;
    state.reviveAt = state.time;
    state.impacts.push({ id: state.nextId++, kind: 'revive', x: p.x, y: p.y, ttl: 0.6, life: 0.6 });
    for (const e of state.enemies)
      if (e.hp > 0 && !isBoss(e.kind) && distanceSquared(p.x, p.y, e.x, e.y) < 220 ** 2) {
        const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
        slideMove(e, ((e.x - p.x) / d) * 900, ((e.y - p.y) / d) * 900, 0.2);
      }
  }
  if (p.hp <= 0) {
    if (state.party) downFighter(state);
    else state.phase = 'dead';
  }
  return true;
}

/** The shield is up while the carrier walks, braces and rams; it drops during recovery (the punish window). */
const shieldUp = (e: Enemy) => e.mode !== 'recover' && e.mode !== 'intro';
/** Frontal test on the horizontal facing the sprite shows (aimX sign): within `arc` degrees of that facing. */
function shieldFaces(state: GameState, e: Enemy, arcDeg: number): boolean {
  const dx = state.player.x - e.x,
    dy = state.player.y - e.y,
    d = Math.hypot(dx, dy);
  if (d < 1) return true;
  const f = e.aimX >= 0 ? 1 : -1;
  return dx * f >= d * Math.cos((arcDeg * Math.PI) / 180);
}

/** Too heavy to be knocked out of step by an ordinary hit. */
const STEADY: ReadonlySet<string> = new Set(['citadel_bulwark', 'cinder_mortar', 'null_herald']);
/** Kills are worth more as the run goes on: the late game thins out (boss mob caps, tougher enemies) but the level-up cadence holds. */
export const xpTimeScale = (t: number) => 1 + t / 400;
export function damageEnemy(state: GameState, enemy: Enemy, damage: number, opts?: HitOpts): boolean {
  if (enemy.hp <= 0) return false;
  if (state.lf) damage *= lfMul(state, 'dmg'); // B31B: a shrine bargain / event boon on the attacker
  if (hasOverdrive(state.hero) && state.player.odT > 0) damage *= overdriveOf(state.hero)?.dmgMul ?? OD.dmgMul; // Primal Overdrive (Ren's Crimson Nine-Tailed Fox shares the reference +25%)
  if (enemy.ai?.invuln) return false;
  let dmg = Math.max(0, damage),
    blocked = false;
  const boss = isBoss(enemy.kind);
  if (boss) {
    const def = BOSSES[enemy.kind as BossKind];
    if (enemy.part && state.party && enemy.part.role === 'anchor') {
      // B22.6 co-op rule A: a Sovereign anchor is LINKED: one fighter can deal at most 60% of its health, the rest must come from the partner
      const k = `d${state.party.cur}`,
        ex = (enemy.ex ??= {}),
        room = Math.max(0, enemy.maxHp * 0.6 - (ex[k] ?? 0));
      dmg = Math.min(dmg, room);
      ex[k] = (ex[k] ?? 0) + dmg;
      if (dmg <= 0) return false;
    }
    if (!enemy.part && isRival(enemy.kind)) {
      dmg = rivalDamage(state, enemy, dmg, opts);
      if (dmg <= 0) return false;
    } // B67: stance, protection and assist interrupts
    if (!enemy.part) {
      const beh = behaviorOf(enemy.kind);
      if (beh?.onDamage) dmg = beh.onDamage(state, enemy, dmg, opts); // B22 bosses route / refuse / reflect here
      if (dmg <= 0) return false;
      if (enemy.ai?.exposed) dmg *= 1 + def.exposedBonus;
      else dmg *= def.armor ?? 1; // armour (B22 bosses only; classic = 1)
    }
  } else {
    const sh = ENEMIES[enemy.kind as keyof typeof ENEMIES].shield;
    if (sh && !opts?.area && shieldUp(enemy) && !((enemy.ex?.broken ?? 0) > 0) && shieldFaces(state, enemy, sh.arc)) {
      dmg *= 1 - sh.reduction;
      blocked = true;
      if (state.time - (enemy.blockT ?? -1) > 0.12) {
        enemy.blockT = state.time;
        pushEnemyEvent(state, 'enemy_block', enemy, enemy.aimX >= 0 ? 1 : -1, 0);
      }
    }
    const bx = enemy.ex; // Citadel Bulwark barrier: ordinary allies under it take far less from the barrier's side
    if (bx && (bx.barrierT ?? 0) > 0 && !opts?.area) {
      const b = state.enemies.find(o => o.id === bx.barrier && o.hp > 0);
      if (b && (state.player.x - enemy.x) * (b.aimX >= 0 ? 1 : -1) > 0) {
        dmg *= 0.3;
        blocked = true;
      }
    }
    if (enemy.kind === 'phase_harrier' && enemy.mode === 'recover') dmg *= 1.25; // left open after its strike
    const rift = riftArmor(state, enemy, dmg);
    if (!rift) return false;
    dmg = rift.dmg;
    blocked ||= rift.blocked;
  }
  dmg = b22PreDamage(state, enemy, dmg, opts) * techDamage(state, enemy, opts);
  const had = enemy.hp;
  enemy.hp = Math.max(0, enemy.hp - dmg);
  if (techFinishes(state, enemy, opts)) enemy.hp = 0;
  noteDealt(state, had - enemy.hp, opts);
  if (dmg > 0 && !enemy.part && !opts?.noOd) odGain(state);
  state.impacts.push({
    id: state.nextId++,
    kind: blocked ? 'block' : 'hit',
    x: enemy.x,
    y: enemy.y,
    ttl: 0.16,
    life: 0.16,
    boss,
    heavy: !blocked && (dmg >= 30 || (boss && !!enemy.ai?.exposed)),
    kill: enemy.hp <= 0,
    dmg: Math.round(dmg),
    eid: enemy.id,
  });
  b22PostDamage(state, enemy, dmg, opts);
  techLanded(state, enemy, opts);
  if (enemy.part) {
    const core = state.enemies.find(c => c.id === enemy.part!.of);
    if (core) behaviorOf(core.kind)?.onPartHit?.(state, core, enemy, dmg);
  }
  if (enemy.hp > 0) {
    if (boss) {
      if (state.time - (enemy.blockT ?? -1) > 0.35) {
        enemy.blockT = state.time;
        pushEnemyEvent(state, 'enemy_hurt', enemy, 0, 0);
      }
    } else if (enemy.kind !== 'bruiser' && enemy.kind !== 'aegis' && !STEADY.has(enemy.kind)) enemy.stagger = 0.12;
    return false;
  }
  pushEnemyEvent(state, 'enemy_death', enemy, enemy.aimX, enemy.aimY, boss && !enemy.part ? 'boss' : enemy.part ? 'part' : undefined);
  if (!enemy.part && !opts?.noOd) odGain(state, true);
  if (enemy.part) {
    partDestroyed(state, enemy);
    return true;
  }
  const kaiKill = boss && state.hero === 'kai'; // Pass D4: Kai's boss kills carry their provenance in one kai_finish event (after the outcome) instead of the form-only finisher events
  if (boss && !kaiKill && state.player.form === 3)
    state.abilityEvents.push({ id: state.nextId++, kind: 'finisher3', x: enemy.x, y: enemy.y, n: enemy.kind === 'seraph' ? 1 : 0 }); // B13: the silver finisher
  else if (boss && !kaiKill && state.player.form === 2)
    state.abilityEvents.push({ id: state.nextId++, kind: 'finisher', x: enemy.x, y: enemy.y, n: enemy.kind === 'seraph' ? 1 : 0 }); // B12: Kai delivered the boss's last blow in Cometheart
  if (enemy.kind !== 'halo_sigil') {
    state.kills++;
    countKill(state);
    if (state.player.form === 0) state.player.drive = Math.min(100, state.player.drive + 8 * state.mods.driveGain);
  }
  if (boss) {
    bossDefeated(state, enemy);
    if (kaiKill) kaiFinish(state, enemy, opts);
    return true;
  }
  techKill(state, enemy);
  riftDeath(state, enemy);
  const d = ENEMIES[enemy.kind as keyof typeof ENEMIES];
  if (d.xp > 0 && state.pickups.length < RULES.maxPickups)
    addPickup(state, {
      x: enemy.x,
      y: enemy.y,
      xp:
        (Math.round(d.xp * xpTimeScale(state.time) * 10) / 10) *
        (state.plan.modifiers.includes('guardians_burden') && d.shield ? MODIFIER_RULES.burden.xp : 1),
      age: 0,
      tier: d.elite ? 2 : d.xp >= 3 ? 1 : 0,
    });
  return true;
}
/** A multi-part boss part or an illusion died: the core's behaviour reacts (shield drop, harmony break, phase advance); nothing here ends the fight. */
function partDestroyed(state: GameState, part: Enemy) {
  const core = state.enemies.find(c => c.id === part.part!.of);
  if (part.part!.role !== 'decoy') state.kills++;
  if (core) behaviorOf(core.kind)?.onPartDeath?.(state, core, part);
  if (part.part!.role !== 'decoy' && state.pickups.length < RULES.maxPickups)
    addPickup(state, { x: part.x, y: part.y, xp: 4, age: 0, tier: 2 });
}

/** Victory: the finale boss fell while Kai was still standing. Everything hostile is gone on the same tick, so nothing can hurt Kai afterwards (the sim stops stepping in this phase). */
export function winRun(state: GameState) {
  if (state.phase !== 'running') return;
  state.phase = 'victory';
  state.victoryAt = state.time;
  state.hazards = [];
  state.enemyShots = [];
  state.arenaHazard.nextAt = 1e9;
  for (const e of state.enemies)
    if (e.hp > 0 && !isBoss(e.kind)) {
      e.hp = 0;
      pushEnemyEvent(state, 'enemy_death', e, e.aimX, e.aimY);
    }
  state.enemies = []; // the boss's death event has already fired; the renderer plays its ghost, nothing stays in the frozen sim
}
/** Classic unlocks belong to everyone who was in the run. The Warden opens each fighter's next form at once with a full Drive; the Seraph earns the last form for the NEXT run (never mid-run). */
function unlockForms(state: GameState, boss: Enemy, final: boolean) {
  const opened: { id: 'ascend' | 'cometheart'; name: string }[] = [];
  eachFighter(state, 'all', () => {
    const h = state.hero;
    if (boss.kind === ASCEND.unlockBoss) {
      if (h === 'kai') {
        if (state.cometUnlocked) return;
        state.cometUnlocked = true;
        state.cometUnlockedNow = true;
        opened.push({ id: 'cometheart', name: 'COMETHEART' });
      } else {
        if (h === 'vex' ? state.b22.vex.forms[0] : state.heroFormUnlocked) return;
        if (h === 'vex') state.b22.vex.forms[0] = true;
        state.heroFormUnlocked = true;
        state.heroFormUnlockedNow = true;
        opened.push({ id: 'ascend', name: h === 'vex' ? 'RIFTBOUND' : HERO_KIT[h].form.toUpperCase() });
      }
      state.player.drive = 100;
    } else if (final && boss.kind === 'seraph') {
      if (h === 'kai') {
        if (!state.apexUnlocked) state.apexUnlockedNow = true;
      } else if (h === 'vex' || !state.heroFormUnlocked) return;
      else if (h === 'ren') {
        if (!state.renF2) state.renF2Now = true;
      } else if (h === 'sora') {
        if (!state.soraF2) state.soraF2Now = true;
      } else if (state.earnedStage < 2) state.earnedNow = 2;
    }
  });
  if (!opened.length) return;
  const names = [...new Set(opened.map(o => o.name))],
    comet = names.length === 1 && opened[0].id === 'cometheart';
  state.announce = {
    id: opened[0].id,
    text: `${names.join(' + ')} UNLOCKED`,
    sub: comet ? 'Full Drive + F awakens Form II' : 'Full Drive + F awakens your transformation',
    at: state.time + 2.5,
  };
}
/** A boss fell. The run plan decides what that means: a heal + pick (Warden, boss-rush legs, endless), the end of the run (the plan's final step), nothing special. Classic unlocks (Cometheart, Stillfire, hero forms) fire only on the Classic plan. */
function bossDefeated(state: GameState, boss: Enemy) {
  if (isRival(boss.kind)) nemesisDefeated(state, boss);
  const def = BOSSES[boss.kind as BossKind],
    plan = state.plan,
    stepId = boss.stepId ?? boss.kind,
    step = stepById(plan, stepId);
  behaviorOf(boss.kind)?.onDeath?.(state, boss);
  state.hazards = state.hazards.filter(h => h.owner !== boss.id);
  state.enemyShots = state.enemyShots.filter(s => s.kind !== 'prism' && s.owner !== boss.id);
  state.bossesDefeated++;
  state.lastBossDefeatAt = state.time;
  state.encounter.doneAt[stepId] = state.time;
  eachFighter(state, 'in', () => noteBossKill(state, boss));
  bondBossDown(state, boss.kind);
  if (plan.unlocks) unlockForms(state, boss, !!step?.ends);
  pushEnemyEvent(state, 'boss_defeated', boss, 0, 0, boss.kind);
  if (state.odyssey && !step?.ends) {
    odysseyGuardianDown(state, boss);
    return;
  } // B55: an intermediate guardian clears the stage; it never runs the run's result logic
  if (state.odyssey && step?.ends) odysseyFinaleDown(state);
  if (step?.ends || step?.reward === 'victory') {
    if (state.phase === 'running') winRun(state);
    return;
  }
  // the mid-run payoff: a heal now, then a guaranteed Rare-or-better pick once the death animation has played
  const heal = plan.mode === 'boss_rush' ? plan.interHeal : 0.4;
  eachTarget(state, () => {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + state.player.maxHp * heal);
  });
  state.bossReward++;
  state.rewardAt = state.time + def.deathT + 0.8;
  if (step?.reward === 'relic')
    eachFighter(state, 'in', () => {
      state.b22.relicWanted = true;
    });
  for (let i = 0; i < def.rewardOrbs && state.pickups.length < RULES.maxPickups; i++) {
    const a = (i / def.rewardOrbs) * Math.PI * 2 + 0.4,
      r = 50 + (i % 3) * 22;
    addPickup(state, { x: boss.x + Math.cos(a) * r, y: boss.y + Math.sin(a) * r, xp: def.rewardXp, age: 0, tier: 3 });
  }
}

/** Body contact is a threat while an enemy walks (move) or is open (recover). It is suppressed during the telegraph (windup) and during non-contact strikes (slam, shots), because those attacks carry their own damage: no double hit. Lunge/dash/ram/rush strikes hurt on contact with the attack's damage. */
export function contactDamage(e: Enemy): { dmg: number; src: string } | null {
  if (e.lift) return null; // B69: a foe held in the air cannot touch anyone
  if (e.mode === 'windup' || e.mode === 'intro' || e.mode === 'phase' || e.mode === 'blink') return null;
  if (isBoss(e.kind)) {
    if (e.mode === 'strike') return null; // boss strikes hurt through their own ground-plane checks
    const c = BOSSES[e.kind as BossKind].contact;
    return c > 0 ? { dmg: c, src: 'contact' } : null;
  }
  const a = ENEMIES[e.kind as keyof typeof ENEMIES].attack;
  if (e.mode === 'strike')
    return a.kind === 'lunge' || a.kind === 'dash' || a.kind === 'barrier'
      ? { dmg: a.damage, src: e.kind === 'aegis' ? 'ram' : a.kind === 'barrier' ? 'shove' : a.kind }
      : null;
  return { dmg: e.damage, src: 'contact' };
}

export function updateContactDamage(state: GameState) {
  const p = state.player;
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0 || enemy.touchCooldown > 0) continue;
    if (distanceSquared(p.x, p.y, enemy.x, enemy.y) < (p.radius + enemy.radius - 4) ** 2) {
      const c = contactDamage(enemy);
      if (!c) continue;
      if (damagePlayer(state, c.dmg, c.src, enemy, enemy.id)) enemy.touchCooldown = 0.85;
      if (state.phase === 'dead') return;
    }
  }
}
installDamageRules({ damageEnemy, damagePlayer });
