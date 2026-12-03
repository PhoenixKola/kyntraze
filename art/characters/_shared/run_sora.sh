#!/bin/bash
# B54: rebuild Sora base + Sovereign + Seraph with pose styles, merge, regenerate anchors. Log: $TEMP/b54_sora.log
set -e; cd "$(dirname "$0")/../sora"; REPO="$(cd ../../.. && pwd)"; CL=Idle,Run,BasicPunch,RunLower,RunPunchUpper,Beam,Sphere,Lunge,Uppercut,Slam,Kick,Riposte,Dash,Hurt,Victory,Guard,Death,Glide,Dive,Transform
m() { python ../_shared/merge_clips.py "$1" "$REPO/public/art/$2" sora $CL; }
export POSE_STYLE=sora_base; bash tools/build_base.sh
m south/sheets sora/south; for d in north east west; do m dirs/$d/sheets sora/$d; done
export POSE_STYLE=sora_f1; python tools/build_f1.py all
m south-f1/sheets sora-f1/south; for d in north east west; do m dirs-f1/$d/sheets sora-f1/$d; done
export POSE_STYLE=sora_f2; python tools/build_f2.py all
m south-f2/sheets sora-f2/south; for d in north east west; do m dirs-f2/$d/sheets sora-f2/$d; done
POSE_STYLE=sora_base python tools/build_anchors.py base; POSE_STYLE=sora_f1 python tools/build_anchors.py f1
echo SORA_DONE
