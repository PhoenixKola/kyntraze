/** A battle as text, and back. */
import type { Scale, BattleState, Actor } from './types';
import { HEROES, ENCOUNTERS, ENEMIES, STATUSES } from '../content/index';

export const NO_SCALE: Scale = { hp: 1, atk: 1, def: 1, spd: 1 };
/* ------------------------------------------------------------------ snapshots */
export const serialize = (s: BattleState): string => JSON.stringify({ ...s, events: [] });
/** A B41 snapshot (v3) resumes as a practice battle: every form and art open, no supplies, empty gauges. */
export function migrate(o: Record<string, unknown> | null): BattleState | null {
  if (!o || typeof o !== 'object') return null;
  if (o.v !== 3) return o as unknown as BattleState;
  if (!Array.isArray(o.actors)) return null;
  const actors = (o.actors as Actor[]).map(a => ({
    ...a,
    level: 1,
    forms: a.side === 'hero' ? (HEROES[a.defId]?.forms.map(f => f.id) ?? [0]) : [0],
    perks: [],
    ult: 0,
    arts: a.side === 'hero',
  }));
  return { ...(o as unknown as BattleState), v: 4, actors, link: 0, lastStriker: null, items: {}, scale: { ...NO_SCALE } };
}
export function restore(json: string): BattleState | null {
  try {
    const o = migrate(JSON.parse(json));
    if (o?.v !== 4 || !ENCOUNTERS[o.encounter] || !Array.isArray(o.actors) || typeof o.rng !== 'number' || typeof o.tick !== 'number')
      return null;
    for (const a of o.actors) {
      if (typeof a.id !== 'string' || !Number.isFinite(a.hp) || !(a.side === 'hero' ? HEROES[a.defId] : ENEMIES[a.defId])) return null;
      if (a.side === 'hero' && (!HEROES[a.defId].forms[a.form] || !Array.isArray(a.forms) || !Array.isArray(a.perks))) return null;
      if (!Array.isArray(a.statuses) || a.statuses.some(st => !STATUSES[st.id])) return null;
    }
    if (!o.items || typeof o.items !== 'object' || !Number.isFinite(o.link) || !o.scale) return null;
    o.events = [];
    return o;
  } catch {
    return null;
  }
}
