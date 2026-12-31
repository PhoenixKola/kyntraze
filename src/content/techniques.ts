/** Fixed numbers of the Technique cards. What a card's stacks scale lives in Mods. */
export const TECH = {
  cut: { reach: 12 },
  follow: { secs: 1.4, swing: 0.12 },
  evade: { cd: 1.4 },
  graze: { band: 30, dash: 0.4 },
  cadence: { secs: 6, max: 4 },
  breath: { secs: 0.8, slack: 0.2, radius: 145, push: 420 },
  clean: { secs: 8, max: 5 },
  harvest: { every: 15, radius: 200, push: 520 },
  chain: { delay: 0.14, links: 3, radius: 108 },
  light: { below: 0.35, heal: 1 },
} as const;
