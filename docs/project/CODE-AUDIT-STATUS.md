# Code audit: status (2026-12-25)

A pass over the code of all six games, the hub and the server. Rules, saves and the online protocol are unchanged: old and new engines were run side by side (400 Convergence fights, 9 Arena matches, 21 Tactics encounters, 24 Legends duels and 5 adventure runs, 15 Rush runs) with identical results.

## Structure

- No source or style file is longer than 1,000 lines (before: up to 2,246 in one screen). Scenes and renderers are an owner plus named parts; big React screens call hooks that each return one group; the rules of Arena matches and Convergence fights are plain functions over plain data.
- Import loops: 28 files were in one, now none.
- One place each for random numbers, maths and text (`src/core/`), saves (`src/core/saveSlot.ts`, `valid.ts`, `profileStore.ts`), online addresses, ports and waiting times (`src/net/config.ts`) and the connection itself (`src/net/link.ts`).
- One list of heroes with finished shared art (`src/characters/painted.ts`), one typed list of ultimate icons (`src/b22/artIcons.ts`), and portraits and crests come from the hero's package everywhere.
- Each game lists its stylesheets in `styles.ts`, imported first in its root. The order of that list decides which rule wins, so a new stylesheet goes at the right place in the list, never into a component.

## Faults found and fixed

- Arena and Beasts tried to reconnect only once and could leave a frozen screen; every online game now keeps trying, shows that it is reconnecting and offers a way out when the seat is gone.
- Convergence said it was reconnecting after the connection was already lost for good.
- The Legends "YOUR TURN" and round banners stayed on screen when you acted before they faded.
- Turning on reduced motion during an Arena match did not reach the transformation reveal until the next match.
- Astra's ultimate had no icon on the HUD, and Kai's marker on the Nexus map had no crest: both paths pointed to files that do not exist.
- At 960x540 the button of an evolution card fell off the screen; at 640x360 the ultimate's name slid under the Transcendence badge.
- The "Eight each" line-up in Convergence practice could not start a fight: its formula had outgrown the board. The line-ups are now data in `src/convergence/content/practice.ts`.

Found in the last look over everything (2026-12-26), with a robot that clicked through all six games, the hub and the title at five window sizes, as a new player, with everything unlocked and with saving refused:

- Greeting the familiar while the Nexus city was loading crashed it, and recentring during loading forgot the chosen place.
- Rush and Arena said nothing when progress could not be saved. All games now share one notice (`src/ui/SaveNotice.tsx`), fed by `onSaveHealth` in `src/core/saveSlot.ts`.
- The Rush co-op copy button threw an error when the browser refused. Copy buttons for room codes share `src/ui/useCopy.ts`.
- The Nexus launch button played an animation that no longer existed.
- Names and lists were cut off in Legends, Convergence, Beasts and Rush at small sizes.

## Checks that keep it this way

- `npm run lint` and `npm run format` (Biome), also in the GitHub checks.
- `src/tests/p07/sourceHygiene.test.ts`: file length, line length, import loops, style lists, and that every animation a stylesheet plays exists.
- `src/tests/p07/roster-art.test.ts`: every hero has the pictures the shared screens ask for.
- `src/tests/convergence/practice-lineups.test.ts`: every practice line-up fits the board and fights to a result.
- Browser tests start their own game server from the current code on a free port (`e2e/gameServer.ts`). Before, a server left over from an earlier day could answer for the new code.
