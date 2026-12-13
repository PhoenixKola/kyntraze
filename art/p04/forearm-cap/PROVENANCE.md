# P04 Ren/Vex forearm cap

- `cap.py`: the 48 Ren/Vex forearm parts had an open, hollow cuff at the elbow end; the cap fills it (P04, 5552a1f; base south forearms in bb6d921).
- `render_keep.py`, `render_all.sh`, `publish.py`: re-rendered and published every rig sheet whose shipped file was the rig's own render (450 clips + Tactics Tx clips).
- `cuff_frames.py` (closeout M8): the 50 sheets shipped from their own B54 solve (Ren I/II north/south Jab, Hook, Cyclone, Rampage, Pound, NovaCharge, Takeoff; Vex I/II north/south Strike1-4, CastQ/E/R, VCharge, VRelease, Takeoff, Hover, Blink, as present) are repaired frame-locally: the hollow shows as the part's own hole colours enclosed by its own cuff-rim colours, inside a window around where the rig's sheet changed when the parts were capped (5552a1f vs its parent, mapped by frame origin). Only those pockets are filled, each pixel with its nearest rim colour. No other pixel, size, frame count, timing or manifest changes; `src/content/handAnchors.ts` is untouched.

Reconciled list: exactly 50 sheets differ from their art-tree counterparts (20 Ren, 30 Vex; 36 north, 14 south). Work files go to `$P04_WORK/cuff`.
