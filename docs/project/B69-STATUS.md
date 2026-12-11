# B69 Fracture Mastery: status

Baseline e872bdb. Commits (local, unpushed): 3894d62 (M1 core: rules, hooks, Dojo, parity and contract tests) and the integration commit that adds this file (UI, Dojo panel, codex, HUD cue, renderer, online v5, records, chain fixes from real play, docs). Validation: `tsc` clean; full vitest 155 files / 2003 tests pass (12 skipped, pre-existing); `npm run build` OK; `npx playwright test -c playwright.b69.config.ts` 9/9 pass (real Chrome, normal speed, port 5199).

## What shipped
- Opt-in **Mastery Rules** (`plan.mastery`, id suffix `+ma`, always unranked) on Classic, Endless, Expedition, Odyssey, Rival Hunt. `s.mastery` only exists in such runs, so Standard is untouched by construction.
- **Perfect evade**: a non-contact hostile attack refused 0–9 ticks after a dash began; one per attack instance, 72-tick cooldown; opens the hero's counter (Kai momentum +15%, Ren retaliation +18% (+10% on a branded foe), Sora precision, Vex reversal via perfect parry +25%, Astra gravity). Per-hit bonus cap 30%.
- **Recovery links**: only on a hit-confirmed cast, in the measured final stretch listed in `LINKABLE`; costs and cooldowns stay paid; ultimates, V signatures, guards never link.
- **Chains**: three different slots, each within 2.2 s of the last and near the same fight. The first hit of the third move is the +15% finisher, then a 1 s lock. Deferred payloads (`DEFERRED`: spheres, fields, seals, orbit, wells) count if cast inside the window; stances (`STANCES`: Surge Step, Vex guards, Phantom Legion) count when used in reach. Auto strikes (`asAuto`), companions and effect damage never count.
- **Launch**: profile slots lift ordinary foes for 0.6 s (cap 4 per cast), +10% air hits, one landing hit, 3 s relaunch immunity; bosses, rivals, parts, heavies resist.
- **UI**: Mastery switch, first-visit invitation (Try training / Not now, permanent), Combo cards (portal modal, hero + shared rules + feats), hero-select "Mastery combos", live cue (chain ribbon, opening bar, flashes), Dojo panel (10 lessons + free practice, Next/Retry/Reset/Return), results "Fracture Mastery" panel, Combat Sanctum "Mastery Dojo" shortcut. Renderer: lifted-foe arc, rings + stingers (existing cue bank), reduced effects drop flash/shake.
- **Records**: `kyntraze-mastery-v1` / `-qa` / `-unlockall`, per-hero tallies, five cosmetic feats, idempotent by run id; never from Dojo, practice or online.
- **Online**: protocol 5. `create.ma`, `room.ma` (shown in lobby before ready), per-fighter `ma` view (no per-cast bookkeeping leaves the server), lifted foes in snapshots, Mastery rooms never ranked, Boss Rush refuses the flag.

## Fixes found by real play during the batch
- Deferred payloads (Kai sphere/crucible, Sora fields, Vex seals, Astra orbit/well) and Ren's Ashen acts never fed chains. Fixed; `mastery-coverage.test.ts` proves all 45 hero/form/slot casts now can.
- The old "arm, then cash with a fourth move in 1.5 s" finisher was unreachable after Q→E→R (all on cooldown); the third hit is now the finisher, matching the combo cards.
- Codex modal was trapped by a transformed ancestor (now portalled); Dojo panel covered the minimap (minimap hidden in the Dojo, panel re-anchored); Dojo HUD no longer shows a Warden countdown; step-number circles centred.

## Acceptance matrix
| Gate | Result | Evidence / gap |
|---|---|---|
| M01 Standard parity | PASS | Same-seed fingerprints for all five heroes recorded on pre-B69 code still match; full suite green. Save loads untouched (separate store). |
| M02 profiles, safe cancel contract | PASS (sim) | Real-cast sweep over 5 heroes × 3 forms × Q/E/R: link never adds hits or damage, never refunds cooldowns; whiffs cannot link. Fusions are not cancel targets (not in `LINKABLE`). |
| M03 perfect evade | PASS | Boundary ticks 0/5/9 pass, 10 fails; contact, hit-after-dash, Standard never qualify; per-instance and cooldown; real browser Dojo evade by dashing into a lunge at normal speed. Direction is not required (a lunge that connects inside the window counts). |
| M04 chains | PASS | Distinct slots, multi-hit once, whiff/timeout/far reset, lock, deferred window, autos/effects excluded, no extra meter; real browser Q→E→R finisher with Kai. |
| M05 launch / landing | PASS (sim) | Cap 4, boss/rival/heavy resist, one landing, immunity, death clears lift. Wall interaction: lifted foes are frozen in place, so no wall push; not separately tested. |
| M06 five hero packages | PARTIAL | Data and combo cards for all five; Kai finisher and evade seen in browser. Ren/Sora/Vex/Astra sequences proven in sim only. No new authored pose art (existing animations used). |
| M07 Dojo | PASS | Ten lessons resolve only from real events; wrong-hero explains itself; lessons 1–2 and free practice exercised in browser; 9-minute Dojo spawns no boss or wave. |
| M08 real browser per hero/form, rival, Bond fusion | PARTIAL | Browser: Kai base Mastery run (chain + finisher, death → results panel), Dojo, Standard run. Not done in browser: other heroes, epic forms, Rival Hunt duel, Bond Art + fusion interaction, victory/retry. |
| M09 co-op | PARTIAL | Sim slot isolation; two real socket clients: flag shown before ready, both fighters on the Mastery plan, Standard room clean, Boss Rush refusal, v4 client refused, malformed flag rejected. Not tested: local couch play in browser, reconnect, real internet. |
| M10 records / isolation / ranked | PASS | Separate keys incl. QA/unlock-all, idempotent run ledger, ranked false everywhere, other modes unchanged, future-hero fallback documented. |
| M11 premium UI, clips, perf | PARTIAL | Screenshots at 1920×1080, 1280×720, 960×540, 640×360, 2560×1080 with overflow checks. No video clips, VFX-off pose evidence, frame-time or memory measurements. |
| M12 build / regression / docs | PASS | tsc, build, full vitest, B69 browser spec; this file, guide, changelog. |

## Balance
`src/tests/mastery/balance.test.ts`: the same untrained scripted bot over 3 minutes × 4 seeds, Standard vs Mastery kills: Ren 0.93×, Sora 0.99×, Vex 0.98×, Astra 0.96×, Kai within the 0.85–1.2 band. A skilled player gains more by design (bounded +15–30% on single hits). Not tuned from human play.

## Evidence
Gitignored `test-results/b69/` (mode select, codex, rules, Dojo at five viewports, run cue, finisher, results). Re-run: `npx playwright test -c playwright.b69.config.ts`.

## Deploy
Protocol 5: redeploy the Render co-op server together with the client. Older clients get "update required".

## Known limitations
No new ImageGen art or audio (existing cue sounds reused, not checked by ear); gamepad untested; no human playtest; see PARTIAL rows.

## Owner play checklist
1. Mode select → Classic → Mastery Rules on; read the invitation, open Combo cards (both tabs), Esc closes.
2. Mastery Dojo: lessons 1–5 with Kai, then 6–10 with each matching hero; free practice; Return.
3. Classic Mastery run per hero: perfect evade a lunge, land the counter, Q→E→R finisher, launch with Astra Q then E; results show the Mastery panel.
4. Rival Hunt with Mastery on (rivals must never lift); Odyssey with Mastery on through one stage change.
5. Local co-op with Mastery: each player's chain is their own. Online after the Render redeploy: host with Mastery, partner sees it before ready.
6. Standard run: no cue, nothing changed.

## Perfection Phase 02 addendum (2026-12-11)

All 16 ordinary hero states and all five fusions are covered by the sim matrix (`src/tests/p02/mastery-matrix.test.ts`). Every hero chains in a real browser, and Mastery combines with Bond Arts plus fusion and with Rival Hunt (`e2e/p02-dev-mastery.spec.ts`). Kai's Comet Line card now states the Silver Echo exclusion. See P02-09.
