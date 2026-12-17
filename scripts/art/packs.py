"""P06 M6: Rush load packs. Many small PNGs that Rush fetches one by one on its critical path are packed into a few
lossless WebP pages; the game slices each original rectangle back out at load under its old texture key, so every reader
keeps seeing the same image. The loose files stay in place (other modes still read them) and remain the source of truth.

  python scripts/art/packs.py plan TRACE.json...   derive scripts/art/packs.json (which files go in which pack) from
                                                   production request traces (e2e/p06-prod-trace.spec.ts)
  python scripts/art/packs.py build                re-pack every pack whose sources changed (deterministic)
  python scripts/art/packs.py check                fail if any pack is stale or missing (no writes)
"""
import hashlib, io, json, os, re, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = os.path.join(ROOT, 'public')
OUT = os.path.join(PUB, 'art', 'packs')
PLAN = os.path.join(ROOT, 'scripts', 'art', 'packs.json')
INDEX = os.path.join(OUT, 'index.json')   # served: per pack its folder, pages and basename -> [page, x, y, w, h]
LOCK = os.path.join(ROOT, 'scripts', 'art', 'packs.lock.json')   # not served: source hash of every packed file
MAX = 4096
SHEET = re.compile(r'^art/([a-z0-9-]+)/(east|west|north|south)/sheets/[^/]+\.png$')
# Families read through getSourceImage for tiling or canvas composition (arena floors, props, rims) and atlases already
# packed are left loose; WebP sources are not re-encoded.
SKIP = re.compile(r'^art/(arena|arenas|fractures|menu|nexus|fam|placeholders|outfits|fx/p03)/')


def sha(path):
    with open(path, 'rb') as f: return hashlib.sha1(f.read()).hexdigest()[:16]


def pack_of(url):
    if not url.startswith('art/') or not url.endswith('.png') or SKIP.match(url): return None
    m = SHEET.match(url)
    if m: return f'{m.group(1)}-{m.group(2)}'
    return os.path.dirname(url)[4:].replace('/', '-')


def plan(traces):
    packs = {}
    if os.path.exists(PLAN): packs = {k: set(v) for k, v in json.load(open(PLAN)).items()}
    for t in traces:
        for x in json.load(open(t))['urls']:
            if x.get('p') != 'start': continue
            u = x['u'].split('?')[0].lstrip('/'); p = pack_of(u)
            if p and os.path.isfile(os.path.join(PUB, u)): packs.setdefault(p, set()).add(u)
    packs = {k: sorted(v) for k, v in sorted(packs.items()) if len(v) >= 4}
    with open(PLAN, 'w', newline='\n') as f: json.dump(packs, f, indent=1); f.write('\n')
    print(f'{len(packs)} packs, {sum(len(v) for v in packs.values())} files -> {os.path.relpath(PLAN, ROOT)}')


def shelf(items):
    """items: [(url, w, h)] -> pages [[(url, x, y, w, h)]], sizes [(W, H)]. Tallest first, rows left to right."""
    items = sorted(items, key=lambda t: (-t[2], -t[1], t[0]))
    pages, sizes, cur, x, y, row, W = [], [], [], 0, 0, 0, 0
    for u, w, h in items:
        if w > MAX or h > MAX:   # one oversized sheet: a page of its own
            pages.append([(u, 0, 0, w, h)]); sizes.append((w, h)); continue
        if x + w > MAX: x, y, row = 0, y + row, 0
        if y + h > MAX:
            pages.append(cur); sizes.append((W, y + row)); cur, x, y, row, W = [], 0, 0, 0, 0
        cur.append((u, x, y, w, h)); x += w; row = max(row, h); W = max(W, x)
    if cur: pages.append(cur); sizes.append((W, y + row))
    return pages, sizes


def build(write=True):
    packs = json.load(open(PLAN))
    old = json.load(open(INDEX)) if os.path.exists(INDEX) else {'packs': {}}
    lock = json.load(open(LOCK)) if os.path.exists(LOCK) else {}
    index, newlock = {'version': 1, 'packs': {}}, {}
    stale = []
    for name, urls in packs.items():
        srcs = {u: sha(os.path.join(PUB, u)) for u in urls}
        prev = old['packs'].get(name)
        newlock[name] = srcs
        if prev and lock.get(name) == srcs and all(os.path.isfile(os.path.join(PUB, p)) for p in prev['pages']):
            index['packs'][name] = prev; continue
        stale.append(name)
        if not write: continue
        ims = {u: Image.open(os.path.join(PUB, u)).convert('RGBA') for u in urls}
        pages, sizes = shelf([(u, im.width, im.height) for u, im in ims.items()])
        entry, files = {}, []
        folder = os.path.dirname(urls[0]) + '/'
        assert all(os.path.dirname(u) + '/' == folder for u in urls), f'{name}: one folder per pack'
        for i, (pg, (W, H)) in enumerate(zip(pages, sizes)):
            canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            for u, x, y, w, h in pg: canvas.paste(ims[u], (x, y)); entry[u[len(folder):]] = [i, x, y, w, h]
            rel = f'art/packs/{name}-{i}.webp'
            buf = io.BytesIO(); canvas.save(buf, 'WEBP', lossless=True, quality=100, method=5, exact=True)
            check = Image.open(io.BytesIO(buf.getvalue())).convert('RGBA')
            assert check.tobytes() == canvas.tobytes(), f'{rel}: lossless round trip differs'
            with open(os.path.join(PUB, rel), 'wb') as f: f.write(buf.getvalue())
            files.append(rel)
        for p in (prev or {}).get('pages', []):
            if p not in files and os.path.isfile(os.path.join(PUB, p)): os.remove(os.path.join(PUB, p))
        index['packs'][name] = {'dir': folder, 'pages': files, 'entries': dict(sorted(entry.items()))}
        print(f'  {name}: {len(urls)} files -> {len(files)} page(s)')
    if not write:
        if stale: print('stale packs: ' + ', '.join(stale)); sys.exit(1)
        print(f'{len(packs)} packs up to date'); return
    for name in old['packs']:
        if name not in packs:
            for p in old['packs'][name]['pages']:
                if os.path.isfile(os.path.join(PUB, p)): os.remove(os.path.join(PUB, p))
    with open(INDEX, 'w', newline='\n') as f: json.dump(index, f, separators=(',', ':')); f.write('\n')
    with open(LOCK, 'w', newline='\n') as f: json.dump(newlock, f, indent=1, sort_keys=True); f.write('\n')
    loose = sum(os.path.getsize(os.path.join(PUB, u)) for v in packs.values() for u in v)
    packed = sum(os.path.getsize(os.path.join(PUB, p)) for v in index['packs'].values() for p in v['pages'])
    print(f'{len(packs)} packs ({len(stale)} rebuilt): {sum(len(v) for v in packs.values())} files {loose / 1e6:.1f} MB -> {sum(len(v["pages"]) for v in index["packs"].values())} pages {packed / 1e6:.1f} MB')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'plan': plan(sys.argv[2:])
    elif cmd == 'build': build(True)
    elif cmd == 'check': build(False)
    else: print(__doc__); sys.exit(2)
