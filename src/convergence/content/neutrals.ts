/** Two sets of six neutral encounters, the tournament draws one of the two for each, fought on rounds 1, 5, 9, 13, 17 and 21. They use real roster data on the far half; they are not pool copies and never touch the opponents' Integrity. Winning grants a reward choice, losing costs 2 Integrity. */
export interface NeutralUnit {
  def: string;
  rank: 1 | 2 | 3;
  cell: number;
  hpPct?: number;
  atkPct?: number;
}
export interface Neutral {
  id: string;
  name: string;
  round: number;
  lesson: string;
  units: NeutralUnit[];
}
export const NEUTRAL_ROUNDS = [1, 5, 9, 13, 17, 21] as const;
const N = (def: string, rank: 1 | 2 | 3, cell: number, hpPct = 0, atkPct = 0): NeutralUnit => ({ def, rank, cell, hpPct, atkPct });
export const NEUTRALS: readonly Neutral[] = [
  {
    id: 'stray_patrol',
    name: 'Stray Patrol',
    round: 1,
    lesson: 'Three lone fighters: field your first units and watch how targets are chosen.',
    units: [N('pursuer', 1, 10, -30, -25), N('flanker', 1, 12, -30, -25), N('channeler', 1, 3, -30, -25)],
  },
  {
    id: 'choir_remnant',
    name: 'Choir Remnant',
    round: 5,
    lesson: 'A front and a ranged line: protect your backline and focus the singers.',
    units: [N('bruiser', 1, 9, 15, 10), N('choir_line', 1, 2, 15, 10), N('choir_cone', 1, 4, 15, 10), N('choir_ring', 1, 3, 15, 10)],
  },
  {
    id: 'sentinel_line',
    name: 'Sentinel Line',
    round: 9,
    lesson: 'A shielded wall with ranged support: bring burst or a way past the front.',
    units: [N('citadel_bulwark', 1, 10, 0, -10), N('aegis', 2, 11, -10, -10), N('lancer', 2, 2, 0, 0), N('scribe', 2, 4, 0, 0)],
  },
  {
    id: 'rift_court',
    name: 'Rift Court',
    round: 13,
    lesson: 'Snares and summons: split your formation so one burst cannot catch everyone.',
    units: [
      N('rift_mimic', 2, 9, 0, 0),
      N('flanker', 2, 11, 0, 0),
      N('phase_harrier', 2, 2, 0, 0),
      N('sov_head', 1, 4, 0, 0),
      N('regent', 1, 3, -20, -20),
    ],
  },
  {
    id: 'shattered_keep',
    name: 'Shattered Keep',
    round: 17,
    lesson: 'Heavy armour and area slows: ranged damage and mobility matter.',
    units: [
      N('castellan', 1, 10, -10, -10),
      N('mirror_tyrant', 2, 11, -15, -10),
      N('oathkeeper', 1, 9, -10, -10),
      N('sov_arm', 2, 12, 0, 0),
      N('channeler', 3, 3, 0, 0),
    ],
  },
  {
    id: 'sovereigns_remnant',
    name: "Sovereign's Remnant",
    round: 21,
    lesson: 'A full late-game board: every trait, role and doctrine choice is tested.',
    units: [
      N('castellan', 2, 10, -20, -15),
      N('mirror_tyrant', 2, 11, -20, -15),
      N('sov_anchor', 2, 9, -10, -10),
      N('sov_arm', 2, 12, -10, -10),
      N('sov_head', 2, 3, 0, 0),
      N('chronophage', 2, 4, -15, -15),
    ],
  },
];
/** the Rift host: what may stand there instead, in the same six places */
export const RIFT_NEUTRALS: readonly Neutral[] = [
  {
    id: 'first_hatching',
    name: 'First Hatching',
    round: 1,
    lesson: 'A Shard Brood leaves two young where it falls. Kill the Mender behind it first.',
    units: [N('shard_brood', 1, 10, -30, -20), N('pulse_mender', 1, 3, -20, -15)],
  },
  {
    id: 'shell_road',
    name: 'Shell Road',
    round: 5,
    lesson: 'The Mortar aims at your farthest unit: spread the back rank, or get to it early.',
    units: [N('bruiser', 1, 10, 0, 0), N('pursuer', 1, 11, 0, 0), N('cinder_mortar', 1, 3, 0, 0), N('pulse_mender', 1, 2, 0, 0)],
  },
  {
    id: 'chain_hall',
    name: 'Hall of Chains',
    round: 9,
    lesson: 'A Chain Warden drags your farthest unit into the brawl. Leave someone there who likes that.',
    units: [N('chain_warden', 1, 10, 0, 0), N('bruiser', 2, 11, -10, -10), N('pulse_mender', 2, 3, 0, 0), N('cinder_mortar', 1, 2, 0, 0)],
  },
  {
    id: 'under_the_floor',
    name: 'Under the Floor',
    round: 13,
    lesson: 'The Burrower surfaces beneath your strongest unit and stuns it. Keep guards beside your carry.',
    units: [
      N('rift_burrower', 1, 10, 0, 0),
      N('shard_brood', 2, 11, 0, 0),
      N('flanker', 2, 9, 0, 0),
      N('phase_harrier', 2, 2, 0, 0),
      N('pulse_mender', 2, 4, 0, 0),
    ],
  },
  {
    id: 'null_procession',
    name: 'Null Procession',
    round: 17,
    lesson: 'The bell takes your energy with every stroke: bring basic attacks, or silence the Herald first.',
    units: [
      N('null_herald', 1, 3, 0, 0),
      N('chain_warden', 2, 10, -10, -10),
      N('citadel_bulwark', 2, 11, -20, -15),
      N('shard_brood', 2, 9, 0, 0),
      N('pulse_mender', 2, 4, 0, 0),
    ],
  },
  {
    id: 'rift_host',
    name: 'The Rift Host',
    round: 21,
    lesson: 'Shells, chains, claws and the bell at once. Decide which one you can live with.',
    units: [
      N('null_herald', 2, 3, -10, -10),
      N('chain_warden', 2, 10, 0, 0),
      N('rift_burrower', 2, 11, -10, -10),
      N('shard_brood', 3, 9, -10, -10),
      N('cinder_mortar', 2, 2, 0, 0),
      N('pulse_mender', 3, 4, 0, 0),
    ],
  },
];
export const ALL_NEUTRALS: readonly Neutral[] = NEUTRALS.flatMap((n, i) => [n, RIFT_NEUTRALS[i]]);
