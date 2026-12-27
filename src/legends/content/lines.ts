/** What duelists say across the table. The kinds are fixed (online only the kind's number travels); the words belong to the champion who speaks. */
import type { HeroId } from '../core/types';

export const SAY = ['hello', 'praise', 'surprise', 'boast', 'think', 'thanks'] as const;
export type SayKind = (typeof SAY)[number];
const PLAIN: Record<SayKind, string> = {
  hello: 'Good to meet you.',
  praise: 'Well played.',
  surprise: 'I did not see that coming.',
  boast: 'This is where it turns.',
  think: 'Give me a moment.',
  thanks: 'Good duel.',
};
const VOICE: Record<HeroId, Record<SayKind, string>> = {
  kai: {
    hello: 'Ready when you are.',
    praise: 'Clean. I felt that one.',
    surprise: 'Okay, that was new.',
    boast: 'The dragon is awake now.',
    think: 'Hold on, I have an idea.',
    thanks: 'Good fight. Again some time?',
  },
  ren: {
    hello: 'Do not hold back.',
    praise: 'Hah! Good hit.',
    surprise: 'Where did that come from?',
    boast: 'Now it gets loud.',
    think: 'Let me pick where to swing.',
    thanks: 'You earned my respect.',
  },
  sora: {
    hello: 'May the sky favour us both.',
    praise: 'Beautifully placed.',
    surprise: 'I misread that star.',
    boast: 'Distance will not save you.',
    think: 'Patience. I am aiming.',
    thanks: 'A graceful duel. Thank you.',
  },
  vex: {
    hello: 'So. You came.',
    praise: 'Precise. I approve.',
    surprise: 'You hid that well.',
    boast: 'You are already marked.',
    think: 'Every oath takes thought.',
    thanks: 'The oath is settled.',
  },
  astra: {
    hello: 'Our orbits meet at last.',
    praise: 'A worthy strike.',
    surprise: 'That broke the pattern.',
    boast: 'Feel the weight of it.',
    think: 'The stars are still turning.',
    thanks: 'Until the next alignment.',
  },
};
export const lineOf = (hero: HeroId | null, kind: SayKind) => (hero ? VOICE[hero] : PLAIN)[kind];
