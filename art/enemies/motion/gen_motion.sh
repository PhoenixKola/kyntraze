#!/bin/bash
# bash art/enemies/motion/gen_motion.sh : 16-pose motion sheets for every enemy x view (KINDS / VIEWS env for a subset; skips existing)
cd "$(dirname "$0")/../../.."; M=art/enemies/motion
python $M/make_prompts.py >/dev/null
for k in ${KINDS:-pursuer flanker bruiser ranged aegis cantor}; do for v in ${VIEWS:-east south north}; do
  out=$M/$k-$v.png; [ -f "$out" ] && continue
  ref=art/enemies/source/$k.png; [ -f "$ref" ] || ref=art/bosses/source/$k.png
  for try in 1 2 3; do python scripts/gen-image.py $M $k-$v --img $ref --img art/enemies/source/ref-kai-east.png >/dev/null 2>&1 && break; done
  [ -f "$out" ] && echo "ok $k $v" || echo "FAIL $k $v"
done; done; echo MOTION_DONE
