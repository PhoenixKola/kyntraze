/** The single source of truth for the six KYNTRAZE games: title, genre, district, art, native entry shortcuts. Quick Play, the world map, portals and launch panels all read this. */
export type GameId = 'rush' | 'tactics' | 'legends' | 'convergence' | 'beasts' | 'arena';
export const GAME_IDS: readonly GameId[] = ['rush', 'tactics', 'legends', 'convergence', 'beasts', 'arena'];
export type SpaceId = 'plaza' | GameId;
/** A native entry shortcut: the game's own screen, reached through the game's own route. An unknown id lands on the game's home. */
export interface Shortcut { id: string; label: string; hint: string }
export interface GameDef {
  id: GameId; title: string; short: string; genre: string; line: string; district: string; place: string; accent: string; hue: number;
  /** native screen the primary action lands on */ landing: string; primary: string; shortcuts: Shortcut[];
  /** art under public/art (relative) */ key: string; testId: string;
}
export const GAMES: Record<GameId, GameDef> = {
  rush: {
    id: 'rush',
    title: 'Fracture Rush',
    short: 'Rush',
    genre: 'Action roguelite',
    line: 'Break the horde, charge the fracture, and push deeper every run.',
    district: 'Combat Sanctum',
    place: 'Ember-lit arena gate',
    accent: '#ff6a3a',
    hue: 14,
    landing: 'The Fracture Sanctum: runner, modes and deploy',
    primary: 'Enter the Sanctum',
    key: 'art/nexus/launch/rush.webp',
    testId: 'play-button',
    shortcuts: [
      { id: 'heroes', label: 'Heroes & arena', hint: 'Pick a runner, arena and seed' },
      { id: 'modes', label: 'Modes & Odyssey', hint: 'Run types, co-op, Odyssey' },
      { id: 'chronicles', label: 'Chronicles', hint: 'The first four runners, chapter by chapter' },
      { id: 'rivals', label: 'Rival Hunt', hint: 'Duel Vaelor, Ilyra or Draeven' },
      { id: 'dojo', label: 'Mastery Dojo', hint: 'Learn evades, links and chains' },
    ],
  },
  tactics: {
    id: 'tactics',
    title: 'Fracture Tactics',
    short: 'Tactics',
    genre: 'Turn-based adventure',
    line: 'Lead a party across the realms, one carefully timed turn at a time.',
    district: 'Expedition Gate',
    place: 'Expedition courtyard',
    accent: '#7fc48a',
    hue: 135,
    landing: 'The Tactics home screen',
    primary: 'Open Fracture Tactics',
    key: 'art/nexus/launch/tactics.webp',
    testId: 'tactics-button',
    shortcuts: [{ id: 'practice', label: 'Practice battle', hint: 'Try the combat, nothing is saved' }],
  },
  legends: {
    id: 'legends',
    title: 'Fracture Legends',
    short: 'Legends',
    genre: 'Collectible card duels',
    line: 'Build a deck around your hero and outplay the realms in card duels.',
    district: 'Dueling Observatory',
    place: 'Celestial observatory',
    accent: '#a982ff',
    hue: 262,
    landing: 'The Legends home screen',
    primary: 'Open Fracture Legends',
    key: 'art/nexus/launch/legends.webp',
    testId: 'legends-button',
    shortcuts: [
      { id: 'academy', label: 'Academy', hint: 'Short lessons for new duelists' },
      { id: 'adventure', label: 'Adventure', hint: 'The Fractured Paths' },
      { id: 'online', label: 'Friend duels', hint: 'Online duel with a friend' },
    ],
  },
  convergence: {
    id: 'convergence',
    title: 'Fracture Convergence',
    short: 'Convergence',
    genre: 'Strategic auto-battler',
    line: 'Draft a squad, read the board, and out-plan seven rival conductors.',
    district: 'Council Chamber',
    place: 'Strategy terrace',
    accent: '#58d6ff',
    hue: 195,
    landing: 'The Convergence menu',
    primary: 'Open Fracture Convergence',
    key: 'art/nexus/launch/convergence.webp',
    testId: 'convergence-button',
    shortcuts: [
      { id: 'academy', label: 'Academy', hint: 'Learn the board step by step' },
      { id: 'practice', label: 'Practice', hint: 'Skirmish without a tournament' },
      { id: 'compendium', label: 'Compendium', hint: 'Units, traits and relics' },
    ],
  },
  beasts: {
    id: 'beasts',
    title: 'Fracture Beasts',
    short: 'Beasts',
    genre: 'Creature collection RPG',
    line: 'Befriend the creatures of the fractured wilds and grow a team together.',
    district: 'Celestial Sanctuary',
    place: 'Sheltered garden',
    accent: '#5fd29a',
    hue: 150,
    landing: 'The Beasts home screen',
    primary: 'Open Fracture Beasts',
    key: 'art/nexus/launch/beasts.webp',
    testId: 'beasts-button',
    shortcuts: [{ id: 'duel', label: 'Friend duel', hint: 'Battle a friend online' }],
  },
  arena: {
    id: 'arena',
    title: 'Fracture Arena',
    short: 'Arena',
    genre: 'Superpowered arena sport',
    line: 'Boost, pass and score with awakened heroes in fast three-a-side matches.',
    district: 'Grand Stadium',
    place: 'Stadium forecourt',
    accent: '#58a6ff',
    hue: 215,
    landing: 'The Arena home screen',
    primary: 'Open Fracture Arena',
    key: 'art/nexus/launch/arena.webp',
    testId: 'arena-sport-button',
    shortcuts: [
      { id: 'cup', label: 'Fracture Cup', hint: 'The six-club tournament' },
      { id: 'train', label: 'Academy', hint: 'Drills and free practice' },
      { id: 'online', label: 'Private room', hint: 'Play a friend online' },
    ],
  },
};
export const gameList = (): GameDef[] => GAME_IDS.map(id => GAMES[id]);
export const isGameId = (v: unknown): v is GameId => typeof v === 'string' && (GAME_IDS as readonly string[]).includes(v);
/** Whether a shortcut id is one the game really exposes; anything else is treated as "land on home". */
export const safeShortcut = (g: GameId, s: unknown): string | null => (typeof s === 'string' && GAMES[g].shortcuts.some(x => x.id === s) ? s : null);
