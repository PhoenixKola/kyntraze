#!/bin/bash
# Generates every parts sheet for the given forms/views (ImageGen): bash gen_parts.sh "base dom emp" "south east north"
export CODEX_BIN='C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\codex.exe'
cd "$(dirname "$0")/../../../.."; A=art/characters/astra
for f in $1; do for v in $2; do python $A/scripts/make_prompts.py $f $v >/dev/null
  n=$(ls $A/$v/source/$f/astra-$f-$v-s*-prompt.txt | wc -l)
  for i in $(seq 1 $n); do out=$A/$v/source/$f/astra-$f-$v-s$i.png; [ -f "$out" ] && continue
    for try in 1 2; do python scripts/gen-image.py $A/$v/source/$f astra-$f-$v-s$i --img $A/concept/kai-style-ref-6x.png --img $A/concept/astra-px-$f.png >/dev/null 2>&1 && break; done; done; echo "$f $v done"; done; done
echo ALL_PARTS_DONE
