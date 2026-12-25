/** What a fighter may do right now, and who it would reach. */
import type { Actor, EnemyDef, BattleState, AbilityDef } from './types';
import { ENEMIES, ABILITIES, ULTIMATES, ITEM_ABILITIES, LINK_ABILITIES } from '../content/index';
import { formDef, alive, opposing, heroDef, actorOf } from './actors';
import { RULES } from './rules';

export const enemyDef = (a: Actor): EnemyDef => ENEMIES[a.defId];
/* ------------------------------------------------------------------ queries */
export function abilitiesOf(_s: BattleState, a: Actor): AbilityDef[] {
  if (a.side === 'hero') return (formDef(a)?.abilities ?? []).map(id => ABILITIES[id]);
  return enemyDef(a)
    .abilities.map(id => ABILITIES[id])
    .filter(ab => !ab.phases || ab.phases.includes(a.phase));
}
export const has = (a: Actor, perk: string) => a.perks.includes(perk);
/** The commands a hero has beyond the form's own: the learned Ultimate, supplies in the bag, and the team techniques this party can name. */
export function extraAbilities(s: BattleState, a: Actor): AbilityDef[] {
  if (a.side !== 'hero') return [];
  const party = new Set(s.actors.filter(x => x.side === 'hero').map(x => x.defId));
  return [
    ...(a.arts ? [ABILITIES[ULTIMATES[a.defId]]] : []),
    ...ITEM_ABILITIES.filter(ab => (s.items[ab.supply!] ?? 0) > 0),
    ...LINK_ABILITIES.filter(ab => ab.heroes!.includes(a.defId) && ab.heroes!.every(h => party.has(h))),
  ];
}
/** The partners a link would call on (everyone it names but the one acting). */
export const partnersOf = (s: BattleState, a: Actor, ab: AbilityDef): Actor[] =>
  (ab.heroes ?? [])
    .filter(h => h !== a.defId)
    .map(h => s.actors.find(x => x.side === 'hero' && x.defId === h))
    .filter((x): x is Actor => !!x);
export const needsTarget = (ab: AbilityDef) =>
  ab.target === 'single' || ab.target === 'adjacent' || ab.target === 'ally' || ab.target === 'chain' || ab.target === 'fallen';
export const legalTargets = (s: BattleState, a: Actor, ab: AbilityDef): string[] =>
  ab.target === 'self'
    ? [a.id]
    : ab.target === 'ally'
      ? alive(s, a.side).map(x => x.id)
      : ab.target === 'fallen'
        ? s.actors.filter(x => x.side === a.side && x.ko).map(x => x.id)
        : opposing(s, a).map(x => x.id);
/** Why a form cannot be entered right now (null = it can). Switching forms always goes through the base form. */
export function whyNotForm(a: Actor, form: number): string | null {
  if (a.side !== 'hero') return 'No forms';
  if (a.form > 0) return 'Revert to base first';
  const f = heroDef(a).forms[form];
  if (!f || form === 0) return 'No such form';
  if (!a.forms.includes(form)) return 'Not yet awakened';
  return a.drive < f.entry ? `Needs ${f.entry} Drive` : null;
}
export function whyNot(s: BattleState, a: Actor, ab: AbilityDef, target?: string, form?: number): string | null {
  if (a.ko) return 'Down';
  if (!abilitiesOf(s, a).some(x => x.id === ab.id) && !extraAbilities(s, a).some(x => x.id === ab.id))
    return ab.kind === 'item' ? 'None left' : ab.kind === 'ultimate' ? 'Not yet learned' : 'Not available in this form';
  if (ab.kind === 'ultimate' && a.ult < RULES.ult.max) return `Ultimate ${Math.floor(a.ult)} / ${RULES.ult.max}`;
  if (ab.kind === 'link') {
    if (s.link < RULES.link.max) return `Link ${Math.floor(s.link)} / ${RULES.link.max}`;
    const down = partnersOf(s, a, ab).find(p => p.ko);
    if (down) return `${down.name} is down`;
  }
  if (ab.target === 'fallen' && !legalTargets(s, a, ab).length) return 'No one is down';
  if ((a.cooldowns[ab.id] ?? 0) > 0) return `Recharging: ${a.cooldowns[ab.id]} more turn${a.cooldowns[ab.id] === 1 ? '' : 's'}`;
  if (a.energy < ab.cost) return `Needs ${ab.cost} Energy`;
  if (ab.kind === 'transform') {
    if (form !== undefined) return whyNotForm(a, form);
    const higher = heroDef(a)
      .forms.slice(1)
      .filter(f => a.forms.includes(f.id));
    if (a.form > 0) return 'Revert to base first';
    if (!higher.length) return 'No form awakened yet';
    const least = Math.min(...higher.map(f => f.entry));
    return a.drive < least ? `Needs ${least} Drive` : null;
  }
  if (ab.kind === 'revert' && a.form === 0) return 'Already in base form';
  if (ab.kind === 'overdrive') {
    if (a.form === 0) return 'Transform first';
    if (a.odLeft > 0) return 'Overdrive is already running';
    if (a.od < RULES.odMax) return `Overdrive ${Math.floor(a.od)} / ${RULES.odMax}`;
  }
  if (target !== undefined && needsTarget(ab) && !legalTargets(s, a, ab).includes(target)) return 'Invalid target';
  return null;
}
/** Neighbours (by slot order among the living) of a primary target. */
export function neighbours(s: BattleState, primary: Actor): Actor[] {
  const row = alive(s, primary.side),
    i = row.findIndex(x => x.id === primary.id);
  return [row[i - 1], row[i + 1]].filter((x): x is Actor => !!x);
}
export function resolveTargets(s: BattleState, a: Actor, ab: AbilityDef, target?: string): string[] {
  if (ab.target === 'self') return [a.id];
  if (ab.target === 'all') return opposing(s, a).map(x => x.id);
  const legal = legalTargets(s, a, ab);
  if (!legal.length) return [];
  const p = actorOf(s, target && legal.includes(target) ? target : legal[0]);
  if (ab.target === 'adjacent') return [p.id, ...neighbours(s, p).map(x => x.id)];
  if (ab.target === 'chain') {
    const i = legal.indexOf(p.id);
    return [...legal.slice(i), ...legal.slice(0, i)];
  }
  return [p.id];
}
/** Which targets each hit of an action lands on (the preview and the resolver share it). */
export function hitPlan(ab: AbilityDef, targets: string[]): string[][] {
  if (ab.target === 'chain') {
    const count: Record<string, number> = {},
      cap = ab.cap ?? ab.hits.length;
    let cursor = 0;
    return ab.hits.map(() => {
      for (let k = 0; k < targets.length; k++) {
        const id = targets[(cursor + k) % targets.length];
        if ((count[id] ?? 0) < cap) {
          count[id] = (count[id] ?? 0) + 1;
          cursor = (cursor + k + 1) % targets.length;
          return [id];
        }
      }
      return [];
    });
  }
  return ab.hits.map(h => (ab.target !== 'adjacent' ? targets : h.on === 'adjacent' ? targets.slice(1) : targets.slice(0, 1)));
}
/** The form a transform command means when none is named: the first one the actor can afford. */
export const defaultForm = (a: Actor): number | undefined =>
  a.side === 'hero'
    ? heroDef(a)
        .forms.slice(1)
        .find(f => !whyNotForm(a, f.id))?.id
    : undefined;
