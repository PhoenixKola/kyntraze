#!/bin/bash
cd "$(dirname "$0")"
for h in ren vex sora kai; do bash run_$h.sh > "$TEMP/b54_$h.log" 2>&1 || echo "${h}_FAIL" >> "$TEMP/b54_$h.log"; done
echo ALL_DONE
