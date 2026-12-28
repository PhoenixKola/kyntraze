/** Pure campaign transitions: where the party is, how far the story has run, who has joined, side quests and their once-only rewards. No storage, no DOM; every function returns new data. */
import { HERO_IDS } from '../content';
import { ITEMS } from '../content/items';
import { rest, type Profile } from '../progression/profile';
import { AREA_IDS, QUESTS, QUEST_BY_ID, STEPS, TRIALS, stepIndex, type AreaId, type QuestDef, type Step, type TrialDef } from './steps';
import { CHAPTERS, SCENES, type Line } from './story';

export interface CampaignState {
  area: AreaId /** feet position in map pixels; -1 means the area's entrance */;
  x: number;
  y: number;
  /** index of the current story step */ step: number;
  /** set-once facts: found quest parts, seen trial scenes, taught lessons */ flags: string[];
  quests: Record<string, 'active' | 'done'>;
  leader: string /** where a defeated party wakes */;
  checkpoint: AreaId;
  tutorials: boolean;
  playMs: number;
}
export const newCampaign = (): CampaignState => ({
  area: 'nexus',
  x: -1,
  y: -1,
  step: 0,
  flags: [],
  quests: {},
  leader: 'kai',
  checkpoint: 'nexus',
  tutorials: true,
  playMs: 0,
});

const cleared = (p: Profile, encounter: string) => (p.cleared[encounter] ?? 0) > 0;
const stepOf = (c: CampaignState): Step => STEPS[Math.min(c.step, STEPS.length - 1)];
export const passed = (c: CampaignState, id: string) => {
  const i = stepIndex(id);
  return i >= 0 && c.step > i;
};
export const completed = (c: CampaignState) => stepOf(c).kind === 'end';
export const has = (c: CampaignState, flag: string) => c.flags.includes(flag);
export const mark = (c: CampaignState, ...flags: string[]): CampaignState => {
  const add = [...new Set(flags)].filter(f => !c.flags.includes(f));
  return add.length ? { ...c, flags: [...c.flags, ...add] } : c;
};

/** Set only by `?unlock=all`: every hero is in the party from the first scene. */
export const ALL_HEROES = 'unlock:heroes';
/** Heroes who have joined, in the order they joined. */
export function roster(c: CampaignState): string[] {
  if (c.flags.includes(ALL_HEROES)) return [...HERO_IDS];
  const out = ['kai'];
  for (const s of STEPS.slice(0, c.step)) if (s.kind === 'scene' && s.recruit && !out.includes(s.recruit)) out.push(s.recruit);
  return out;
}
export const chapterOf = (c: CampaignState): number => STEPS.slice(0, c.step + 1).reduce((n, s) => (s.kind === 'chapter' ? s.n : n), 1);
const OPENS: Record<AreaId, string | null> = {
  nexus: null,
  gloam: 'chapter_1',
  ashen: 'chapter_2',
  aetherfall: 'chapter_3',
  paradox: 'chapter_4',
  seam: 'chapter_5',
};
export const areaOpen = (c: CampaignState, a: AreaId) => !OPENS[a] || passed(c, OPENS[a]!);

/** Moves past every step that is already satisfied: battles already won and travel already made. */
export function settle(c: CampaignState, p: Profile): CampaignState {
  let step = c.step;
  for (;;) {
    const s = STEPS[step];
    if (!s) break;
    if ((s.kind === 'battle' && cleared(p, s.encounter)) || (s.kind === 'go' && c.area === s.area)) {
      step++;
      continue;
    }
    break;
  }
  return step === c.step ? c : { ...c, step };
}
export type Pending =
  | { kind: 'scene'; scene: string /** the story step this completes */; step?: string; flag?: string }
  | { kind: 'chapter'; n: number; step: string }
  | null;
/** What has to be shown before the player can go on. */
export function pending(c: CampaignState, p: Profile): Pending {
  // a trial won before the story reached it (an older record) is answered once the story gets there
  for (const t of TRIALS)
    if (passed(c, t.after) && cleared(p, t.encounter) && !has(c, `scene:${t.won}`))
      return { kind: 'scene', scene: t.won, flag: `scene:${t.won}` };
  const s = stepOf(c);
  if (s.kind === 'chapter') return { kind: 'chapter', n: s.n, step: s.id };
  if (s.kind === 'scene' && (!s.area || s.area === c.area)) return { kind: 'scene', scene: s.scene, step: s.id };
  return null;
}
/** The shown scene or chapter card was dismissed. */
export function acknowledge(c: CampaignState, p: Profile, shown: Pending): CampaignState {
  if (!shown) return c;
  let next = c;
  if (shown.kind === 'scene' && shown.flag) next = mark(next, shown.flag);
  else if (shown.step && stepOf(next).id === shown.step) next = { ...next, step: next.step + 1 };
  return settle(next, p);
}
export function travel(c: CampaignState, p: Profile, area: AreaId): CampaignState {
  if (!areaOpen(c, area) || c.area === area) return c;
  return settle({ ...c, area, x: -1, y: -1, checkpoint: area }, p);
}
export interface Objective {
  text: string;
  area: AreaId /** the encounter, if the objective is a fight */;
  encounter?: string;
}
export function objective(c: CampaignState, _p: Profile): Objective {
  for (let i = c.step; i < STEPS.length; i++) {
    const s = STEPS[i];
    if (s.kind === 'battle') return { text: s.objective, area: s.area, encounter: s.encounter };
    if (s.kind === 'go') return { text: s.objective, area: s.area };
    if (s.kind === 'scene' && s.area) return { text: `Go to ${CHAPTERS.find(ch => ch.area === s.area)?.name ?? s.area}`, area: s.area };
    if (s.kind === 'end') break;
  }
  const left = QUESTS.some(q => c.quests[q.id] !== 'done');
  return {
    text: `The watch is kept. ${left ? 'Finish the quests that are left, or fight a foe again.' : 'Fight any foe again, or rest.'}`,
    area: c.area,
  };
}

export type MarkerState = 'story' | 'trial' | 'cleared';
export interface Marker {
  encounter: string;
  state: MarkerState;
  needs?: string;
  title?: string;
  trial?: TrialDef;
}
/** Encounter markers in an area: the current story fight, open trials, and the remnants of fights already won. */
export function markers(c: CampaignState, p: Profile, area: AreaId): Marker[] {
  const out: Marker[] = [],
    now = stepOf(c);
  for (const s of STEPS)
    if (s.kind === 'battle' && s.area === area) {
      if (cleared(p, s.encounter)) out.push({ encounter: s.encounter, state: 'cleared', title: s.title });
      else if (now.kind === 'battle' && now.encounter === s.encounter)
        out.push({ encounter: s.encounter, state: 'story', needs: s.needs, title: s.title });
    }
  for (const t of TRIALS)
    if (t.area === area && passed(c, t.after))
      out.push(
        cleared(p, t.encounter)
          ? { encounter: t.encounter, state: 'cleared', title: t.name }
          : { encounter: t.encounter, state: 'trial', needs: t.needs, title: t.name, trial: t },
      );
  return out;
}
export const battleTitle = (encounter: string): string | undefined => {
  const s = STEPS.find(x => x.kind === 'battle' && x.encounter === encounter);
  return s && s.kind === 'battle' ? s.title : undefined;
};

/* ------------------------------------------------------------------ quests */
export const questOpen = (c: CampaignState, q: QuestDef) => passed(c, q.after);
export const questParts = (c: CampaignState, q: QuestDef) => q.parts.filter(part => has(c, `part:${part}`)).length;
/** A quest part or discovery shows in the world while it can still be taken. */
export const partVisible = (c: CampaignState, part: string) => {
  const q = QUESTS.find(x => x.parts.includes(part));
  if (!q || has(c, `part:${part}`) || !questOpen(c, q)) return false;
  return q.kind === 'discovery' ? c.quests[q.id] !== 'done' : c.quests[q.id] === 'active';
};
export interface Found {
  campaign: CampaignState;
  profile: Profile;
  title: string;
  lines: Line[];
  reward?: { item: string; shards: number };
}
function pay(
  c: CampaignState,
  p: Profile,
  q: QuestDef,
): { campaign: CampaignState; profile: Profile; reward?: { item: string; shards: number } } {
  if (c.quests[q.id] === 'done') return { campaign: c, profile: p };
  const owned = p.inventory.some(o => o.item === q.reward),
    profile: Profile = {
      ...p,
      shards: p.shards + q.shards,
      inventory: owned ? p.inventory : [...p.inventory, { uid: p.nextUid, item: q.reward }],
      nextUid: owned ? p.nextUid : p.nextUid + 1,
    };
  return { campaign: { ...c, quests: { ...c.quests, [q.id]: 'done' } }, profile, reward: { item: q.reward, shards: q.shards } };
}
/** Talking to a quest giver: offers the quest, reminds, or pays it out. Returns null when this keeper has nothing for the player. */
export function talkQuest(c: CampaignState, p: Profile, npc: string): Found | null {
  const q = QUESTS.find(x => x.giver === npc && questOpen(c, x));
  if (!q || c.quests[q.id] === 'done') return null;
  const who = SPEAKER[npc];
  if (c.quests[q.id] !== 'active')
    return {
      campaign: { ...c, quests: { ...c.quests, [q.id]: 'active' } },
      profile: p,
      title: q.name,
      lines: q.offer.map(text => ({ who, text })),
    };
  if (questParts(c, q) < q.parts.length)
    return { campaign: c, profile: p, title: q.name, lines: [{ who, text: `${q.hint} (${questParts(c, q)} of ${q.parts.length})` }] };
  const done = pay(c, p, q);
  return { ...done, title: q.name, lines: [{ who, text: q.done }] };
}
export function takePart(c: CampaignState, p: Profile, part: string): Found | null {
  if (!partVisible(c, part)) return null;
  const q = QUESTS.find(x => x.parts.includes(part))!,
    next = mark(c, `part:${part}`);
  if (q.kind === 'discovery') {
    const done = pay(next, p, q);
    return { ...done, title: q.name, lines: [{ who: 'NARRATOR', text: q.done }] };
  }
  const n = questParts(next, q),
    giver = q.giver!;
  return {
    campaign: next,
    profile: p,
    title: q.name,
    lines: [
      {
        who: 'NARRATOR',
        text:
          n < q.parts.length
            ? `Found ${n} of ${q.parts.length}.`
            : `That is all of them. Take it back to ${SPEAKER[giver][0]}${SPEAKER[giver].slice(1).toLowerCase()}.`,
      },
    ],
  };
}
export const SPEAKER: Record<string, Line['who']> = { mira: 'MIRA', oren: 'OREN', ilo: 'ILO', sef: 'SEF', bram: 'BRAM', hesta: 'HESTA' };
/** What a keeper says when they have no quest business: one line that follows the story. */
export function smallTalk(c: CampaignState, npc: string): string {
  const ch = chapterOf(c),
    done = completed(c);
  const T: Record<string, string[]> = {
    mira: [
      'Keep to the lit walkways. The dark ones are not there.',
      'The relay is quiet now. I keep checking it anyway.',
      'If the tower speaks again, you will be the first to know.',
    ],
    oren: [
      'A gate is only as good as the people who stay by it.',
      'Shut, barred, and nobody left outside. Good day.',
      'I have started sleeping at night. Strange habit.',
    ],
    ilo: [
      'Listen for the breath between the names. That is the part that is theirs.',
      'The loft is quiet. The kind of quiet that follows a good song.',
      'I can hear the seam from here. It is very patient lately.',
    ],
    sef: [
      'Nothing in these mirrors is new. That used to be a comfort.',
      'I have begun a file on promises. It is thicker than expected.',
      'The folds repeat the day you won. I let them.',
    ],
    bram: [
      'Shards for goods, goods for staying alive. A fair trade both ways.',
      'New stock arrives when you knock something large over.',
      'Temper what you wear. Cheaper than replacing yourself.',
    ],
    hesta: [
      'Come and read what you have already lived. It reads differently.',
      'Every shape you have beaten is in my book now.',
      'Keepers kept. I have waited a long while to write that.',
    ],
  };
  const lines = T[npc] ?? ['...'];
  return lines[done ? 2 : ch >= 3 ? 1 : 0];
}
export const rewardName = (item: string) => ITEMS[item]?.name ?? item;
/** A defeated party wakes at its checkpoint, rested; everything earned stays, supplies used are gone. */
export function wake(c: CampaignState, p: Profile): { campaign: CampaignState; profile: Profile } {
  return { campaign: { ...c, area: c.checkpoint, x: -1, y: -1 }, profile: rest(p) };
}
export const sceneSeen = (c: CampaignState, id: string) => passed(c, id) || has(c, `scene:${id}`);
export const seenScenes = (c: CampaignState) => Object.keys(SCENES).filter(id => sceneSeen(c, id));

/** Validates stored campaign data; anything unknown is dropped and numbers are clamped. */
export function sanitiseCampaign(raw: unknown): CampaignState | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<CampaignState>,
    b = newCampaign();
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const area = (v: unknown, d: AreaId) => (AREA_IDS.includes(v as AreaId) ? (v as AreaId) : d);
  const flags = Array.isArray(o.flags) ? [...new Set(o.flags.filter((f): f is string => typeof f === 'string'))].slice(0, 500) : [];
  const quests: CampaignState['quests'] = {};
  for (const [k, v] of Object.entries(o.quests ?? {})) if (QUEST_BY_ID[k] && (v === 'active' || v === 'done')) quests[k] = v;
  const c: CampaignState = {
    area: area(o.area, b.area),
    x: num(o.x, -1),
    y: num(o.y, -1),
    step: Math.max(0, Math.min(STEPS.length - 1, Math.floor(num(o.step, 0)))),
    flags,
    quests,
    leader: HERO_IDS.includes(o.leader as string) ? o.leader! : 'kai',
    checkpoint: area(o.checkpoint, 'nexus'),
    tutorials: o.tutorials !== false,
    playMs: Math.max(0, Math.floor(num(o.playMs, 0))),
  };
  if (!roster(c).includes(c.leader)) c.leader = 'kai';
  if (!areaOpen(c, c.area)) {
    c.area = 'nexus';
    c.x = c.y = -1;
  }
  return c;
}
