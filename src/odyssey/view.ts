/** B55: the pure UI view of an Odyssey (labels, choices, journey strip). Everything the React layer shows is derived here from GameState.odyssey, so a snapshot of that block is enough to render any client. */
import { FINALE_MODS, PHASE_NAMES, REALM, RISK, SANCTUARY, type FinaleMod, type Realm } from './data';
import type { Decision, JourneyEntry, OdyResult, OdyStage } from './types';
import { RELIC_BY_ID, type RelicId } from '../b22/relics';
import { RIVALS } from '../nemesis/rivals';
import type { RivalId } from '../nemesis/types';
import type { GameState } from '../sim/GameState';
import { healFraction } from '../sim/OdysseySystem';
import { objectiveView, type ObjectiveView } from '../sim/odysseyView';

export interface Choice {
  id: string;
  label: string;
  sub: string;
  tag: string;
}
export interface OdyHud {
  ix: number;
  chapter: number;
  chapterName: string;
  stage: OdyStage;
  kind: 'primary' | 'finale' | 'secret';
  arena: string;
  realm: Realm | null;
  name: string;
  guardian: string;
  risk: string;
  riskName: string;
  riskNote: string;
  objective: ObjectiveView | null;
  combat: number;
  mod: FinaleMod | null;
  modName: string;
  exit: { x: number; y: number; open: boolean } | null;
  fragment: { x: number; y: number; p: number; got: boolean } | null;
  fragments: number;
  resonance: string[];
  archive: { offered: boolean; entered: boolean; done: boolean };
  sanctuary: { epoch: number; slots: { slot: number; choices: Choice[]; pick: string | null }[]; limit: number; t: number } | null;
  route: { epoch: number; options: Choice[]; votes: (string | null)[]; t: number; limit: number; resolved: string; note: string } | null;
  transfer: { epoch: number; ready: boolean[]; left: number; to: string; toArena: string } | null;
  journey: (JourneyEntry & { live: boolean })[];
  result: OdyResult | null;
  prompt: boolean;
}
const RISK_NAME: Record<string, string> = {
  steady: 'Steady Contract',
  perilous: 'Perilous Contract',
  final: 'The Heart',
  secret: 'Hidden Archive',
};
function choiceFor(s: GameState, id: string): Choice {
  if (id === 'heal') return { id, label: 'Recover', sub: `Restore ${Math.round(healFraction(s) * 100)}% health`, tag: 'heal' };
  if (id === 'drive') return { id, label: 'Surge of Drive', sub: `Gain ${SANCTUARY.drive} Drive`, tag: 'drive' };
  if (id === 'revive') return { id, label: 'Rise again', sub: 'Return to the fight at 35% health', tag: 'revive' };
  if (id.startsWith('relic:')) {
    const r = RELIC_BY_ID[id.slice(6) as RelicId];
    return { id, label: r?.name ?? id, sub: r ? `${r.effect}` : 'A relic', tag: 'relic' };
  }
  if (id === 'archive')
    return {
      id,
      label: 'The Silent Archive',
      sub: 'A hidden detour: one optional guardian, one rare reward. Then the road resumes.',
      tag: 'secret',
    };
  if (id.startsWith('rival:')) {
    const r = RIVALS[id.slice(6) as RivalId];
    return {
      id,
      label: r ? `Rival: ${r.name}` : 'A rival',
      sub: r ? `A hidden duel with ${r.title}: one optional rival, one rare reward. Then the road resumes.` : '',
      tag: 'secret',
    };
  }
  if (id.startsWith('seam:')) {
    const m = FINALE_MODS[id.slice(5) as FinaleMod];
    return { id, label: `The Seam: ${m?.name ?? id}`, sub: m?.blurb ?? '', tag: 'finale' };
  }
  const r = REALM[id as Realm];
  return r ? { id, label: r.name, sub: `${r.foes}. Guardian: ${r.guardianName}`, tag: 'realm' } : { id, label: id, sub: '', tag: 'realm' };
}
const decision = (d: Decision | null, kind: Decision['kind']) => (d && d.kind === kind ? d : null);
export function odyHud(s: GameState): OdyHud | null {
  const od = s.odyssey;
  if (!od) return null;
  const n = od.node,
    sd = decision(od.decision, 'sanctuary'),
    rd = decision(od.decision, 'route');
  return {
    ix: od.ix,
    chapter: n.chapter,
    chapterName: PHASE_NAMES[Math.min(n.chapter, PHASE_NAMES.length - 1)] ?? '',
    stage: od.stage,
    kind: n.kind,
    arena: n.arena,
    realm: n.realm,
    name: n.name,
    guardian: n.guardianName,
    risk: n.risk,
    riskName: n.kind === 'secret' && n.guardian && (n.guardian as string) in RIVALS ? 'Rival Duel' : (RISK_NAME[n.risk] ?? n.risk),
    riskNote:
      n.kind === 'primary'
        ? n.risk === 'perilous'
          ? `Foes ×${RISK.perilous.foeHp}, threat ×${RISK.perilous.threat}; an extra rare pick on clear`
          : `Threat ×${RISK.steady.threat}; a heal on clear`
        : '',
    objective: objectiveView(s),
    combat: od.combat,
    mod: od.mod,
    modName: od.mod ? FINALE_MODS[od.mod].name : '',
    exit: od.exit ? { x: od.exit.x, y: od.exit.y, open: od.exit.open } : null,
    fragment: od.fragment,
    fragments: od.fragments.length,
    resonance: [...od.resonance],
    archive: { ...od.archive },
    sanctuary: sd
      ? {
          epoch: sd.epoch,
          slots: sd.offers.map((o, i) => ({ slot: i, choices: o.map(id => choiceFor(s, id)), pick: sd.picks[i] })),
          limit: sd.limit,
          t: Math.max(0, sd.t),
        }
      : null,
    route: rd
      ? {
          epoch: rd.epoch,
          options: rd.offers[0].map(id => choiceFor(s, id)),
          votes: [...rd.votes],
          t: rd.t,
          limit: rd.limit,
          resolved: rd.resolved,
          note: rd.note,
        }
      : null,
    transfer:
      od.stage === 'transferring'
        ? { epoch: od.ix, ready: [...od.ready], left: Math.max(0, od.readyLeft), to: n.name, toArena: n.arena }
        : null,
    journey: od.journal.map((j, i) => ({ ...j, live: i === od.journal.length - 1 })),
    result: od.result,
    prompt: od.stage === 'exit_prompt',
  } as OdyHud & { _p?: number } & Record<string, unknown> as OdyHud;
}
