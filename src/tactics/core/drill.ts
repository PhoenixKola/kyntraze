/** The timing trainer: one hero, one foe, one attack again and again. It only sets the board up between blows; the blow itself is resolved by the ordinary rules, so what is learned here is what a battle asks for. */
import { ABILITIES, ENCOUNTERS, ENEMIES } from '../content';
import { actorOf } from './actors';
import { chooseIntent } from './effects';
import { createBattle } from './engine';
import { advance } from './turns';
import type { BattleState } from './types';

export interface DrillMove {
  foe: string;
  ability: string;
}
/** enough to outlive the hardest single blow; it is refilled after every one */
const HARDY = 6;

/** every attack in a fight that can be dodged or parried, each foe's own in turn */
export function drillMoves(encounter: string): DrillMove[] {
  const out: DrillMove[] = [];
  for (const foe of new Set(ENCOUNTERS[encounter]?.sizes[0].enemies ?? [])) {
    const d = ENEMIES[foe];
    for (const ability of d.abilities) {
      const ab = ABILITIES[ability];
      if (ab.reaction?.length && ab.hits.length && !ab.friendly && !ab.mimic) out.push({ foe, ability });
    }
  }
  return out;
}
export function createDrill(encounter: string, seed: number, hero: string, move: DrillMove): BattleState {
  const s = createBattle(encounter, seed, { party: [hero] }),
    h = actorOf(s, 'h0'),
    foe = s.actors.find(a => a.side === 'enemy' && a.defId === move.foe)!;
  s.actors = [h, foe];
  h.maxHp *= HARDY;
  s.events = s.events.filter(e => e.t === 'battle_start');
  s.pending = null;
  nextBlow(s, move.ability);
  return s;
}
/** Both sides fresh, the hero's turn passed, and the chosen attack on its way. */
export function nextBlow(s: BattleState, ability: string) {
  const h = actorOf(s, 'h0'),
    foe = s.actors.find(a => a.side === 'enemy')!;
  for (const a of [h, foe]) {
    a.hp = a.maxHp;
    a.ko = false;
    a.shield = 0;
    a.statuses = [];
    a.stagger = false;
    a.guard = false;
    if (a.brk) a.brk = { ...a.brk, cur: a.brk.max, exposed: false };
  }
  s.outcome = null;
  s.active = null;
  s.phase = 'command';
  foe.cooldowns = {};
  foe.queued = ability;
  foe.nextAct = s.tick + 1;
  h.nextAct = s.tick + 2;
  chooseIntent(s, foe);
  advance(s);
}
