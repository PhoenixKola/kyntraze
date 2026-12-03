#!/bin/bash
# B54: rebuild Vex base + Riftbound + Voidheart Exile with pose styles, merge, regenerate anchors. Log: $TEMP/b54_vex.log
set -e; cd "$(dirname "$0")/../vex"; REPO="$(cd ../../.. && pwd)"; CL=Idle,Run,BasicPunch,RunLower,RunPunchUpper,Beam,Sphere,Lunge,Uppercut,Slam,Kick,Riposte,Dash,Hurt,Victory,Guard,Death,Glide,Dive,Transform
export POSE_STYLE=vex_base; bash scripts/build_all.sh south east north west
for d in south east north west; do python ../_shared/merge_clips.py $d/sheets "$REPO/public/art/vex/$d" vex_$d $CL; done
export POSE_STYLE=vex_f1; bash scripts/build_f1.sh south east north west
for d in south east north west; do python ../_shared/merge_clips.py f1/$d/sheets "$REPO/public/art/vex-f1/$d" vex_$d $CL; done
export POSE_STYLE=vex_f2; bash scripts/build_f2.sh south east north west
for d in south east north west; do python ../_shared/merge_clips.py f2/$d/sheets "$REPO/public/art/vex-f2/$d" vex_$d $CL; done
POSE_STYLE=vex_base python scripts/build_vex_anchors.py base; POSE_STYLE=vex_f1 python scripts/build_vex_anchors.py f1; POSE_STYLE=vex_f2 python scripts/build_vex_anchors.py f2
echo VEX_DONE
