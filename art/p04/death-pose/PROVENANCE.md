# P04 Death re-pose (all hero rigs)

Owner report: Kai's Death ended with detached legs and a fist raised; every hero had the same family of fault.
The Death clip of all 52 rigs (Kai base/I/II/III, Ren base/I/II, Vex base/I/II, Sora base/I/II, four directions each) is rebuilt from the rig itself, with no new art:

- `poses.json`: the settled pose per direction (east/west mirror, north, south) plus per-rig overrides (`over`).
- `fixall.py <rig|all> [write]`: keeps the first frames of the shipped fall, buckles the legs, tips into the settled pose with ground contact at frame 10, a small bounce, then holds (`hit:0`, `ground_contact:10`, `settled:14`, `hold_last_frame`). `write` stores the new clip in the rig's `anim-data.json`; only the Death clip changes.
- `center.py <rig>`: root x shift so the settled body sits inside its frame (stored in `shift.json`).
- `dsheet2.py`: renders one Death sheet with the rig's own renderer.
- `publish.py`: copies each sheet to `public/art/<set>/<dir>/` and its byte-identical art-tree twin, and patches only the Death `frame_width`/`frame_height`/`origin_px` in both manifests (format-preserving round trip).
- `rigs.py`: the rig table (paths, renderer module and environment per set and direction).

Outfit Death sheets come from `scripts/b22-outfit-recolor.py` (`B22_ONLY=_death`); that script rewrites every outfit manifest from its base, so back the outfit manifests up first and patch only the Death fields.
Work files (renders, json) go to `$P04_WORK` (default: the system temp folder), never the repo.
