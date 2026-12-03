#!/bin/bash
# B54: rebuild Ren base + Crimson Ascendant with their pose styles, merge, regenerate anchors. Log: $TEMP/b54_ren.log
set -e; cd "$(dirname "$0")/../ren"; REPO="$(cd ../../.. && pwd)"; CL=Idle,Run,BasicPunch,RunLower,RunPunchUpper,Beam,Sphere,Lunge,Uppercut,Slam,Kick,Riposte,Dash,Hurt,Victory,Guard,Death,Glide,Dive,Transform
export POSE_STYLE=ren_base; bash scripts/build_all.sh south east north west
for d in south east north west; do python ../_shared/merge_clips.py $d/sheets "$REPO/public/art/ren/$d" ren_$d $CL; done
export POSE_STYLE=ren_asc; bash scripts/build_f1.sh south east north west
for d in south east north west; do python ../_shared/merge_clips.py f1/$d/sheets "$REPO/public/art/ren-f1/$d" ren_$d $CL; done
POSE_STYLE=ren_base python scripts/build_ren_anchors.py base; POSE_STYLE=ren_asc python scripts/build_ren_anchors.py f1
echo REN_DONE
