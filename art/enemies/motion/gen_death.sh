#!/bin/bash
# bash art/enemies/motion/gen_death.sh : 8-pose death sheets for every enemy x view (KINDS / VIEWS env for a subset; skips existing)
cd "$(dirname "$0")/../../.."; M=art/enemies/motion
python $M/make_death_prompts.py
for k in ${KINDS:-pursuer flanker bruiser ranged aegis cantor}; do for v in ${VIEWS:-east south north}; do
  out=$M/$k-$v-death.png; [ -f "$out" ] && continue
  for try in 1 2 3; do python scripts/gen-image.py $M $k-$v-death --img $M/$k-$v.png >/dev/null 2>&1 && break; done
  [ -f "$out" ] && echo "ok $k $v" || echo "FAIL $k $v"
done; done; echo DEATH_DONE
