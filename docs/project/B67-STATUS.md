# B67 Fracture Nemesis: status

Commits (local, unpushed): 274ba09 (M1 core), 9518cda (M2 sim), a2b596f (art, renderer, HUD, picker, codex, ledger), be722bb (hooks, audio, Nexus shortcut, Odyssey detour). Validation: `tsc` clean, full vitest 151 files / 1971 tests green, `npm run build` green, `e2e/nemesis.spec.ts` (3 real-browser duels + picker at 5 viewports) green.

| Gate | Result | Evidence / gap |
|---|---|---|
| N01 packages, no hero leakage | PASS | nemesis-data tests; rivals are not in BOSS_KINDS/rotations or the hero roster. Ilyra glass has slight lavender iridescence (art note). |
| N02 distinct AI, seed replay, fair reactions | PASS | nemesis-core (17) + nemesis-sim (14) deterministic traces; Standard/Veteran differ only in delay/variation/recovery. Balance from real play not tuned beyond bot duels. |
| N03 browser phase/assist/fusion lifecycle | PARTIAL | Real-browser duels show intro, telegraphs, phase reveals, transformations for all three. Fusion screenshot not confirmed; fusion/reform lifecycle covered in sim tests only. |
| N04 telegraphed ultimate clash | PARTIAL | Clash success/fail resolved in sim tests; clash UX never exercised in a browser. |
| N05 Rival Hunt solo/local/online | PARTIAL | Solo flow + independent results verified. Local co-op and online (two real clients, forged-reward validation) NOT validated. |
| N06 Odyssey detour | PASS (sim) | nemesis-odyssey (3): offered once, voted like any road, rival falls once, road resumes; b55 odyssey/online suites unchanged. Not seen in a browser; online snapshot carries `rival` but unplayed with two clients. |
| N07 save/ledger/QA isolation | PASS | nemesis-ledger (4): isolated keys (`-qa`, `-unlockall`), backup recovery, Veteran gating, no earn in training/unlock-all. |
| N08 UI / codex / Nexus / controller | PARTIAL | Picker, nameplate, codex checked visually at several viewports; Nexus shortcut and results news not browser-verified; gamepad navigation untested. |
| N09 perf, recordings, source preservation | PARTIAL | Sources preserved in art/nemesis (75 MB, repo-size cleanup later) with PROVENANCE.md. No frame-time/memory measurements or recordings taken. |
| N10 regressions/build/handoff | PARTIAL | Regressions and build green. No security review of online reward validation; no deployment doc (Render redeploy needed if server code changes; none changed so far). |

## Known gaps
Mode art is a crest composite; audio synthesised and not heard by ear; `s.run.rematch` is a placeholder; long-run balance unverified; owner visual and play acceptance open. B68 follow-ups and B69 not started.

## Perfection Phase 02 addendum (2026-12-11)

Online Rival Hunt (all rivals and tiers, unranked exhibition) shipped with protocol 6. The full rival lifecycle, the ultimate clash (won and lost through a real R press) and the Odyssey detour (solo browser, online real-socket clients) are verified. See P02-03, P02-04 and P02-05. The Nexus shortcut and results news link stay with the UI phase.
