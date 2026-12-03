#!/bin/bash
# B54: rebuild Kai base/Flarebound/Cometheart/Stillfire with pose styles, merge, regenerate anchors. Log: $TEMP/b54_kai.log
set -e; cd "$(dirname "$0")/../kai"; ROOT="$(cd ../../.. && pwd)"; K="$ROOT/art/characters/kai"; CL=Idle,Run,BasicPunch,RunLower,RunPunchUpper,Beam,Sphere,Lunge,Uppercut,Slam,Kick,Riposte,Dash,Hurt,Victory,Guard,Death,Glide,Dive,Transform
m() { python ../_shared/merge_clips.py "$1" "$ROOT/public/art/$2" kai $CL; }
for pair in "base:kai" "f1:kai-f1" "f2:kai-f2" "f3:kai-f3"; do
  f=${pair%%:*}; pub=${pair##*:}; export POSE_STYLE=kai_$f
  python "$ROOT/scripts/b25-kai-build.py" $f all
  for d in south north east west; do
    case $f in
      base) if [ $d = south ]; then src=$K/base/production-south-candidate/sheets; else src=$K/base/production-other-directions-candidate/$d/sheets; fi;;
      f1) src=$K/form-i/$d/sheets;; f2) src=$K/form-ii/$d/sheets;; f3) src=$K/form-iii/$d/sheets;;
    esac
    m "$src" $pub/$d
  done
done
python abilities/scripts/build_anchors.py
echo KAI_DONE
