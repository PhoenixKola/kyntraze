/** What each hero's perfect-dodge counter does. Damage is a multiple of the hero's auto damage and lands on top of the auto that triggers it. */
export const COUNTER = {
  ren: { radius: 135, mul: 2.2, push: 620 },
  sora: { stars: 7, mul: 0.6, range: 1.5, speed: 760, radius: 9, fan: 1.1 },
  vex: { len: 250, half: 32, mul: 1.3, echoAt: 0.3 },
  astra: { pull: 180, pullSpeed: 420, burst: 125, mul: 2.2, burstAt: 0.34 },
} as const;
export type CounterHero = keyof typeof COUNTER;
export const COUNTER_INFO: Record<string, { name: string; text: string }> = {
  kai: { name: 'Breaker Counter', text: 'his next strike lands at once for triple damage.' },
  ren: { name: 'Reaping Circle', text: 'his next strike cuts a full circle and throws every foe back.' },
  sora: { name: 'Starfall Answer', text: 'his next shot brings seven seeking stars with it.' },
  vex: { name: 'Twice-Cut Rift', text: 'his next cut tears a line through the crowd, and the line cuts again.' },
  astra: { name: 'Collapsing Star', text: 'her next volley opens a well that drags foes together and bursts.' },
};
export const counterTip = (hero: string) => {
  const c = COUNTER_INFO[hero];
  return c ? ` Perfect dodge (${c.name}): slip through an attack and time slows; ${c.text}` : '';
};
