"""Target C1.3: in Kai's rear (north) rigs the forearms and fists must sit under the upper arm and the hips (from behind they are
forward of the body), so the elbow reads as the end of the sleeve and the forearm no longer paints over the back. Idempotent; --check."""
import glob, io, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FILES = [os.path.join(ROOT, 'art/characters/kai/base/production-other-directions-candidate/north/rig/config.json')] + sorted(glob.glob(os.path.join(ROOT, 'art/characters/kai/form-i*/north/rig/config.json')))
LOWER_ARM = ('forearm_', 'fist_')


def reorder(parts):
    arms = [p for p in parts if p['id'].startswith(LOWER_ARM)]
    rest = [p for p in parts if not p['id'].startswith(LOWER_ARM)]
    i = next(k for k, p in enumerate(rest) if p['id'] == 'hips')
    return rest[:i] + arms + rest[i:]


bad = 0
for f in FILES:
    raw = io.open(f, encoding='utf-8', newline='').read(); c = json.loads(raw)
    new = reorder(c['parts'])
    if [p['id'] for p in new] == [p['id'] for p in c['parts']]: print('ok     ', os.path.relpath(f, ROOT)); continue
    bad += 1
    if '--check' in sys.argv: print('pending', os.path.relpath(f, ROOT)); continue
    c['parts'] = new; io.open(f, 'w', encoding='utf-8', newline='').write(json.dumps(c, indent=1).replace('\n', '\r\n'))
    print('fixed  ', os.path.relpath(f, ROOT), [p['id'] for p in new])
sys.exit(1 if bad and '--check' in sys.argv else 0)
