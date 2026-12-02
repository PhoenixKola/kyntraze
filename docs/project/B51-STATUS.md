# B51 Fracture Legends: online friend duels

Status: built and tested. Owner review open. This is not a release-readiness claim.

## What it is
Real 1v1 online duels for Fracture Legends (title button "ONLINE FRIEND DUELS"). One player hosts a table and shares a 6-character code; the other joins. The server owns the match. Friend duels are unranked: no shards, no collection changes, only a local note of wins and losses on each device.

## Feature inventory
- Server (`src/server/legends/`, `src/legends/net/protocol.ts`): `/legends` path on the shared HTTP server; strict parsers (8 KB frame cap, no unknown keys, prototype keys refused); content hash handshake; typed intents with request id and expected revision (seat comes from the connection); per-seat filtered views; deck and engine seed shuffled with crypto randomness; dedupe cache, stale and illegal intents rejected without state change.
- Clock: 30 s per decision, 45 s opening hand. Timeouts pass, decline to block or keep the hand and never play a card. Three in a row forfeit. Disconnect grace 90 s once per seat with the clock paused; both gone means a no-winner `abandoned`. Leaving forfeits.
- Abuse limits: origin allow-list (loopback by default, `app://kyntraze`, or `KYNT_ORIGINS`), token bucket per connection, per-address connection cap, per-address join-code lockout, max rooms, hello timeout, room reaper, expiring opaque reconnect tokens.
- Client (`src/legends/net/`, `ui/Online.tsx`, `ui/OnlineHud.tsx`, `online.css`): lobby with server and name, host or join, deck picker with legality and roster, copy code, "how it works", seat status, errors in plain words; duel bar with countdown, strikes and link state; result card with reason, rematch, new deck, leave. Auto-reconnect by token.
- UI sound cues (hover, click, confirm, back, error) through one delegated listener; they use the shared audio graph, so volume and mute apply. Not heard by a human yet.
- Electron: CSP and request filter allow `ws://127.0.0.1` and `ws://localhost` for Legends (loopback only); public servers must be `wss://`.
- Docs: Legends section in `docs/b22/SERVER.md` (local hosting, TLS, environment, privacy model, limits), README, CHANGELOG.

## Balance work (measured; tournament helper `src/tests/legends/tournament.test.ts`, gated by `LG_TOURN`)
Rules version 4, content `b51.1`:
- Champion and familiar are always within the first 8 cards (opening hand counted).
- A simultaneous Core break goes to the less-broken Core; only an exact tie or a double deck-out draws. Draws fell from about 12.5% to about 2%.
- Ren 4/4 and Kai 3/5; easier early goals (Kai f1 one Technique on an enemy, f2 survive one combat and deal damage with one Technique; Ren base counts strikes and Techniques, f1 one harvest).
- Adept AI noise 0.3 to 0.42 to widen the tier ladder.
- Guardians: Warden now at Initiate tier with a smaller phase restore; Sovereign at Adept tier with a gentler last phase.

Results (Adept against Adept, paired seeds, both seats):
- Four starter decks (600 duels): wins Kai 47, Ren 53, Sora 45, Vex 51 percent. First seat 50.0 percent. Draws 2.3 percent. Mean 13.5 rounds, 75 percent in 8 to 14. No illegal actions, none unfinished.
- Awakening, starters: reach stage 1 in 38 to 69 percent, top form in 14 to 28 percent, fused in 4 to 14 percent (before: Kai about 20 percent to stage 1, Ren about 5 percent, no top forms, no fusions).
- All eight decks (2880 duels, before the Adept noise change): the mixed decks are unbalanced. Solar Ash 63, Star and Oath 65, Ruinbreakers 63 percent against Dawn Pursuit 32 and the starters 36 to 46. Not changed: this needs an owner decision on whether the premium singleton mixed decks should be that strong.
- AI ladder after the change (starter decks, 300 duels each): Ascendant beats Adept 64 percent, Adept beats Initiate 67 percent (Ascendant was 59 and Adept 72 before). Thin but real; a stronger Ascendant search would cost more thinking time.
- Adventure encounters (starter decks, Adept bot, 12 fights each): normals run a little easier than the B50 targets (chapters 1 to 5 about 94, 92, 83, 84, 75 percent against targets 88, 80, 72, 65, 58). Guardians: Warden about 40 percent (target 50), most others 27 to 65 percent, Sovereign about 12 percent (target 30). A bot with a starter deck is a floor; a real run has relics, upgrades and a built deck. The Sovereign remains hard and was not re-tuned further.

## Tested
- Unit: `online.test.ts` (14, real sockets: privacy scan of raw frames, forged, stale and duplicate intents, origin handshake, flood and size, lockout, rematch, reconnect), `online-clock.test.ts` (11, injected clock), updated duel, champion and adventure tests. Legends and server vitest suites pass.
- Browser (Chrome): `e2e/legends-online.spec.ts` runs two real browsers through a whole duel with a reconnect, privacy checks, a result and a rematch, a leave-forfeit, a fast-clock forfeit, and the lobby at five sizes; `e2e/legends-adventure.spec.ts` now covers the Sovereign finisher.
- Final gates: `tsc -b` clean; full vitest 96 files, 1427 tests pass; `npm run build` passes; all 48 Legends browser tests pass (the new tenth title button overflowed the title menu on short windows; fixed with compact and two-column menu rules at small heights); packaged desktop smoke passes (Rush, Tactics and Legends launch, profile persists). The packaged app was not used for an actual online duel.
- Screenshots (gitignored) in `test-results/legends/b51/`.

## UI audit (1920x1080, browser/PC focus)
Reviewed in real browser sessions at 1920x1080: title, duel panel, rules, options, champions, collection, academy, practice lab, adventure hub, online lobby, mulligan, duel table, card selection and the pause menu. Changed: online deck tiles now show clean champion art (they showed a garbled mini card) and no longer clip the last row; the lobby cards are equal height and centre safely when the window is short; the duel hand fan no longer overlaps card text and sits clear of the bottom edge; the library filter labels line up; the adventure hub back button matches the other screens; the title menu fits with ten buttons at small heights. Weak spots left: the online left card has spare space at the bottom, not every state was re-reviewed at 1280 or below, no zoomed crops of every screen, no shared component refactor, no new screen transitions or motion polish, and no keyboard/contrast/text-scaling audit beyond the existing tests.

## Follow-up pass (same batch)
- The online lobby defaults to the official server, `wss://kyntraze.onrender.com/legends` (the same service as Rush co-op), shows "Using the official server" with a "Use a custom server" switch, and waits up to two minutes for the free instance to wake. Locally it still defaults to `ws://127.0.0.1:2567/legends`. Set `KYNT_TRUST_PROXY=1` on Render; see `docs/b22/SERVER.md`. The server only has Legends after the push is redeployed.
- `?unlock=all` opens the online lobby on its own save and its own local friend-duel record.
- New lobby backdrop (ImageGen, `art/legends/run_b51.py`, `public/art/legends/lobby_bg.webp`).
- Shared motion and focus: one screen-enter transition for every Legends screen, one visible focus ring, one press state, all disabled under reduced motion. Muted-text contrast checked (lowest ratio 5.8:1).
- Text overflow: the "FRACTURE LEGENDS" mode tile now wraps inside its frame (checked at 1920, 1280 and 960 wide).
- `src/tests/legends/inventory.test.ts`: exactly 120 deckable cards, nine forms and four Overdrive states (13 virtual), none deckable, every card art listed and on disk, unique ids.
- License notes for Legends added to `LICENSE-NOTICES.md`.

## Not verified / honest limits
- No human has played a full online duel; no real network, NAT or phone/laptop mix. Latency was only tested on loopback.
- Audio was not listened to; controller, a real GPU and the packaged desktop online path were not checked unless noted below.
- Production hosting: not deployed; the server is one process with memory-only rooms, no spectators, no matchmaking beyond the code, no chat. Not load-tested.
- UI: still no shared component library or per-card motion rework; keyboard and screen-reader behaviour is covered only by the existing tests and one pass of focus styling; text scaling was not tested beyond window sizes.
- The mixed-deck balance spread above is open.
- Licensing and the working title are unchanged and not cleared; see `LICENSE-NOTICES.md`. No new dependencies or third-party assets were added.

## Owner checklist
1. Run `npm run server`, start the game twice (or use the desktop app and a browser), host a table, join with the code, play a full duel.
2. Pull the network on one side mid-duel and confirm the game rejoins and the clock paused.
3. Let the clock run out three times and confirm the forfeit text.
4. Try a wrong code several times and confirm the lockout message.
5. Judge the lobby and result card at your usual window size, and the new UI sounds.
6. Decide on the mixed-deck balance and whether the Sovereign is too hard.
7. Decide on hosting (a public `wss://` server) before any release.
