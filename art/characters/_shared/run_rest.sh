#!/bin/bash
until grep -q VEX_DONE "$TEMP/b54_vex.log" 2>/dev/null; do sleep 15; done
bash "$(dirname "$0")/run_sora.sh" > "$TEMP/b54_sora.log" 2>&1 || echo SORA_FAIL >> "$TEMP/b54_sora.log"
bash "$(dirname "$0")/run_kai.sh" > "$TEMP/b54_kai.log" 2>&1 || echo KAI_FAIL >> "$TEMP/b54_kai.log"
echo REST_DONE
