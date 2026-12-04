> **Historical (Batch 00).** This page describes the original B00 prototype. Current behaviour: three playable heroes, eight form sets, two arenas, two bosses and B18 progression. See README.md, B19-STATUS.md and B20-STATUS.md.

# Asset provenance

All `public/art/placeholders/*.png` are locally rendered geometric raster debugging shapes using Pillow; original source script `art-source/create-placeholders.py`. They are not photoreal 3D, ImageGen-created, user-approved, fully animated or commercially finalized. No externally hosted game textures.

A Codex/Claude replacement should preserve old working identifiers until the approved atlas loader and manifest validator are integrated. Every new asset should record source master, generator/tool/version, edits, rights/license and owner acceptance state.

## B60 online art and licence status

The Convergence online lobby scene, the eight conductor seat tokens and the home "Play with friends" card were generated with ImageGen from prompts stored in `art/legends/source/b60_*-prompt.txt`, then cropped and converted to WebP by `art/convergence/process_b60.py`. The prompts and the provenance log are committed under `art/legends/source/`; the full-size source PNGs stay local (gitignored) and the shipped WebP files are the committed result. All earlier art keeps the provenance recorded in this file and in `art/legends/source/PROVENANCE.md`.

This is a record of how the assets were made, not a legal opinion: **no clearance, trademark search or licence review has been done for any asset, name or character**, and no claim of commercial-release readiness is made. Anyone planning a public or paid release must have the art, names, fonts, audio and third-party packages reviewed first. Third-party package licences are listed by `npm ls` / `package.json` and have not been audited here.
