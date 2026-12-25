/** B55 Fracture Odyssey: the headless journey director. A validated state machine (combat -> clear_pending -> exit_open -> exit_prompt -> sanctuary ->
 * route_select -> transferring -> combat, with the finale ending in the run's one victory), five objective families, side encounters, resonance
 * fragments, the Silent Archive detour and every command that advances any of it. No browser, image, sound or wall-clock dependency: the same seed,
 * choices and inputs always produce the same journey. */
import { castBusy } from './odysseyObjectives';
import { od$, say, stageRng, openNear, healAll, cur, inSlot, W, H, eachSlot, nSlots, standing, beginStage } from './odysseyStage';
import { RULES } from '../core/Rules';
import { isBoss } from '../content/enemies';
import { BOSSES } from '../content/bosses';
import { RELIC_IDS, type RelicId } from '../b22/relics';
import { isRivalId } from '../nemesis/rivals';
import type { RivalId } from '../nemesis/types';
import { REALM, RISK, SANCTUARY, makeNode, makeRivalNode, optionsAfter, type FinaleMod, type Realm, type StageNode } from '../odyssey/data';
import type { Decision, OdyResult } from '../odyssey/types';
import type { Enemy, GameState } from './GameState';
import { addPickup, pushEnemyEvent } from './EntityRegistry';
import { grantRelic, relicPool } from './B22Encounters';
import { eachFighter } from './CoopSystem';

/* ------------------------------------------------------------------ guardian and finale */
export function odysseyGuardianDown(s: GameState, boss: Enemy) {
  const od = od$(s),
    n = od.node,
    def = BOSSES[boss.kind as keyof typeof BOSSES],
    risk = RISK[n.risk];
  if (od.stage !== 'combat' && od.stage !== 'clear_pending') return;
  od.guardians.includes(n.guardian) || od.guardians.push(n.guardian);
  cur(od).guardianDown = true;
  cur(od).seconds = Math.round(od.combat);
  if (n.kind === 'primary' && n.realm) {
    const tok = REALM[n.realm].token;
    if (!od.resonance.includes(tok)) od.resonance.push(tok);
  }
  if (n.kind === 'secret') {
    if (isRivalId(n.guardian)) {
      od.rival.done = true;
      od.discoveries.push(`rival:${n.guardian}`);
    } else {
      od.archive.done = true;
      od.discoveries.push('archive:guardian');
    }
    eachFighter(s, 'in', () => {
      s.b22.relicWanted = true;
    });
  }
  od.stage = 'clear_pending';
  od.obj.phase = 'done';
  // one payment per guardian: a rare pick (plus the contract's bonus), a heal only on the steady contract, and the guardian's reward crystals
  s.bossReward += 1 + risk.bonusPicks;
  s.rewardAt = s.time + def.deathT + 0.8;
  if (risk.clearHeal > 0) healAll(s, risk.clearHeal);
  for (let i = 0; i < def.rewardOrbs && s.pickups.length < RULES.maxPickups; i++) {
    const a = (i / def.rewardOrbs) * Math.PI * 2 + 0.4,
      r = 50 + (i % 3) * 22;
    addPickup(s, { x: boss.x + Math.cos(a) * r, y: boss.y + Math.sin(a) * r, xp: def.rewardXp, age: 0, tier: 3 });
  }
  for (const e of s.enemies)
    if (e.hp > 0 && !isBoss(e.kind) && e !== boss) {
      e.hp = 0;
      pushEnemyEvent(s, 'enemy_death', e, e.aimX, e.aimY);
    }
  s.enemies = s.enemies.filter(e => e === boss || e.part?.of === boss.id);
  s.hazards = [];
  s.enemyShots = [];
  s.arenaHazard.nextAt = 1e9;
  s.spawnTimer = 1e9;
  const at = openNear(
    Math.min(W - 260, Math.max(260, boss.x * 0.6 + 1100 * 0.4)),
    Math.min(H - 260, Math.max(260, boss.y * 0.6 + 800 * 0.4)),
    90,
  );
  od.exit = { x: at.x, y: at.y, open: false, inside: false, since: s.time, cd: 0, settleT: 0 };
  say(
    s,
    'GUARDIAN FALLEN',
    n.kind === 'secret'
      ? isRivalId(n.guardian)
        ? 'The rival yields'
        : 'The Archive falls silent'
      : `${REALM[n.realm!]?.tokenName ?? 'Resonance'} gained`,
  );
}
export function odysseyFinaleDown(s: GameState) {
  const od = od$(s);
  od.stage = 'summary';
  od.guardians.includes(od.node.guardian) || od.guardians.push(od.node.guardian);
  cur(od).guardianDown = true;
  cur(od).seconds = Math.round(od.combat);
  od.obj.phase = 'done';
  od.result = odysseyResult(s, true);
}
/** The journey's summary (also used for defeat and abandonment): pure read of the authoritative state. */
function odysseyResult(s: GameState, won = s.phase === 'victory'): OdyResult {
  const od = od$(s),
    primaries = od.nodes.filter(n => n.kind === 'primary');
  return {
    won,
    seconds: Math.round(s.time),
    combat: Math.round(od.totalCombat),
    stages: od.journal.filter(j => j.guardianDown).length + (won ? 0 : 0),
    guardians: [...od.guardians],
    resonance: [...od.resonance],
    discoveries: [...new Set(od.discoveries)],
    archive: od.archive.done,
    route: primaries.map(n => n.realm!),
    mod: od.mod,
    entry: od.entry,
  };
}

/* ------------------------------------------------------------------ commands */
export function odysseyStay(s: GameState): boolean {
  const od = s.odyssey;
  if (od?.stage !== 'exit_prompt' || s.phase !== 'odyssey') return false;
  od.stage = 'exit_open';
  od.exit!.cd = 3;
  od.exit!.inside = true;
  s.phase = 'running';
  return true;
}
export function odysseyDepart(s: GameState): boolean {
  const od = s.odyssey;
  if (od?.stage !== 'exit_prompt' || s.phase !== 'odyssey') return false;
  eachSlot(s, () => {
    if (castBusy(s)) {
      s.cast = null;
      s.hx.act = null;
      s.b22.ult.act = null;
      s.player.dashRemaining = 0;
    }
  }); // a bounded fallback: nothing committed can outlive the exit
  s.pickups = [];
  s.hazards = [];
  s.enemyShots = [];
  if (od.node.kind === 'secret') return openRoute(s);
  od.stage = 'sanctuary';
  od.decision = sanctuaryDecision(s);
  return true;
}
function sanctuaryDecision(s: GameState): Decision {
  const od = od$(s),
    rng = stageRng(od, 'sanctuary'),
    offers: string[][] = [];
  for (let i = 0; i < nSlots(s); i++) {
    const down = s.party ? !standing(s, i) : false;
    if (down) {
      offers.push(['revive']);
      continue;
    }
    const o: string[] = [];
    inSlot(s, i, () => {
      if (!s.run.noRegen) o.push('heal');
      o.push('drive');
      const pool = relicPool(s)
        .filter(r => !s.b22.relics.includes(r))
        .slice();
      for (let k = 0; k < 3 && pool.length; k++) o.push(`relic:${pool.splice(rng.int(pool.length), 1)[0]}`);
    });
    offers.push(o);
  }
  return {
    id: `${od.ix}:sanctuary`,
    kind: 'sanctuary',
    epoch: od.ix,
    offers,
    picks: offers.map(() => null),
    votes: offers.map(() => null),
    t: -1,
    limit: s.party?.mode === 'online' ? SANCTUARY.timeoutOnline : 0,
    resolved: '',
    note: '',
  };
}
export const healFraction = (s: GameState) => (od$(s).node.risk === 'steady' ? SANCTUARY.healSteady : SANCTUARY.heal);
/** Applies one sanctuary choice to one fighter, once per visit. Returns false for anything stale, duplicate, unauthorised or not on that fighter's offer. */
export function odysseyPick(s: GameState, slot: number, choice: string, epoch: number): boolean {
  const od = s.odyssey,
    d = od?.decision;
  if (!od || !d || d.kind !== 'sanctuary' || od.stage !== 'sanctuary' || s.phase !== 'odyssey' || epoch !== od.ix || d.epoch !== od.ix)
    return false;
  if (!Number.isInteger(slot) || slot < 0 || slot >= d.picks.length || d.picks[slot] !== null || !d.offers[slot].includes(choice))
    return false;
  const key = `${od.ix}:${slot}`;
  if (od.claimed.includes(key)) return false;
  applyChoice(s, slot, choice);
  od.claimed.push(key);
  d.picks[slot] = choice;
  if (d.picks.every(p => p !== null)) openRoute(s);
  return true;
}
function applyChoice(s: GameState, slot: number, choice: string) {
  const od = od$(s);
  inSlot(s, slot, () => {
    const p = s.player;
    if (choice === 'heal') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * healFraction(s));
    else if (choice === 'drive') p.drive = Math.min(100, p.drive + SANCTUARY.drive);
    else if (choice.startsWith('relic:')) {
      const id = choice.slice(6) as RelicId;
      if (RELIC_IDS.includes(id)) grantRelic(s, id);
    } else if (choice === 'revive' && s.party) {
      const dn = s.party.slots[slot].down;
      dn.downed = false;
      dn.out = false;
      dn.hold = 0;
      dn.t = 0;
      p.hp = Math.max(1, p.maxHp * 0.35);
      p.invulnerable = 2;
    }
  });
  od.discoveries.push(`pick:${choice.split(':')[0]}`);
}
const MOD_BY_TOKEN: Record<string, FinaleMod> = Object.fromEntries(
  (Object.keys(REALM) as Realm[]).map(r => [REALM[r].token, REALM[r].finale]),
);
function routeIds(s: GameState): string[] {
  const od = od$(s),
    prim = od.nodes.filter(n => n.kind === 'primary');
  let opts: string[];
  if (od.resume) return od.resume.slice();
  if (prim.length >= 3) opts = od.resonance.map(t => `seam:${MOD_BY_TOKEN[t]}`);
  else opts = optionsAfter(prim.map(n => n.realm!));
  if (od.archive.offered && !od.archive.entered && !od.archive.done) opts.push('archive');
  if (od.rival.offered && !od.rival.entered && !od.rival.done) opts.push(`rival:${od.rival.id}`);
  return opts;
}
function openRoute(s: GameState): boolean {
  const od = od$(s),
    ids = routeIds(s);
  od.stage = 'route_select';
  od.decision = {
    id: `${od.ix}:route`,
    kind: 'route',
    epoch: od.ix,
    offers: Array.from({ length: nSlots(s) }, () => ids),
    picks: ids.length ? Array.from({ length: nSlots(s) }, () => null) : [],
    votes: Array.from({ length: nSlots(s) }, () => null),
    t: -1,
    limit: nSlots(s) > 1 ? SANCTUARY.voteSeconds : 0,
    resolved: '',
    note: '',
  };
  return true;
}
export function odysseyVote(s: GameState, slot: number, option: string, epoch: number): boolean {
  const od = s.odyssey,
    d = od?.decision;
  if (!od || !d || d.kind !== 'route' || od.stage !== 'route_select' || s.phase !== 'odyssey' || epoch !== od.ix || d.epoch !== od.ix)
    return false;
  if (!Number.isInteger(slot) || slot < 0 || slot >= d.votes.length || !d.offers[slot].includes(option)) return false;
  d.votes[slot] = option;
  if (d.t < 0) d.t = 0;
  tryResolveRoute(s, false);
  return true;
}
export function odysseyAbstain(s: GameState, slot: number): boolean {
  const od = s.odyssey,
    d = od?.decision;
  if (!od || !d || d.kind !== 'route' || od.stage !== 'route_select' || slot < 0 || slot >= d.votes.length) return false;
  d.votes[slot] = 'abstain';
  if (d.t < 0) d.t = 0;
  tryResolveRoute(s, false);
  return true;
}
/** Everyone agreed: confirm now. Different votes wait for the visible timer, then the host's vote wins; an abstainer defers to the other; nobody voting picks the labelled default. */
function tryResolveRoute(s: GameState, timedOut: boolean) {
  const od = od$(s),
    d = od.decision!;
  if (d?.kind !== 'route' || od.stage !== 'route_select') return;
  const cast = d.votes.filter((v): v is string => !!v && v !== 'abstain'),
    all = d.votes.every(v => v !== null),
    distinct = [...new Set(cast)];
  let pick: string | null = null,
    how = '';
  if (all && distinct.length === 1) {
    pick = distinct[0];
    how = cast.length > 1 ? 'agreed' : 'chosen';
  } else if (all && distinct.length === 0) {
    pick = d.offers[0][0];
    how = 'no vote: default route';
  } else if (timedOut) {
    if (d.votes[0] && d.votes[0] !== 'abstain') {
      pick = d.votes[0];
      how = 'host vote';
    } else if (cast.length) {
      pick = cast[0];
      how = 'partner vote';
    } else {
      pick = d.offers[0][0];
      how = 'no vote: default route';
    }
  }
  if (!pick) return;
  d.resolved = pick;
  d.note = how;
  startNext(s, pick);
}
function startNext(s: GameState, id: string) {
  const od = od$(s),
    prim = od.nodes.filter(n => n.kind === 'primary');
  let node: StageNode;
  if (id === 'archive') {
    od.resume = routeIds(s).filter(x => x !== 'archive');
    od.archive.entered = true;
    node = makeNode(od.root, od.ix + 1, 'archive');
  } else if (id.startsWith('rival:') && od.rival.offered && !od.rival.entered && !od.rival.done) {
    od.resume = routeIds(s).filter(x => !x.startsWith('rival:'));
    od.rival.entered = true;
    node = makeRivalNode(od.root, od.ix + 1, od.rival.id as RivalId);
  } else if (id.startsWith('seam:')) {
    od.resume = null;
    node = makeNode(od.root, od.ix + 1, 'seam', { mod: id.slice(5) as FinaleMod });
  } else {
    const opts = (od.resume as Realm[] | null) ?? optionsAfter(prim.map(n => n.realm!));
    od.resume = null;
    node = makeNode(od.root, od.ix + 1, id as Realm, { options: opts });
  }
  beginStage(s, node);
}
export function odysseyReady(s: GameState, slot: number, epoch: number): boolean {
  const od = s.odyssey;
  if (od?.stage !== 'transferring' || s.phase !== 'odyssey' || epoch !== od.ix || slot < 0 || slot >= od.ready.length || od.ready[slot])
    return false;
  od.ready[slot] = true;
  if (od.ready.every(Boolean)) beginCombat(s);
  return true;
}
function beginCombat(s: GameState) {
  const od = od$(s);
  od.stage = 'combat';
  s.phase = 'running';
  s.spawnTimer = Math.max(s.spawnTimer, od.grace);
  od.ready = od.ready.map(() => true);
  od.readyLeft = 0;
}
/** Frozen-world housekeeping (phase 'odyssey'): vote timers, the online sanctuary timeout and the bounded transfer handshake. */
export function stepOdysseyIdle(s: GameState, dt: number) {
  const od = s.odyssey;
  if (!od) return;
  const d = od.decision;
  if (od.stage === 'route_select' && d && d.t >= 0 && d.limit > 0) {
    d.t += dt;
    if (d.t >= d.limit) tryResolveRoute(s, true);
  } else if (od.stage === 'sanctuary' && d && d.limit > 0) {
    if (d.t < 0) d.t = 0;
    d.t += dt;
    if (d.t >= d.limit) {
      for (let i = 0; i < d.picks.length; i++)
        if (d.picks[i] === null) {
          const dflt = d.offers[i].includes('heal') ? 'heal' : d.offers[i][0];
          d.note = 'timed out: default recovery';
          odysseyPick(s, i, dflt, od.ix);
        }
    }
  } else if (od.stage === 'transferring') {
    od.readyLeft -= dt;
    if (od.readyLeft <= 0) beginCombat(s);
  }
}
