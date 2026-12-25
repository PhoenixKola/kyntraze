/** Local registration of a Beasts echo authored after B64: the companion-to-echo link, the legendary echo species (a creature with its own stats and
 * rules, never a human hero), the moves it needs that do not exist yet, and the trial opponent that awards it. Validated first and all-or-nothing;
 * `undo` restores the shared tables for an isolated test. Beasts keeps its own rules: no Rush transformation or Overdrive is imposed on a creature. */
import { ECHO_LINKS } from './echoes';
import { MOVE, MOVES } from './moves';
import { ECHOES, SPECIES, SPECIES_BY_ID } from './species';
import { ZONE_BY_ID } from './campaign';
import { OPPONENTS, OPPONENT_BY_ID, type Opponent } from './opponents';
import type { MoveDef, SpeciesDef } from '../core/types';
import { AREAS } from '../world/areaData';
import type { Spot } from '../world/areas';
import { dist, walkable, type Pt } from '../world/walk';

/** where the trial stands in its zone's world screen (1536x1024 art space, on the walkable ground), what its marker says and whose portrait greets the Keeper */
export interface TrialSpot {
  at: Pt;
  label: string;
  portrait?: string;
}
export interface BeastsBundle {
  hero: string;
  species: SpeciesDef;
  moves: MoveDef[];
  trial: Opponent;
  spot: TrialSpot;
}
type Reg = { get(id: string): { modes: Partial<Record<string, unknown>>; companion: { id: string } } | undefined };
const has = (o: object, k: string) => Object.hasOwn(o, k);

export function validateBeastsBundle(b: BeastsBundle, reg: Reg): string[] {
  const e: string[] = [],
    c = reg.get(b.hero);
  if (!c?.modes.beasts) return [`${b.hero}: not a Beasts-linked character in the active registry`];
  if (ECHO_LINKS.some(l => l.companion === c.companion.id)) e.push(`${c.companion.id}: companion already has an echo`);
  const sp = b.species;
  if (has(SPECIES_BY_ID, sp.id)) e.push(`${sp.id}: duplicate species id`);
  if (sp.rarity !== 'legend') e.push(`${sp.id}: an echo is a legend-rarity species`);
  const all = new Set([...MOVES.map(m => m.id), ...b.moves.map(m => m.id)]);
  if (new Set(b.moves.map(m => m.id)).size !== b.moves.length || b.moves.some(m => has(MOVE, m.id))) e.push(`${b.hero}: duplicate move id`);
  if (sp.learn.length < 4) e.push(`${sp.id}: must learn at least four moves`);
  for (const l of sp.learn) if (!all.has(l.move)) e.push(`${sp.id}: unknown move ${l.move}`);
  if (!sp.signature || !all.has(sp.signature)) e.push(`${sp.id}: signature move missing`);
  const bs = Object.values(sp.base);
  if (bs.some(v => !(v > 0))) e.push(`${sp.id}: base stats must be positive`);
  const t = b.trial;
  if (has(OPPONENT_BY_ID, t.id)) e.push(`${t.id}: duplicate trial id`);
  if (t.kind !== 'trial' || t.team.length !== 1 || t.team[0].species !== sp.id)
    e.push(`${t.id}: the trial fields exactly the echo species`);
  if (!ZONE_BY_ID[t.zone]) e.push(`${t.id}: unknown zone`);
  if (t.requires && !OPPONENTS.some(o => o.sets === t.requires)) e.push(`${t.id}: requires a flag nothing sets (${t.requires})`);
  const area = AREAS[t.zone];
  if (!area) e.push(`${t.id}: zone ${t.zone} has no world screen`);
  else if (!b.spot?.label) e.push(`${t.id}: the trial needs a world spot`);
  else {
    if (!walkable(b.spot.at, area.walk)) e.push(`${t.id}: its spot is off the walkable ground`);
    if ([...area.spots.map(s => s.at), ...area.exits.map(x => x.at)].some(p => dist(p, b.spot.at) < 90))
      e.push(`${t.id}: its spot crowds another spot or exit`);
  }
  return e;
}
export function registerBeastsEcho(b: BeastsBundle, reg: Reg): () => void {
  const errs = validateBeastsBundle(b, reg);
  if (errs.length) throw new Error(`Beasts bundle "${b.hero}" is incomplete: ${errs.join('; ')}`);
  const comp = reg.get(b.hero)!.companion.id;
  for (const m of b.moves) {
    MOVES.push(m);
    MOVE[m.id] = m;
  }
  SPECIES.push(b.species);
  SPECIES_BY_ID[b.species.id] = b.species;
  ECHOES.push(b.species.id);
  OPPONENTS.push(b.trial);
  OPPONENT_BY_ID[b.trial.id] = b.trial;
  ECHO_LINKS.push({ companion: comp, species: b.species.id, trial: b.trial.id });
  const spot: Spot = {
      id: b.trial.id,
      at: b.spot.at,
      kind: 'trial',
      label: b.spot.label,
      opponent: b.trial.id,
      ...(b.spot.portrait ? { portrait: b.spot.portrait } : {}),
    },
    spots = AREAS[b.trial.zone]!.spots;
  spots.push(spot);
  return () => {
    {
      const i = spots.indexOf(spot);
      if (i >= 0) spots.splice(i, 1);
    }
    for (const m of b.moves) {
      delete MOVE[m.id];
      const i = MOVES.indexOf(m);
      if (i >= 0) MOVES.splice(i, 1);
    }
    for (const [list, x] of [
      [SPECIES, b.species],
      [OPPONENTS, b.trial],
    ] as const) {
      const i = (list as unknown[]).indexOf(x);
      if (i >= 0) (list as unknown[]).splice(i, 1);
    }
    delete SPECIES_BY_ID[b.species.id];
    delete OPPONENT_BY_ID[b.trial.id];
    const j = ECHOES.indexOf(b.species.id);
    if (j >= 0) ECHOES.splice(j, 1);
    const k = ECHO_LINKS.findIndex(l => l.species === b.species.id);
    if (k >= 0) ECHO_LINKS.splice(k, 1);
  };
}
