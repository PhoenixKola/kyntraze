#!/bin/bash
# bash art/p03/tools/gen_mid.sh [parallel] : every missing flight in-between sheet (Kai: sets "mid" and "kar"; the others: set "flow"), referenced on the form's own key-pose sheet
cd "$(dirname "$0")/../../.."; P=${1:-4}; K=art/p03/tools/posekit.py
for f in kai-f1 kai-f2 kai-f3 astra-f1 astra-f2 ren-f1 ren-f2 sora-f1 sora-f2 vex-f1 vex-f2; do for v in east south north; do
  if [ ${f%%-*} = kai ]; then python $K prompts $f $v mid >/dev/null; python $K prompts $f $v kar >/dev/null; L="mid1:fly1 mid2:fly1 mid3:fly1 mid4:fly2 mid5:fly2 kar1:air1"; else python $K prompts $f $v flow >/dev/null; L="flow1:fly1 flow2:fly2"; fi
  for s in $L; do echo "$f $v ${s%%:*} ${s##*:}"; done; done; done |
xargs -P $P -L 1 bash -c 'd=art/p03/poses/$0/$1; n=$0-$1-$2; [ -f $d/$n.png ] && exit 0; for t in 1 2; do python scripts/gen-image.py $d $n --img $d/ref.png --img $d/$0-$1-$3.png >/dev/null 2>&1 && break; done; [ -f $d/$n.png ] && echo "ok $n" || echo "FAIL $n"'
echo MID_DONE
