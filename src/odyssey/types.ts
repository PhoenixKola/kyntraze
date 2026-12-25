/** Serializable state of one Fracture Odyssey journey (lives on GameState.odyssey; plain numbers and strings only, so it can travel in an online snapshot). */
import type { FinaleMod, ObjFamily, OdyArena, Realm, SideId, StageNode } from './data';

/** The conceptual stage machine. Combat is the only stage in which GameState.phase is 'running'; every other stage holds the world frozen under phase 'odyssey' (or 'upgrade' while a reward pick is open). */
export type OdyStage = 'combat' | 'clear_pending' | 'exit_open' | 'exit_prompt' | 'sanctuary' | 'route_select' | 'transferring' | 'summary';
export interface Anchor {
  id: string;
  x: number;
  y: number;
  p: number;
  done: boolean;
  sym: number;
}
export interface Objective {
  family: ObjFamily /** explore: the family's own task; gate: the guardian gate is open; guardian: the guardian is out; done */;
  phase: 'explore' | 'gate' | 'guardian' | 'done';
  anchors: Anchor[] /** index of the active relay / next escort waypoint */;
  active: number /** required enemy ids (breach) */;
  ids: number[] /** breach: the group has been called in */;
  called: boolean;
  spawnFail: number;
  callAt: number;
  /** escort beacon position and its route; seal order */ beacon: { x: number; y: number; idx: number; wait: boolean } | null;
  route: { x: number; y: number }[];
  order: number[];
  next: number;
  wrong: number;
  interrupted: boolean;
  gate: { x: number; y: number; p: number } | null;
  guardianId: number;
  note: string;
  cd: number;
}
export interface SideState {
  id: SideId;
  x: number;
  y: number;
  st: 'idle' | 'live' | 'done';
  ids: number[];
  p: number;
  paid: boolean;
}
export interface Fragment {
  x: number;
  y: number;
  p: number;
  got: boolean;
}
export interface ExitPortal {
  x: number;
  y: number;
  open: boolean;
  inside: boolean;
  since: number;
  cd: number;
  settleT: number;
}
export interface Decision {
  id: string;
  kind: 'sanctuary' | 'route';
  epoch: number /** per fighter: the ids that fighter may pick (sanctuary offers differ per fighter) */;
  offers: string[][] /** per fighter: the choice made (null = none yet) */;
  picks: (string | null)[] /** per fighter: a vote was cast by a connected player (route) */;
  votes: (string | null)[];
  /** seconds the vote has been open once the first vote landed (-1 = no vote yet) and its limit (0 = no timer) */ t: number;
  limit: number /** how it was resolved (shown to the players) */;
  resolved: string /** label of what was auto-picked */;
  note: string;
}
export interface JourneyEntry {
  ix: number;
  arena: OdyArena;
  realm: Realm | null;
  name: string;
  guardian: string;
  guardianDown: boolean;
  risk: string;
  objective: ObjFamily;
  seconds: number;
  side: SideId | null;
  sideDone: boolean;
  fragment: boolean;
}
export interface OdyResult {
  won: boolean;
  seconds: number;
  combat: number;
  stages: number;
  guardians: string[];
  resonance: string[];
  discoveries: string[];
  archive: boolean;
  route: string[];
  mod: FinaleMod | null;
  entry: Realm;
}
export interface OdyState {
  v: 1;
  runId: string;
  root: number;
  rules: number;
  living: boolean;
  entry: Realm;
  /** the immutable record of the journey so far: one entry per stage visited (the current one last) */ nodes: StageNode[];
  journal: JourneyEntry[];
  /** stage index == epoch: every transition increments it, and every command carries it */ ix: number;
  node: StageNode;
  stage: OdyStage;
  /** sim time the stage began, the escalation offset added to the pressure clock, and the stage's active combat seconds */ stageStart: number;
  bias: number;
  combat: number;
  totalCombat: number;
  grace: number;
  obj: Objective;
  side: SideState | null;
  fragment: Fragment | null;
  exit: ExitPortal | null;
  /** realms whose resonance fragment has been attuned, the earned resonance tokens, discoveries (lore ids) and claimed reward ids */ fragments: Realm[];
  resonance: string[];
  discoveries: string[];
  claimed: string[];
  guardians: string[];
  decision: Decision | null /** options to come back to after the Silent Archive */;
  resume: string[] | null;
  archive: {
    offered: boolean;
    entered: boolean;
    done: boolean;
  } /** B67: the optional rival detour (at most one per journey, chosen by the run seed) */;
  rival: { offered: boolean; entered: boolean; done: boolean; id: string };
  /** per fighter: has this client finished building the new stage (transfer handshake), and the seconds left to wait for it */ ready: boolean[];
  readyLeft: number;
  mod: FinaleMod | null;
  /** hazards of this stage come from another realm's table (the chosen finale modifier) */ hazardSrc: OdyArena | null;
  /** bargain: enemy hp multiplier this stage; and a per-stage id counter for objective ids */ pact: number;
  result: OdyResult | null;
  notices: { id: number; text: string; at: number }[];
  nid: number;
}
