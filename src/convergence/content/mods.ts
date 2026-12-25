/** Numeric modifiers a unit carries into a battle. Traits, relics, doctrines and neutral scaling all reduce to this one shape, so the battle core never needs to know where a bonus came from.
 *  Stacking policy (cv-0.2): within one field every source is added together in a single pool, then applied once and floored. Order of application for stats: rank multiplier, then percent pool, then flat. Conditional fields (far, low, adjacent) are applied per hit, never baked into stats. */
export interface Mods {
  hpPct: number;
  atkPct: number;
  armor: number;
  resist: number;
  /** percent shorter recovery after attacks and casts */ recoverPct: number;
  /** percent faster steps */ speedPct: number;
  energyStart: number /** extra energy per hit dealt */;
  energyHit: number;
  /** percent more ability power */ apPct: number /** percent of armor and resistance ignored */;
  pierce: number;
  /** percent more damage to targets at distance 3 or more */ farPct: number /** percent more damage to targets under half health */;
  lowPct: number;
  /** percent damage reduction while at least one ally is adjacent */ adjDR: number /** shield at the start of the fight, percent of max HP */;
  shieldStart: number;
  lifesteal: number /** percent of max HP restored per second */;
  regen: number /** percent more healing and shielding done */;
  support: number;
  /** adjacent allies gain this percent attack / flat armor from the carrier */ auraAtk: number;
  auraArmor: number;
  /** while the carrier is below 35% HP the first time: shield of this percent of max HP */ lastStand: number;
  /** team-wide: percent more damage against a foe this side has marked (max of all carriers) */ markPct: number;
}
const NO_MODS: Readonly<Mods> = Object.freeze({
  hpPct: 0,
  atkPct: 0,
  armor: 0,
  resist: 0,
  recoverPct: 0,
  speedPct: 0,
  energyStart: 0,
  energyHit: 0,
  apPct: 0,
  pierce: 0,
  farPct: 0,
  lowPct: 0,
  adjDR: 0,
  shieldStart: 0,
  lifesteal: 0,
  regen: 0,
  support: 0,
  auraAtk: 0,
  auraArmor: 0,
  lastStand: 0,
  markPct: 0,
});
const MOD_KEYS = Object.keys(NO_MODS) as (keyof Mods)[];
export const addMods = (a: Partial<Mods>, b: Partial<Mods>): Partial<Mods> => {
  const o: Partial<Mods> = { ...a };
  for (const k of MOD_KEYS) if (b[k]) o[k] = (o[k] ?? 0) + b[k]!;
  return o;
};
/** hard limits so no stack of bonuses can run away */
const MOD_CAP: Partial<Record<keyof Mods, number>> = {
  recoverPct: 40,
  speedPct: 40,
  adjDR: 30,
  lifesteal: 25,
  energyHit: 14,
  farPct: 60,
  lowPct: 40,
  atkPct: 90,
  apPct: 90,
  hpPct: 90,
  pierce: 50,
  shieldStart: 45,
  markPct: 30,
  auraAtk: 20,
  auraArmor: 30,
  regen: 4,
  support: 80,
  energyStart: 70,
};
export const clampMods = (m: Partial<Mods>): Mods => {
  const o = { ...NO_MODS } as Mods;
  for (const k of MOD_KEYS) {
    let v = m[k] ?? 0;
    const c = MOD_CAP[k];
    if (c !== undefined) v = Math.min(c, v);
    o[k] = v;
  }
  return o;
};
