#!/bin/bash
# P04: re-render every Ren/Vex form and direction from the COMMITTED poses (anim-data.json) with the capped forearm parts. bash art/p04/forearm-cap/render_all.sh
set -u; R="$(cd "$(dirname "$0")/../../.." && pwd)"; C="$R/art/characters"; B='F:\Blender\blender-5.2.3-windows-x64\blender.exe'; W="${TEMP:-/tmp}/p04-keep"; mkdir -p "$W"
KEEP="$R/art/p04/forearm-cap/render_keep.py"
for h in ${HEROES:-ren vex}; do for form in ${FORMS:-base f1 f2}; do
  root="$C/$h"; [ "$form" != base ] && root="$C/$h/$form"
  envs="KAI_PAD_TOP=28"; [ "$form" != base ] && envs="$envs KAI_FORM=f1"
  [ "$h" = ren ] && [ "$form" = f2 ] && envs="$envs REN_ECLIPSE=1"; [ "$h" = vex ] && [ "$form" != base ] && envs="$envs VEX_STYLE=$form"
  U=$(echo $h | tr a-z A-Z)
  [ "${SOUTH_ONLY:-}" = 1 ] || for d in north east west; do ( cd "$C/$h/rig_dirs" && env $envs KAI_ROOT="$root" python "$KEEP" "$C/$h/rig_dirs" $h $d "$W/$h-$form-$d" 2>&1 | tail -2 ); done
  ( cd "$C/$h/rig" && rel="../$( [ "$form" != base ] && echo "$form/" )south/rig/anim-data.json" && git checkout HEAD -- "$rel" && mkdir -p "$W/$h-$form-s" && \
    if [ "$form" != base ]; then export ${U}_ROOT_SOUTH="$root/south"; fi && \
    env $envs "$B" -b --python build_blend.py >/dev/null 2>&1 && env $envs python post.py hashes "$W/$h-$form-s" >/dev/null && env $envs python post.py prep "$W/$h-$form-s" >/dev/null && \
    env $envs "$B" -b "$(dirname "$rel")/$h-south.blend" --python export_blend.py -- "$W/$h-$form-s" >/dev/null 2>&1 && env $envs python post.py final "$W/$h-$form-s" 2>&1 | grep -E "Traceback|Error" ; echo "$h $form south done" )
done; done; echo ALLDONE
