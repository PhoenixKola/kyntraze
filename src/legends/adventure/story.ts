/** B50 The Fractured Paths: the story. Canon-compatible and independent: it runs alongside the Far Side ending and never replaces it. Each scene has art, a few lines, and can be skipped. */
import type { HeroId } from '../core/types';
import { originOf } from './data';

export interface Line {
  who: string;
  text: string;
}
export interface Scene {
  id: string;
  art: string;
  title: string;
  lines: Line[];
}
const HERO: Record<HeroId, string> = { kai: 'Kai', ren: 'Ren', sora: 'Sora', vex: 'Vex', astra: 'Astra' };
const GREAT: Record<HeroId, string> = {
  kai: 'Every road I walked started on a relay tower. If the echoes lost their way, I want to know who turned the lights off.',
  ren: 'I climbed out of the Reliquary fire once. I’m not letting echoes burn down there forever.',
  sora: 'The seam is the only thing in the sky I never learned to read. Time I did.',
  astra: 'Every echo still keeps its weight. If this table is losing its balance, I am the one who knows where the anchor sits.',
  vex: 'They exiled me for remembering. Fine. I remember every blow, and I’ll answer all of them.',
};

export function scenes(hero: HeroId): Scene[] {
  const h = HERO[hero],
    o = originOf(hero);
  return [
    {
      id: 'prologue',
      art: 'ad_story_prologue',
      title: 'The Fractured Paths',
      lines: [
        {
          who: 'NEXUS',
          text: 'The holographic table has never been quiet. Every duel ever played still hangs here, a thousand echoes keeping time.',
        },
        { who: 'NEXUS', text: 'Lately the echoes march. They hold their shields and repeat their last move, and nothing answers back.' },
        { who: h.toUpperCase(), text: GREAT[hero] },
        { who: 'NEXUS', text: `${o.name} steps onto the first path. Four realms and a seam lie ahead. Build a deck. Walk it.` },
      ],
    },
    {
      id: 'ch1',
      art: 'ad_story_1',
      title: 'The Gloam Circuit',
      lines: [
        {
          who: 'NARRATOR',
          text: 'The Circuit hums in perfect step. Sentries stand every hundred paces, each holding the same shield, each facing the road.',
        },
        { who: h.toUpperCase(), text: 'They are not guarding anything. They are being made to stand here.' },
        { who: 'NARRATOR', text: 'Far down the lit road, one guardian waits. It does not charge. It only builds the wall thicker.' },
      ],
    },
    {
      id: 'ch2',
      art: 'ad_story_2',
      title: 'The Ashen Reliquary',
      lines: [
        { who: 'NARRATOR', text: 'Ash falls like snow in the Reliquary, onto rows of empty armour and one tablet that glows violet.' },
        { who: h.toUpperCase(), text: 'Oaths. Every one of these husks swore something and was never allowed to finish keeping it.' },
        { who: 'NARRATOR', text: 'Something at the end of the hall is reading names aloud, one by one. It reaches yours.' },
      ],
    },
    {
      id: 'ch3',
      art: 'ad_story_3',
      title: 'The Aetherfall Citadel',
      lines: [
        {
          who: 'NARRATOR',
          text: 'White bridges cross nothing, and above them a throne has gone silent. Wings of light fold and unfold without a sound.',
        },
        { who: h.toUpperCase(), text: 'It’s quiet because it was told to be. Whatever is under that quiet is still listening.' },
        { who: 'NARRATOR', text: 'The Seraph does not speak. Where it looks, your strongest answer simply stops.' },
      ],
    },
    {
      id: 'ch4',
      art: 'ad_story_4',
      title: 'The Paradox Expanse',
      lines: [
        {
          who: 'NARRATOR',
          text: 'Stairs lead both up and down. Clocks run backward in mirrored halls, and the stars have started repeating themselves.',
        },
        {
          who: h.toUpperCase(),
          text: 'Everything here keeps almost happening. It’s a place where the Nexus tried to rewind and got stuck.',
        },
        { who: 'NARRATOR', text: 'At the centre, a Regent with turning hands is certain it has all the time in the world.' },
      ],
    },
    {
      id: 'ch5',
      art: 'ad_story_5',
      title: 'The Seam',
      lines: [
        {
          who: 'NARRATOR',
          text: 'The seam is open: a long wound of gold and violet across the void, with a throne of pale fragments past it.',
        },
        { who: h.toUpperCase(), text: 'The Far Side is right there. Whatever sits on that throne is keeping it shut.' },
        { who: 'NEXUS', text: 'Everything the table forgot is behind that gate. Break the Sovereign and the echoes can finally rest.' },
      ],
    },
    {
      id: 'end',
      art: 'ad_story_end',
      title: 'The Table Remembers',
      lines: [
        { who: 'NARRATOR', text: 'The Sovereign’s crown comes apart into drifting light. The seam closes to a single warm line.' },
        {
          who: 'NEXUS',
          text: 'The echoes stand down. For the first time in a long while, the table is quiet because it is finished, not because it was told to be.',
        },
        { who: h.toUpperCase(), text: 'The Far Side is still out there. It will keep. Next time I’ll go through it on my terms.' },
        { who: 'NEXUS', text: 'The Fractured Paths remain open. They will never be walked the same way twice.' },
      ],
    },
    {
      id: 'defeat',
      art: 'ad_story_defeat',
      title: 'The Path Closes',
      lines: [
        { who: 'NEXUS', text: 'The table dims. Your cards dissolve into drifting light, but the path stays lit.' },
        { who: 'NEXUS', text: 'The Paths are never walked the same way twice. Take a new route.' },
      ],
    },
  ];
}
/** a caption under each boss when it falls */
export const BOSS_DOWN: Record<string, string> = {
  warden: 'The bulwark splits along every seam and the Warden comes apart in plates of light.',
  hollow_choir: 'The last note fades. The towers are quiet.',
  oathkeeper: 'The tablet breaks. Every oath it held is released.',
  castellan: 'The walls fall inward, one stone at a time, until nothing is left standing.',
  seraph: 'The Seraph rises, wings folding into the light it came from.',
  mirror_tyrant: 'Every pane shatters at once. The reflections walk away.',
  regent: 'The hands turn forward. Time resumes.',
  chronophage: 'The clock inside it stops. It devours its own last hour.',
  sovereign: 'The throne unravels into the void it was built from.',
};
