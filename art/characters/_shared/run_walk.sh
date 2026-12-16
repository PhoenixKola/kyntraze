#!/bin/bash
# P05 closeout: rebuild every hero form/direction from its pose tables (now with the city Walk clip) and merge ONLY Walk into public/art.
# bash run_walk.sh kai|ren|vex|sora ...   Other rebuilt sheets stay in art/ for review; nothing else is merged and no anchors are regenerated.
set -e; SH="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$SH/../../.." && pwd)"; C="$ROOT/art/characters"
m() { python "$SH/merge_clips.py" "$1" "$ROOT/public/art/$2" x +Walk; }
for hero in "$@"; do case $hero in
kai)
  for pair in "base:kai" "f1:kai-f1" "f2:kai-f2" "f3:kai-f3"; do
    f=${pair%%:*}; pub=${pair##*:}; export POSE_STYLE=kai_$f
    python "$ROOT/scripts/b25-kai-build.py" $f all
    for d in south north east west; do
      case $f in
        base) if [ $d = south ]; then src=$C/kai/base/production-south-candidate/sheets; else src=$C/kai/base/production-other-directions-candidate/$d/sheets; fi;;
        f1) src=$C/kai/form-i/$d/sheets;; f2) src=$C/kai/form-ii/$d/sheets;; f3) src=$C/kai/form-iii/$d/sheets;;
      esac
      m "$src" $pub/$d
    done
  done;;
ren)
  cd "$C/ren"
  POSE_STYLE=ren_base bash scripts/build_all.sh south east north west; for d in south east north west; do m $d/sheets ren/$d; done
  POSE_STYLE=ren_asc bash scripts/build_f1.sh south east north west; for d in south east north west; do m f1/$d/sheets ren-f1/$d; done
  (unset POSE_STYLE; bash scripts/build_f2.sh south east north west); for d in south east north west; do m f2/$d/sheets ren-f2/$d; done;;
vex)
  cd "$C/vex"
  POSE_STYLE=vex_base bash scripts/build_all.sh south east north west; for d in south east north west; do m $d/sheets vex/$d; done
  POSE_STYLE=vex_f1 bash scripts/build_f1.sh south east north west; for d in south east north west; do m f1/$d/sheets vex-f1/$d; done
  POSE_STYLE=vex_f2 bash scripts/build_f2.sh south east north west; for d in south east north west; do m f2/$d/sheets vex-f2/$d; done;;
sora)
  cd "$C/sora"; mkdir -p "$TEMP/sora-south-work"; (cd south/rig && python post.py hashes "$TEMP/sora-south-work")
  POSE_STYLE=sora_base bash tools/build_base.sh; m south/sheets sora/south; for d in north east west; do m dirs/$d/sheets sora/$d; done
  POSE_STYLE=sora_f1 python tools/build_f1.py all; m south-f1/sheets sora-f1/south; for d in north east west; do m dirs-f1/$d/sheets sora-f1/$d; done
  POSE_STYLE=sora_f2 python tools/build_f2.py all; m south-f2/sheets sora-f2/south; for d in north east west; do m dirs-f2/$d/sheets sora-f2/$d; done;;
esac; echo "WALK_DONE $hero"; done
