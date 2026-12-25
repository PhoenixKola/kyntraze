/** The lessons: each is taught once, the first time it matters in a campaign battle (or at camp), and can be read again in the codex. */
export type LessonId =
  | 'commands'
  | 'queue'
  | 'strike'
  | 'defence'
  | 'energy'
  | 'party'
  | 'break'
  | 'transform'
  | 'overdrive'
  | 'ultimate'
  | 'link'
  | 'items'
  | 'equipment';
export interface Lesson {
  id: LessonId;
  title: string;
  text: string;
}
export const LESSONS: readonly Lesson[] = [
  {
    id: 'commands',
    title: 'Your turn',
    text: 'Every command has its own key. Left and right choose the foe, and its bar shows what the blow would take. Space attacks; so does a click on the foe. Hold Q, choose, let go to cast.',
  },
  {
    id: 'queue',
    title: 'Read the queue',
    text: 'The strip at the top is the turn order. A foe’s icon shows what it intends to do. Guard before a heavy hit: it blocks almost half and still builds Energy and Drive.',
  },
  {
    id: 'strike',
    title: 'Timed strikes',
    text: 'Press Space as the blow lands, when the ring closes, for 15% more damage. Missing it costs nothing, so try it freely.',
  },
  {
    id: 'defence',
    title: 'Dodge and parry',
    text: 'When a foe attacks, press Space to dodge or F to parry as the blow lands. The rising sound peaks at that moment. A perfect dodge takes nothing; a perfect parry takes a quarter and strikes back. Automatic defence is in Options if you would rather not time it.',
  },
  {
    id: 'energy',
    title: 'Energy',
    text: 'Techniques spend Energy. Attack, Guard and Charge give it back. Charge also fills Drive quickly.',
  },
  {
    id: 'party',
    title: 'Fighting together',
    text: 'Each hero acts on their own turn. Open with the one who breaks guards, then let the others hit what is exposed.',
  },
  {
    id: 'break',
    title: 'Guard gauges',
    text: 'Tough foes carry a guard gauge. Weaknesses and heavy techniques wear it down; at zero the foe is exposed and takes 25% more until its next turn ends.',
  },
  {
    id: 'transform',
    title: 'Awakening',
    text: 'With Drive high enough, Transform. A form brings its own techniques and more damage, but drains Drive each action and ends on its own.',
  },
  {
    id: 'overdrive',
    title: 'Overdrive',
    text: 'While transformed, Overdrive fills. When it is full, your beast merges with you for two empowered actions.',
  },
  {
    id: 'ultimate',
    title: 'Ultimate',
    text: 'A full Ultimate gauge opens that hero’s Ultimate in the technique list. It builds by acting and by being hit.',
  },
  {
    id: 'link',
    title: 'Link techniques',
    text: 'Taking turns with different allies and perfect defences fill the Link gauge. When it is full, two or three heroes strike as one.',
  },
  {
    id: 'items',
    title: 'Supplies',
    text: 'Draughts, vials and embers are used from Items. Whatever you use is gone, win or lose. Buy more at the sanctuary or from camp.',
  },
  {
    id: 'equipment',
    title: 'Equipment',
    text: 'Each hero wears a weapon focus, armour and a talisman. Hover a piece to compare it, equip it, and temper it with spare shards.',
  },
];
export const LESSON_BY_ID = Object.fromEntries(LESSONS.map(l => [l.id, l])) as Record<LessonId, Lesson>;
