# B62 Fracture Arena - status

Built, locally verified, committed. Owner review is open. B63 not started.

## Requirement by requirement
| Requirement | State | Evidence |
|---|---|---|
| 3v3 / 2v2 / 1v1 / practice | done | `src/tests/arena/sim.test.ts`, browser play |
| 4 heroes, 13 kits, 9 forms, familiars | done | sim tests, Heroes screen |
| 4 stadiums with identical geometry | done | sim test on geometry, viewport captures |
| Bots, 3 difficulties | done | `bots.test.ts` |
| Local 2P | built | split-keyboard bindings and gamepad seat; only partly exercised by hand |
| Fracture Cup | done | `cup-save.test.ts`, Cup screen captured |
| Practice academy, 8 drills | done | `drills.test.ts` (positive drill tests for strikes, banks, pass, saves still thin) |
| Cosmetics, records, 16 milestones | done | Records screen captured, progress tests |
| Online private rooms 2-6 | done | `net.test.ts` (18 tests, real WS server and clients), two-browser run (15 ms local RTT) |
| `?unlock=all` isolated | done | separate key, `fixtureProfile`, no write |
| Title integration (6 tiles) | done | `e2e/b62-arena.spec.ts` |
| Viewport matrix | done | e2e at 1920x1080, 1280x720, 960x540, 854x480 (no horizontal overflow); screens inspected by eye, plus 2560x1080 |
| Docs, provenance, license notice | done | this file, `ARENA-DESIGN.md`, `PROVENANCE.md`, `LICENSE-NOTICES.md` |

## Validation run
- `tsc` clean, `npm run build` passes.
- Arena unit tests: 59 passing (6 files). Arena e2e: 7 passing against Vite on port 5199.
- Full vitest: 1712 passed, 1 failed: `b22-vex-modes` Endless extract test timed out at 5 s (about 14 s under load while dev servers were running). It is a Rush test; Arena does not touch that code. Not re-checked on an idle machine.

## Not verified (be honest)
- Physical gamepad. Only the code path exists.
- Listening to the audio. Cues are synthesised; levels and mix have not been heard by a person.
- Real internet play and the Render deploy. Only localhost was exercised.
- GPU frame rate. Headless software rendering ran at about 40 fps; real hardware untested.
- Balance and feel: in headless play bots score often against an idle or random human, and kick-off direct goals can happen. Cup and difficulty tuning is not final.
- Online prediction was not measured at simulated 100-250 ms RTT, and bandwidth/CPU per room was not measured.
- Not every hero/form/stadium combination was played through by a human.

## Render / deployment
Same server as Rush and Legends. New environment variables (all optional):
- `KYNT_ARENA=0` switches the `/arena` route off.
- `KYNT_AR_MAX_ROOMS` caps concurrent rooms.
- `KYNT_TRUST_PROXY=1` must stay on behind Render so per-IP limits see the real address.
Route `wss://kyntraze.onrender.com/arena`, health `https://kyntraze.onrender.com/arena/health`. The client wakes a sleeping Render instance by retrying for up to 150 s. Redeploy is needed before online play works on the official server.

## Two-device walkthrough
1. Both devices open the game, choose Fracture Arena, then Online.
2. Device A: Create room, read out the code. Device B: enter the code, Join.
3. Both press Ready, host presses Start. Play, finish, check both see the same score and results, press Rematch.
4. Close device B's tab mid-match and reopen within the grace time: it should rejoin the same seat.

## Owner checklist
- [ ] Play a quick match on each stadium and each hero; judge feel and bot difficulty.
- [ ] Run a full Fracture Cup.
- [ ] Try all eight drills.
- [ ] Gamepad test.
- [ ] Listen to the sound mix.
- [ ] Two-device online test after redeploy.

## Polish pass (after owner review)
- Fixed: home tile bottom-edge sliver (background repeat), Heroes now fits one screen with an animated stage, Records redesigned (club header, win ring, stat tiles, history), Options rebuilt as sidebar layout with grouped keycap bindings and styled sliders, new goal banner, new awakening sequence (gather, flash, shockwave, light pillar, rays, lasting aura, banner), richer ability effects and ambient motes.
- Aim: mouse movement is now read on the whole window, and zone abilities (Void Anchor, Fox Trail, Sky Guard, Guardian Reversal, Rift Step) land at the cursor distance within their range (`aim.test.ts`).
- Audio: menu click/hover sounds, calm menu music, win/lose cues, stronger goal and awakening cues. Verified that the audio graph starts and schedules voices; nobody has listened to it.
- Online: verified two clients against the live Render server (connect, room, start, about 20 snapshots/s). No server fault found; the lobby overflow at 810 px height was a CSS class clash and is fixed.
