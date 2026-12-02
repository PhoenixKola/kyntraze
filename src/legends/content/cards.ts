/** The B46 core set: 120 deckable cards (24 per hero allegiance and 24 neutral). Data only: every cost, target and effect is machine-readable. Fracture cards fill the one field slot. B44 ids are unchanged. */
import type { Allegiance, CardDef, Effect, HeroId, Mark, TargetSpec, When, Who } from '../core/types';
import { BASE, FORMS } from './champions';
import { PASSIVES, upgradeOf } from './passives';

export const CONTENT_VERSION = 'b50.1';
const ally = (label = 'an ally', o: Partial<TargetSpec> = {}): TargetSpec => ({ side: 'ally', label, ...o });
const foe = (label = 'an enemy unit', o: Partial<TargetSpec> = {}): TargetSpec => ({ side: 'enemy', label, ...o });
const fighter = (): TargetSpec => foe('an attacking or blocking enemy', { combatant: true });
const hurt = (who: Who, amount: number): Effect => ({ op: 'damage', who, amount });
const mark = (who: Who, m: Mark, n = 1): Effect => ({ op: 'mark', who, mark: m, n });
const buff = (who: Who, atk: number, hp = 0): Effect => ({ op: 'buff', who, ...(atk ? { atk } : {}), ...(hp ? { hp } : {}), until: 'round' });
const gain = (who: Who, keyword: 'barrier' | 'ward' | 'breach'): Effect => ({ op: 'keyword', who, keyword, until: 'round' });
const guard = (who: Who, amount: number): Effect => ({ op: 'guard', who, amount });
const heal = (who: Who, amount: number): Effect => ({ op: 'heal', who, amount });
const draw = (amount: number): Effect => ({ op: 'draw', amount });
const boost = (at: number, text: string, ...effects: Effect[]) => ({ at, text, effects });
/** a pair Technique: the printed effect always works; the rest needs both champions on the table */
const pair = (partner: HeroId, text: string, ...effects: Effect[]) => ({ at: 0, with: partner, text, effects });
const on = (when: When, ...effects: Effect[]) => ({ when, effects });

type Draft = Omit<CardDef, 'allegiance' | 'rarity'> & { rarity?: CardDef['rarity'] };
const set = (allegiance: Allegiance, list: Draft[]): CardDef[] => list.map(c => ({ ...c, allegiance, rarity: c.rarity ?? (c.kind === 'champion' ? 'champion' : c.cost >= 5 || c.boost?.with ? 'epic' : c.cost >= 3 ? 'rare' : 'common') }));
const foeActor = (art: string, o: { ranged?: boolean; big?: boolean } = {}) => ({ kind: 'foe' as const, art, ...o });
const champion = (hero: HeroId) => ({ kind: 'champion' as const, hero, stage: 0, actor: { kind: 'hero' as const, hero }, triggers: BASE[hero].triggers, goals: BASE[hero].goals });
const familiar = (hero: HeroId, art: 'dragon' | 'fox' | 'phoenix' | 'guardian', ranged = false) => ({ kind: 'familiar' as const, hero, actor: { kind: 'familiar' as const, art, ranged } });

const KAI = set('kai', [
  { id: 'kai_champion', name: 'Kai, Kinetic Vanguard', ...champion('kai'), cost: 3, atk: 3, hp: 4, text: 'Momentum: when you play a Technique, Kai gains +1 attack this round (up to 2 times).' },
  { id: 'kai_beast', name: 'Solar Wyrmling', ...familiar('kai', 'dragon', true), cost: 3, atk: 2, hp: 3, text: 'When this attacks, your champion gains +2 attack this round. Fuses with Stillfire Apex Kai.', triggers: [{ when: 'attack', effects: [buff('champion', 2)] }] },
  { id: 'kai_lancer', name: 'Sky Lancer Scout', kind: 'unit', cost: 2, atk: 2, hp: 2, actor: foeActor('sky_lancer'), text: 'When this strikes the enemy Core, draw 1 card.', triggers: [{ when: 'strikeCore', effects: [draw(1)] }] },
  { id: 'kai_bulwark', name: 'Citadel Bulwark', kind: 'unit', cost: 4, atk: 3, hp: 6, actor: foeActor('citadel_bulwark', { big: true }), text: 'Summon: give another ally Barrier.', triggers: [{ when: 'summon', target: ally('another ally', { other: true }), effects: [{ op: 'keyword', who: 'target', keyword: 'barrier', until: 'permanent' }] }] },
  { id: 'kai_comet', name: 'Comet Fists', kind: 'technique', timing: 'deliberate', cost: 2, text: 'Give an ally +2 attack and Breach this round.', targets: [ally()], effects: [buff('target', 2), gain('target', 'breach')], boost: boost(1, 'Flarebound: it also gains +1 health this round.', buff('target', 0, 1)) },
  { id: 'kai_lance', name: 'Fracture Lance', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Deal 3 damage to an enemy unit. If that defeats it, deal 1 damage to the enemy Core.', targets: [foe()], effects: [{ op: 'damage', who: 'target', amount: 3, finish: 1 }] },
  { id: 'kai_guard', name: 'Flare Guard', kind: 'technique', timing: 'reactive', cost: 1, text: 'Give an ally Barrier this round.', targets: [ally()], effects: [gain('target', 'barrier')] },
  { id: 'kai_step', name: 'Surge Step', kind: 'technique', timing: 'reactive', cost: 1, text: 'Give an ally +1 attack and Guard 1 this round.', targets: [ally()], effects: [buff('target', 1), guard('target', 1)], boost: boost(1, 'Flarebound: draw 1 card.', draw(1)) },
  { id: 'kai_bloom', name: 'Nova Bloom', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Deal 1 damage to every enemy unit.', effects: [hurt('enemies', 1)], boost: boost(1, 'Flarebound: your champion gains +2 attack this round.', buff('champion', 2)) },
  { id: 'kai_vortex', name: 'Solar Vortex', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Deal 2 damage to up to 2 enemy units.', targets: [foe('enemy units', { max: 2 })], effects: [hurt('targets', 2)], boost: boost(2, 'Cometheart: deal 1 more damage to each.', hurt('targets', 1)) },
  { id: 'kai_fang', name: 'Dragonfang Rush', kind: 'technique', timing: 'deliberate', cost: 3, signature: true, text: 'Signature. Deal 3 damage to an enemy unit.', targets: [foe()], effects: [hurt('target', 3)], boost: boost(2, 'Cometheart: the dragon also deals 2 damage to the weakest enemy unit.', hurt('weakest', 2)) },
  { id: 'kai_cannon', name: 'Cometbreaker Cannon', kind: 'technique', timing: 'deliberate', cost: 5, signature: true, text: 'Signature. Deal 5 damage to an enemy unit.', targets: [foe()], effects: [hurt('target', 5)], boost: boost(3, 'Stillfire Apex: deal 2 damage to the enemy Core.', { op: 'core', amount: 2 }) },
  { id: 'kai_echo', name: 'Silver Echo', kind: 'technique', timing: 'reactive', cost: 2, text: 'A silver afterimage protects an ally: Guard 3 this round.', targets: [ally()], effects: [guard('target', 3)], boost: boost(3, 'Stillfire Apex: it also gains Barrier.', gain('target', 'barrier')) },
  { id: 'kai_rift', name: 'Silver Rift', kind: 'technique', timing: 'reactive', cost: 3, signature: true, text: 'Signature. Deal 3 damage to an attacking or blocking enemy unit.', targets: [fighter()], effects: [hurt('target', 3)], boost: boost(3, 'Stillfire Apex: your champion gains Barrier.', gain('champion', 'barrier')) },
  { id: 'kai_gauntlet', name: 'Relay Gauntlet', kind: 'relic', cost: 2, text: 'The wearer has +1 attack and +1 health. When it strikes, gain 1 reserve energy.', grant: { atk: 1, hp: 1 }, triggers: [{ when: 'strike', effects: [{ op: 'reserve', amount: 1 }] }] },
  { id: 'kai_circuit', name: 'Kindled Circuit', kind: 'fracture', cost: 2, discount: 1, text: 'Your first Technique each round costs 1 less.' },
  { id: 'kai_sigil', name: 'Halo Sigil', kind: 'unit', cost: 2, atk: 1, hp: 3, actor: foeActor('halo_sigil', { ranged: true }), text: 'When you play your 2nd Technique in a round, this gains +2 attack this round.', triggers: [{ when: 'technique', nth: 2, effects: [buff('self', 2)] }] },
  { id: 'kai_castellan', name: 'Crownless Castellan', kind: 'unit', cost: 6, atk: 5, hp: 7, actor: foeActor('castellan', { big: true }), text: 'Summon: give every ally Guard 1 this round.', triggers: [on('summon', guard('allies', 1))] },
  { id: 'kai_seraph', name: 'The Null Seraph', kind: 'unit', cost: 7, atk: 6, hp: 7, actor: foeActor('seraph', { big: true, ranged: true }), text: 'Summon: deal 3 damage to an enemy unit.', triggers: [{ when: 'summon', target: foe(), effects: [hurt('target', 3)] }] },
  { id: 'kai_dragonfall', name: 'Crimson Dragonfall', kind: 'technique', timing: 'deliberate', cost: 4, text: 'Pair. Deal 3 damage to an enemy unit.', targets: [foe()], effects: [hurt('target', 3)], boost: pair('ren', 'With Kai and Ren: deal 2 damage to every enemy unit.', hurt('enemies', 2)) },
  { id: 'kai_fracture_oath', name: 'Oath of Fracture', kind: 'technique', timing: 'reactive', cost: 2, text: 'Pair. Give an ally Guard 2 this round.', targets: [ally()], effects: [guard('target', 2)], boost: pair('vex', 'With Kai and Vex: it also gains Barrier.', gain('target', 'barrier')) },
  { id: 'kai_core', name: 'Comet Core', kind: 'relic', cost: 3, text: 'The wearer has +2 attack and +1 health, and gains Barrier when equipped.', grant: { atk: 2, hp: 1 }, triggers: [on('summon', { op: 'keyword', who: 'self', keyword: 'barrier', until: 'permanent' })] },
  { id: 'kai_mantle', name: 'Silver Mantle', kind: 'relic', cost: 2, text: 'The wearer has +2 health. When it attacks, it gains +1 attack this round.', grant: { hp: 2 }, triggers: [on('attack', buff('self', 1))] },
  { id: 'kai_beacon', name: 'Skybeacon', kind: 'fracture', cost: 4, text: 'Your units have +1 attack.', aura: { scope: 'allies', atk: 1 } },
]);

const REN = set('ren', [
  { id: 'ren_champion', name: 'Ren, Crimson Fighter', ...champion('ren'), cost: 3, atk: 4, hp: 3, text: 'When Ren strikes a unit, brand it with Ash.' },
  { id: 'ren_beast', name: 'Ember Kit', ...familiar('ren', 'fox'), cost: 2, atk: 2, hp: 2, text: 'When this attacks, deal 1 damage to the weakest enemy unit. Fuses with Ashen Eclipse Ren.', triggers: [{ when: 'attack', effects: [hurt('weakest', 1)] }] },
  { id: 'ren_hammer', name: 'Furnace Hammer', kind: 'unit', cost: 4, atk: 5, hp: 4, keywords: ['breach'], actor: foeActor('bruiser', { big: true }), text: 'Breach.' },
  { id: 'ren_stalker', name: 'Ember Stalker', kind: 'unit', cost: 2, atk: 3, hp: 2, actor: foeActor('flanker'), text: 'Summon: brand an enemy unit.', triggers: [{ when: 'summon', target: foe(), effects: [mark('target', 'brand')] }] },
  { id: 'ren_break', name: 'Crimson Break', kind: 'technique', timing: 'reactive', cost: 2, text: 'Deal 2 damage to an enemy unit that is attacking or blocking.', targets: [fighter()], effects: [hurt('target', 2)], boost: boost(1, 'Crimson Ascendant: brand it.', mark('target', 'brand')) },
  { id: 'ren_meteor', name: 'Meteor Rush', kind: 'technique', timing: 'deliberate', cost: 3, text: 'An ally deals damage equal to its attack to an enemy unit.', targets: [ally('the ally who strikes'), foe('the enemy it hits')], effects: [{ op: 'damage', who: 'second', amount: 'power' }] },
  { id: 'ren_finisher', name: 'Bloodstar Finisher', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Defeat a damaged or branded enemy unit with 4 or less health.', targets: [foe('a weakened enemy', { weakened: true, maxHealth: 4 })], effects: [{ op: 'defeat', who: 'target' }] },
  { id: 'ren_chain', name: 'Hammer Chain', kind: 'technique', timing: 'deliberate', cost: 2, text: 'Deal 1 damage to up to 2 enemy units and brand them.', targets: [foe('enemy units', { max: 2 })], effects: [hurt('targets', 1), mark('targets', 'brand')], boost: boost(1, 'Crimson Ascendant: your champion gains +1 attack this round.', buff('champion', 1)) },
  { id: 'ren_cyclone', name: 'Infernal Cyclone', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Deal 1 damage to every enemy unit.', effects: [hurt('enemies', 1)], boost: boost(1, 'Crimson Ascendant: brand every enemy unit.', mark('enemies', 'brand')) },
  { id: 'ren_rampage', name: 'Scarlet Rampage', kind: 'technique', timing: 'deliberate', cost: 2, text: 'Give an ally +3 attack and Breach this round.', targets: [ally()], effects: [buff('target', 3), gain('target', 'breach')], boost: boost(1, 'Crimson Ascendant: heal 2 damage from your champion.', heal('champion', 2)) },
  { id: 'ren_maul', name: 'Eclipse Maul', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Deal 3 damage to an enemy unit, and 2 more if it is branded.', targets: [foe()], effects: [{ op: 'damage', who: 'target', amount: 3, plus: { mark: 'brand', amount: 2 } }], boost: boost(2, 'Ashen Eclipse: deal 1 damage to the enemy Core.', { op: 'core', amount: 1 }) },
  { id: 'ren_rupture', name: 'Ninefold Rupture', kind: 'technique', timing: 'deliberate', cost: 4, text: 'Consume every Ash Brand on enemy units: each stack deals 2 damage.', effects: [{ op: 'consume', who: 'enemies', mark: 'brand', per: 2 }], boost: boost(2, 'Ashen Eclipse: then brand every enemy unit.', mark('enemies', 'brand')) },
  { id: 'ren_cataclysm', name: 'Ashen Cataclysm', kind: 'technique', timing: 'deliberate', cost: 6, text: 'Deal 3 damage to every enemy unit.', effects: [hurt('enemies', 3)], boost: boost(2, 'Ashen Eclipse: deal 2 damage to the enemy Core.', { op: 'core', amount: 2 }) },
  { id: 'ren_impact', name: 'Bloodstar Impact', kind: 'technique', timing: 'reactive', cost: 2, text: 'Give an ally +2 attack this round. Deal 1 damage to an enemy unit and brand it.', targets: [ally(), foe()], effects: [buff('target', 2), hurt('second', 1), mark('second', 'brand')], boost: boost(1, 'Crimson Ascendant: draw 1 card.', draw(1)) },
  { id: 'ren_knuckles', name: 'Ashen Knuckles', kind: 'relic', cost: 2, text: 'The wearer has +3 attack. When it is defeated, deal 1 damage to the enemy Core.', grant: { atk: 3 }, triggers: [{ when: 'defeated', effects: [{ op: 'core', amount: 1 }] }] },
  { id: 'ren_ring', name: 'Scorched Ring', kind: 'fracture', cost: 3, text: 'Your attacking units have +1 attack.', aura: { scope: 'allies', atk: 1, attacking: true } },
  { id: 'ren_warden', name: 'Fracture Warden', kind: 'unit', cost: 6, atk: 6, hp: 6, actor: foeActor('warden', { big: true }), text: 'Summon: deal 1 damage to every enemy unit and brand it.', triggers: [on('summon', hurt('enemies', 1), mark('enemies', 'brand'))] },
  { id: 'ren_hand', name: 'Sovereign Hand', kind: 'unit', cost: 3, atk: 4, hp: 2, actor: foeActor('sov_arm'), text: 'When this is defeated, deal 2 damage to the strongest enemy unit.', triggers: [on('defeated', hurt('strongest', 2))] },
  { id: 'ren_cone', name: 'Cone Voice', kind: 'unit', cost: 2, atk: 2, hp: 2, actor: foeActor('choir_cone', { ranged: true }), text: 'When this attacks, brand the strongest enemy unit.', triggers: [on('attack', mark('strongest', 'brand'))] },
  { id: 'ren_singularity', name: 'Scarlet Singularity', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Pair. Deal 2 damage to up to 2 enemy units.', targets: [foe('enemy units', { max: 2 })], effects: [hurt('targets', 2)], boost: pair('sora', 'With Ren and Sora: put 1 Star Trace on every enemy unit.', mark('enemies', 'trace')) },
  { id: 'ren_catastrophe', name: 'Crimson Catastrophe', kind: 'technique', timing: 'deliberate', cost: 5, text: 'Deal 4 damage to an enemy unit, then 1 damage to every enemy unit.', targets: [foe()], effects: [hurt('target', 4), hurt('enemies', 1)] },
  { id: 'ren_iron', name: 'Brand Iron', kind: 'relic', cost: 2, text: 'The wearer has +1 attack. When it strikes a unit, brand it.', grant: { atk: 1 }, triggers: [on('strike', mark('struck', 'brand'))] },
  { id: 'ren_pelt', name: 'Fox Spirit Pelt', kind: 'relic', cost: 3, text: 'The wearer has +2 attack and gains Breach when equipped.', grant: { atk: 2 }, triggers: [on('summon', { op: 'keyword', who: 'self', keyword: 'breach', until: 'permanent' })] },
  { id: 'ren_gate', name: 'Ember Gate', kind: 'fracture', cost: 4, text: 'At the end of each round, deal 1 damage to the weakest enemy unit.', triggers: [on('roundEnd', hurt('weakest', 1))] },
]);

const SORA = set('sora', [
  { id: 'sora_champion', name: 'Sora, Starlit Marksman', ...champion('sora'), cost: 3, atk: 3, hp: 5, text: 'Summon: put 1 Star Trace on an enemy unit.' },
  { id: 'sora_beast', name: 'Dawn Fledgling', ...familiar('sora', 'phoenix', true), cost: 2, atk: 1, hp: 3, text: 'At the end of each round, heal 1 damage from your champion. Fuses with Eventide Seraph Sora.', triggers: [{ when: 'roundEnd', effects: [heal('champion', 1)] }] },
  { id: 'sora_harrier', name: 'Phase Harrier', kind: 'unit', cost: 3, atk: 3, hp: 4, actor: foeActor('phase_harrier'), text: 'Summon: put 2 Star Trace on an enemy unit.', triggers: [{ when: 'summon', target: foe(), effects: [mark('target', 'trace', 2)] }] },
  { id: 'sora_voice', name: 'Choir Voice', kind: 'unit', cost: 2, atk: 2, hp: 3, actor: foeActor('choir_line', { ranged: true }), text: 'When this attacks, put 1 Star Trace on the strongest enemy unit.', triggers: [{ when: 'attack', effects: [mark('strongest', 'trace')] }] },
  { id: 'sora_volley', name: 'Azure Volley', kind: 'technique', timing: 'deliberate', cost: 2, text: 'Deal 1 damage to up to 3 enemy units.', targets: [foe('enemy units', { max: 3 })], effects: [hurt('targets', 1)], boost: boost(1, 'Azure Sovereign: put 1 Star Trace on each.', mark('targets', 'trace')) },
  { id: 'sora_lance', name: 'Celestial Lance', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Consume the Star Trace on an enemy unit for 1 damage each, then deal 3 damage to it.', targets: [foe()], effects: [{ op: 'consume', who: 'target', mark: 'trace', per: 1 }, hurt('target', 3)] },
  { id: 'sora_horizon', name: 'Zero Horizon', kind: 'technique', timing: 'deliberate', cost: 5, text: 'Consume every Star Trace on enemy units for 2 damage each, then deal 1 damage to every enemy unit.', effects: [{ op: 'consume', who: 'enemies', mark: 'trace', per: 2 }, hurt('enemies', 1)], boost: boost(2, 'Eventide Seraph: heal 2 damage from each of your units.', heal('allies', 2)) },
  { id: 'sora_prison', name: 'Azure Prison', kind: 'technique', timing: 'deliberate', cost: 2, text: 'Exhaust an enemy unit and put 1 Star Trace on it.', targets: [foe()], effects: [{ op: 'exhaust', who: 'target' }, mark('target', 'trace')], boost: boost(1, 'Azure Sovereign: it also takes 1 damage.', hurt('target', 1)) },
  { id: 'sora_spear', name: 'Heaven’s Spear', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Deal 3 damage to an enemy unit, and 3 more if it carries Star Trace.', targets: [foe()], effects: [{ op: 'damage', who: 'target', amount: 3, plus: { mark: 'trace', amount: 3 } }], boost: boost(2, 'Eventide Seraph: your champion gains +2 health this round.', buff('champion', 0, 2)) },
  { id: 'sora_collapse', name: 'Celestial Collapse', kind: 'technique', timing: 'deliberate', cost: 4, text: 'Put 1 Star Trace on every enemy unit and deal 1 damage to each.', effects: [mark('enemies', 'trace'), hurt('enemies', 1)], boost: boost(1, 'Azure Sovereign: draw 1 card.', draw(1)) },
  { id: 'sora_pierce', name: 'Constellation Pierce', kind: 'technique', timing: 'reactive', cost: 2, text: 'Give an ally +1 health this round. Deal 2 damage to an attacking or blocking enemy unit.', targets: [ally(), fighter()], effects: [buff('target', 0, 1), hurt('second', 2)], boost: boost(1, 'Azure Sovereign: put 1 Star Trace on that enemy.', mark('second', 'trace')) },
  { id: 'sora_descent', name: 'Seraph’s Descent', kind: 'technique', timing: 'reactive', cost: 1, text: 'Give an ally +1 attack and Guard 2 this round.', targets: [ally()], effects: [buff('target', 1), guard('target', 2)], boost: boost(2, 'Eventide Seraph: heal 3 damage from it.', heal('target', 3)) },
  { id: 'sora_judgment', name: 'Eventide Judgment', kind: 'technique', timing: 'deliberate', cost: 6, text: 'Deal 2 damage to every enemy unit, and 2 more to those carrying Star Trace.', effects: [{ op: 'damage', who: 'enemies', amount: 2, plus: { mark: 'trace', amount: 2 } }], boost: boost(2, 'Eventide Seraph: heal 2 damage from each of your units.', heal('allies', 2)) },
  { id: 'sora_rebirth', name: 'Astral Rebirth', kind: 'technique', timing: 'reactive', cost: 3, text: 'Heal 9 damage from an ally and give it +2 health this round.', targets: [ally()], effects: [heal('target', 9), buff('target', 0, 2)], boost: boost(2, 'Eventide Seraph: it also gains Ward.', gain('target', 'ward')) },
  { id: 'sora_compass', name: 'Star Compass', kind: 'relic', cost: 2, text: 'The wearer has +1 attack. When it strikes a unit, put 1 Star Trace on it.', grant: { atk: 1 }, triggers: [{ when: 'strike', effects: [mark('struck', 'trace')] }] },
  { id: 'sora_observatory', name: 'Eventide Observatory', kind: 'fracture', cost: 3, text: 'At the start of each round, put 1 Star Trace on the strongest enemy unit.', triggers: [{ when: 'roundStart', effects: [mark('strongest', 'trace')] }] },
  { id: 'sora_regent', name: 'Paradox Regent', kind: 'unit', cost: 6, atk: 4, hp: 7, actor: foeActor('regent', { big: true, ranged: true }), text: 'Summon: exhaust the strongest enemy unit and put 1 Star Trace on it.', triggers: [on('summon', mark('strongest', 'trace'), { op: 'exhaust', who: 'strongest' })] },
  { id: 'sora_ring', name: 'Ring Voice', kind: 'unit', cost: 3, atk: 2, hp: 4, actor: foeActor('choir_ring', { ranged: true }), text: 'Summon: give another ally Ward.', triggers: [{ when: 'summon', target: ally('another ally', { other: true }), effects: [{ op: 'keyword', who: 'target', keyword: 'ward', until: 'permanent' }] }] },
  { id: 'sora_choir', name: 'Hollow Choir', kind: 'unit', cost: 4, atk: 3, hp: 5, actor: foeActor('hollow_choir', { big: true, ranged: true }), text: 'When this attacks, heal 1 damage from each of your units.', triggers: [on('attack', heal('allies', 1))] },
  { id: 'sora_convergence', name: 'Fracture Convergence', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Pair. Deal 3 damage to an enemy unit.', targets: [foe()], effects: [hurt('target', 3)], boost: pair('kai', 'With Sora and Kai: draw 2 cards.', draw(2)) },
  { id: 'sora_horizon_link', name: 'Eclipse Horizon', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Pair. Exhaust an enemy unit and put 2 Star Trace on it.', targets: [foe()], effects: [{ op: 'exhaust', who: 'target' }, mark('target', 'trace', 2)], boost: pair('vex', 'With Sora and Vex: put 1 Oath Mark on every enemy unit.', mark('enemies', 'oath')) },
  { id: 'sora_feather', name: 'Seraph Feather', kind: 'relic', cost: 2, text: 'The wearer has +1 health. At the start of each round, heal 2 damage from it.', grant: { hp: 1 }, triggers: [on('roundStart', heal('self', 2))] },
  { id: 'sora_bow', name: 'Starstring Bow', kind: 'relic', cost: 3, text: 'The wearer has +2 attack. When it attacks, put 1 Star Trace on the strongest enemy unit.', grant: { atk: 2 }, triggers: [on('attack', mark('strongest', 'trace'))] },
  { id: 'sora_skygate', name: 'Skygate', kind: 'fracture', cost: 4, text: 'At the end of each round, heal 2 damage from your champion and gain 1 reserve energy.', triggers: [on('roundEnd', heal('champion', 2), { op: 'reserve', amount: 1 })] },
]);

const VEX = set('vex', [
  { id: 'vex_champion', name: 'Vex, Exiled Blade', ...champion('vex'), cost: 3, atk: 3, hp: 4, text: 'Summon: Vex gains Barrier.' },
  { id: 'vex_beast', name: 'Abyssal Warden', ...familiar('vex', 'guardian'), cost: 3, atk: 1, hp: 5, text: 'Summon: give another ally Barrier. When this strikes a unit, put 1 Oath Mark on it. Fuses with Voidheart Exile Vex.', triggers: [{ when: 'summon', target: ally('another ally', { other: true }), effects: [{ op: 'keyword', who: 'target', keyword: 'barrier', until: 'permanent' }] }, { when: 'strike', effects: [mark('struck', 'oath')] }] },
  { id: 'vex_husk', name: 'Singularity Husk', kind: 'unit', cost: 3, atk: 3, hp: 4, actor: foeActor('singularity_husk'), text: 'When this strikes a unit, put 1 Oath Mark on it.', triggers: [{ when: 'strike', effects: [mark('struck', 'oath')] }] },
  { id: 'vex_anchor', name: 'Void Anchor', kind: 'unit', cost: 2, atk: 1, hp: 4, actor: foeActor('sov_anchor', { ranged: true }), text: 'At the start of each round, this gains Guard 1.', triggers: [{ when: 'roundStart', effects: [guard('self', 1)] }] },
  { id: 'vex_halo', name: 'Parry Halo', kind: 'technique', timing: 'reactive', cost: 1, text: 'Give an ally Guard 2 this round.', targets: [ally()], effects: [guard('target', 2)], boost: boost(1, 'Riftbound: your champion gains Guard 1.', guard('champion', 1)) },
  { id: 'vex_reversal', name: 'Rift Reversal', kind: 'technique', timing: 'reactive', cost: 2, text: 'Deal 2 damage to an attacking or blocking enemy unit and put 1 Oath Mark on it.', targets: [fighter()], effects: [hurt('target', 2), mark('target', 'oath')], boost: boost(2, 'Voidheart Exile: your champion gains Barrier.', gain('champion', 'barrier')) },
  { id: 'vex_mirror', name: 'Mirror Guard', kind: 'technique', timing: 'reactive', cost: 2, text: 'Give an ally Barrier and Ward this round.', targets: [ally()], effects: [gain('target', 'barrier'), gain('target', 'ward')], boost: boost(1, 'Riftbound: draw 1 card.', draw(1)) },
  { id: 'vex_execution', name: 'Rift Execution', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Consume the Oath Marks on a marked enemy unit: each stack deals 3 damage.', targets: [foe('an Oath-marked enemy', { marked: 'oath' })], effects: [{ op: 'consume', who: 'target', mark: 'oath', per: 3 }], boost: boost(2, 'Voidheart Exile: deal 1 damage to the enemy Core.', { op: 'core', amount: 1 }) },
  { id: 'vex_ruin', name: 'Oath of Ruin', kind: 'technique', timing: 'deliberate', cost: 3, text: 'Put 2 Oath Marks on an enemy unit and deal 1 damage to it.', targets: [foe()], effects: [mark('target', 'oath', 2), hurt('target', 1)], boost: boost(1, 'Riftbound: put 1 Oath Mark on every enemy unit.', mark('enemies', 'oath')) },
  { id: 'vex_fang', name: 'Abyssal Fang', kind: 'technique', timing: 'reactive', cost: 3, text: 'Deal 3 damage to an attacking or blocking enemy unit.', targets: [fighter()], effects: [hurt('target', 3)], boost: boost(2, 'Voidheart Exile: heal 2 damage from your champion.', heal('champion', 2)) },
  { id: 'vex_legion', name: 'Phantom Legion', kind: 'technique', timing: 'reactive', cost: 3, text: 'Give every ally Guard 1 this round.', effects: [guard('allies', 1)], boost: boost(1, 'Riftbound: your champion gains +2 attack this round.', buff('champion', 2)) },
  { id: 'vex_severance', name: 'Dimensional Severance', kind: 'technique', timing: 'deliberate', cost: 4, text: 'Return an enemy unit to its owner’s hand.', targets: [foe()], effects: [{ op: 'return', who: 'target' }], boost: boost(2, 'Voidheart Exile: draw 1 card.', draw(1)) },
  { id: 'vex_domain', name: 'Domain of the Exile', kind: 'technique', timing: 'reactive', cost: 4, text: 'Counter an enemy Technique waiting to resolve. Your champion gains Guard 2 this round.', targets: [{ side: 'enemy-technique', label: 'an enemy Technique' }], effects: [{ op: 'counter' }, guard('champion', 2)], boost: boost(2, 'Voidheart Exile: draw 1 card.', draw(1)) },
  { id: 'vex_horizon', name: 'Event Horizon', kind: 'technique', timing: 'deliberate', cost: 6, text: 'Deal 2 damage to every enemy unit and put 1 Oath Mark on each.', effects: [hurt('enemies', 2), mark('enemies', 'oath')], boost: boost(2, 'Voidheart Exile: your champion gains Barrier.', gain('champion', 'barrier')) },
  { id: 'vex_edge', name: 'Oathbound Edge', kind: 'relic', cost: 2, text: 'The wearer has +1 attack, and gains Guard 1 now and at the start of each round.', grant: { atk: 1 }, triggers: [{ when: 'summon', effects: [guard('self', 1)] }, { when: 'roundStart', effects: [guard('self', 1)] }] },
  { id: 'vex_threshold', name: 'Exile’s Threshold', kind: 'fracture', cost: 3, text: 'At the start of each round, your champion gains Guard 2.', triggers: [{ when: 'roundStart', effects: [guard('champion', 2)] }] },
  { id: 'vex_keeper', name: 'The Oathkeeper', kind: 'unit', cost: 5, atk: 4, hp: 6, actor: foeActor('oathkeeper', { big: true }), text: 'Summon: this gains Guard 3 this round. When this strikes a unit, put 1 Oath Mark on it.', triggers: [on('summon', guard('self', 3)), on('strike', mark('struck', 'oath'))] },
  { id: 'vex_tyrant', name: 'The Mirror Tyrant', kind: 'unit', cost: 6, atk: 5, hp: 6, actor: foeActor('mirror_tyrant', { big: true }), text: 'Summon: put 1 Oath Mark on every enemy unit.', triggers: [on('summon', mark('enemies', 'oath'))] },
  { id: 'vex_crown', name: 'Sovereign Crown', kind: 'unit', cost: 2, atk: 1, hp: 4, actor: foeActor('sov_head', { ranged: true }), text: 'When this attacks, put 1 Oath Mark on the strongest enemy unit.', triggers: [on('attack', mark('strongest', 'oath'))] },
  { id: 'vex_ruinbreaker', name: 'Ruinbreaker', kind: 'technique', timing: 'reactive', cost: 3, text: 'Pair. Deal 2 damage to an attacking or blocking enemy unit.', targets: [fighter()], effects: [hurt('target', 2)], boost: pair('ren', 'With Vex and Ren: brand every enemy unit.', mark('enemies', 'brand')) },
  { id: 'vex_oathbind', name: 'Oathbind', kind: 'technique', timing: 'reactive', cost: 2, text: 'Put 2 Oath Marks on an attacking or blocking enemy unit.', targets: [fighter()], effects: [mark('target', 'oath', 2)] },
  { id: 'vex_cloak', name: 'Exile’s Cloak', kind: 'relic', cost: 2, text: 'The wearer has +2 health and gains Ward when equipped.', grant: { hp: 2 }, triggers: [on('summon', { op: 'keyword', who: 'self', keyword: 'ward', until: 'permanent' })] },
  { id: 'vex_wager', name: 'Mirror Wager', kind: 'relic', cost: 3, text: 'The wearer has +1 attack and +1 health. When it is defeated, draw 2 cards.', grant: { atk: 1, hp: 1 }, triggers: [on('defeated', draw(2))] },
  { id: 'vex_shrine', name: 'Mirror Shrine', kind: 'fracture', cost: 4, text: 'At the start of each round, put 1 Oath Mark on the strongest enemy unit.', triggers: [on('roundStart', mark('strongest', 'oath'))] },
]);

const NEUTRAL = set('neutral', [
  { id: 'n_walker', name: 'Shardwalker', kind: 'unit', cost: 1, atk: 1, hp: 2, actor: foeActor('pursuer'), text: 'When this attacks, it gains +1 attack this round.', triggers: [{ when: 'attack', effects: [buff('self', 1)] }] },
  { id: 'n_channeler', name: 'Shard Channeler', kind: 'unit', cost: 2, atk: 2, hp: 2, actor: foeActor('channeler', { ranged: true }), text: 'Summon: deal 1 damage to an enemy unit.', triggers: [{ when: 'summon', target: foe(), effects: [hurt('target', 1)] }] },
  { id: 'n_aegis', name: 'Aegis Shardbearer', kind: 'unit', cost: 3, atk: 2, hp: 4, keywords: ['barrier'], actor: foeActor('aegis', { big: true }), text: 'Barrier.' },
  { id: 'n_cantor', name: 'Rift Cantor', kind: 'unit', cost: 3, atk: 2, hp: 3, actor: foeActor('cantor', { ranged: true }), text: 'Your other units have +1 health.', aura: { scope: 'others', hp: 1 } },
  { id: 'n_scribe', name: 'Halo Scribe', kind: 'unit', cost: 3, atk: 2, hp: 3, actor: foeActor('halo_scribe', { ranged: true }), text: 'Summon: draw 1 card.', triggers: [{ when: 'summon', effects: [draw(1)] }] },
  { id: 'n_mimic', name: 'Rift Mimic', kind: 'unit', cost: 5, atk: 4, hp: 5, actor: foeActor('rift_mimic'), text: 'Summon: raise its attack to match the strongest enemy unit.', triggers: [{ when: 'summon', effects: [{ op: 'mimic' }] }] },
  { id: 'n_spark', name: 'Rift Spark', kind: 'technique', timing: 'deliberate', cost: 1, text: 'Deal 1 damage to up to 2 enemy units.', targets: [foe('enemy units', { max: 2 })], effects: [hurt('targets', 1)] },
  { id: 'n_mend', name: 'Mending Draught', kind: 'technique', timing: 'reactive', cost: 1, text: 'Heal 3 damage from an ally.', targets: [ally()], effects: [heal('target', 3)] },
  { id: 'n_ward', name: 'Aether Ward', kind: 'technique', timing: 'reactive', cost: 1, text: 'Give an ally Ward and +1 health this round.', targets: [ally()], effects: [gain('target', 'ward'), buff('target', 0, 1)] },
  { id: 'n_null', name: 'Null Seal', kind: 'technique', timing: 'reactive', cost: 3, text: 'Counter an enemy Technique waiting to resolve.', targets: [{ side: 'enemy-technique', label: 'an enemy Technique' }], effects: [{ op: 'counter' }] },
  { id: 'n_recall', name: 'Fold Back', kind: 'technique', timing: 'deliberate', cost: 2, text: 'Return a unit to its owner’s hand.', targets: [{ side: 'any', label: 'any unit' }], effects: [{ op: 'return', who: 'target' }] },
  { id: 'n_insight', name: 'Archive Insight', kind: 'technique', timing: 'deliberate', cost: 2, text: 'Draw 2 cards.', effects: [draw(2)] },
  { id: 'n_plate', name: 'Shardplate', kind: 'relic', cost: 2, text: 'The wearer has +3 health.', grant: { hp: 3 } },
  { id: 'n_lens', name: 'Starglass Lens', kind: 'relic', cost: 3, text: 'The wearer has +1 attack, and gains Ward now and at the start of each round.', grant: { atk: 1 }, triggers: [{ when: 'summon', effects: [{ op: 'keyword', who: 'self', keyword: 'ward', until: 'permanent' }] }, { when: 'roundStart', effects: [{ op: 'keyword', who: 'self', keyword: 'ward', until: 'permanent' }] }] },
  { id: 'n_sanctuary', name: 'Sanctuary Ring', kind: 'fracture', cost: 3, text: 'At the end of each round, heal 1 damage from each of your units.', triggers: [{ when: 'roundEnd', effects: [heal('allies', 1)] }] },
  { id: 'n_storm', name: 'Fracture Storm', kind: 'fracture', cost: 3, text: 'At the start of each round, deal 1 damage to every unit.', triggers: [{ when: 'roundStart', effects: [hurt('units', 1)] }] },
  { id: 'n_chrono', name: 'The Chronophage', kind: 'unit', cost: 5, atk: 3, hp: 6, actor: foeActor('chronophage', { big: true }), text: 'Summon: draw 2 cards.', triggers: [on('summon', draw(2))] },
  { id: 'n_sovereign', name: 'Sovereign of the Void', kind: 'unit', cost: 9, atk: 8, hp: 10, actor: foeActor('sovereign', { big: true }), text: 'Summon: deal 2 damage to every enemy unit.', triggers: [on('summon', hurt('enemies', 2))] },
  { id: 'n_vial', name: 'Ether Vial', kind: 'technique', timing: 'deliberate', cost: 1, text: 'Gain 2 reserve energy.', effects: [{ op: 'reserve', amount: 2 }] },
  { id: 'n_ember', name: 'Phoenix Ember', kind: 'technique', timing: 'reactive', cost: 2, text: 'Heal 5 damage from an ally and give it +1 attack this round.', targets: [ally()], effects: [heal('target', 5), buff('target', 1)] },
  { id: 'n_edge', name: 'Breaker Edge', kind: 'relic', cost: 1, text: 'The wearer has +1 attack.', grant: { atk: 1 } },
  { id: 'n_crest', name: 'Reliquary Crest', kind: 'relic', cost: 4, text: 'The wearer has +2 attack and +3 health.', grant: { atk: 2, hp: 3 } },
  { id: 'n_relay', name: 'Reactor Relay', kind: 'fracture', cost: 2, text: 'At the end of each round, gain 1 reserve energy.', triggers: [on('roundEnd', { op: 'reserve', amount: 1 })] },
  { id: 'n_cache', name: 'Reliquary Cache', kind: 'fracture', cost: 5, text: 'At the start of each round, draw 1 card.', triggers: [on('roundStart', draw(1))] },
]);

/** every deckable card */
export const CARDS: readonly CardDef[] = [...KAI, ...REN, ...SORA, ...VEX, ...NEUTRAL];
/** every definition by id, linked champion states included */
/** adventure-only upgrade copies (`id+`) of every deckable card; not part of CARDS */
export const UPGRADES: readonly CardDef[] = CARDS.map(upgradeOf).filter((c): c is CardDef => !!c);
export const CARD: Readonly<Record<string, CardDef>> = Object.fromEntries([...CARDS, ...FORMS, ...PASSIVES, ...UPGRADES].map(c => [c.id, c]));
/** playable from a hand in an adventure deck: any real card or its upgrade; never a linked state or an encounter passive */
export const isDeckable = (c: CardDef) => c.kind !== 'form' && c.kind !== 'overdrive' && !c.id.startsWith('rule_');
/** a card the standard game knows: the 120 core cards, never an adventure upgrade, an encounter rule or a linked state */
export const isStandard = (id: string) => Object.hasOwn(CARD, id) && CARD[id].kind !== 'form' && CARD[id].kind !== 'overdrive' && !CARD[id].base && !id.startsWith('rule_');
export const baseId = (id: string) => CARD[id]?.base ?? id;
export const isUnitCard = (c: CardDef) => c.kind === 'unit' || c.kind === 'champion' || c.kind === 'familiar';
export const KEYWORDS: Record<'barrier' | 'ward' | 'breach' | 'guard' | 'exhausted' | 'brand' | 'trace' | 'oath', { name: string; text: string }> = {
  barrier: { name: 'Barrier', text: 'Prevents the next damage this unit would take, then is gone.' },
  ward: { name: 'Ward', text: 'Cancels the next enemy Technique that targets only this unit, then is gone. Does not stop attacks.' },
  breach: { name: 'Breach', text: 'Attack damage beyond the blocker’s health and Guard carries through to the Core. A blocker with Barrier stops it.' },
  guard: { name: 'Guard', text: 'Guard N prevents the next N damage, until the round ends.' },
  exhausted: { name: 'Exhausted', text: 'Has attacked or blocked, or was locked down. Cannot attack or block until next round.' },
  brand: { name: 'Ash Brand', text: 'Ren’s mark (up to 3). A branded unit takes 1 extra damage every time it is damaged. Some Techniques consume the stacks.' },
  trace: { name: 'Star Trace', text: 'Sora’s mark (up to 3). Does nothing alone: Sora’s Techniques consume it or strike harder. 1 stack fades at each round’s end.' },
  oath: { name: 'Oath Mark', text: 'Vex’s mark (up to 2). Each stack gives -1 attack. 1 stack fades at each round’s end.' },
};
