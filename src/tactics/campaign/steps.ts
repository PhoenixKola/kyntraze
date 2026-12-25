/** The campaign route as data: one linear list of story steps, the optional trials, and the eight side quests and discoveries. Whether a step is done is read from the profile (battles won) and the campaign's set-once flags, so replaying a fight can never rewind or skip the story. */
import { SCENES } from './story';

export type AreaId = 'nexus' | 'gloam' | 'ashen' | 'aetherfall' | 'paradox' | 'seam';
export const AREA_IDS: readonly AreaId[] = ['nexus', 'gloam', 'ashen', 'aetherfall', 'paradox', 'seam'];

export type Step =
  | {
      id: string;
      kind: 'scene';
      scene: string /** the scene plays where the party stands; only after reaching this area */;
      area?: AreaId;
      recruit?: string;
    }
  | { id: string; kind: 'go'; area: AreaId; objective: string }
  | {
      id: string;
      kind: 'battle';
      encounter: string;
      area: AreaId;
      objective: string /** a hero the fight cannot start without */;
      needs?: string /** the campaign's name for the fight */;
      title?: string;
    }
  | { id: string; kind: 'chapter'; n: number }
  | { id: string; kind: 'end' };

const scene = (id: string, o: { area?: AreaId; recruit?: string } = {}): Step => ({ id, kind: 'scene', scene: id, ...o });
const go = (id: string, area: AreaId, objective: string): Step => ({ id, kind: 'go', area, objective });
const fight = (encounter: string, area: AreaId, objective: string, o: { needs?: string; title?: string } = {}): Step => ({
  id: `win_${encounter}`,
  kind: 'battle',
  encounter,
  area,
  objective,
  ...o,
});
const chapter = (n: number): Step => ({ id: `chapter_${n}`, kind: 'chapter', n });

export const STEPS: readonly Step[] = [
  scene('prologue'),
  chapter(1),
  go('go_gloam', 'gloam', 'Step through the gate to the Gloam Circuit'),
  scene('ch1_open', { area: 'gloam' }),
  fight('patrol', 'gloam', 'Break the patrol at the relay gate'),
  scene('ren_join', { recruit: 'ren' }),
  fight('gloam_elite', 'gloam', 'Get through the shield line'),
  scene('sora_join', { recruit: 'sora' }),
  fight('gloam_mixed', 'gloam', 'Silence the hymn in the side hall'),
  scene('warden_pre'),
  fight('warden', 'gloam', 'Face the Warden in the guardian ring', { title: 'The Warden’s Echo' }),
  scene('ch1_end'),
  chapter(2),
  go('go_ashen', 'ashen', 'Travel to the Ashen Expanse'),
  scene('ch2_open', { area: 'ashen', recruit: 'vex' }),
  fight('ashen_normal', 'ashen', 'Drive the raiders from the causeway'),
  scene('ashen_mid'),
  fight('ashen_elite', 'ashen', 'Break the hammer at the inner gate'),
  scene('vex_oath'),
  fight('ashen_mixed', 'ashen', 'Hold the furnace court beside Vex', { needs: 'vex' }),
  scene('seraph_pre'),
  fight('seraph', 'ashen', 'Bring down the Seraph on the scorched ring', { title: 'The Seraph’s Echo' }),
  scene('ch2_end'),
  chapter(3),
  go('go_aetherfall', 'aetherfall', 'Travel to Aetherfall Citadel'),
  scene('ch3_open', { area: 'aetherfall' }),
  fight('aether_normal', 'aetherfall', 'Pass the citadel watch'),
  fight('aether_elite', 'aetherfall', 'Break the bastion in the garden court'),
  scene('aether_mid'),
  scene('astra_join', { recruit: 'astra' }),
  fight('aether_mixed', 'aetherfall', 'Survive the hunt on the observatory bridge'),
  scene('castellan_pre'),
  fight('castellan', 'aetherfall', 'Answer the Castellan with Kai', { needs: 'kai', title: 'The Castellan’s Echo' }),
  scene('choir_pre'),
  fight('hollow_choir', 'aetherfall', 'Silence the Choir with Sora', { needs: 'sora', title: 'The Choir Without Breath' }),
  scene('ch3_end'),
  chapter(4),
  go('go_paradox', 'paradox', 'Travel to the Paradox Dimension'),
  scene('ch4_open', { area: 'paradox' }),
  fight('paradox_normal', 'paradox', 'Break your own reflections'),
  fight('paradox_elite', 'paradox', 'Lift the weight in the clock hall'),
  scene('paradox_mid'),
  fight('paradox_mixed', 'paradox', 'Cut through the folded host'),
  scene('regent_pre'),
  fight('paradox_regent', 'paradox', 'Strike the Regent that moves first', { title: 'The Regent’s Echo' }),
  scene('ch4_end'),
  chapter(5),
  go('go_seam', 'seam', 'Walk to the seam'),
  scene('ch5_open', { area: 'seam' }),
  fight('chronophage', 'seam', 'Break the hunger on the stitched road', { title: 'The Hunger Between' }),
  scene('final_pre'),
  fight('void_sovereign', 'seam', 'Keep the seam', { title: 'The Empty Seat' }),
  scene('ending'),
  scene('epilogue'),
  { id: 'end', kind: 'end' },
];
export const stepIndex = (id: string) => STEPS.findIndex(s => s.id === id);

/** Optional boss trials: they open once the story passes `after`, and need their hero. */
export interface TrialDef {
  encounter: string;
  area: AreaId;
  needs: string;
  after: string;
  name: string;
  before: string;
  won: string;
}
export const TRIALS: readonly TrialDef[] = [
  {
    encounter: 'mirror_tyrant',
    area: 'ashen',
    needs: 'ren',
    after: 'ch2_end',
    name: 'Trial: The Price, Again',
    before: 'trial_mirror_pre',
    won: 'trial_mirror_end',
  },
  {
    encounter: 'oathkeeper',
    area: 'gloam',
    needs: 'vex',
    after: 'ch3_end',
    name: 'Trial: Judgment Asked',
    before: 'trial_oath_pre',
    won: 'trial_oath_end',
  },
];

/** Side quests have a giver and several things to find; discoveries are one hidden thing. Each pays one keepsake nobody sells. */
export interface QuestDef {
  id: string;
  area: AreaId;
  kind: 'quest' | 'discovery';
  name: string;
  giver?: string;
  parts: string[];
  reward: string;
  shards: number;
  after: string;
  offer: string[];
  done: string;
  hint: string;
}
export const QUESTS: readonly QuestDef[] = [
  {
    id: 'q_logs',
    area: 'gloam',
    kind: 'quest',
    name: 'The Relay Logs',
    giver: 'mira',
    parts: ['log_a', 'log_b', 'log_c'],
    reward: 'relay_key',
    shards: 80,
    after: 'ren_join',
    hint: 'Three relay terminals still hold the night’s log.',
    offer: [
      'The tower wrote three logs before it lit. I cannot reach the terminals with those things walking.',
      'Bring me all three and the master key is yours.',
    ],
    done: 'All three agree: the signal came from outside, and it knocked first. Here. Keep the key.',
  },
  {
    id: 'd_lamp',
    area: 'gloam',
    kind: 'discovery',
    name: 'The Light Left On',
    parts: ['lamp'],
    reward: 'amber_lantern',
    shards: 60,
    after: 'ch1_open',
    hint: 'One beacon in the Circuit is out of the way and still warm.',
    offer: [],
    done: 'A beacon someone kept trimmed for a runner who might come back. You take the lantern with you.',
  },
  {
    id: 'q_banner',
    area: 'ashen',
    kind: 'quest',
    name: 'The Last Banner',
    giver: 'oren',
    parts: ['banner'],
    reward: 'ember_banner',
    shards: 110,
    after: 'ashen_mid',
    hint: 'The gate company’s banner fell somewhere past the training court.',
    offer: [
      'When they ordered us off the gate, our banner stayed behind. I did not.',
      'If you see it, I would like it back on the wall. Or on someone worth standing under it.',
    ],
    done: 'Look at that. Singed, not burned. Carry it. A banner belongs at the front.',
  },
  {
    id: 'd_seal',
    area: 'ashen',
    kind: 'discovery',
    name: 'The Order in the Vault',
    parts: ['seal'],
    reward: 'gate_seal',
    shards: 90,
    after: 'ch2_open',
    hint: 'The records vault still has one sealed chest.',
    offer: [],
    done: 'The order to abandon the gate, its seal still whole. Broken now, it makes a good weight behind a strike.',
  },
  {
    id: 'q_names',
    area: 'aetherfall',
    kind: 'quest',
    name: 'Three Pipes',
    giver: 'ilo',
    parts: ['pipe_a', 'pipe_b', 'pipe_c'],
    reward: 'tuning_fork',
    shards: 130,
    after: 'ch3_open',
    hint: 'Three broken organ pipes still hold a true note.',
    offer: [
      'Before the copy, three pipes sang a name each with the right pause. Listen to them for me.',
      'My legs will not take the loft stairs any more.',
    ],
    done: 'You waited at each one. I could tell. Take my fork, it only rings for patient hands.',
  },
  {
    id: 'd_star',
    area: 'aetherfall',
    kind: 'discovery',
    name: 'The Observatory',
    parts: ['astrolabe'],
    reward: 'star_disc',
    shards: 120,
    after: 'ch3_open',
    hint: 'Something still turns on the observatory platform.',
    offer: [],
    done: 'A star disc, still tracking the seam. It has been watching longer than anyone.',
  },
  {
    id: 'q_mirrors',
    area: 'paradox',
    kind: 'quest',
    name: 'Three Reflections',
    giver: 'sef',
    parts: ['mirror_a', 'mirror_b', 'mirror_c'],
    reward: 'mirror_pendant',
    shards: 150,
    after: 'ch4_open',
    hint: 'Three loose shards show something the folds did not copy.',
    offer: [
      'Three shards fell out of the rehearsal. Whatever is in them was never copied.',
      'I would like to file at least one honest thing today.',
    ],
    done: 'Each shows someone waiting for someone else. No wonder it could not use them. Wear this one.',
  },
  {
    id: 'd_thread',
    area: 'paradox',
    kind: 'discovery',
    name: 'A Stitch Out of Time',
    parts: ['spool'],
    reward: 'thread_compass',
    shards: 150,
    after: 'paradox_mid',
    hint: 'A single golden thread lies in the shard garden.',
    offer: [],
    done: 'A loose end of the Line, wound neatly by someone who meant to come back for it.',
  },
];
export const QUEST_BY_ID: Record<string, QuestDef> = Object.fromEntries(QUESTS.map(q => [q.id, q]));
if (import.meta.env?.DEV)
  for (const s of STEPS) if (s.kind === 'scene' && !SCENES[s.scene]) throw new Error(`campaign: missing scene ${s.scene}`);
