#!/bin/bash
# bash art/p03/tools/gen.sh <folder> "<views>" <set> [sheets]: refs, prompts and every missing pose sheet (3 tries each)
cd "$(dirname "$0")/../../.."; f=$1; set_=$3; n=${4:-"1 2"}
for v in $2; do d=art/p03/poses/$f/$v; python art/p03/tools/posekit.py ref $f $v >/dev/null; python art/p03/tools/posekit.py prompts $f $v $set_ >/dev/null
  for i in $n; do out=$d/$f-$v-$set_$i.png; [ -f "$out" ] && continue
    for try in 1 2 3; do python scripts/gen-image.py $d $f-$v-$set_$i --img $d/ref.png >/dev/null 2>&1 && break; done; done; echo "$f $v done"; done; echo "GEN_DONE $f $set_"
