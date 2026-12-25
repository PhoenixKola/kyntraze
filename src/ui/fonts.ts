/** Font stacks for canvas text (Phaser and 2D contexts cannot read CSS variables). Keep in step with themes.css. */
export const UI_FONT = "Barlow, 'Segoe UI', system-ui, sans-serif";
export const TITLE_FONT = { tactics: `'Big Shoulders Display', ${UI_FONT}`, legends: `'KZ Duel', ${UI_FONT}` } as const;
const FACES = [
  '400 1em Barlow',
  '500 1em Barlow',
  '600 1em Barlow',
  '700 1em Barlow',
  '800 1em Barlow',
  '900 1em Barlow',
  '700 1em Cinzel',
  "700 1em 'Chakra Petch'",
  "800 1em 'Big Shoulders Display'",
  "700 1em 'KZ Duel'",
  '400 1em Philosopher',
  '700 1em Philosopher',
  '500 1em Alegreya',
  '800 1em Alegreya',
  '800 1em Kanit',
];
/** Every face, fetched once at boot (about 230 KB): canvas text drawn before its font arrives would keep the fallback for good. */
export const loadFonts = (): Promise<unknown> =>
  typeof document === 'undefined' || !document.fonts ? Promise.resolve() : Promise.allSettled(FACES.map(f => document.fonts.load(f)));
