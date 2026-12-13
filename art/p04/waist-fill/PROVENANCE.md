# P04 Ren/Vex waist fill

Owner report: Ren and Vex frames where the body visibly splits apart at the waist (torso lifting off the trousers: jump, transform, victory, flight).
Fix, with no new art: each rig gets a hidden `waist_fill` part (the torso's own hem cloth carried 16 px further down, edged in the torso's outline colour), bound to the spine and drawn beneath every other part, so a torso that lifts or tilts shows jacket instead of a hole.

- `waist_fill.py <direction dir> 16`: directional rigs (east/west/north); writes `parts/waist_fill.png` and inserts the part at index 0 of `rig/config.json`.
- `waist_fill_south.py <south root> 16`: south rigs; writes `parts/waist_fill.png` + `parts/waist_fill.json`, read by the hook in `art/characters/{ren,vex}/rig/rig.py`.
- `wfscan.py` / `wfall.py`: render every clip at 1x with and without the filler; record frames where it shows.
- `wfpatch.py` / `wfrun.py`: patch the shipped sheets in place. Per frame, only filler pixels that close a real gap (body within 24 px on both sides across at least 60% of the span) are kept, cropped to the published frame box, and composited under the shipped pixels; a frame whose shipped silhouette no longer matches the rig (IoU < 0.95) is left untouched.
- `wfpub.py`: copies patched sheets over the public sheets and every byte-identical twin under `art/` and `public/art/`.
- `split_audit.py <out.json>`: silhouette-split audit across all heroes.

Result (closeout run): 2,998 frames patched. Split audit for Ren/Vex (excluding run layers): 251 flagged frames before, 54 after; the remaining 54 are the 36 hand-restyled north form-ability sheets (Ren I/II Jab, Hook, Cyclone, Rampage, Pound, NovaCharge, Takeoff; Vex I/II Strikes, Casts, VCharge/VRelease, Takeoff, Hover, Blink) and Vex II FlyHover/FlyRise, whose shipped art no longer matches the rig. They are repainted frame by frame with the M8 cuff pass.
Outfits: `B22_ONLY=<patched sheet names> python scripts/b22-outfit-recolor.py`, with the outfit manifests backed up and restored around it.
Work files go to `$P04_WORK` (default: the system temp folder), never the repo.

Closeout M8: `bridge_frames.py <split.json>` closes the remaining waist gaps frame-locally in sheets that do not come from the rig: in a frame whose silhouette splits into two large halves (the smaller at least a quarter of the larger) sharing at least 8 columns, each shared column's gap (at most 14 rows) is filled with the torso hem's most common dark cloth colour, edged with its outline colour. Applied to the 54 remaining Ren/Vex frames (the north form-ability sheets and Vex II FlyHover/FlyRise) and to 38 Kai/Sora sheets with the same fault (Form I/II Transform and Victory, base/Form I/II Dash). After it, the only silhouette splits left in any hero are the RunPunchUpper layer (a separate sheet by design), Sora II's loose hair feathers in flight and Astra's energy shards.
