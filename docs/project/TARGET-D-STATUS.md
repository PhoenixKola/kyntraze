# Targeted Pass D: status

Kai: Transcendence and combat evolution. Baseline `1ab45ff`. Brief: `prompts/kyntraze-targeted-pass-d-kai-transcendence-and-combat-evolution.md`.

## Commits

| Commit | Part | What |
|---|---|---|
| `317611e` | D2/D3 sim | Flight action policy per form and action; Stillfire Transcendence as a typed variant of the earned ultimate |
| `37f9780` | D2/D3 presentation | FlyStrike / FlyBrace / FlyThrow / FlyDive clips for forms I-III in all facings; Transcendence presenter, plates, HUD badge, sounds |
| `89da751` | D2 tips, D4 | "In flight" tooltip line on Q/E/R; boss-kill provenance and the finisher director |
| `f255581` | D5 | Solar Ignition, Storm Descent, Absolute Stillness reveals (one effect owner each) |
| `114b585` | D1 | Cometheart flight and ground storm handling |
| `74e8210` | D6 network | Protocol 7; Transcendence events carry their fighter's slot; co-op and snapshot tests |
| `2b0e529` | D6 integrity | Outfit air clips, VFX catalogue entry, protocol pins, parity digests re-captured |
| `2987479` | D6 evidence | Two real clients on a local server; old-protocol refusal |
| `b0c394b` | D6 HUD | Badge spacing at 640x360 / 960x540 / 1920x1080; perf spec |
| `298fe9d` | evidence | Reduced Effects capture uses the game setting |

## New mechanics

| Mechanic | Rule (all values in `src/content/kaiTranscendence.ts`, `src/sim/flightPolicy.ts`) |
|---|---|
| Flight policy (Kai only) | Flarebound: auto, Q, E, R cast aloft; V lands. Cometheart: auto and R (Cannon, braced) aloft; Q and E land. Stillfire: auto, Q, E aloft; R and V land. Ultimate always lands. An air cast keeps the flight and its time budget; a ground move comes down on the same tick with no slam, and is refused (nothing spent) over a prop. A voluntary landing with nothing cast still slams exactly once. Other heroes keep the old rule. |
| Transcendence | Stillfire only, once per run. Needs a Perfect Evasion and a charged Silver Rift (tier ≥ 1) or Palm (tier ≥ 2) hit in the same Apex session, a full Dragonbreaker gauge, a fused Overdrive with ≥ 2.5 s left, Drive ≥ 12, then a fresh G press. 2.35 s fixed timeline: strikes at 0.58 s (r 100, ×1.8) and 1.12 s (r 145, ×2.4), incision at 1.72 s (680 × 130 px, ×6.5). Bosses lose at most 8% per pulse and 24% over the technique. Spends the ordinary ultimate charge and cooldown and ends the Overdrive through its own lifecycle. A refused press says why in the HUD. Normal R stays Dragonbreaker, V stays the signature. |
| Boss finishers | The killing hit carries its source (auto, signature, ultimate, Transcendence beat, incision; anything else is an ordinary hit). One `kai_finish` event per kill. Intermediate bosses get a ≤ 0.4 s accent that never blocks; the major finish (Last Comet, Solar Severance, Thunderbreak, Silent Verdict, The Final Silence) is reserved for a signature / ultimate / Transcendence blow that ends the run and plays inside the existing results hold. |
| Reveals | Flarebound still commits instantly (no freeze); Solar Ignition plays after the commit, ~0.85 s first per run, ~0.45 s repeat. Cometheart and Apex keep their cinema clocks (2.6 / 1.1 s and 3.6 / 1.3 s). |

## Intentional gameplay changes and protocol

- Protocol 6 → 7. The server simulates the new flight and Transcendence rules and sends the new state and events; an older client is refused with the existing "update required" error instead of mispredicting.
- P01 parity digests re-captured once: every fighter now carries `b22.ult.tx`, and a boss killed by Kai raises one `kai_finish` event where forms 0/1 raised none (moves `nextId`). With both left out, all 30 recorded cases matched the previous digests exactly.
- No save, reward, score, ranking or difficulty changes. Other heroes and modes unchanged.

## Assets

- Air pose sheets: `art/p03/poses/kai-f{1,2,3}/{south,east,north}/*-air1.png` (ImageGen, prompts beside them), built to `public/art/kai-f{1,2,3}/*/sheets/kai_<view>_fly{strike,brace,throw,dive}.png`; both Kai outfits re-derived by `scripts/art/outfits.py`.
- Transcendence plates: masters and provenance in `art/fx/target-d/transcend/`; runtime `public/art/fx/kai-trans/{stream,filament,seam,lens1,lens2,emblem}.webp` (VFX catalogue group `kai-transcendence`).
- Reveals and D1 handling are drawn from the existing Kai texture kit (`kai/kaiTex.ts`); no new files.

## Checks

- Unit: full suite 2469 passed, 12 skipped. The one failure was the P07 source-hygiene file scan timing out under parallel load; it passes alone, assertions unchanged. Target D: transcendence 7, flight policy 7, finisher 5, co-op 2.
- `npm run build`: pass. Character, asset and VFX catalogue checks: pass. Packs: 96, none stale.
- Browser (`playwright.targetd.config.ts`, dev 5191): air, Transcendence (normal and Reduced Effects), finishers, reveals, co-op (Ren P1 + Kai P2), online (two clients, own local server on 2596, protocol-6 refusal), HUD at three sizes: all pass.

## Performance (matched 44-foe scene, uncapped, same session)

The Pass C spec was run against the `1ab45ff` build and this build back to back under the same machine load:

| Phase | 1ab45ff p50 / p95 / p99 ms | Pass D p50 / p95 / p99 ms |
|---|---|---|
| Base | 3.6 / 9.4 / 20.3 | 2.6 / 4.6 / 14.2 |
| Apex | 5.1 / 20.4 / 23.5 | 3.4 / 8.1 / 20.4 |
| Overdrive cycles 1-3 | 5.8-6.4 / 21.3-22.3 / 23.5-24.2 | 4.3-4.4 / 13.5-15.6 / 21.3-22.8 |

Textures: +54 at startup (air sheets, plates), flat across cycles (1265). Heap stays between 112 and 138 MB with no upward trend. The Pass D spec (air casts, three Transcendence cycles, five reveals) peaks at 298 visible objects in Cometheart air casting; textures flat across all cycles.

## Remaining

- The tiles' status tags have no test id, so the HUD overlap check covers them by eye (inspected at all three sizes).
- An older local game server on 2567 (protocol 6) was left running because its owner is unknown; the online spec uses its own server.
