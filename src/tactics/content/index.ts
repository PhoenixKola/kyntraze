/** Fracture Tactics content: four heroes, their thirteen kits, the foes and practice encounters. Typed, versioned data; the engine reads only this. Real-time Rush numbers are never imported: techniques are adapted from the live Rush kits into turn semantics. */
import { characters } from '../../characters/catalog';
import type { AbilityDef, HeroDef } from '../core/types';
import { RULES } from '../core/rules';
import { LINK_ABILITIES, ULTIMATES, ULTIMATE_ABILITIES } from './arts';
import { CONTRACTS, MILESTONES } from './contracts';
import { ENCOUNTERS } from './encounters';
import { ITEMS, ITEM_ABILITIES } from './items';
import { OVERDRIVE } from './familiars';
import { ENEMIES, ENEMY_ABILITIES, SHARED_ABILITIES } from './foes';
import { KAI, KAI_ABILITIES } from './kai';
import { REN_ABILITIES, REN_HERO } from './ren';
import { SORA_ABILITIES, SORA_HERO } from './sora';
import { STATUSES } from './statuses';
import { VEX_ABILITIES, VEX_HERO } from './vex';

export { ARENAS, ARENA_IDS, ENCOUNTERS, ENCOUNTER_IDS } from './encounters';
export { FAMILIARS, OVERDRIVE } from './familiars';
export { ENEMIES } from './foes';
export { STATUSES } from './statuses';
export { LINK_ABILITIES, ULTIMATES } from './arts';
export { ITEM_ABILITIES } from './items';
export const CONTENT_VERSION = 4;

export const ABILITY_LIST: AbilityDef[] = [...SHARED_ABILITIES, ...KAI_ABILITIES, ...REN_ABILITIES, ...SORA_ABILITIES, ...VEX_ABILITIES, ...ULTIMATE_ABILITIES, ...LINK_ABILITIES, ...ITEM_ABILITIES, ...ENEMY_ABILITIES];
export const ABILITIES: Record<string, AbilityDef> = Object.fromEntries(ABILITY_LIST.map(a => [a.id, a]));
/** Tactics hero bundles (local rules), keyed by canonical id. A published character that takes the party-recruit role must have one: composition below fails loudly otherwise. */
const BUNDLES: Record<string, HeroDef> = { kai: KAI, ren: REN_HERO, sora: SORA_HERO, vex: VEX_HERO };
export const HERO_IDS: string[] = characters.forMode('tactics').map(c => { if (!BUNDLES[c.id]) throw new Error(`Tactics: no hero bundle registered for published character "${c.id}"`); return c.id; });
export const HEROES: Record<string, HeroDef> = Object.fromEntries(HERO_IDS.map(id => [id, BUNDLES[id]]));

/** Content self-check used by the tests and the loader: ids are unique and resolve, every kit has its full shape, forms respect their tier ceilings. */
export function validateContent(): string[] {
  const errs: string[] = [];
  if (Object.keys(ABILITIES).length !== ABILITY_LIST.length) errs.push('duplicate ability id');
  for (const a of ABILITY_LIST) {
    const strikes = a.kind === 'attack' || a.kind === 'technique' || a.kind === 'signature';
    if (strikes && a.target !== 'self' && a.target !== 'ally' && !a.hits.length && !(a.status ?? []).some(s => STATUSES[s.id]?.delayed)) errs.push(`${a.id}: nothing happens to its target`);
    if (strikes && !a.hits.length && !a.status?.length) errs.push(`${a.id}: does nothing`);
    for (const s of a.status ?? []) if (!STATUSES[s.id]) errs.push(`${a.id}: unknown status ${s.id}`);
    if (a.consume && STATUSES[a.consume.id]?.kind !== 'mark') errs.push(`${a.id}: consumes a non-mark ${a.consume.id}`);
    if (a.target === 'chain' && a.hits.length > 0 && (a.cap ?? a.hits.length) < 1) errs.push(`${a.id}: chain cap`);
  }
  for (const h of Object.values(HEROES)) h.forms.forEach((f, i) => {
    if (f.id !== i) errs.push(`${h.id}/${f.name}: form id must equal its index`);
    for (const id of f.abilities) if (!ABILITIES[id]) errs.push(`${h.id}/${f.id}: unknown ability ${id}`);
    const kit = f.abilities.map(id => ABILITIES[id]).filter(Boolean);
    if (kit[0]?.kind !== 'attack') errs.push(`${h.id}/${f.id}: the first command must be the attack`);
    if (kit.filter(a => a.kind === 'technique').length !== 3) errs.push(`${h.id}/${f.id}: needs three techniques`);
    if (kit.filter(a => a.kind === 'signature').length !== (i ? 1 : 0)) errs.push(`${h.id}/${f.id}: signature count`);
    if (f.tier) { const t = RULES.tiers[f.tier]; if (f.dmg > t.dmg || f.spd > t.spd) errs.push(`${h.id}/${f.id}: above its tier ceiling`); }
  });
  for (const e of Object.values(ENEMIES)) {
    for (const id of e.abilities) if (!ABILITIES[id]) errs.push(`${e.id}: unknown ability ${id}`);
    for (const id of e.opening ?? []) if (!e.abilities.includes(id)) errs.push(`${e.id}: opens with a move it does not have`);
    for (const q of [...(e.parts ?? []), ...(e.phases ?? []).flatMap(x => x.parts ?? [])]) if (!ENEMIES[q.enemy]?.part) errs.push(`${e.id}: ${q.enemy} is not a part`);
  }
  for (const a of ABILITY_LIST) {
    if (a.kind !== 'enemy') continue;
    if (a.queues && (!ABILITIES[a.queues] || ABILITIES[a.queues].weight !== 0)) errs.push(`${a.id}: queues an unknown or freely chosen move`);
    if (a.summon && !ENEMIES[a.summon.enemy]) errs.push(`${a.id}: summons the unknown ${a.summon.enemy}`);
    for (const s of a.status ?? []) if (!STATUSES[s.id]) errs.push(`${a.id}: unknown status ${s.id}`);
    for (const id of a.drops ?? []) if (!STATUSES[id]) errs.push(`${a.id}: drops unknown ${id}`);
    if (a.hits.length && !a.friendly && a.target !== 'self' && !a.reaction?.length) errs.push(`${a.id}: a hostile move must say how it can be answered`);
  }
  for (const list of Object.values(OVERDRIVE)) for (const o of list) for (const id of [o?.onHit, o?.onStart]) if (id && !STATUSES[id]) errs.push(`overdrive: unknown status ${id}`);
  for (const enc of Object.values(ENCOUNTERS)) for (const size of enc.sizes) { if (!size.enemies.length || size.enemies.length > 4) errs.push(`${enc.id}: 1 to 4 foes`); for (const e of size.enemies) if (!ENEMIES[e] || ENEMIES[e].part) errs.push(`${enc.id}: unknown or part enemy ${e}`); }
  for (const h of HERO_IDS) { if (ABILITIES[ULTIMATES[h]]?.kind !== 'ultimate') errs.push(`${h}: no ultimate`); }
  for (const l of LINK_ABILITIES) { for (const h of l.heroes!) if (!HEROES[h]) errs.push(`${l.id}: unknown hero ${h}`); for (const h of l.hits) if (!h.by || !l.heroes!.includes(h.by)) errs.push(`${l.id}: a strike without its hero`); for (const h of l.heroes!) if (!l.hits.some(x => x.by === h)) errs.push(`${l.id}: ${h} takes no part`); }
  for (const c of CONTRACTS) { if (!ENCOUNTERS[c.id]) errs.push(`contract ${c.id}: no such encounter`); if (c.item && !ITEMS[c.item]) errs.push(`contract ${c.id}: unknown item ${c.item}`); }
  for (const m of MILESTONES) { if (m.require.kind === 'clear' && !CONTRACTS.some(c => c.id === (m.require as { contract: string }).contract)) errs.push(`${m.id}: unknown contract`); for (const [h, f] of m.forms ?? []) if (!HEROES[h]?.forms[f]) errs.push(`${m.id}: unknown form ${h}/${f}`); }
  for (const h of HERO_IDS) for (const f of HEROES[h].forms.slice(1)) if (!MILESTONES.some(m => m.forms?.some(([x, y]) => x === h && y === f.id))) errs.push(`${h}/${f.id}: no milestone opens it`);
  return errs;
}
