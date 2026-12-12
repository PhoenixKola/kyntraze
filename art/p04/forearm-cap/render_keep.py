"""P04: re-render one direction of a Ren/Vex rig from its COMMITTED anim-data.json (approved poses) with the current parts. Same steps as
rig_dirs/build_dir.py minus the danim export, which no longer reproduces the shipped poses.  KAI_ROOT=<form root> python render_keep.py <rig_dirs> <hero> <dir> <work>"""
import os, subprocess, sys
here, hero, d, work = sys.argv[1:5]; root = os.environ['KAI_ROOT']; os.makedirs(work, exist_ok=True)
B = os.environ.get('BLENDER', r'F:\Blender\blender-5.2.3-windows-x64\blender.exe'); env = dict(os.environ, KAI_DIR=d); py = sys.executable
rel = os.path.relpath(os.path.join(root, d, 'rig', 'anim-data.json')).replace('\\', '/')
subprocess.run(['git', 'checkout', 'HEAD', '--', rel], check=True)
def run(cmd):
    r = subprocess.run(cmd, env=env, capture_output=True, text=True)
    if r.returncode or 'Traceback' in r.stdout + r.stderr: print((r.stdout + r.stderr)[-1500:]); sys.exit(1)
run([py, os.path.join(here, 'make_config.py'), d])
run([B, '-b', '--python', os.path.join(here, 'build_blend.py')])
run([py, os.path.join(here, 'post.py'), 'prep', work])
run([B, '-b', os.path.join(root, d, 'rig', f'{hero}-{d}.blend'), '--python', os.path.join(here, 'export_blend.py'), '--', work])
run([py, os.path.join(here, 'post.py'), 'final', work]); print(hero, root, d, 'ok')
