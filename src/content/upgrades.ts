import type { GameState } from '../sim/GameState';

export type UpgradeCategory = 'core' | 'beam' | 'sphere' | 'survival' | 'mobility' | 'pickup' | 'drive' | 'technique';
export type Rarity = 'common' | 'rare' | 'epic';
export type UpgradeId =
  | 'impact'
  | 'tempo'
  | 'reach'
  | 'echo'
  | 'pulse'
  | 'widelance'
  | 'hardlight'
  | 'afterburn'
  | 'lancecool'
  | 'conductor'
  | 'bloombulk'
  | 'afterglow'
  | 'novacool'
  | 'twinbloom'
  | 'endurance'
  | 'mending'
  | 'plating'
  | 'secondwind'
  | 'stride'
  | 'dashcool'
  | 'magnet'
  | 'richveins'
  | 'surgecell'
  | 'flareheart'
  | 'embercore'
  | 'slipcut'
  | 'followup'
  | 'readblow'
  | 'lastword'
  | 'starchain'
  | 'cadence'
  | 'closecall'
  | 'opening'
  | 'heldbreath'
  | 'untouched'
  | 'harvest'
  | 'lastlight';

/** Everything an upgrade can scale. Kept apart from Fighter so combat systems read one small, resettable block. */
export interface Mods {
  beamWidth: number;
  beamDamage: number;
  beamCd: number;
  beamLinger: number;
  beamDrive: number;
  sphereRadius: number;
  sphereDamage: number;
  sphereCd: number /** 0 none, 1 Afterglow (half-power second burst), 2 Twin Bloom (full-power second burst) */;
  sphereEcho: 0 | 1 | 2;
  dashCd: number;
  xp: number;
  driveGain: number;
  formDrain: number;
  formPower: number;
  formCd: number;
  regen: number;
  armor: number;
  revive: number;
  /** the Technique cards (sim/techniques.ts); 0 = not held */ dashCut: number;
  followUp: number;
  evadeGift: number;
  finisher: number;
  starChain: number;
  cadence: number;
  graze: number;
  opening: number;
  heldBreath: number;
  untouched: number;
  harvest: number;
  lastLight: number;
}
export const baseMods = (): Mods => ({
  beamWidth: 1,
  beamDamage: 1,
  beamCd: 1,
  beamLinger: 0,
  beamDrive: 0,
  sphereRadius: 1,
  sphereDamage: 1,
  sphereCd: 1,
  sphereEcho: 0,
  dashCd: 1,
  xp: 1,
  driveGain: 1,
  formDrain: 1,
  formPower: 1,
  formCd: 1,
  regen: 0,
  armor: 1,
  revive: 0,
  dashCut: 0,
  followUp: 0,
  evadeGift: 0,
  finisher: 0,
  starChain: 0,
  cadence: 0,
  graze: 0,
  opening: 0,
  heldBreath: 0,
  untouched: 0,
  harvest: 0,
  lastLight: 0,
});

type View = Pick<GameState, 'player' | 'mods'>;
export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  category: UpgradeCategory;
  rarity: Rarity;
  /** One short sentence: what it does, in player words. */
  blurb: string;
  maxStacks: number;
  weight: number;
  /** Earliest level the card can appear (keeps early offers readable and epics for the mid game). */
  minLevel: number;
  /** Needs this many stacks already taken in a category (build-defining cards only open once a build exists). */
  needs?: { category: UpgradeCategory; count: number };
  /** Hard prerequisite card. */
  requires?: UpgradeId;
  /** The number the card shows as `before → after`. */
  stat: { label: string; read: (s: View) => number; unit?: string; digits?: number };
  apply: (s: View) => void;
}

export const CATEGORIES: Record<UpgradeCategory, { name: string; color: string; icon: string }> = {
  core: { name: 'CORE', color: '#f1b66f', icon: 'impact' },
  beam: { name: 'LANCE', color: '#7ee7f2', icon: 'lance' },
  sphere: { name: 'NOVA', color: '#c58bff', icon: 'nova' },
  survival: { name: 'SURVIVAL', color: '#ff7d85', icon: 'heart' },
  mobility: { name: 'MOBILITY', color: '#7ff0b4', icon: 'dash' },
  pickup: { name: 'SALVAGE', color: '#5fe3d6', icon: 'upg-magnet' },
  drive: { name: 'DRIVE', color: '#ffb347', icon: 'form' },
  technique: { name: 'TECHNIQUE', color: '#a9bcff', icon: 'dash' },
};
export const RARITY_LABEL: Record<Rarity, string> = { common: 'COMMON', rare: 'RARE', epic: 'EPIC' };

const add = (k: keyof Mods, n: number) => (s: View) => {
  (s.mods[k] as number) += n;
};
const mul = (k: keyof Mods, f: number) => (s: View) => {
  (s.mods[k] as number) *= f;
};
export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: 'impact',
    name: 'HEAVY HAND',
    category: 'core',
    rarity: 'common',
    blurb: 'Comet Fists hit harder.',
    maxStacks: 5,
    weight: 6,
    minLevel: 1,
    stat: { label: 'Fist damage', read: s => s.player.attackDamage },
    apply: s => {
      s.player.attackDamage += 6;
    },
  },
  {
    id: 'tempo',
    name: 'QUICKEN',
    category: 'core',
    rarity: 'common',
    blurb: 'Comet Fists strike faster.',
    maxStacks: 4,
    weight: 6,
    minLevel: 1,
    stat: { label: 'Strikes / sec', read: s => 1 / s.player.attackPeriod, digits: 2 },
    apply: s => {
      s.player.attackPeriod = Math.max(0.18, s.player.attackPeriod * 0.88);
    },
  },
  {
    id: 'reach',
    name: 'LONG ARC',
    category: 'core',
    rarity: 'common',
    blurb: 'Comet Fists reach further.',
    maxStacks: 4,
    weight: 5,
    minLevel: 1,
    stat: { label: 'Fist range', read: s => s.player.attackRange },
    apply: s => {
      s.player.attackRange += 40;
    },
  },
  {
    id: 'echo',
    name: 'TWIN IMPACT',
    category: 'core',
    rarity: 'rare',
    blurb: 'Comet Fists strike one more enemy at once.',
    maxStacks: 2,
    weight: 3,
    minLevel: 3,
    stat: { label: 'Targets', read: s => s.player.targets },
    apply: s => {
      s.player.targets = Math.min(5, s.player.targets + 1);
    },
  },
  {
    id: 'pulse',
    name: 'PULSE ENGINE',
    category: 'core',
    rarity: 'rare',
    blurb: 'Q hits harder and wider: blasts, strikes and the Echo clone.',
    maxStacks: 3,
    weight: 3,
    minLevel: 3,
    stat: { label: 'Q damage', read: s => s.player.qDamage },
    apply: s => {
      s.player.qDamage += 18;
      s.player.qRadius += 25;
    },
  },

  {
    id: 'widelance',
    name: 'WIDE LANCE',
    category: 'beam',
    rarity: 'common',
    blurb: 'Fracture Lance becomes a wider blade of light.',
    maxStacks: 3,
    weight: 5,
    minLevel: 2,
    stat: { label: 'Lance width', read: s => s.mods.beamWidth * 100, unit: '%' },
    apply: mul('beamWidth', 1.2),
  },
  {
    id: 'hardlight',
    name: 'HARD LIGHT',
    category: 'beam',
    rarity: 'common',
    blurb: 'Fracture Lance pulses hit harder.',
    maxStacks: 4,
    weight: 5,
    minLevel: 2,
    stat: { label: 'Lance damage', read: s => s.mods.beamDamage * 100, unit: '%' },
    apply: mul('beamDamage', 1.2),
  },
  {
    id: 'lancecool',
    name: 'LANCE COOLING',
    category: 'beam',
    rarity: 'common',
    blurb: 'Fracture Lance recharges sooner.',
    maxStacks: 3,
    weight: 5,
    minLevel: 2,
    stat: { label: 'Lance cooldown', read: s => 7 * s.mods.beamCd, unit: 's', digits: 1 },
    apply: mul('beamCd', 0.88),
  },
  {
    id: 'afterburn',
    name: 'LANCE AFTERBURN',
    category: 'beam',
    rarity: 'rare',
    blurb: 'The Lance keeps burning as it fades: extra damage pulses.',
    maxStacks: 3,
    weight: 3,
    minLevel: 4,
    stat: { label: 'Lance pulses', read: s => 5 + s.mods.beamLinger },
    apply: s => {
      s.mods.beamLinger += 1;
    },
  },
  {
    id: 'conductor',
    name: 'RIFT CONDUCTOR',
    category: 'beam',
    rarity: 'epic',
    blurb: 'Every enemy the Lance pierces feeds your Drive.',
    maxStacks: 1,
    weight: 1.6,
    minLevel: 8,
    needs: { category: 'beam', count: 2 },
    stat: { label: 'Drive per hit', read: s => s.mods.beamDrive, digits: 1 },
    apply: s => {
      s.mods.beamDrive = 0.7;
    },
  },

  {
    id: 'bloombulk',
    name: 'BLOOM BULK',
    category: 'sphere',
    rarity: 'common',
    blurb: 'Nova Bloom explodes bigger and harder.',
    maxStacks: 3,
    weight: 5,
    minLevel: 2,
    stat: { label: 'Nova radius', read: s => 190 * s.mods.sphereRadius },
    apply: s => {
      s.mods.sphereRadius *= 1.15;
      s.mods.sphereDamage *= 1.1;
    },
  },
  {
    id: 'novacool',
    name: 'NOVA COOLING',
    category: 'sphere',
    rarity: 'common',
    blurb: 'Nova Bloom recharges sooner.',
    maxStacks: 3,
    weight: 5,
    minLevel: 2,
    stat: { label: 'Nova cooldown', read: s => 16 * s.mods.sphereCd, unit: 's', digits: 1 },
    apply: mul('sphereCd', 0.88),
  },
  {
    id: 'afterglow',
    name: 'AFTERGLOW',
    category: 'sphere',
    rarity: 'rare',
    blurb: 'Nova Bloom bursts again at half strength after a moment.',
    maxStacks: 1,
    weight: 3,
    minLevel: 4,
    stat: { label: 'Second burst', read: s => s.mods.sphereEcho * 50, unit: '%' },
    apply: s => {
      if (s.mods.sphereEcho < 1) s.mods.sphereEcho = 1;
    },
  },
  {
    id: 'twinbloom',
    name: 'TWIN BLOOM',
    category: 'sphere',
    rarity: 'epic',
    blurb: 'The Afterglow burst now lands at full strength.',
    maxStacks: 1,
    weight: 1.6,
    minLevel: 9,
    requires: 'afterglow',
    stat: { label: 'Second burst', read: s => s.mods.sphereEcho * 50, unit: '%' },
    apply: s => {
      s.mods.sphereEcho = 2;
    },
  },

  {
    id: 'endurance',
    name: 'IRON PULSE',
    category: 'survival',
    rarity: 'common',
    blurb: 'More max health, and a heal now.',
    maxStacks: 4,
    weight: 6,
    minLevel: 1,
    stat: { label: 'Max health', read: s => s.player.maxHp },
    apply: s => {
      s.player.maxHp += 25;
      s.player.hp = Math.min(s.player.maxHp, s.player.hp + 25);
    },
  },
  {
    id: 'plating',
    name: 'PLATING',
    category: 'survival',
    rarity: 'common',
    blurb: 'Take less damage from everything.',
    maxStacks: 3,
    weight: 4,
    minLevel: 2,
    stat: { label: 'Damage taken', read: s => s.mods.armor * 100, unit: '%' },
    apply: mul('armor', 0.93),
  },
  {
    id: 'mending',
    name: 'MENDING FIELD',
    category: 'survival',
    rarity: 'rare',
    blurb: 'Slowly regenerate health while fighting.',
    maxStacks: 3,
    weight: 3,
    minLevel: 3,
    stat: { label: 'Regen / sec', read: s => s.mods.regen, digits: 1 },
    apply: s => {
      s.mods.regen += 0.8;
    },
  },
  {
    id: 'secondwind',
    name: 'SECOND WIND',
    category: 'survival',
    rarity: 'epic',
    blurb: 'Once per run, a killing blow is refused: revive at half health.',
    maxStacks: 1,
    weight: 1.6,
    minLevel: 8,
    needs: { category: 'survival', count: 2 },
    stat: { label: 'Revives', read: s => s.mods.revive },
    apply: s => {
      s.mods.revive += 1;
    },
  },

  {
    id: 'stride',
    name: 'SKY STEP',
    category: 'mobility',
    rarity: 'common',
    blurb: 'Move faster.',
    maxStacks: 3,
    weight: 5,
    minLevel: 1,
    stat: { label: 'Move speed', read: s => s.player.speed },
    apply: s => {
      s.player.speed = Math.min(450, s.player.speed * 1.12);
    },
  },
  {
    id: 'dashcool',
    name: 'DASH COOLING',
    category: 'mobility',
    rarity: 'common',
    blurb: 'Dash recharges sooner.',
    maxStacks: 3,
    weight: 4,
    minLevel: 2,
    stat: { label: 'Dash cooldown', read: s => 3.2 * s.mods.dashCd, unit: 's', digits: 1 },
    apply: mul('dashCd', 0.85),
  },

  {
    id: 'magnet',
    name: 'FIELD DRAW',
    category: 'pickup',
    rarity: 'common',
    blurb: 'Pull XP crystals in from further away.',
    maxStacks: 3,
    weight: 5,
    minLevel: 1,
    stat: { label: 'Pickup range', read: s => s.player.pickupRadius },
    apply: s => {
      s.player.pickupRadius += 45;
    },
  },
  {
    id: 'richveins',
    name: 'RICH VEINS',
    category: 'pickup',
    rarity: 'rare',
    blurb: 'Every XP crystal is worth more.',
    maxStacks: 3,
    weight: 3,
    minLevel: 2,
    stat: { label: 'XP gain', read: s => s.mods.xp * 100, unit: '%' },
    apply: mul('xp', 1.12),
  },

  {
    id: 'surgecell',
    name: 'SURGE CELL',
    category: 'drive',
    rarity: 'common',
    blurb: 'Build Drive faster from strikes and kills.',
    maxStacks: 3,
    weight: 5,
    minLevel: 2,
    stat: { label: 'Drive gain', read: s => s.mods.driveGain * 100, unit: '%' },
    apply: mul('driveGain', 1.2),
  },
  {
    id: 'flareheart',
    name: 'FLAREHEART',
    category: 'drive',
    rarity: 'rare',
    blurb: 'Flarebound lasts longer before it burns out.',
    maxStacks: 3,
    weight: 3,
    minLevel: 3,
    stat: { label: 'Form drain', read: s => s.mods.formDrain * 100, unit: '%' },
    apply: mul('formDrain', 0.86),
  },
  {
    id: 'embercore',
    name: 'EMBER CORE',
    category: 'drive',
    rarity: 'epic',
    blurb: 'Flarebound hits much harder and returns twice as fast.',
    maxStacks: 1,
    weight: 1.6,
    minLevel: 9,
    needs: { category: 'drive', count: 2 },
    stat: { label: 'Form power', read: s => s.mods.formPower * 100, unit: '%' },
    apply: s => {
      s.mods.formPower *= 1.25;
      s.mods.formCd *= 0.5;
    },
  },
  {
    id: 'slipcut',
    name: 'SLIPCUT',
    category: 'technique',
    rarity: 'common',
    blurb: 'Your dash cuts every enemy it passes through.',
    maxStacks: 3,
    weight: 3.4,
    minLevel: 2,
    stat: { label: 'Dash cut', read: s => s.player.attackDamage * s.mods.dashCut },
    apply: add('dashCut', 0.8),
  },
  {
    id: 'followup',
    name: 'FOLLOW THROUGH',
    category: 'technique',
    rarity: 'common',
    blurb: 'The first basic attack after a dash hits much harder.',
    maxStacks: 3,
    weight: 3.4,
    minLevel: 2,
    stat: { label: 'After a dash', read: s => 100 + s.mods.followUp * 100, unit: '%' },
    apply: add('followUp', 0.7),
  },
  {
    id: 'closecall',
    name: 'CLOSE CALL',
    category: 'technique',
    rarity: 'common',
    blurb: 'A shot that misses you by a hair fills Drive and brings your dash back sooner.',
    maxStacks: 2,
    weight: 2.8,
    minLevel: 2,
    stat: { label: 'Drive per close call', read: s => s.mods.graze },
    apply: add('graze', 4),
  },
  {
    id: 'opening',
    name: 'OPENING',
    category: 'technique',
    rarity: 'common',
    blurb: 'Hit harder while an enemy winds up or recovers from its attack.',
    maxStacks: 3,
    weight: 3.4,
    minLevel: 2,
    stat: { label: 'Against an opening', read: s => 100 + s.mods.opening * 100, unit: '%' },
    apply: add('opening', 0.15),
  },
  {
    id: 'readblow',
    name: 'READ THE BLOW',
    category: 'technique',
    rarity: 'rare',
    blurb: 'Dash through an attack: the dash returns at once and Q, E and R recharge sooner.',
    maxStacks: 2,
    weight: 2.2,
    minLevel: 4,
    stat: { label: 'Time given back', read: s => s.mods.evadeGift, unit: 's', digits: 1 },
    apply: add('evadeGift', 1),
  },
  {
    id: 'cadence',
    name: 'CADENCE',
    category: 'technique',
    rarity: 'rare',
    blurb: 'Each ability different from the last adds damage for 6 s, up to four links. Repeating one starts over.',
    maxStacks: 2,
    weight: 2.2,
    minLevel: 4,
    stat: { label: 'Damage per link', read: s => s.mods.cadence * 100, unit: '%' },
    apply: add('cadence', 0.06),
  },
  {
    id: 'heldbreath',
    name: 'HELD BREATH',
    category: 'technique',
    rarity: 'rare',
    blurb: 'Stand still for a moment, and your next basic attack lands with a shockwave.',
    maxStacks: 2,
    weight: 2.2,
    minLevel: 4,
    stat: { label: 'Shockwave', read: s => s.player.attackDamage * s.mods.heldBreath },
    apply: add('heldBreath', 1.6),
  },
  {
    id: 'lastword',
    name: 'LAST WORD',
    category: 'technique',
    rarity: 'rare',
    blurb: 'Your hits finish weakened enemies at once. Bosses hold on.',
    maxStacks: 2,
    weight: 2.2,
    minLevel: 4,
    stat: { label: 'Finishes below', read: s => s.mods.finisher * 100, unit: '% health' },
    apply: add('finisher', 0.12),
  },
  {
    id: 'starchain',
    name: 'CHAIN OF STARS',
    category: 'technique',
    rarity: 'rare',
    blurb: 'A defeated enemy bursts, and a burst that defeats another sets off the next, up to three in a row.',
    maxStacks: 3,
    weight: 2.2,
    minLevel: 5,
    stat: { label: 'Burst damage', read: s => s.player.attackDamage * s.mods.starChain },
    apply: add('starChain', 0.6),
  },
  {
    id: 'untouched',
    name: 'UNTOUCHED',
    category: 'technique',
    rarity: 'epic',
    blurb: 'Every 8 s without being hurt adds 6% damage, up to 30%. One hit takes it all away.',
    maxStacks: 1,
    weight: 1.4,
    minLevel: 7,
    needs: { category: 'technique', count: 2 },
    stat: { label: 'Damage per step', read: s => s.mods.untouched * 100, unit: '%' },
    apply: add('untouched', 0.06),
  },
  {
    id: 'harvest',
    name: 'HARVEST PULSE',
    category: 'pickup',
    rarity: 'rare',
    blurb: 'Every 15 crystals you gather release a wave that strikes and pushes enemies away.',
    maxStacks: 2,
    weight: 2.2,
    minLevel: 3,
    stat: { label: 'Wave damage', read: s => s.player.attackDamage * s.mods.harvest },
    apply: add('harvest', 1.8),
  },
  {
    id: 'lastlight',
    name: 'LAST LIGHT',
    category: 'survival',
    rarity: 'epic',
    blurb: 'Below 35% health you hit 30% harder, and every defeated enemy heals you a little.',
    maxStacks: 1,
    weight: 1.4,
    minLevel: 7,
    stat: { label: 'Damage when low', read: s => 100 + s.mods.lastLight * 100, unit: '%' },
    apply: add('lastLight', 0.3),
  },
];
export const UPGRADE_BY_ID: Readonly<Record<UpgradeId, UpgradeDef>> = Object.fromEntries(UPGRADES.map(u => [u.id, u])) as Record<
  UpgradeId,
  UpgradeDef
>;
