import { nemesisAbort } from './Nemesis';
import { Rng } from '../core/random';
import { registerAstra } from './astraRegister';
import { RULES } from '../core/Rules';
import { makeState, type GameState, type InputState } from './GameState';
import { movePlayer } from './MovementSystem';
import { moveEnemies, updateEnemyShots, updateHazards } from './EnemyAiSystem';
import { updateDirector } from './EnemyDirector';
import { updateAutoWeapon, activateQ } from './WeaponSystem';
import { updateContactDamage } from './CombatSystem';
import { collectPickups, partyMagnet } from './PickupSystem';
import { applyUpgrade, createOffer, gainXp } from './UpgradeSystem';
import { formRecordId, activateForm, finishReveal, formInput, updateCinema, updateSelector } from './FormSystem';
import { updateDrive } from './DriveSystem';
import { pruneDeadEntities } from './EntityRegistry';
import type { UpgradeId } from '../content/upgrades';
import { startAbility, updateAbilities, trackAim } from './AbilitySystem';
import { kaiCombatInput, formShiftInput } from './KaiCombat';
import { updateHero } from './HeroSystem';
import { gradeRun } from './GameTelemetry';
import { updateArenaHazards } from './ArenaHazards';
import { setActiveArena } from './CollisionSystem';
import { stepOdysseyIdle, odysseyDepart, odysseyStay, odysseyPick, odysseyVote, odysseyReady, odysseyAbstain } from './OdysseySystem';
import { updateOdyssey } from './odysseyObjectives';
import { initOdyssey } from './odysseyStage';
import type { ArenaId } from '../content/arenas';
import { applyRunConfig, NO_CONFIG, type RunConfig, type RunConfig as RunCfg } from './RunConfig';
import { updateB22, beginEndlessLeg, continueEndless, extractNow } from './B22Tick';
import { openRoom, updateRoom } from './practiceRoom';
import { chooseBranch, chooseLegendary, dueBranch, offerBranch, offerLegendary, onCast } from './BranchSystem';
import { startUltimate, ultReady } from './UltimateSystem';
import { chooseRelic, offerRelic } from './B22Encounters';
import type { BranchId } from '../b22/branches';
import type { LegendaryId } from '../b22/legendary';
import type { RelicId } from '../b22/relics';
import { startLiving, updateLiving } from './LivingFractures';
import { updateFamiliar } from './Familiar';
import { registerBondArts } from './BondArts';
import {
  createParty,
  inSlot,
  queueSurplusLevels,
  queueTurns,
  standing,
  swapTo,
  tether,
  updateRevives,
  type Edge,
  type Slot,
} from './CoopSystem';
import { resolveCoop } from './CoopCombos';
/** Seconds a refused Q / E / R press stays armed (B20). */
export const ABILITY_BUFFER = 0.2;
/** V is a hold/release technique; a press refused only because another cast, a dash or a cooldown is about to end used to be lost (the edge was already consumed). It is now retried for V_BUFFER seconds, even if the key was already released (a tap then releases at the minimum hold). */
const V_BUFFER = 0.3;
function stepV(
  s: GameState,
  input: InputState,
  prev: { sig: boolean; od: boolean },
  bf: { v: number },
  dt: number,
): { sig: boolean; od: boolean } {
  const before = s.cast ?? s.hx.act ?? null,
    retry = bf.v > 0 && !input.sigAbort,
    press = !!(input.sig || input.sigHeld) && !prev.sig;
  const k = kaiCombatInput(s, retry ? { ...input, sig: true } : input, retry ? { ...prev, sig: false } : prev);
  const started = (s.cast ?? s.hx.act ?? null) !== before;
  bf.v = input.sigAbort || started ? 0 : press ? V_BUFFER : retry ? Math.max(0, bf.v - dt) : 0;
  return k;
}
import { techTick } from './techniques';
import { masteryLinkCast, updateLifts, updateMastery } from './mastery/hooks';
const recordForm = (s: GameState) => {
  const f = s.player.form,
    id = formRecordId(s.hero, f);
  if (f && !s.run.formsUsed.includes(id)) s.run.formsUsed.push(id);
};
/** B20 input buffer: a Q / E / R press refused only because a cast or a cooldown is about to end is retried for ABILITY_BUFFER seconds, then dropped. Returns whether an ultimate held the hands at the start of the tick. */
function pressQ(s: GameState, input: InputState, edge: Edge, dt: number): boolean {
  const bf = edge.buf;
  bf.q = Math.max(0, bf.q - dt);
  bf.e = Math.max(0, bf.e - dt);
  bf.r = Math.max(0, bf.r - dt);
  const ult = !!s.b22.ult.act; // B22: the ultimate owns the fighter's hands until it ends
  const cast = () =>
    masteryLinkCast(s, () => {
      s.b22.ctxSlot = 'q';
      const ok = !ult && activateQ(s);
      s.b22.ctxSlot = null;
      if (ok) onCast(s, 'q');
      return ok;
    });
  if (input.q && !edge.q) bf.q = cast() ? 0 : ABILITY_BUFFER;
  else if (bf.q > 0 && cast()) bf.q = 0;
  return ult;
}
/** E and R after forms are read. Sora's E is a hold/release charge, so it is never buffered. */
function pressER(s: GameState, input: InputState, edge: Edge, ult: boolean, onE?: () => void) {
  const bf = edge.buf,
    bufE = s.hero !== 'sora';
  const castE = () =>
    masteryLinkCast(s, () => {
      const ok = !ult && startAbility(s, 'beam');
      if (ok) {
        onCast(s, 'e');
        onE?.();
      }
      return ok;
    });
  const castR = () => {
    if (ult) return false;
    if (ultReady(s) && startUltimate(s)) return true;
    return masteryLinkCast(s, () => {
      const ok = startAbility(s, 'sphere');
      if (ok) onCast(s, 'r');
      return ok;
    });
  };
  if (input.beam && !edge.e) bf.e = !castE() && bufE ? ABILITY_BUFFER : 0;
  else if (bf.e > 0 && bufE && castE()) bf.e = 0;
  if (input.sphere && !edge.r) bf.r = castR() ? 0 : ABILITY_BUFFER;
  else if (bf.r > 0 && castR()) bf.r = 0;
}
function endInput(s: GameState, input: InputState, edge: Edge, fDown: boolean, dt: number) {
  edge.q = input.q;
  edge.f = fDown;
  edge.e = !!input.beam || !!input.beamHeld;
  edge.r = !!input.sphere;
  s.eHeld = !!input.beamHeld;
  const k = stepV(s, input, { sig: !!edge.sig, od: !!edge.od }, edge.buf, dt);
  edge.sig = k.sig;
  edge.od = k.od;
}
/** What every standing fighter's own clocks do each tick, solo or co-op. */
function fighterTick(s: GameState, dt: number) {
  const p = s.player;
  p.qCooldown = Math.max(0, p.qCooldown - dt);
  if (s.mods.regen > 0 && !s.run.noRegen) p.hp = Math.min(p.maxHp, p.hp + s.mods.regen * dt);
  updateDrive(s, dt);
  updateAbilities(s, dt);
  if (s.hero !== 'kai') updateHero(s, dt);
  updateFamiliar(s, dt);
  techTick(s, dt);
}
/** The whole simulation as plain data. */
export interface Frozen {
  state: GameState;
  rng: number;
  edge: Edge;
}
registerAstra();
registerBondArts(); // B65: a hero registered after B64 is in place before any run starts (browser, Electron and the authoritative server all load this module)
export class Simulation {
  readonly state: GameState;
  readonly rng: Rng;
  private readonly edge: Edge = { q: false, f: false, e: false, r: false, sig: false, od: false, buf: { q: 0, e: 0, r: 0, v: 0 } };
  constructor(seed: number, arenaId: ArenaId = 'gloam', cometUnlocked = false, apexUnlocked = false, config: RunConfig = NO_CONFIG) {
    this.rng = new Rng(seed);
    setActiveArena(arenaId);
    this.state = makeState(seed, arenaId, cometUnlocked, apexUnlocked);
    applyRunConfig(this.state, config);
    if (config.plan?.room) openRoom(this.state);
    if (config.plan?.mode === 'odyssey')
      initOdyssey(this.state, config.odyssey?.entry ?? (arenaId === 'ashen' ? 'ashen' : 'gloam'), config.odyssey?.runId);
    startLiving(this.state);
    if (this.state.plan.cycle > 0) this.state.b22.endless = { fromT: 0, cycle: 0, bossAt: 120, offered: false, extracted: false };
  }
  /** Binds this simulation's own arena collision. Every entry point calls it first, so two simulations (server rooms, or one transitioning between realms) never read each other's geometry. */
  enter() {
    setActiveArena(this.state.arenaId);
  }
  freeze(): Frozen {
    return { state: this.state, rng: this.rng.state, edge: this.edge };
  }
  /** Puts a frozen run into this simulation and holds it on the pause screen. What was only there to be drawn or heard is let go, so nothing old plays again. */
  thaw(f: Frozen) {
    const s = this.state as unknown as Record<string, unknown>,
      from = structuredClone(f);
    for (const k of Object.keys(s)) delete s[k];
    Object.assign(s, from.state);
    Object.assign(this.edge, from.edge);
    this.rng.state = from.rng;
    this.state.impacts = [];
    this.state.abilityEvents = [];
    this.state.enemyEvents = [];
    this.state.b22.ev = [];
    this.forcePause();
    this.enter();
  }
  /** B55 Odyssey commands: the one validated path by which the journey advances (the server calls exactly these). */
  odyDepart() {
    this.enter();
    return odysseyDepart(this.state);
  }
  odyStay() {
    this.enter();
    return odysseyStay(this.state);
  }
  odyPick(slot: number, choice: string, epoch: number) {
    this.enter();
    return odysseyPick(this.state, slot, choice, epoch);
  }
  odyVote(slot: number, option: string, epoch: number) {
    this.enter();
    return odysseyVote(this.state, slot, option, epoch);
  }
  odyReady(slot: number, epoch: number) {
    this.enter();
    return odysseyReady(this.state, slot, epoch);
  }
  odyAbstain(slot: number) {
    this.enter();
    return odysseyAbstain(this.state, slot);
  }
  /** B22.6: bring a second fighter into the SAME simulation (local couch or an online peer). */
  joinPartner(config: RunCfg, mode: 'local' | 'online' = 'local', names: [string, string] = ['P1', 'P2']) {
    this.enter();
    return createParty(this.state, config, mode, names);
  }
  step(dt: number, input: InputState, input2?: InputState) {
    const s = this.state;
    this.enter();
    if (s.phase === 'odyssey') {
      stepOdysseyIdle(s, dt);
      return;
    }
    if (s.phase !== 'running') {
      if (s.phase === 'dead' && s.nem && !s.nem.over) {
        s.nem.over = true;
        nemesisAbort(s);
      }
      return;
    }
    if (s.party) {
      this.stepParty(dt, [input, input2 ?? { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false }]);
      return;
    }
    recordForm(s); // B18: feats read the forms actually used (Ren / Sora log their own ids)
    if (s.cinema) {
      updateCinema(s, dt);
      this.edge.f = !!(input.f || input.fHeld);
      this.edge.q = input.q;
      this.edge.e = !!input.beam;
      this.edge.r = !!input.sphere;
      return;
    } // B12: the reveal freezes the whole run (clock, enemies, shots, hazards, cooldowns, i-frames)
    if (s.selector.open) {
      // the form selector freezes the run just like the reveal; only its own input is read
      const fd = !!(input.f || input.fHeld);
      trackAim(s, input);
      updateSelector(s, dt, {
        pick: input.selPick,
        move: input.selMove,
        confirm: input.selConfirm,
        cancel: input.selCancel,
        fEdge: fd && !this.edge.f,
      });
      this.edge.f = fd;
      this.edge.q = input.q;
      this.edge.e = !!input.beam || !!input.beamHeld;
      this.edge.r = !!input.sphere;
      return;
    }
    s.time += dt;
    trackAim(s, input);
    s.hx.moving = input.x !== 0 || input.y !== 0;
    movePlayer(s, input, dt);
    const edge = this.edge,
      ult = pressQ(s, input, edge, dt);
    const fDown = !!(input.f || input.fHeld);
    formShiftInput(s, input, fDown, edge.f);
    formInput(s, fDown, edge.f); // the press edge counts too, so a tap shorter than one tick is never lost
    pressER(s, input, edge, ult);
    endInput(s, input, edge, fDown, dt);
    fighterTick(s, dt);
    updateDirector(s, this.rng, dt);
    moveEnemies(s, dt);
    updateLifts(s);
    updateMastery(s, dt); // B69
    updateRoom(s, dt);
    updateEnemyShots(s, dt);
    updateArenaHazards(s);
    updateHazards(s, dt);
    if (!s.b22.ult.act) updateAutoWeapon(s, dt);
    updateB22(s, dt, input, this.rng);
    updateContactDamage(s);
    if (s.phase !== 'running') return;
    if (s.odyssey) updateOdyssey(s, dt, this.rng);
    if (s.lf && (!s.odyssey || (s.odyssey.living && s.odyssey.stage === 'combat'))) updateLiving(s, dt);
    collectPickups(s, dt, () => this.openLevel());
    if (s.phase === 'running' && s.bossReward > 0 && s.time >= s.rewardAt) {
      s.bossReward--;
      this.openLevel(true);
    }
    pruneDeadEntities(s);
    for (const fx of s.impacts) fx.ttl -= dt;
    s.impacts = s.impacts.filter(effect => effect.ttl > 0).slice(-RULES.maxFx);
  }
  chooseUpgrade(id: UpgradeId) {
    return this.settle(() => applyUpgrade(this.state, id), true);
  }
  /** Every kind of pick ends the same way: a branch or relic the fighter is owed opens next, then the partner's turn, then any level the leftover XP already covers. */
  private settle(pick: () => boolean, branch: boolean) {
    const ok = this.asChooser(() => {
      const done = pick();
      if (done) this.afterPick(branch);
      return done;
    });
    if (!ok) return false;
    const s = this.state;
    if (s.party) this.advanceQueue();
    else if (s.phase === 'running' && s.player.xp >= s.player.nextXp) gainXp(s, 0.000001, () => this.openLevel());
    return true;
  }
  /** Opens the level-up screen for the active fighter. With every card already taken there is nothing to ask, so the run goes straight on. */
  private openLevel(boss = false) {
    const s = this.state;
    s.phase = 'upgrade';
    s.rewardPick = boss;
    s.upgradeOffers = createOffer(s, this.rng, boss);
    if (offerLegendary(s) || s.upgradeOffers.length) return;
    s.phase = 'running';
    s.rewardPick = false;
    this.afterPick(true);
  }
  /** B22: a pick may be followed by an earned branch choice or a boss-paid relic offer; either keeps the pause open. */
  private afterPick(branch: boolean) {
    const s = this.state;
    if (branch && dueBranch(s) && offerBranch(s)) {
      s.phase = 'upgrade';
      s.upgradeOffers = [];
      return;
    }
    if (s.b22.relicWanted) {
      s.b22.relicWanted = false;
      offerRelic(s, this.rng);
    }
  }
  chooseBranch(id: BranchId) {
    return this.settle(() => chooseBranch(this.state, id), false);
  }
  chooseLegendary(id: LegendaryId) {
    return this.settle(() => chooseLegendary(this.state, id), true);
  }
  chooseRelic(id: RelicId) {
    return this.settle(() => chooseRelic(this.state, id), false);
  }
  /** Settles the open offer for a fighter who is not answering: the first of whatever is on their screen. */
  autoPick() {
    const s = this.state;
    if (s.phase !== 'upgrade') return false;
    const o = this.view(() => ({
      card: s.upgradeOffers[0],
      branch: s.b22.branchOffer?.a,
      relic: s.b22.relicOffer?.[0],
      legend: s.b22.legendOffer,
    }));
    if (o.branch) return this.chooseBranch(o.branch);
    if (o.relic) return this.chooseRelic(o.relic);
    if (o.card) return this.chooseUpgrade(o.card);
    return !!o.legend && this.chooseLegendary(o.legend);
  }
  /** Co-op: pick / banish / reroll act on the fighter whose turn it is. */
  asChooser<T>(fn: () => T): T {
    const p = this.state.party;
    return p && p.chooser !== null ? inSlot(this.state, p.chooser, fn) : fn();
  }
  /** Read the state as the choosing fighter sees it (cards, offers, previews). */
  view<T>(fn: () => T): T {
    const p = this.state.party;
    return p && this.state.phase === 'upgrade' ? this.asChooser(fn) : fn();
  }
  private advanceQueue() {
    const s = this.state,
      p = s.party;
    if (!p || s.phase !== 'running') return;
    p.chooser = null;
    this.beginChoice();
  }
  private beginChoice(): void {
    const s = this.state,
      p = s.party;
    if (!p || s.phase !== 'running') return;
    if (!p.queue.length) queueSurplusLevels(s);
    const turn = p.queue.shift();
    if (!turn) return;
    if (p.slots[turn.slot].down.out) {
      this.beginChoice();
      return;
    }
    const open = inSlot(s, turn.slot, () => {
      if (turn.kind === 'relic') return offerRelic(s, this.rng);
      this.openLevel(turn.kind === 'boss');
      return (s.phase as GameState['phase']) === 'upgrade';
    });
    if (open) p.chooser = turn.slot;
    else this.beginChoice();
  }
  /** B22 Endless: opt in after a Classic victory, extract at a cycle milestone, or push on. */
  continueEndless() {
    return beginEndlessLeg(this.state);
  }
  extract() {
    return extractNow(this.state);
  }
  pushOn() {
    return continueEndless(this.state);
  }
  /** QA / tests: the next level-up, exactly as a real XP pickup would trigger it. */
  debugLevelUp() {
    const s = this.state;
    if (s.phase !== 'running') return;
    gainXp(s, (s.player.nextXp - s.player.xp) / s.mods.xp, () => this.openLevel());
  }
  /** B18 Reroll Module: redraw the current offer (never the same three when the pool allows). Only on the level-up screen, bounded by the run's charges. */
  reroll() {
    return this.asChooser(() => this.rerollNow());
  }
  private rerollNow() {
    const s = this.state;
    if (s.phase !== 'upgrade' || s.run.rerollsLeft <= 0) return false;
    s.run.rerollsLeft--;
    s.upgradeOffers = createOffer(s, this.rng, s.rewardPick, s.upgradeOffers);
    return true;
  }
  /** B18 Banish Module: strike one offered card from the rest of the run and draw its replacement. */
  banish(id: UpgradeId) {
    return this.asChooser(() => this.banishNow(id));
  }
  private banishNow(id: UpgradeId) {
    const s = this.state;
    if (s.phase !== 'upgrade' || s.run.banishesLeft <= 0 || s.upgradeOffers.length < 2 || !s.upgradeOffers.includes(id)) return false;
    s.run.banishesLeft--;
    s.run.banished.push(id);
    const keep = s.upgradeOffers.filter(o => o !== id),
      fresh = createOffer(s, this.rng, s.rewardPick, s.upgradeOffers).find(o => !keep.includes(o));
    s.upgradeOffers = fresh ? [...keep, fresh] : keep;
    return true;
  }
  togglePause() {
    const phase = this.state.phase;
    if (phase === 'running') this.state.phase = 'paused';
    else if (phase === 'paused') this.state.phase = 'running';
  }
  forcePause() {
    if (this.state.phase === 'running') this.state.phase = 'paused';
  }
  stats() {
    const s = this.state;
    return gradeRun({
      seed: s.seed,
      survivalSeconds: s.time,
      kills: s.kills,
      level: s.player.level,
      victory: s.phase === 'victory',
      bosses: s.bossesDefeated,
    });
  }

  /* ------------------------------------------------------------------ B22.6 party step */
  /** slot 0 is active again whenever the step returns, even when it throws, so readers outside the step (renderer, snapshots) always see slot 0 in the live fields */
  private stepParty(dt: number, inputs: [InputState, InputState]) {
    try {
      this.stepPartyInner(dt, inputs);
    } finally {
      swapTo(this.state, 0);
    }
  }
  private stepPartyInner(dt: number, inputs: [InputState, InputState]) {
    const s = this.state,
      P = s.party!;
    s.time += dt;
    P.shared.time = s.time;
    for (let i = 0; i < P.slots.length; i++) {
      P.slots[i].input = inputs[i]; // the renderer animates each fighter from their own stored input
      if (!standing(s, i)) continue;
      swapTo(s, i);
      const n0 = s.abilityEvents.length;
      this.playerPhase(s, dt, inputs[i], P.slots[i]);
      for (let k = n0; k < s.abilityEvents.length; k++) s.abilityEvents[k].slot = i;
    }
    swapTo(s, 0);
    updateRevives(s, dt);
    tether(s);
    updateDirector(s, this.rng, dt);
    moveEnemies(s, dt);
    updateLifts(s);
    updateEnemyShots(s, dt);
    updateArenaHazards(s);
    updateHazards(s, dt);
    partyMagnet(s, dt);
    for (let i = 0; i < P.slots.length; i++) {
      if (!standing(s, i)) continue;
      swapTo(s, i);
      updateMastery(s, dt);
      if (!s.b22.ult.act) updateAutoWeapon(s, dt);
      P.slots[i].lastHits = s.b22.hits.slice();
      updateB22(s, dt, inputs[i], this.rng);
      updateContactDamage(s);
      if (s.phase !== 'running') break;
      collectPickups(s, 0, () => undefined);
    }
    swapTo(s, 0);
    if (s.phase === 'running') resolveCoop(s, dt);
    if (s.phase === 'running' && s.odyssey) updateOdyssey(s, dt, this.rng);
    if (s.phase === 'running' && s.lf && (!s.odyssey || (s.odyssey.living && s.odyssey.stage === 'combat'))) updateLiving(s, dt);
    if (s.phase !== 'running') return;
    if (s.bossReward > 0 && s.time >= s.rewardAt) {
      s.bossReward--;
      queueTurns(s, 'boss');
    }
    pruneDeadEntities(s);
    if (s.phase === 'running' && P.queue.length) this.beginChoice();
    for (const fx of s.impacts) fx.ttl -= dt;
    s.impacts = s.impacts.filter(e => e.ttl > 0).slice(-RULES.maxFx);
  }
  /** The solo per-fighter pass, run once per standing fighter with that fighter swapped in. Forms start instantly in co-op (no world freeze); the timed team sync is handled by Resonance. */
  private playerPhase(s: GameState, dt: number, input: InputState, slot: Slot) {
    recordForm(s);
    trackAim(s, input);
    s.hx.moving = input.x !== 0 || input.y !== 0;
    movePlayer(s, input, dt);
    const edge = slot.edge,
      ult = pressQ(s, input, edge, dt);
    const fDown = !!(input.f || input.fHeld);
    formShiftInput(s, input, fDown, edge.f);
    formInput(s, fDown, edge.f);
    if (s.selector.open) {
      activateForm(s);
      s.selector.open = false;
    }
    if (s.cinema) {
      const c = s.cinema;
      s.cinema = null;
      s.player.form = c.to;
      s.player.drive = 100;
      s.player.invulnerable = Math.max(s.player.invulnerable, 0.5);
      finishReveal(s, c.to);
      slot.formAt = s.time;
      s.b22.ev.push({ id: s.b22.evId++, kind: 'form_instant', x: s.player.x, y: s.player.y });
    }
    pressER(s, input, edge, ult, () => (slot.aimAtE = { x: s.player.aimX, y: s.player.aimY, t: s.time }));
    endInput(s, input, edge, fDown, dt);
    fighterTick(s, dt);
  }
}
