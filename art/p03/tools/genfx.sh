#!/bin/bash
# bash art/p03/tools/genfx.sh <form> "<sets>": prompts and every missing element sheet (3 tries each)
cd "$(dirname "$0")/../../.."; f=$1
for s in ${2:-glow mat}; do d=art/p03/fx/$f; python art/p03/tools/fxkit.py prompts $f $s >/dev/null; out=$d/$f-$s.png; [ -f "$out" ] && continue
  for try in 1 2 3; do python scripts/gen-image.py $d $f-$s >/dev/null 2>&1 && break; done; done; echo "FX_DONE $f"
