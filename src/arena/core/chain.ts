/** Tricks: things only a well-timed hand does. Each one pays at once; different ones in a row pay more, and the same one again pays little. */
import { TUNE } from '../content/kits';
import type { Match } from './sim';
import type { PlayerS } from './types';

export const TRICKS = [
  'perfect',
  'cancel',
  'wallkick',
  'snatch',
  'ground',
  'launch',
  'dribble',
  'reset',
  'double',
  'meteor',
  'parry',
  'over',
  'wallpass',
  'spike',
  'flip',
  'fake',
  'ko',
] as const;
export type TrickId = (typeof TRICKS)[number];
export const TRICK_TEXT: Record<TrickId, { name: string; how: string; pays: string }> = {
  perfect: { name: 'Perfect release', how: 'Let a charged strike go as the ring meets its bright mark.', pays: 'A harder shot' },
  cancel: { name: 'Slide cancel', how: 'Dash in the last moment of a slide.', pays: 'Supersonic at once' },
  wallkick: { name: 'Wall kick', how: 'Run into the wall, then dash right away.', pays: 'Supersonic off the wall' },
  snatch: { name: 'Last-second steal', how: 'Slide the core away while its owner is charging.', pays: '35 boost' },
  ground: {
    name: 'Stand your ground',
    how: 'Tap the magnet as a supersonic rival hits you.',
    pays: 'They are knocked out, your boost is full',
  },
  launch: { name: 'Fast take-off', how: 'Hold fly out of a slide.', pays: 'Up in a blink, 20 boost back' },
  dribble: { name: 'Sky dribble', how: 'Lift the core three times in the sky before it falls.', pays: 'It stays up and stays yours' },
  reset: { name: 'Air reset', how: 'Touch the core while it hangs above you in the sky.', pays: 'Dash back and 22 boost' },
  double: { name: 'Double touch', how: 'In the sky, play the core off a wall and hit it again.', pays: 'A harder shot each time' },
  meteor: { name: 'Meteor', how: 'Dive through the core in the sky.', pays: 'The fastest shot of all' },
  parry: { name: 'Perfect block', how: 'Tap the magnet just as a shot arrives.', pays: 'It flies back at the shooter' },
  over: { name: 'Over the top', how: 'Lift the core over a rival.', pays: 'You are past them' },
  wallpass: { name: 'Wall pass', how: 'Play the core off a wall and take it again.', pays: 'It comes back faster' },
  spike: { name: 'Spike', how: 'Meet a lifted core with a charged strike.', pays: 'A harder shot' },
  flip: { name: 'Flip shot', how: 'Dash with the core and strike.', pays: 'It lifts over whoever slides' },
  fake: { name: 'Fake shot', how: 'Charge near a rival, then press pass.', pays: 'Quick feet' },
  ko: { name: 'Knockout', how: 'Hit a rival at supersonic speed.', pays: 'They are out for a moment' },
};
/** the final drill and the results ask for this many different tricks in one chain */
export const FULL_CHAIN = 4;

export function trick(match: Match, p: PlayerS, id: TrickId) {
  const i = TRICKS.indexOf(id),
    fresh = !(p.chainSeen & (1 << i));
  if (fresh) {
    p.chainSeen |= 1 << i;
    p.chain++;
  }
  p.chainT = TUNE.chainTime;
  // earned by hand, so it does not count against the limit on charge from ordinary play
  p.resonance = Math.min(
    100,
    p.resonance + (fresh ? TUNE.trickRes + TUNE.trickChain * Math.min(5, p.chain - 1) : TUNE.trickRes * TUNE.trickAgain),
  );
  p.stats.tricks++;
  p.stats.chain = Math.max(p.stats.chain, p.chain);
  p.stats.byTrick[i] = (p.stats.byTrick[i] ?? 0) + 1;
  match.emit({ t: 'trick', p: p.idx, trick: i, n: p.chain, fresh });
}
export function chainTick(p: PlayerS, dt: number) {
  if (p.chainT <= 0) return;
  p.chainT = Math.max(0, p.chainT - dt);
  if (p.chainT === 0) p.chain = p.chainSeen = 0;
}
