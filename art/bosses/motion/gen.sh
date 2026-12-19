#!/bin/bash
# bash art/bosses/motion/gen.sh <boss> : all 12 sheets of one boss (skips existing). The walk of each view comes first; it is the reference for that view's other sheets.
cd "$(dirname "$0")/../../.."; M=art/bosses/motion; b=$1; [ "$b" = warden ] && S1=art/bosses/source/warden-a.png S2=art/bosses/source/warden-b.png || { S1=art/bosses/source/seraph1.png; S2=art/bosses/source/seraph2.png; }
g() { [ -f "$M/$1.png" ] && return; n=$1; shift; for try in 1 2 3; do python scripts/gen-image.py $M $n "$@" >/dev/null 2>&1 && break; done; [ -f "$M/$n.png" ] && echo "ok $n" || echo "FAIL $n"; }
g $b-east-move --img $S1
for v in south north; do g $b-$v-move --img $M/$b-east-move.png --img $S1 & done; wait
for v in east south north; do for s in atk1 atk2 death; do g $b-$v-$s --img $M/$b-$v-move.png --img $([ $s = atk2 ] && echo $S2 || echo $S1) & done; wait; done; echo BOSS_DONE $b
