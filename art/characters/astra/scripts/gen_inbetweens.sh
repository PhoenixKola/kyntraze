#!/bin/bash
# bash gen_inbetweens.sh : in-between pose sheets p10-p15 (SHEETS="13" for a subset) for every form x view (skips existing); the key-pose sheet they bridge is attached as the third reference
cd "$(dirname "$0")/../../../.."; A=art/characters/astra
for f in ${FORMS:-base dom emp}; do for v in south east north; do
  python $A/scripts/make_poses.py $f $v ${SHEETS:-10 11 12 13 14} >/dev/null
  for i in ${SHEETS:-10 11 12 13 14}; do d=$A/poses/$f/$v; out=$d/astra-$f-$v-p$i.png; [ -f "$out" ] && continue
    src=$(case $i in 10) echo 1;; 11) echo 3;; 12) echo 4;; 13) echo 6;; 15) echo 5;; *) echo 9;; esac); extra=$([ $i = 13 ] && echo "--img $d/astra-$f-$v-p1.png")
    for try in 1 2 3; do python scripts/gen-image.py $d astra-$f-$v-p$i --img $A/concept/kai-style-ref-6x.png --img $A/concept/astra-px-$f.png --img $d/astra-$f-$v-p$src.png $extra >/dev/null 2>&1 && break; done
    [ -f "$out" ] && echo "ok $f $v p$i" || echo "FAIL $f $v p$i"
  done; done; done; echo INBETWEENS_DONE
