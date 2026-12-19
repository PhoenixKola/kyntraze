/** Astra (B65): every number and every word of her Fracture Rush kit. The sim (sim/AstraCombat.ts), the HUD, hero select and tooltips all read this file; nothing here knows about Phaser. Arrays are indexed by form stage 0 base / 1 Astral Dominion / 2 Singularity Empress. Gravity here is mass, inertia and orbit: bounded pull, capped hits, fixed ticks. */
export const ASTRA_ID = 'astra';
export const A = (s: string) => `astra:${s}` as const;
/** acts (HeroCast.act) */
export const ACT = { crush: A('crush'), orbit: A('orbit'), horizon: A('horizon'), worldbreaker: A('worldbreaker'), verdict: A('verdict') } as const;
/** presentation events (AbilityEvent.kind) */
export const EV = {
  volley: A('volley'), shard_hit: A('shard_hit'), finisher: A('finisher'), crush_cast: A('crush_cast'), crush_pull: A('crush_pull'), crush_snap: A('crush_snap'), crush_slam: A('crush_slam'),
  orbit_start: A('orbit_start'), orbit_hit: A('orbit_hit'), orbit_end: A('orbit_end'), orbit_release: A('orbit_release'), horizon_cast: A('horizon_cast'), horizon_absorb: A('horizon_absorb'), horizon_collapse: A('horizon_collapse'),
  od_start: A('od_start'), od_end: A('od_end'), verdict_cast: A('verdict_cast'), verdict_pull: A('verdict_pull'), verdict_snap: A('verdict_snap'), fly_start: A('fly_start'), fly_land: A('fly_land'), ult_cast: A('ult_cast'), ult_lift: A('ult_lift'), ult_slam: A('ult_slam'), coil: A('coil'), coil_pulse: A('coil_pulse'),
} as const;

export const ASTRA = {
  base: { hp: 120, speed: 250, attackDamage: 11, attackPeriod: 0.52, attackRange: 310, targets: 1, qDamage: 36, qRadius: 128, radius: 17 },
  names: {
    form: ['Gravity Sovereign', 'Astral Dominion', 'Singularity Empress'],
    formShort: ['SOVEREIGN', 'DOMINION', 'EMPRESS'],
    auto: ['Orbital Shards', 'Dominion Blades', 'Sovereign Orbit'],
    q: ['Gravity Crush', 'Gravitic Collapse', 'Imperial Crush'],
    e: ['Orbit Blades', 'Crown of Blades', 'Celestial Arsenal'],
    r: ['Event Horizon', 'Astral Horizon', 'Singularity Throne'],
    ult: 'Worldbreaker',
    od: 'Infinite Horizon',
    companion: 'Leviathan Coil',
  },
  /** Orbital Shards: paired crescent blades launch into a target and return */
  auto: {
    blades: [2, 3, 4],
    mul: [0.62, 0.5, 0.42],
    flight: 0.14,
    gap: [0.09, 0.07, 0.08],
    back: 0.22,
    secondRange: 170,
    targetCap: [1, 2, 2],
    finisher: { radius: 54, mul: 0.9, cap: 4 },
    shardCap: 14,
  },
  /** Gravity Crush: aimed compression; ordinary enemies are pulled inward (bounded), then snapped */
  q: {
    cooldown: 7.2,
    range: 360,
    defaultRange: 240,
    cluster: 120,
    radius: [128, 142, 158],
    windup: [0.35, 0.35, 0.3],
    dur: [1.05, 1.25, 1.55],
    moveScale: [0.3, 0.3, 0.25],
    pullFrom: [0.35, 0.35, 0.3],
    pullSpeed: 260,
    pullCap: 110,
    cap: 14,
    hitCap: 3,
    stagger: 0.45,
    bossStagger: 0.25,
    bossMul: 0.75,
    /** [time, damage x qDamage] of each damaging pulse (base: one snap; Dominion: outer then inner; Empress: three lifted pulses then the slam) */
    pulses: [
      [[0.8, 1.0]],
      [
        [0.7, 0.55],
        [1.0, 0.85],
      ],
      [
        [0.6, 0.4],
        [0.85, 0.4],
        [1.1, 0.4],
        [1.25, 1.0],
      ],
    ] as readonly (readonly (readonly [number, number])[])[],
    liftFrom: 0.3,
    liftTo: 1.25,
    liftPx: 34,
    /** Gravitic Collapse (Dominion): after the second snap the field jumps to the nearest foe outside it, twice more */
    chain: { jumps: 2, every: 0.42, range: 250, mul: [0.6, 0.45], pullStep: 34 },
    /** Imperial Crush (Empress): the slam leaves a crushing field that pulses and holds ordinary foes */
    zone: { dur: 3.2, every: 0.8, mul: 0.3 },
  },
  /** Orbit Blades: blades circle her for a short time and hit on controlled contact intervals */
  e: {
    cooldown: 10,
    blades: [3, 5, 7],
    radius: [66, 88, 104],
    omega: [3.4, 4.0, 3.0],
    duration: [3.6, 4.2, 3.4],
    gesture: 0.3,
    moveScale: 0.55,
    contactCd: 0.4,
    bladeR: 15,
    mul: [1.6, 1.5, 1.4],
    perTick: 6,
    expiry: { radius: 124, mul: 1.8, cap: 10 },
    release: { len: 320, width: 56, mul: 2.4, cap: 8 },
    /** Crown of Blades (Dominion): the crown is placed on the aimed ground and circles there while she moves */
    crown: { range: 330, defaultRange: 230, cluster: 150 },
    /** Celestial Arsenal (Empress): the blades hang over her and are loosed one at a time at the nearest foe */
    arsenal: { every: 0.3, range: 380, mul: 1.15 },
  },
  /** Event Horizon (Astra): a visible gravitational well: pulls ordinary enemies, absorbs eligible ordinary projectiles up to a cap, then collapses */
  r: {
    cooldown: 22,
    range: 330,
    defaultRange: 260,
    cluster: 150,
    radius: [140, 150, 176],
    duration: [3.0, 3.0, 3.4],
    gesture: 0.8,
    moveScale: 0.45,
    pullSpeed: [90, 100, 110],
    pullCap: 140,
    absorbCap: [4, 6, 8],
    cap: 14,
    mul: [1.9, 2.2, 2.6],
    collapseAt: [3.0, 3.0, 2.8],
    aftershock: { at: 3.4, mul: 0.7 },
    swirlUntil: 1.8,
    liftTo: 0.9,
    holdTo: 2.2,
    carryKeep: 0.4,
    stagger: 0.5,
    bossStagger: 0.3,
    bossMul: 0.8,
    wellCap: 2,
  },
  /** Worldbreaker (earned ultimate): lift and anchor nearby enemies, then a heavy downward impact */
  ult: {
    radius: [210, 230, 260],
    liftAt: 0.7,
    slamAt: [1.4, 1.5, 1.7],
    dur: [2.2, 2.4, 2.7],
    mul: [4.0, 4.6, 5.4],
    cap: 18,
    stagger: 0.9,
    bossMul: 0.6,
    bossStagger: 0.4,
  },
  /** V, the transformed-only signature (Gravity Verdict): every ordinary enemy near her is drawn inward a bounded distance, held, then crushed together; each form is heavier and wider. Distinct from the earned Worldbreaker ultimate (R when the gauge is full). */
  v: {
    names: ['Orbital Verdict', 'Dominion Verdict', "Empress's Decree"],
    cooldown: 15,
    radius: [190, 220, 250],
    windup: [0.45, 0.45, 0.4],
    dur: [1.0, 1.1, 1.3],
    snapAt: [0.75, 0.8, 0.95],
    mul: [1.9, 2.4, 3.0],
    cap: 12,
    pull: 95,
    pullSpeed: 260,
    stagger: 0.6,
    bossMul: 0.5,
    bossCap: 0.06,
    moveScale: 0.25,
  },
  /** Skybreaker-style flight, transformed only (hold dash or Ctrl); Drive drains, a landing after a long flight is one bounded slam */
  fly: {
    holdToLift: 0.28,
    maxT: 5,
    minDrive: 12,
    cooldown: 3.5,
    slamMinT: 0.5,
    speed: [1, 1.4, 1.5],
    rise: 7,
    drain: [0, 5.6, 5.2],
    slamR: [0, 110, 140],
    slamMul: [0, 1.2, 1.6],
    slamPush: 120,
    lift: 38,
  },
  /** dashes per stage (the others get a second at their top form; Astra earns one more with each ascension) */
  dashes: [1, 2, 3],
  /** Infinite Horizon: while fused */
  od: {
    duration: 10,
    perHit: 3,
    perKill: 6,
    dmgMul: 1.2,
    speedMul: 1.06,
    window: 0.25,
    windowHits: 6,
    extraBlades: 1,
    qRadius: 1.12,
    extraOrbit: 2,
    wellTime: 0.6,
    wellPull: 1.2,
  },
  /** Orvath's Leviathan Coil */
  coil: {
    radius: [58, 66, 76],
    mul: [0.75, 0.8, 0.9],
    neighbours: 3,
    neighbourMul: 0.55,
    dist: 62,
    follow: 7.5,
    speed: 500,
    cd: 3.4,
    range: 340,
    windup: 0.22,
    recover: 0.3,
    hover: 36,
  },
  drive: {
    charge: 100,
    cooldown: 22,
    drain: [3.4, 3.2],
    cinemaFirst: { dur: 3.3, breakAt: 1.9, commitAt: 2.15 },
    cinemaRepeat: { dur: 1.2, breakAt: 0.55, commitAt: 0.68 },
  },
} as const;
/** shipped unlock rule (documented in the guide): Dominion after an Astra victory over the Fracture Warden, Empress after an Astra victory over the Null Seraph (Classic finale / Odyssey finale) */
export const ASTRA_UNLOCK = { dominion: 'Defeat the Fracture Warden with Astra', empress: 'Win a run by defeating the Null Seraph with Astra' } as const;
