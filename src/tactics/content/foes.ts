/** Shared commands and every adversary: the twelve normal and elite identities, their summoned objects, the nine bosses and their parts. Names and behaviour adapt the Rush registry into turn semantics; no real-time numbers are imported. */
import type { AbilityDef, EnemyDef } from '../core/types';
import { A, H, S } from './lib';

export const SHARED_ABILITIES: AbilityDef[] = [
  A({ id: 'guard', name: 'Guard', kind: 'guard', owner: 'common', delay: 0.85, target: 'self', gain: { energy: 10, drive: 10 }, icon: 'tx_guard', text: 'Brace: the next hostile action against you deals 45% less. Restores Energy and Drive.' }),
  A({ id: 'charge', name: 'Charge', kind: 'charge', owner: 'common', delay: 1, target: 'self', gain: { energy: 35, drive: 25 }, icon: 'tx_charge', text: 'Gather yourself: a big gain of Energy and Drive. No Drive while transformed.' }),
  A({ id: 'transform', name: 'Transform', kind: 'transform', owner: 'common', delay: 0.9, target: 'self', icon: 'tx_form', text: 'Awaken a form. Needs its Drive threshold and spends 20. Drive then drains with every action you take.' }),
  A({ id: 'revert', name: 'Revert', kind: 'revert', owner: 'common', delay: 0.9, target: 'self', icon: 'tx_revert', text: 'Return to your base form (takes your turn). Needed before entering a different form.' }),
  A({ id: 'overdrive', name: 'Overdrive', kind: 'overdrive', owner: 'common', delay: 0.9, target: 'self', icon: 'overdrive', text: 'Merge with your familiar: your next two actions deal 25% more damage, with this form’s Overdrive effect. No assists while merged.' }),
];

type Opts = Partial<AbilityDef>;
/** a hostile move; answered with dodge or parry unless `reaction` says otherwise */
const E = (owner: string, id: string, name: string, icon: string, text: string, coefs: number[], o: Opts = {}): AbilityDef => A({ id, name, kind: 'enemy', owner, icon, text, element: 'void', hits: H(...coefs), reaction: coefs.length ? ['dodge', 'parry'] : [], weight: 2, pick: 'random', ...o });
/** a move on the foe's own side (stances, wind-ups, buffs, summons): nothing to answer */
const U = (owner: string, id: string, name: string, icon: string, text: string, o: Opts = {}): AbilityDef => E(owner, id, name, icon, text, [], { target: 'self', ...o });
const HEAVY = ['melee', 'heavy'], AOE = ['ranged', 'aoe'], BIG = ['heavy', 'aoe'];

export const ENEMY_ABILITIES: AbilityDef[] = [
  /* Shardwalker */
  E('hollow_pursuer', 'claw_rake', 'Claw Rake', 'tx_claw', 'A quick slash at one hero.', [1], { weight: 3, tags: ['melee'] }),
  E('hollow_pursuer', 'rending_lunge', 'Rending Lunge', 'dash', 'A heavy lunge at the weakest hero.', [1.6], { delay: 1.25, cooldown: 2, pick: 'lowestHp', tags: HEAVY }),
  /* Shard Channeler */
  E('hollow_caster', 'crystal_bolt', 'Crystal Bolt', 'tx_bolt', 'A bolt of crystal at one hero.', [1], { stat: 'pow', weight: 3, tags: ['ranged'] }),
  E('hollow_caster', 'shard_volley', 'Shard Volley', 'tx_volley', 'Two waves of shards across the whole party. Dodge only.', [0.55, 0.55], { stat: 'pow', target: 'all', delay: 1.2, cooldown: 2, reaction: ['dodge'], tags: AOE }),
  /* Rift Stalker */
  E('rift_stalker', 'twin_cuts', 'Twin Cuts', 'tx_claw', 'Two fast cuts at the weakest hero. One answer covers both.', [0.55, 0.55], { pick: 'lowestHp', delay: 0.95, weight: 3, tags: ['melee'] }),
  U('rift_stalker', 'stalker_coil', 'Coil', 'evasion', 'Coils to dash next turn. Break its guard to stop it.', { delay: 0.7, cooldown: 2, queues: 'stalker_dash', status: [{ id: 'coiled', to: 'self' }] }),
  E('rift_stalker', 'stalker_dash', 'Rift Dash', 'dash', 'The coiled dash. Dodge only.', [1.7], { weight: 0, pick: 'lowestHp', reaction: ['dodge'], tags: HEAVY, drops: ['coiled'] }),
  /* Breaker Sentinel */
  E('breaker_sentinel', 'breaker_fist', 'Breaker Fist', 'impact', 'A heavy punch at one hero.', [1.15], { weight: 3, delay: 1.15, tags: ['melee'] }),
  U('breaker_sentinel', 'breaker_raise', 'Raise the Hammer', 'tx_quake', 'Winds up a ground slam for its next turn. Break its guard to stop it.', { delay: 0.8, cooldown: 3, queues: 'breaker_slam', status: [{ id: 'coiled', to: 'self' }] }),
  E('breaker_sentinel', 'breaker_slam', 'Ground Slam', 'tx_quake', 'The slam shakes the whole party. Dodge only.', [1.15], { weight: 0, target: 'all', reaction: ['dodge'], delay: 1.35, tags: BIG, drops: ['coiled'] }),
  /* Aegis Shardbearer */
  U('aegis_bearer', 'aegis_raise', 'Raise Shield', 'tx_guard', 'Takes far less damage behind its crystal shield. Breaking its guard shatters the shield.', { delay: 0.8, status: [{ id: 'aegis_shield', to: 'self' }] }),
  E('aegis_bearer', 'aegis_bash', 'Shield Bash', 'impact', 'A short bash from behind the shield.', [0.85], { weight: 2, tags: ['melee'] }),
  E('aegis_bearer', 'aegis_ram', 'Shield Ram', 'dash', 'Lowers the shield and rams. It is left off balance afterwards.', [1.7], { weight: 2, cooldown: 2, delay: 1.35, tags: HEAVY, drops: ['aegis_shield'], status: [{ id: 'off_balance', to: 'self' }] }),
  /* Rift Cantor */
  U('rift_cantor', 'cantor_rally', 'Rallying Hymn', 'nova', 'Allies hit harder and move faster while it sings. Break or defeat it to end the hymn.', { friendly: true, target: 'all', weight: 3, cooldown: 2, status: [{ id: 'rally', to: 'all' }] }),
  E('rift_cantor', 'cantor_fan', 'Orb Fan', 'tx_volley', 'Three slow orbs at one hero. Dodge or parry.', [0.4, 0.4, 0.4], { stat: 'pow', weight: 3, tags: ['ranged'] }),
  /* Sky Lancer */
  E('sky_lancer', 'lance_thrust', 'Lance Thrust', 'lance', 'A quick thrust from the air.', [1], { weight: 3, tags: ['ranged'], element: 'astral' }),
  U('sky_lancer', 'lance_lock', 'Lock Vector', 'evasion', 'Rises and marks its dive for next turn; harder to hurt aloft. Break its guard to drop it.', { delay: 0.75, cooldown: 3, queues: 'lance_dive', status: [{ id: 'aloft', to: 'self' }] }),
  E('sky_lancer', 'lance_dive', 'Lance Dive', 'dash', 'The marked dive. Only a parry blunts it.', [2], { weight: 0, pick: 'lowestHp', reaction: ['parry'], delay: 1.35, tags: HEAVY, element: 'astral', drops: ['aloft'] }),
  /* Halo Scribe and its sigil */
  E('halo_scribe', 'scribe_quill', 'Quill Light', 'tx_bolt', 'A stroke of light at one hero.', [0.9], { stat: 'pow', weight: 2, tags: ['ranged'], element: 'astral' }),
  U('halo_scribe', 'scribe_inscribe', 'Inscribe Sigil', 'nova', 'Draws a Halo Sigil that pulses on its own turns. At most two stand at once.', { weight: 3, cooldown: 2, summon: { enemy: 'halo_sigil', count: 1, max: 2 } }),
  E('halo_sigil', 'sigil_pulse', 'Sigil Pulse', 'tx_quake', 'A weak pulse across the party. Dodge only. Smash the sigil to be rid of it.', [0.45], { stat: 'pow', target: 'all', reaction: ['dodge'], delay: 1.4, tags: ['aoe'], element: 'astral' }),
  /* Citadel Bulwark */
  U('citadel_bulwark', 'bulwark_bastion', 'Bastion', 'tx_guard', 'Raises a barrier over its allies. Break or defeat it to bring the barrier down.', { friendly: true, target: 'all', weight: 3, cooldown: 2, status: [{ id: 'bastion', to: 'all' }] }),
  E('citadel_bulwark', 'bulwark_shove', 'Citadel Shove', 'impact', 'A slow, crushing shove.', [1.6], { weight: 3, delay: 1.35, tags: HEAVY }),
  /* Rift Mimic */
  E('rift_mimic', 'mimic_swipe', 'Glass Swipe', 'tx_claw', 'A swipe at one hero.', [0.9], { weight: 2, tags: ['melee'] }),
  E('rift_mimic', 'mimic_echo', 'Stolen Echo', 'rift', 'Replays the last hero attack at part strength, with its element.', [1], { stat: 'atk', weight: 3, mimic: 0.75, delay: 1.15, tags: ['ranged'] }),
  /* Phase Harrier */
  E('phase_harrier', 'harrier_peck', 'Shard Peck', 'tx_claw', 'A quick peck.', [0.9], { weight: 2, delay: 0.9, tags: ['melee'] }),
  U('phase_harrier', 'harrier_blink', 'Phase Out', 'evasion', 'Your next attack on it passes through; it strikes next turn and is left open.', { delay: 0.7, cooldown: 3, queues: 'harrier_strike', status: [{ id: 'phased', to: 'self' }] }),
  E('phase_harrier', 'harrier_strike', 'Blink Strike', 'dash', 'Appears beside a hero and strikes, then hangs open.', [1.5], { weight: 0, tags: HEAVY, drops: ['phased'], status: [{ id: 'off_balance', to: 'self' }] }),
  /* Singularity Husk */
  E('singularity_husk', 'husk_well', 'Gravity Well', 'tx_quake', 'Drags at the whole party: slows and tears away Energy. Dodge only.', [0.4], { stat: 'pow', target: 'all', reaction: ['dodge'], cooldown: 2, weight: 3, drain: 15, status: [{ id: 'gravity', to: 'all' }], tags: ['aoe'] }),
  E('singularity_husk', 'husk_crush', 'Crushing Grip', 'impact', 'A heavy grip on one hero.', [1.4], { delay: 1.25, weight: 2, tags: HEAVY }),

  /* ---------------- bosses */
  E('fracture_warden', 'guard_smash', 'Guard Smash', 'impact', 'A crushing overhead blow. Dodge or parry.', [1.8], { delay: 1.4, cooldown: 1, weight: 3, pick: 'focus', tags: HEAVY }),
  E('fracture_warden', 'shard_spear', 'Shard Spear', 'lance', 'Two fast spear thrusts. One dodge answers both.', [0.65, 0.65], { delay: 1.15, reaction: ['dodge'], weight: 3, tags: ['melee'] }),
  E('fracture_warden', 'fracture_quake', 'Fracture Quake', 'tx_quake', 'The floor fractures across the whole party. Dodge only.', [1.2], { stat: 'pow', target: 'all', delay: 1.5, cooldown: 2, reaction: ['dodge'], phases: [1], tags: ['aoe'] }),
  E('fracture_warden', 'crushing_charge', 'Crushing Charge', 'dash', 'A full-body charge that cannot be dodged. Only a parry blunts it.', [2.1], { delay: 1.55, cooldown: 3, reaction: ['parry'], phases: [1], weight: 1, pick: 'lowestHp', tags: HEAVY }),
  /* The Null Seraph */
  E('null_seraph', 'seraph_volley', 'Null Volley', 'tx_volley', 'Two bursts of void needles at one hero.', [0.7, 0.7], { stat: 'pow', weight: 3, tags: ['ranged'] }),
  U('null_seraph', 'seraph_vanish', 'Vanish', 'evasion', 'Slips out of reach: your next attack passes through, and it strikes next turn.', { cooldown: 3, delay: 0.7, queues: 'seraph_descend', status: [{ id: 'phased', to: 'self' }] }),
  E('null_seraph', 'seraph_descend', 'Descending Wing', 'dash', 'Returns above a hero. Only a parry blunts it.', [1.9], { weight: 0, reaction: ['parry'], pick: 'lowestHp', tags: HEAVY, drops: ['phased'] }),
  E('null_seraph', 'seraph_ring', 'Null Ring', 'nova', 'A ring with no gap you can stand still in. Dodge only.', [1], { stat: 'pow', target: 'all', reaction: ['dodge'], cooldown: 2, tags: AOE }),
  E('null_seraph', 'seraph_spiral', 'Spiral Requiem', 'tx_quake', 'Three turning waves across the party, then it hangs spent. Dodge only.', [0.5, 0.5, 0.5], { stat: 'pow', target: 'all', reaction: ['dodge'], cooldown: 3, delay: 1.5, phases: [1], weight: 3, tags: BIG, status: [{ id: 'off_balance', to: 'self' }] }),
  /* The Crownless Castellan */
  E('castellan', 'crystal_sweep', 'Crystal Sweep', 'tx_claw', 'A wide sweep across the party.', [0.9], { target: 'all', delay: 1.3, weight: 3, cooldown: 1, tags: AOE }),
  E('castellan', 'pillar_fall', 'Pillar Fall', 'tx_quake', 'Sky pillars fall on everyone. Dodge only.', [0.55, 0.55], { stat: 'pow', target: 'all', reaction: ['dodge'], weight: 3, cooldown: 1, tags: AOE }),
  E('castellan', 'crownless_slam', 'Crownless Slam', 'impact', 'A tremendous slam that leaves its core open.', [2], { delay: 1.5, cooldown: 2, pick: 'focus', tags: HEAVY, status: [{ id: 'core_open', to: 'self' }] }),
  E('castellan', 'fragment_throw', 'Fragment Throw', 'tx_volley', 'Detached armour hurled at one hero. Dodge only.', [0.55, 0.55, 0.55], { reaction: ['dodge'], phases: [1], weight: 3, tags: ['ranged'] }),
  E('castellan', 'core_burst', 'Core Burst', 'nova', 'The core vents across the party, then stands exposed. Dodge only.', [1.5], { stat: 'pow', target: 'all', reaction: ['dodge'], phases: [1], cooldown: 3, delay: 1.55, tags: BIG, status: [{ id: 'core_open', to: 'self' }] }),
  /* The Paradox Regent */
  E('paradox_regent', 'mirror_cone', 'Mirrored Edge', 'tx_claw', 'A cut that returns: it leaves an echo that strikes again later.', [1], { stat: 'pow', weight: 3, status: [{ id: 'delayed_echo', to: 'primary' }], tags: ['ranged'] }),
  E('paradox_regent', 'delayed_line', 'Delayed Line', 'lance', 'A slow, exact line through one hero. Dodge only.', [1.6], { stat: 'pow', reaction: ['dodge'], delay: 1.35, weight: 2, tags: ['ranged', 'heavy'] }),
  U('paradox_regent', 'regent_split', 'Split Self', 'rift', 'Raises two illusions that shield the true body. Destroy them to open the Regent.', { once: true, weight: 4, summon: { enemy: 'regent_decoy', count: 2, max: 2 } }),
  E('paradox_regent', 'fold_collapse', 'Fold Collapse', 'tx_quake', 'The room folds on the party, then the Regent stands open. Dodge only.', [1.25], { stat: 'pow', target: 'all', reaction: ['dodge'], cooldown: 3, delay: 1.5, tags: BIG, status: [{ id: 'core_open', to: 'self' }] }),
  E('paradox_regent', 'echo_barrage', 'Echo Barrage', 'tx_volley', 'Two folding waves that leave echoes. Dodge only.', [0.55, 0.55], { stat: 'pow', target: 'all', reaction: ['dodge'], phases: [1], cooldown: 2, weight: 3, status: [{ id: 'delayed_echo', to: 'all' }], tags: AOE }),
  E('regent_decoy', 'decoy_shard', 'False Shard', 'tx_bolt', 'A weak bolt from an illusion.', [0.7], { stat: 'pow', tags: ['ranged'] }),
  /* The Oathkeeper */
  E('oathkeeper', 'oath_combo', 'Threefold Slash', 'tx_claw', 'Three sword strokes at one hero. One answer covers all three.', [0.55, 0.55, 0.75], { weight: 3, delay: 1.25, pick: 'focus', tags: ['melee'] }),
  E('oathkeeper', 'oath_wave', 'Blade Wave', 'lance', 'A wave of blades across the party. Dodge only.', [0.8], { target: 'all', reaction: ['dodge'], cooldown: 2, tags: AOE }),
  U('oathkeeper', 'oath_stance', 'Guard Stance', 'reversal', 'A true stance: strike it and it ripostes. Guard, charge or wait it out.', { weight: 2, cooldown: 2, delay: 0.85, status: [{ id: 'oath_stance', to: 'self' }] }),
  U('oathkeeper', 'oath_feint', 'False Opening', 'evasion', 'A bluff that leaves it open: punish it.', { weight: 1, cooldown: 3, delay: 0.85, status: [{ id: 'off_balance', to: 'self' }] }),
  U('oathkeeper', 'oath_step', 'Mirror Step', 'dash', 'Steps out of reach and sets its answer for next turn.', { phases: [1], weight: 3, cooldown: 3, delay: 0.7, queues: 'oath_answer', status: [{ id: 'phased', to: 'self' }] }),
  E('oathkeeper', 'oath_answer', 'Sworn Answer', 'impact', 'The answering cut. Only a parry blunts it.', [2], { weight: 0, reaction: ['parry'], pick: 'lowestHp', tags: HEAVY, drops: ['phased'] }),
  /* The Mirror Tyrant */
  U('mirror_tyrant', 'mirror_aspect', 'Mirror Aspect', 'reversal', 'Throws technique damage back. Basic attacks pass; breaking its guard shatters the mirrors.', { weight: 3, cooldown: 3, delay: 0.85, status: [{ id: 'mirrored', to: 'self' }] }),
  E('mirror_tyrant', 'prism_beam', 'Prism Beam', 'lance', 'A focused beam at one hero. Dodge only.', [1.7], { stat: 'pow', reaction: ['dodge'], delay: 1.3, weight: 3, tags: ['ranged', 'heavy'] }),
  E('mirror_tyrant', 'prism_volley', 'Prism Volley', 'tx_volley', 'Two fans of prisms across the party. Dodge only.', [0.55, 0.55], { stat: 'pow', target: 'all', reaction: ['dodge'], cooldown: 1, tags: AOE }),
  E('mirror_tyrant', 'mirror_nova', 'Mirror Nova', 'nova', 'A burst from every mirror. Dodge only.', [1.2], { stat: 'pow', target: 'all', reaction: ['dodge'], cooldown: 3, delay: 1.45, tags: BIG }),
  E('mirror_tyrant', 'shatter_slam', 'Shatter Slam', 'impact', 'Brings its mirrors down on one hero, then stands open.', [1.9], { phases: [1], cooldown: 2, delay: 1.45, pick: 'lowestHp', tags: HEAVY, status: [{ id: 'core_open', to: 'self' }] }),
  /* The Chronophage */
  E('chronophage', 'time_wells', 'Time Wells', 'rift', 'Wells open under the party and drag their time. Dodge to stay clear.', [0.3], { stat: 'pow', target: 'all', reaction: ['dodge'], cooldown: 2, weight: 3, status: [{ id: 'time_drag', to: 'all' }], tags: ['aoe'] }),
  E('chronophage', 'time_ring', 'Clockwork Ring', 'nova', 'A ring of hours with three gaps. Dodge only.', [1], { stat: 'pow', target: 'all', reaction: ['dodge'], cooldown: 1, tags: AOE }),
  E('chronophage', 'echo_slash', 'Echo Slash', 'tx_claw', 'A slash that repeats itself later.', [1.1], { weight: 3, status: [{ id: 'delayed_echo', to: 'primary' }], tags: ['melee'] }),
  U('chronophage', 'overload_charge', 'Wind the Core', 'overdrive', 'Winds its time core to burst next turn. Break its guard to stop it.', { phases: [1], cooldown: 4, weight: 4, delay: 1, queues: 'overload_burst', status: [{ id: 'coiled', to: 'self' }] }),
  E('chronophage', 'overload_burst', 'Core Overload', 'tx_quake', 'The core bursts across the party and leaves the body open. Dodge only.', [1.9], { stat: 'pow', target: 'all', reaction: ['dodge'], weight: 0, delay: 1.6, tags: BIG, drops: ['coiled'], status: [{ id: 'core_open', to: 'self' }] }),
  /* The Hollow Choir and its voices */
  E('hollow_choir', 'silent_note', 'Silent Note', 'tx_bolt', 'A single hush at one hero.', [0.9], { stat: 'pow', weight: 3, tags: ['ranged'] }),
  U('hollow_choir', 'harmony', 'Harmony', 'nova', 'The voices strike harder. Break or silence the core to end it.', { friendly: true, target: 'all', cooldown: 3, status: [{ id: 'harmony', to: 'all' }] }),
  E('hollow_choir', 'dirge', 'Final Dirge', 'tx_quake', 'The whole choir at once. Dodge only.', [1.2], { stat: 'pow', target: 'all', reaction: ['dodge'], phases: [1], cooldown: 2, weight: 3, delay: 1.45, tags: BIG }),
  E('choir_line', 'voice_line', 'Line Verse', 'lance', 'A straight, heavy note. Dodge only.', [1.35], { stat: 'pow', reaction: ['dodge'], delay: 1.35, tags: ['ranged', 'heavy'] }),
  E('choir_cone', 'voice_cone', 'Cone Verse', 'tx_bolt', 'A close note that can be turned aside. Only a parry blunts it.', [1.1], { stat: 'pow', reaction: ['parry'], tags: ['ranged'] }),
  E('choir_ring', 'voice_ring', 'Ring Verse', 'nova', 'A ringing note across the party. Dodge only.', [0.6], { stat: 'pow', target: 'all', reaction: ['dodge'], delay: 1.4, tags: AOE }),
  /* Sovereign of the Void and its parts */
  E('void_sovereign', 'void_sweep', 'Horizon Sweep', 'tx_claw', 'A sweep across the whole party.', [0.9], { target: 'all', delay: 1.4, weight: 3, cooldown: 1, tags: BIG }),
  E('void_sovereign', 'void_volley', 'Void Volley', 'tx_volley', 'Seven orbs at one hero. One answer covers them.', [0.45, 0.45, 0.45], { stat: 'pow', weight: 3, tags: ['ranged'] }),
  E('void_sovereign', 'void_lanes', 'Starless Lanes', 'tx_quake', 'Two waves of lanes. Dodge only.', [0.6, 0.6], { stat: 'pow', target: 'all', reaction: ['dodge'], phases: [1, 2], cooldown: 2, tags: AOE }),
  E('void_sovereign', 'void_beams', 'Turning Beams', 'lance', 'Three turning beams. Dodge only.', [0.5, 0.5, 0.5], { stat: 'pow', target: 'all', reaction: ['dodge'], phases: [2], cooldown: 2, weight: 3, delay: 1.45, tags: BIG }),
  U('void_sovereign', 'collapse_charge', 'Gather the Horizon', 'overdrive', 'Draws in everything for the Collapse next turn.', { phases: [2], once: true, weight: 8, delay: 1.1, queues: 'collapse_pulse', status: [{ id: 'coiled', to: 'self' }] }),
  E('void_sovereign', 'collapse_pulse', 'Collapse Pulse', 'nova', 'The once-per-battle collapse. Dodge or parry.', [2.1], { stat: 'pow', target: 'all', weight: 0, delay: 1.7, tags: BIG, drops: ['coiled'], status: [{ id: 'core_open', to: 'self' }] }),
  E('sov_anchor', 'anchor_beam', 'Anchor Beam', 'lance', 'A beam from an anchor. Dodge only.', [0.7], { stat: 'pow', reaction: ['dodge'], delay: 1.4, tags: ['ranged'] }),
  E('sov_arm', 'limb_slam', 'Limb Slam', 'impact', 'A colossal hand. Only a parry blunts it.', [1.4], { reaction: ['parry'], delay: 1.4, tags: HEAVY }),
  E('sov_head', 'head_beam', 'Crown Beam', 'tx_bolt', 'Two sweeping beams at one hero. Dodge only.', [0.8, 0.8], { stat: 'pow', reaction: ['dodge'], delay: 1.3, tags: ['ranged', 'heavy'] }),
];

type Row = Partial<EnemyDef> & Pick<EnemyDef, 'name' | 'role' | 'stats' | 'maxHp' | 'breakMax' | 'abilities' | 'art' | 'source'>;
const foe = (id: string, r: Row): EnemyDef => ({ id, weak: [], resist: [], boss: false, ...r });
const boss = (id: string, r: Row): EnemyDef => foe(id, { boss: true, ...r });
const part = (id: string, r: Row): EnemyDef => foe(id, { part: true, ...r });
const list: EnemyDef[] = [
  foe('hollow_pursuer', { name: 'Shardwalker', role: 'Melee skirmisher', stats: S(36, 20, 30, 98, 0.05), maxHp: 150, breakMax: 40, weak: ['solar', 'astral'], abilities: ['claw_rake', 'rending_lunge'], art: 'pursuer', source: 'Rush: pursuer' }),
  foe('hollow_caster', { name: 'Shard Channeler', role: 'Ranged caster', stats: S(20, 40, 22, 90, 0.05), maxHp: 120, breakMax: 35, weak: ['solar', 'physical'], abilities: ['crystal_bolt', 'shard_volley'], art: 'channeler', source: 'Rush: ranged' }),
  foe('rift_stalker', { name: 'Rift Stalker', role: 'Fast raider: coils, then dashes', stats: S(34, 20, 24, 122, 0.08), maxHp: 160, breakMax: 35, weak: ['astral', 'physical'], resist: ['void'], abilities: ['twin_cuts', 'stalker_coil', 'stalker_dash'], art: 'flanker', source: 'Rush: flanker' }),
  foe('breaker_sentinel', { name: 'Breaker Sentinel', role: 'Armoured enforcer with a wound-up slam', stats: S(44, 24, 48, 70, 0.04), maxHp: 320, breakMax: 70, weak: ['astral', 'void'], resist: ['physical'], abilities: ['breaker_fist', 'breaker_raise', 'breaker_slam'], art: 'bruiser', source: 'Rush: bruiser' }),
  foe('aegis_bearer', { name: 'Aegis Shardbearer', role: 'Elite shield bearer', stats: S(40, 24, 40, 80, 0.04), maxHp: 300, breakMax: 55, weak: ['astral', 'solar'], abilities: ['aegis_raise', 'aegis_bash', 'aegis_ram'], opening: ['aegis_raise'], art: 'aegis', source: 'Rush: aegis' }),
  foe('rift_cantor', { name: 'Rift Cantor', role: 'Elite support caster', stats: S(20, 38, 26, 88, 0.05), maxHp: 200, breakMax: 40, weak: ['physical', 'solar'], resist: ['void'], abilities: ['cantor_rally', 'cantor_fan'], opening: ['cantor_rally'], art: 'cantor', source: 'Rush: cantor' }),
  foe('sky_lancer', { name: 'Sky Lancer', role: 'Locks a vector, then dives', stats: S(40, 20, 28, 104, 0.07), maxHp: 180, breakMax: 38, weak: ['void', 'physical'], resist: ['astral'], abilities: ['lance_thrust', 'lance_lock', 'lance_dive'], art: 'sky_lancer', source: 'Rush: sky_lancer' }),
  foe('halo_scribe', { name: 'Halo Scribe', role: 'Inscribes pulsing sigils', stats: S(20, 36, 26, 88, 0.05), maxHp: 170, breakMax: 36, weak: ['void', 'physical'], resist: ['astral'], abilities: ['scribe_quill', 'scribe_inscribe'], opening: ['scribe_inscribe'], art: 'halo_scribe', source: 'Rush: halo_scribe' }),
  foe('halo_sigil', { name: 'Halo Sigil', role: 'Summoned object', stats: S(10, 34, 20, 70, 0), maxHp: 70, breakMax: 0, weak: ['void'], abilities: ['sigil_pulse'], art: 'halo_sigil', source: 'Rush: halo_sigil' }),
  foe('citadel_bulwark', { name: 'Citadel Bulwark', role: 'Elite protector', stats: S(42, 22, 50, 68, 0.03), maxHp: 330, breakMax: 70, weak: ['void', 'astral'], resist: ['physical'], abilities: ['bulwark_bastion', 'bulwark_shove'], opening: ['bulwark_bastion'], art: 'citadel_bulwark', source: 'Rush: citadel_bulwark' }),
  foe('rift_mimic', { name: 'Rift Mimic', role: 'Replays your attacks', stats: S(38, 30, 30, 100, 0.06), maxHp: 200, breakMax: 42, weak: ['solar', 'astral'], resist: ['void'], abilities: ['mimic_swipe', 'mimic_echo'], art: 'rift_mimic', source: 'Rush: rift_mimic' }),
  foe('phase_harrier', { name: 'Phase Harrier', role: 'Slips away, then strikes and hangs open', stats: S(38, 22, 24, 118, 0.07), maxHp: 160, breakMax: 32, weak: ['solar', 'physical'], resist: ['void'], abilities: ['harrier_peck', 'harrier_blink', 'harrier_strike'], art: 'phase_harrier', source: 'Rush: phase_harrier' }),
  foe('singularity_husk', { name: 'Singularity Husk', role: 'Drags and drains the party', stats: S(40, 34, 38, 74, 0.04), maxHp: 280, breakMax: 55, weak: ['solar', 'astral'], resist: ['void'], abilities: ['husk_well', 'husk_crush'], art: 'singularity_husk', source: 'Rush: singularity_husk' }),

  boss('fracture_warden', { name: 'Fracture Warden', role: 'Guardian of the Gloam Circuit', stats: S(38, 38, 36, 78, 0.06), maxHp: 1100, breakMax: 100, weak: ['solar'], abilities: ['guard_smash', 'shard_spear', 'fracture_quake', 'crushing_charge'], art: 'warden', source: 'Rush: Fracture Warden', phases: [{ at: 0.5, id: 'shatter', text: 'THE WARDEN SHATTERS ITS GUARD', spdMul: 1.1, resetBreak: true }] }),
  boss('null_seraph', { name: 'The Null Seraph', role: 'Anomaly between the Fractures', stats: S(36, 40, 28, 96, 0.07), maxHp: 1000, breakMax: 85, weak: ['physical', 'solar'], resist: ['void'], abilities: ['seraph_volley', 'seraph_vanish', 'seraph_descend', 'seraph_ring', 'seraph_spiral'], art: 'seraph', source: 'Rush: Null Seraph', phases: [{ at: 0.5, id: 'unfold', text: 'THE SERAPH UNFOLDS', spdMul: 1.15, resetBreak: true }] }),
  boss('castellan', { name: 'The Crownless Castellan', role: 'Ruined guardian of Aetherfall', stats: S(40, 36, 44, 70, 0.05), maxHp: 1050, breakMax: 90, armor: 0.65, weak: ['void', 'physical'], resist: ['astral'], abilities: ['crystal_sweep', 'pillar_fall', 'crownless_slam', 'fragment_throw', 'core_burst'], art: 'castellan', source: 'Rush: Crownless Castellan', phases: [{ at: 0.55, id: 'fragments', text: 'THE ARMOUR COMES LOOSE', spdMul: 1.15, resetBreak: true }] }),
  boss('paradox_regent', { name: 'The Paradox Regent', role: 'Monarch of the folded dimension', stats: S(30, 40, 32, 92, 0.06), maxHp: 1000, breakMax: 85, weak: ['solar', 'astral'], resist: ['void'], shielded: 0.35, abilities: ['mirror_cone', 'delayed_line', 'regent_split', 'fold_collapse', 'echo_barrage'], art: 'regent', source: 'Rush: Paradox Regent', phases: [{ at: 0.5, id: 'refold', text: 'THE REGENT REFOLDS THE ROOM', spdMul: 1.1, resetBreak: true }] }),
  part('regent_decoy', { name: 'Regent Illusion', role: 'Illusion', stats: S(20, 30, 20, 84, 0), maxHp: 110, breakMax: 0, weak: ['solar', 'astral'], abilities: ['decoy_shard'], art: 'regent', source: 'Rush: regent decoy' }),
  boss('oathkeeper', { name: 'The Oathkeeper', role: 'Rival guardian of the broken order', stats: S(44, 30, 36, 102, 0.1), maxHp: 950, breakMax: 80, weak: ['solar', 'astral'], resist: ['void'], abilities: ['oath_combo', 'oath_wave', 'oath_stance', 'oath_feint', 'oath_step', 'oath_answer'], art: 'oathkeeper', source: 'Rush: Oathkeeper', phases: [{ at: 0.5, id: 'oath', text: 'THE OATH IS RENEWED', spdMul: 1.12, resetBreak: true }] }),
  boss('mirror_tyrant', { name: 'The Mirror Tyrant', role: 'Reflective commander of the Void', stats: S(34, 40, 38, 84, 0.05), maxHp: 1050, breakMax: 80, weak: ['physical'], resist: ['astral'], abilities: ['mirror_aspect', 'prism_beam', 'prism_volley', 'mirror_nova', 'shatter_slam'], opening: ['mirror_aspect'], art: 'mirror_tyrant', source: 'Rush: Mirror Tyrant', phases: [{ at: 0.5, id: 'shards', text: 'THE MIRRORS MULTIPLY', spdMul: 1.15, resetBreak: true }] }),
  boss('chronophage', { name: 'The Chronophage', role: 'Predator of the time fracture', stats: S(40, 38, 34, 86, 0.05), maxHp: 1050, breakMax: 85, weak: ['void', 'solar'], resist: ['astral'], abilities: ['time_wells', 'time_ring', 'echo_slash', 'overload_charge', 'overload_burst'], art: 'chronophage', source: 'Rush: Chronophage', phases: [{ at: 0.5, id: 'overwind', text: 'THE CLOCK OVERWINDS', spdMul: 1.15, resetBreak: true }] }),
  boss('hollow_choir', { name: 'The Hollow Choir', role: 'The silent core', stats: S(24, 36, 30, 72, 0.04), maxHp: 700, breakMax: 70, weak: ['solar', 'physical'], resist: ['void'], shielded: 0.3, parts: [{ enemy: 'choir_line', count: 1 }, { enemy: 'choir_cone', count: 1 }, { enemy: 'choir_ring', count: 1 }], abilities: ['silent_note', 'harmony', 'dirge'], art: 'hollow_choir', source: 'Rush: Hollow Choir', phases: [{ at: 0.5, id: 'beat', text: 'THE BEAT QUICKENS', spdMul: 1.3, resetBreak: true }] }),
  part('choir_line', { name: 'Line Voice', role: 'Choir voice', stats: S(20, 36, 26, 80, 0.04), maxHp: 190, breakMax: 35, weak: ['solar', 'physical'], abilities: ['voice_line'], art: 'choir_line', source: 'Rush: choir construct' }),
  part('choir_cone', { name: 'Cone Voice', role: 'Choir voice', stats: S(20, 36, 26, 86, 0.04), maxHp: 190, breakMax: 35, weak: ['solar', 'physical'], abilities: ['voice_cone'], art: 'choir_cone', source: 'Rush: choir construct' }),
  part('choir_ring', { name: 'Ring Voice', role: 'Choir voice', stats: S(20, 34, 26, 74, 0.04), maxHp: 190, breakMax: 35, weak: ['solar', 'physical'], abilities: ['voice_ring'], art: 'choir_ring', source: 'Rush: choir construct' }),
  boss('void_sovereign', { name: 'Sovereign of the Void', role: 'The last sovereign', stats: S(40, 42, 36, 76, 0.05), maxHp: 900, breakMax: 100, weak: ['solar', 'astral'], resist: ['void'], shielded: 0, parts: [{ enemy: 'sov_anchor', count: 4 }], abilities: ['void_sweep', 'void_volley', 'void_lanes', 'void_beams', 'collapse_charge', 'collapse_pulse'], art: 'sovereign', source: 'Rush: Sovereign of the Void', phases: [{ at: 0, partsDown: true, id: 'limbs', text: 'THE ANCHORS FAIL: THE SOVEREIGN REACHES', parts: [{ enemy: 'sov_arm', count: 2 }, { enemy: 'sov_head', count: 1 }], shielded: 0, resetBreak: true }, { at: 0, partsDown: true, id: 'core', text: 'THE CORE IS BARE', spdMul: 1.2, resetBreak: true }] }),
  part('sov_anchor', { name: 'Void Anchor', role: 'Shield anchor', stats: S(10, 28, 28, 62, 0.03), maxHp: 110, breakMax: 0, weak: ['solar', 'astral'], abilities: ['anchor_beam'], art: 'sov_anchor', source: 'Rush: sovereign anchor' }),
  part('sov_arm', { name: 'Sovereign Hand', role: 'Limb', stats: S(38, 28, 34, 70, 0.04), maxHp: 240, breakMax: 40, weak: ['solar', 'astral'], abilities: ['limb_slam'], art: 'sov_arm', source: 'Rush: sovereign arm' }),
  part('sov_head', { name: 'Sovereign Crown', role: 'Head', stats: S(20, 40, 30, 78, 0.05), maxHp: 220, breakMax: 40, weak: ['solar', 'astral'], abilities: ['head_beam'], art: 'sov_head', source: 'Rush: sovereign head' }),
];
export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(list.map(e => [e.id, e]));
