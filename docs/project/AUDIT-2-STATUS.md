# Second full audit: status (2026-12-19)

Twelve points found by auditing code, art, animation, effects, menus and characters. All twelve are built.

| # | Point | Result |
|---|---|---|
| 1 | Safety | One broken message can no longer stop the game server; the save export contains every mode |
| 2 | Warden | The north attack holds blade and hammer in the right hands |
| 3 | Flight | Every transformed form has drawn in-betweens for hover, cruise, turn, brake, cast, slam and landing; the lead-in plays once, the rest loops |
| 4 | Astra | Three story chapters, mastery goals, a duo move with every partner, crests, two outfits, a fuller ultimate and idle |
| 5 | Menus | Titles own their cards, pickers fit five heroes, main screens fit 640x360 |
| 6 | Arena | Closer camera with off-screen arrows, larger athletes, a floor for each stadium |
| 7 | Legends | Champions and glows read on the dark table |
| 8 | Companions | Growth art with a wrong row redrawn |
| 9 | Kai Form II | White-flame hair and gold wraps, so it no longer looks like Form I |
| 10 | Tools | Current major versions of every tool and library; npm audit reports 0 (patched versions are pinned under `overrides` for electron-builder, checked by packaging and launching the app) |
| 11 | Clutter | One Playwright config instead of 22; old capture scripts, unused code and about 250 needless exports removed |
| 12 | Own movement | Ren, Sora and Vex have their own stance, run and basic strike (Kai keeps the original) |

## Commands that changed

Older status files mention `npx playwright test -c playwright.<name>.config.ts`. Those files are gone. Use:

- `npx playwright test --project=dev <spec>` for `*-dev-*.spec.ts`
- `npx playwright test --project=game <spec>` for every other browser test
- `npm run build`, then `PW_PROD=1 npx playwright test --project=prod <spec>` for the built game

## Art steps

Order matters after a hero sheet changes:

1. `python scripts/art/clipstage.py publish STAGE --clips ... --defer` for each set
2. `python scripts/art/kai_f2_tone.py` when a `kai-f2` sheet changed
3. `python scripts/art/waist_trim.py --apply` after a Ren or Vex set; for Sora run `python scripts/art/sora_waist.py STAGE FORM DIR --apply` on the stage before step 1
4. `python scripts/art/tx_signature.py` when an east Idle changed; `python art/characters/astra/scripts/build_tx_clips.py` after Astra's sheets
5. `python scripts/b23-hair-anchors.py`
6. `python scripts/art/outfits.py --publish`
7. `python scripts/art/packs.py build`, then `check`

Flight sheets: `art/p03/tools/posekit.py` (`extract`, then `build <form> flight`, or `kaiflight` for Kai). Signature stances: `art/characters/_shared/signature.py`.

## Still needs the owner

- The Render server must be redeployed: server code, tools and simulation changed (online protocol is still 7).
- A look at the new movement, flight and outfits on a real screen.
