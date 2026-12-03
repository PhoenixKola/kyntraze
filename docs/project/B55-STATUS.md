# B55 Fracture Odyssey: status

Opt-in Rush mode: a continuous multi-realm journey (3 combat realms, 8 legal sequences, Seam's Heart finale with a route-resonance modifier, secret Silent Archive detour).

## Built
- Core: `src/sim/OdysseySystem.ts`, `src/odyssey/*`, `src/sim/stageClock.ts`. Stage machine `combat > clear_pending > exit_open > exit_prompt > sanctuary > route_select > transferring > combat`; every command carries the stage epoch. Monotonic `state.time` plus a stage-relative clock; collision rebinds per arena.
- Five objective families (Breach, Relay, Escort, Guardian Hunt, Convergence Seal), three side encounters, one-gift-per-fighter sanctuaries, resonance fragments.
- Living Fractures toggle: default off, inert when disabled.
- Solo, local co-op, server-authoritative online co-op (protocol v3: votes, 25 s timer with host wins, ready handshake, reconnect, version error; Legends messages unchanged).
- Additive versioned save block: unranked, four crests, one capped Marks grant (60), idempotent run-id ledger.
- Renderer world swap on stage change, Odyssey world layer, seam and archive arenas, premium UI (HUD plaque, exit prompt, sanctuary, road vote, travel card, journey timeline on results).
- ImageGen art in `public/art/odyssey/` (~4 MB), pipeline in `art/odyssey/`.

## Verified
- `npx tsc --noEmit` clean; `npm run build` OK.
- Full `npx vitest run`: 1477 passed. One timeout in `b22-vex-modes` under full-suite load; it passes alone (24/24).
- B55 unit tests: core, systems (8 routes, determinism, co-op vote rules, handshake, Living gating), save ledger, online (real sockets, local server).
- Playwright `e2e/b55-odyssey.spec.ts` at 1920x1080: mode tile, stage 0, swap, sanctuary, vote, travel, finale, victory, results.

## Fixed late
- Realm guardians emitted a boss death event that the Classic boss renderer could not draw (no manifest); the renderer now ignores kinds without a manifest.

## Not verified / limits
- The sanctuary is an illustrated overlay, not a walkable room.
- The e2e fast-forwards via QA hooks; it is not normal-speed human play. Only the 1920 viewport was screenshot-reviewed; 1280/960/640 layouts rely on CSS clamps.
- Audio, controller hardware, reduced-motion visuals and the finale modifier hazard visuals were not reviewed by eye.
- Online verified on a local server only; local co-op UI not browser-tested.
- Human acceptance of art and feel is open.
