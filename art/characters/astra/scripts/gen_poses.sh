#!/bin/bash
# bash gen_poses.sh <form> "<views>" : generates every pose sheet (skips existing)
export CODEX_BIN='C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
cd "$(dirname "$0")/../../../.."; A=art/characters/astra; f=$1
for v in $2; do for i in ${POSES:-1 2 3 4 5 6}; do d=$A/poses/$f/$v; out=$d/astra-$f-$v-p$i.png; [ -f "$out" ] && continue
  for try in 1 2 3; do python scripts/gen-image.py $d astra-$f-$v-p$i --img $A/concept/kai-style-ref-6x.png --img $A/concept/astra-px-$f.png >/dev/null 2>&1 && break; done; done; echo "$f $v done"; done; echo "POSES_DONE_$f"
