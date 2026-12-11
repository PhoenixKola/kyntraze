#!/bin/bash
# bash art/p03/tools/finish.sh <form>: extract + build the flight clips and the effect elements of a form whose sheets exist
cd "$(dirname "$0")/../../.."; f=$1
for v in south east north; do rm -rf art/p03/poses/$f/$v/frames; python art/p03/tools/posekit.py extract $f $v fly | grep -E "sheet|!!|missing"; done
python art/p03/tools/posekit.py build $f fly
for s in glow mat; do [ -f art/p03/fx/$f/$f-$s.png ] && python art/p03/tools/fxkit.py extract $f $s; done
echo "FINISHED $f"
