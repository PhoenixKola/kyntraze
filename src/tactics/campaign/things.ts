/** What stands in an area right now, derived from the campaign and profile: keepers, the rest point, the gate, finds and encounter markers. Pure. */
import { ENCOUNTERS, ENEMIES } from '../content';
import { FOE_ART } from '../presentation/foeArt';
import type { Profile } from '../progression/profile';
import type { Thing, WorldView } from '../world/WorldController';
import { AREAS } from './areas';
import { QUESTS, type AreaId } from './steps';
import { markers, objective, partVisible, questOpen, questParts, roster, type CampaignState } from './state';

export const NPC_NAMES: Record<string, string> = { mira: 'Mira', oren: 'Oren', ilo: 'Ilo', sef: 'Sef', bram: 'Bram', hesta: 'Hesta' };
const PART_ART: Record<string, [art: string, label: string, height: number]> = {
  log_a: ['terminal', 'Relay terminal', 80],
  log_b: ['terminal', 'Relay terminal', 80],
  log_c: ['terminal', 'Relay terminal', 80],
  lamp: ['beacon', 'Old beacon', 90],
  banner: ['memorial', 'Fallen banner', 66],
  seal: ['chest', 'Sealed chest', 56],
  pipe_a: ['crystals', 'Singing pipe', 62],
  pipe_b: ['crystals', 'Singing pipe', 62],
  pipe_c: ['crystals', 'Singing pipe', 62],
  astrolabe: ['chest', 'Astronomer’s chest', 56],
  mirror_a: ['mirror', 'Loose shard', 72],
  mirror_b: ['mirror', 'Loose shard', 72],
  mirror_c: ['mirror', 'Loose shard', 72],
  spool: ['spool', 'Golden thread', 62],
};
function encounterLead(encounter: string): string {
  const e = ENCOUNTERS[encounter];
  const list = e.sizes[2].enemies;
  return ENEMIES[list[0]].art;
}
export function thingsFor(c: CampaignState, p: Profile, area: AreaId): Thing[] {
  const a = AREAS[area],
    out: Thing[] = [];
  out.push({
    id: 'gate',
    kind: 'gate',
    ref: 'gate',
    x: a.gate[0],
    y: a.gate[1],
    label: 'World gate',
    verb: 'Travel',
    ...(area === 'nexus' ? { height: 110 } : { art: 'props/portal.png', height: 104 }),
  });
  out.push({
    id: 'rest',
    kind: 'rest',
    ref: 'rest',
    x: a.rest[0],
    y: a.rest[1],
    label: area === 'nexus' ? 'Camp fire' : 'Rest crystal',
    verb: 'Rest',
    ...(area === 'nexus' ? { height: 60 } : { art: 'props/savecrystal.png', height: 92 }),
  });
  for (const [npc, [x, y]] of Object.entries(a.npcs)) {
    const q = QUESTS.find(z => z.giver === npc && questOpen(c, z) && c.quests[z.id] !== 'done');
    const state = !q
      ? undefined
      : c.quests[q.id] !== 'active'
        ? ('offer' as const)
        : questParts(c, q) >= q.parts.length
          ? ('turnin' as const)
          : undefined;
    out.push({
      id: `npc:${npc}`,
      kind: 'npc',
      ref: npc,
      x,
      y,
      label: NPC_NAMES[npc],
      verb: npc === 'bram' ? 'Trade' : npc === 'hesta' ? 'Read' : 'Talk',
      art: `npc/${npc}.png`,
      height: 84,
      state,
    });
  }
  for (const [part, [x, y]] of Object.entries(a.parts))
    if (partVisible(c, part)) {
      const [art, label, height] = PART_ART[part];
      out.push({ id: `part:${part}`, kind: 'part', ref: part, x, y, label, verb: 'Examine', art: `props/${art}.png`, height });
    }
  for (const m of markers(c, p, area)) {
    const [x, y] = a.markers[m.encounter],
      e = ENCOUNTERS[m.encounter],
      name = m.title ?? e.name;
    out.push(
      m.state === 'cleared'
        ? {
            id: `fight:${m.encounter}`,
            kind: 'marker',
            ref: m.encounter,
            x,
            y,
            label: '',
            verb: 'Rematch',
            art: 'props/crystals.png',
            height: 36,
            state: 'cleared',
          }
        : {
            id: `fight:${m.encounter}`,
            kind: 'marker',
            ref: m.encounter,
            x,
            y,
            label: name,
            verb: 'Engage',
            art: `foe/${encounterLead(m.encounter)}.webp`,
            height: e.boss ? 176 : 108,
            state: m.state,
            frame: (({ fw, fh, ox, oy }) => ({ fw, fh, ox, oy }))(FOE_ART[encounterLead(m.encounter)]),
          },
    );
  }
  return out;
}
export function worldView(c: CampaignState, p: Profile): WorldView {
  const things = thingsFor(c, p, c.area),
    o = objective(c, p),
    joined = roster(c),
    leader = joined.includes(c.leader) ? c.leader : 'kai';
  const goal = o.area === c.area ? (o.encounter ? `fight:${o.encounter}` : null) : 'gate';
  return { area: c.area, things, leader, follower: joined.find(h => h !== leader) ?? null, goal };
}
