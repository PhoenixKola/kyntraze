"""Stage, review and selectively publish hero animation clips (Phase 06 authoring tool). Nothing outside .art-stage/ changes without --apply.

  python scripts/art/clipstage.py list                                   recipes (hero form -> source tree -> public set)
  python scripts/art/clipstage.py render-rig HERO FORM [--dir south|east|west|north] [--pad-left N] [--pad-right N] [--pad-top N] [--add CLIP ...] [--only CLIP ...]
        Blender rigs of Kai, Ren, Sora and Vex (every form; south plus the directional rigs): render into .art-stage/rig-HERO-FORM-<stamp>.
        Pads widen the render canvas (renders are trimmed to content afterwards, so a pad never widens a frame by itself).
  python scripts/art/clipstage.py render-astra [--form base dom emp]    Astra's frame-composed sets (art/characters/astra/rig/clips.py)
  python scripts/art/clipstage.py diff STAGE                             per set and clip: geometry, pixel, seam and edge report + review strips
  python scripts/art/clipstage.py publish STAGE --clips edges|changed|A,B [--pixels keep|replace] [--max-seam N] [--apply]
  python scripts/art/clipstage.py render-fam [ID ...]                   companion growth sheets (art/fam/b68/process_b68.py) into a stage
  python scripts/art/clipstage.py publish-fam STAGE [--apply]            publish only the grid cells that moved; every other cell keeps its shipped pixels
  python scripts/art/clipstage.py check                                  run the character and visual validators, then the joint-gap census

Rules:
  * Legacy rigs render from the COMMITTED rig/anim-data.json (the authored B54 pose pass and the P04 Death); `anim.export` would regenerate
    older poses. Only clips named with --add (e.g. Walk, from POSE_STYLE) are exported and appended. The render works on a copy of parts/
    and rig/ in the stage: the *_fit.py part re-cut never runs and art/ is never written by a render.
  * publish refuses a clip whose frames, fps, loop, events, hold_last_frame or terminal would change, and only touches the named clips:
    other clips, extra clips added by other tools (Tx*, Fly*) and the shared frame stay as shipped. Every published entry carries its own
    frame size and ground origin. Files are backed up into the stage, swapped in, and the backup is restored on any failure.
  * --pixels keep (default) pastes the shipped frame back over the new render: inside the old frame every pixel stays the shipped one
    (shipped sheets carry hand patches such as the P04 waist fill) and only the newly visible margin comes from the render. It requires
    the new frame to contain the old one, and --max-seam bounds the differing pixels on the old frame's border where new margin joins it.
    --pixels replace publishes the render as is (an intended pose or timing edit).
  * Gameplay anchors (src/content/handAnchors.ts, public/art/*-anchors.json) are relative to the ground origin: publish asserts they are
    byte-identical before and after. Outfit sets that re-skin a published folder are re-derived (scripts/art/outfits.py),
    and the Rush load packs holding a published sheet are rebuilt (scripts/art/packs.py).
Deterministic: the same committed sources give byte-identical stages."""
import argparse, glob, hashlib, json, os, shutil, subprocess, sys, time
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import joint_gaps  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ART = os.path.join(ROOT, "public", "art"); CH = os.path.join(ROOT, "art", "characters"); STAGE = os.path.join(ROOT, ".art-stage")
BLENDER = os.environ.get("BLENDER", r"F:\Blender\blender-5.2.3-windows-x64\blender.exe")
def _legacy(hero, form, env, pose):
    root = hero if form == "base" else f"{hero}/{form}"
    return dict(south=f"{root}/south", dirs=root, public=hero if form == "base" else f"{hero}-{form}", env=env, dir_env=env, pose=pose,
                south_code=f"{hero}/rig", dirs_code=f"{hero}/rig_dirs", root_env={"vex": "VEX_ROOT_SOUTH", "ren": "REN_ROOT_SOUTH"}[hero], blend=hero, pad_top=28)
def _kai(form, env, pad_top, dir_extra=None):
    root = {"f1": "kai/form-i", "f2": "kai/form-ii", "f3": "kai/form-iii"}.get(form)
    return dict(south=f"{root}/south" if root else "kai/base/production-south-candidate", dirs=root or "kai/base/production-other-directions-candidate",
                public="kai" if form == "base" else f"kai-{form}", env=env, dir_env={**env, **(dir_extra or {})}, pose=f"kai_{form}",
                south_code="kai/base/production-south-candidate/rig", dirs_code="kai/base/production-other-directions-candidate/scripts", root_env="KAI_ROOT_SOUTH", blend="kai", pad_top=pad_top)
def _sora(form, env, pad_top):
    sfx = "" if form == "base" else f"-{form}"
    return dict(south=f"sora/south{sfx}", dirs=f"sora/dirs{sfx}", public="sora" if form == "base" else f"sora-{form}", env=env, dir_env=env, pose=f"sora_{form}",
                south_code="sora/south/rig", dirs_code="sora/dirs/scripts", root_env="KAI_ROOT_SOUTH", blend="sora", pad_top=pad_top)
F3 = {"KAI_FORM": "f1", "KAI_MOTION": "still", "KAI_F3": "1", "KAI_F3_SCRIPTS": os.path.join(CH, "kai", "form-iii", "scripts")}
RIGS = {
    ("vex", "base"): _legacy("vex", "base", {}, "vex_base"),
    ("vex", "f1"): _legacy("vex", "f1", {"KAI_FORM": "f1", "VEX_STYLE": "f1"}, "vex_f1"),
    ("vex", "f2"): _legacy("vex", "f2", {"KAI_FORM": "f1", "VEX_STYLE": "f2"}, "vex_f2"),
    ("ren", "base"): _legacy("ren", "base", {}, "ren_base"),
    ("ren", "f1"): _legacy("ren", "f1", {"KAI_FORM": "f1"}, "ren_asc"),
    ("ren", "f2"): _legacy("ren", "f2", {"KAI_FORM": "f1", "REN_ECLIPSE": "1"}, None),
    ("kai", "base"): _kai("base", {}, 0),
    ("kai", "f1"): _kai("f1", {"KAI_FORM": "f1", "KAI_MOTION": "flare"}, 0),
    ("kai", "f2"): _kai("f2", {"KAI_FORM": "f1", "KAI_MOTION": "comet"}, 24),
    ("kai", "f3"): _kai("f3", F3, 24),
    ("sora", "base"): _sora("base", {}, 0),
    ("sora", "f1"): _sora("f1", {"KAI_FORM": "f1"}, 24),
    ("sora", "f2"): _sora("f2", {"KAI_FORM": "f1"}, 24),
}
ASTRA = {"base": "astra", "dom": "astra-f1", "emp": "astra-f2"}; ASTRA_DIR = os.path.join(CH, "astra")
CONTRACT = ("frames", "fps", "loop", "events", "hold_last_frame", "terminal")

def sha(p):
    with open(p, "rb") as f: return hashlib.sha256(f.read()).hexdigest()

def tree_hashes(paths):
    out = {}
    for d in paths:
        for b, _, fs in os.walk(d):
            if "__pycache__" in b: continue
            for f in fs: p = os.path.join(b, f); out[os.path.relpath(p, ROOT).replace("\\", "/")] = sha(p)
        if os.path.isfile(d): out[os.path.relpath(d, ROOT).replace("\\", "/")] = sha(d)
    return dict(sorted(out.items()))

def anchor_hashes():
    ps = [os.path.join(ROOT, "src", "content", "handAnchors.ts")] + sorted(glob.glob(os.path.join(ART, "*-anchors.json")))
    return {os.path.relpath(p, ROOT): sha(p) for p in ps}

def run(cmd, cwd, env):
    r = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True)
    if r.returncode: raise SystemExit(f"failed: {' '.join(cmd)}\n{(r.stdout + r.stderr)[-2000:]}")
    return r.stdout

def new_stage(name):
    s = os.path.join(STAGE, f"{name}-{time.strftime('%Y%m%d-%H%M%S')}"); os.makedirs(s); return s

def save_stage(stage, **kw):
    json.dump(kw, open(os.path.join(stage, "stage.json"), "w"), indent=1)

# ---------- render ----------
def _append_exported(a, rec, data, cmd, cwd, env, work):
    """clips named with --add (e.g. Walk) come from the family's POSE_STYLE export; everything else stays the committed authored data"""
    if not a.add: return
    committed = json.load(open(data)); xenv = dict(env)
    if rec["pose"]: xenv["POSE_STYLE"] = rec["pose"]
    tmp = os.path.join(work, "exported.json"); run([sys.executable, "-c", cmd.format(out=tmp)], cwd, xenv)
    fresh = {x["name"]: x for x in json.load(open(tmp))["clips"]}; have = {x["name"] for x in committed["clips"]}
    for name in a.add:
        if name not in have and name in fresh: committed["clips"].append(fresh[name])
    json.dump(committed, open(data, "w"))

def _only(a, data):
    """--only: the stage keeps just the named clips (a faster render; publish never touches a clip that is not in the stage)"""
    if not a.only: return
    d = json.load(open(data)); d["clips"] = [c for c in d["clips"] if c["name"] in a.only]; json.dump(d, open(data, "w"))

def _finish(a, rec, stage, src, sub, public):
    shutil.copyfile(os.path.join(stage, sub, "sheets", "manifest.json"), os.path.join(stage, sub, "manifest.json"))
    twin = os.path.join(src, "sheets")
    save_stage(stage, kind="rig", hero=a.hero, form=a.form, dir=a.dir, src=os.path.relpath(src, ROOT), pad_left=a.pad_left, pad_right=getattr(a, "pad_right", 0), pad_top=a.pad_top, add=a.add or [],
               sets=[dict(stage=sub, public=public, twin=os.path.relpath(twin, ROOT) if os.path.exists(os.path.join(twin, "manifest.json")) else None)],
               sources=tree_hashes([os.path.join(src, "parts"), os.path.join(src, "rig")]))
    print("staged", stage); report(stage)

def render_rig(a):
    """south: the layered rig. Canvas headroom comes from the rig's own KAI_PAD_LEFT / KAI_PAD_TOP (added to the family's build pad)."""
    rec = RIGS[(a.hero, a.form)]; src = os.path.join(CH, rec["south"]); code = os.path.join(CH, rec["south_code"])
    stage = new_stage(f"rig-{a.hero}-{a.form}-south"); south = os.path.join(stage, "south"); work = os.path.join(stage, "work"); os.makedirs(work)
    for sub in ("parts", "rig"): shutil.copytree(os.path.join(src, sub), os.path.join(south, sub), ignore=shutil.ignore_patterns("*.py", "__pycache__", "*.blend1"))
    env = dict(os.environ, KAI_PAD_TOP=str(rec["pad_top"] + a.pad_top), KAI_PAD_LEFT=str(a.pad_left), KAI_PAD_RIGHT=str(a.pad_right), **rec["env"]); env[rec["root_env"]] = south; env.pop("POSE_STYLE", None)
    _append_exported(a, rec, os.path.join(south, "rig", "anim-data.json"), "import anim; anim.export(r'{out}')", code, env, work); _only(a, os.path.join(south, "rig", "anim-data.json"))
    run([BLENDER, "-b", "--python", "build_blend.py"], code, env)
    for step in ("hashes", "prep"): run([sys.executable, "post.py", step, work], code, env)
    run([BLENDER, "-b", os.path.join(south, "rig", f"{rec['blend']}-south.blend"), "--python", "export_blend.py", "--", work], code, env)
    run([sys.executable, "post.py", "final", work], code, env)
    _finish(a, rec, stage, src, "south", f"{rec['public']}/south")

def render_dir(a):
    """east / west / north: the data-driven facing rig. The committed config.json (with the P04 waist fill) is shifted on a staged copy: the canvas
    grows by the pads (left and right, top), root, bones and stance root move with it; make_config.py never runs (it would drop the waist fill)."""
    rec = RIGS[(a.hero, a.form)]; src = os.path.join(CH, rec["dirs"], a.dir); code = os.path.join(CH, rec["dirs_code"])
    stage = new_stage(f"rig-{a.hero}-{a.form}-{a.dir}"); dst = os.path.join(stage, a.dir); work = os.path.join(stage, "work"); os.makedirs(work)
    for sub in ("parts", "rig"): shutil.copytree(os.path.join(src, sub), os.path.join(dst, sub), ignore=shutil.ignore_patterns("*.blend1"))
    cp = os.path.join(dst, "rig", "config.json"); c = json.load(open(cp)); L, T = a.pad_left, a.pad_top; mv = lambda pt: [pt[0] + L, pt[1] + T]
    c["canvas"] = [c["canvas"][0] + 2 * L, c["canvas"][1] + T]; c["root"] = mv(c["root"]); c["spec"]["root"] = mv(c["spec"]["root"])
    for b in c["bones"].values(): b[1], b[2] = mv(b[1]), mv(b[2])
    json.dump(c, open(cp, "w"), indent=1)
    env = dict(os.environ, KAI_PAD_TOP=str(rec["pad_top"]), KAI_ROOT=stage, KAI_DIR=a.dir, **rec["dir_env"]); env.pop("POSE_STYLE", None)
    _append_exported(a, rec, os.path.join(dst, "rig", "anim-data.json"), "import sys; sys.path.insert(0, r'" + code + "'); import danim; danim.export(r'{out}')", code, env, work); _only(a, os.path.join(dst, "rig", "anim-data.json"))
    run([BLENDER, "-b", "--python", os.path.join(code, "build_blend.py")], code, env)
    run([sys.executable, os.path.join(code, "post.py"), "prep", work], code, env)
    run([BLENDER, "-b", os.path.join(dst, "rig", f"{rec['blend']}-{a.dir}.blend"), "--python", os.path.join(code, "export_blend.py"), "--", work], code, env)
    run([sys.executable, os.path.join(code, "post.py"), "final", work], code, env)
    _finish(a, rec, stage, src, a.dir, f"{rec['public']}/{a.dir}")

def render_astra(a):
    forms = a.form or list(ASTRA); stage = new_stage("astra")
    env = dict(os.environ, ASTRA_OUT_ROOT=stage); run([sys.executable, os.path.join(ASTRA_DIR, "rig", "build_sheets.py"), *forms], ROOT, env)
    sets = [dict(stage=f"public/art/{ASTRA[f]}/{d}", public=f"{ASTRA[f]}/{d}", twin=None) for f in forms for d in ("south", "east", "north", "west")]
    save_stage(stage, kind="astra", forms=forms, sets=sets, sources=tree_hashes([os.path.join(ASTRA_DIR, "rig", "clips.py"), os.path.join(ASTRA_DIR, "rig", "build_sheets.py"), *glob.glob(os.path.join(ASTRA_DIR, "poses", "*", "*", "frames"))]))
    print("staged", stage); report(stage)

def stage_sources_now(st):
    if st["kind"] == "rig":
        src = os.path.join(ROOT, st["src"]) if st.get("src") else os.path.join(CH, RIGS[(st["hero"], st["form"])]["south"]); return tree_hashes([os.path.join(src, "parts"), os.path.join(src, "rig")])
    return tree_hashes([os.path.join(ASTRA_DIR, "rig", "clips.py"), os.path.join(ASTRA_DIR, "rig", "build_sheets.py"), *glob.glob(os.path.join(ASTRA_DIR, "poses", "*", "*", "frames"))])

# ---------- compare ----------
def geo(m, c): return c.get("frame_width", m["frame_width"]), c.get("frame_height", m["frame_height"]), *[int(round(v)) for v in (c.get("origin_px") or m["origin_px"])]

def frames(d, m, c):
    fw, fh, ox, oy = geo(m, c); im = np.array(Image.open(os.path.join(d, c["sheet"])).convert("RGBA")); cols = max(1, im.shape[1] // fw)
    return [im[(i // cols) * fh:(i // cols + 1) * fh, (i % cols) * fw:(i % cols + 1) * fw] for i in range(c["frames"])], (fw, fh, ox, oy), cols

def union(fn, gn, go):
    """staged frames grown with transparent margin until they hold the shipped cell (renders are trimmed to their content;
    a shipped cell may carry an empty strip on one side)"""
    dx, dy = gn[2] - go[2], gn[3] - go[3]; l, t, r, b = max(0, -dx), max(0, -dy), max(0, dx + go[0] - gn[0]), max(0, dy + go[1] - gn[1])
    if not (l or t or r or b): return fn, gn
    return [np.pad(f, ((t, b), (l, r), (0, 0))) for f in fn], (gn[0] + l + r, gn[1] + t + b, gn[2] + l, gn[3] + t)

def edge_px(f):
    al = f[..., 3] > 24; return int(al[:, 0].sum() + al[:, -1].sum() + al[0, :].sum())

def compare(pub, pm, sd, sm, clip):
    """shipped vs staged frames aligned on the ground origin"""
    fo, go, _ = frames(pub, pm, pm["animations"][clip]); fn, gn, _ = frames(sd, sm, sm["animations"][clip]); fn, gn = union(fn, gn, go)
    dx, dy = gn[2] - go[2], gn[3] - go[3]
    out = dict(old=go, new=gn, contains=dx >= 0 and dy >= 0 and dx + go[0] <= gn[0] and dy + go[1] <= gn[1], inside=0, seam=0, changed=False,
               edge_old=sum(map(edge_px, fo)), edge_new=sum(map(edge_px, fn)))
    if len(fo) != len(fn): out["changed"] = True; return out
    for x, y in zip(fo, fn):
        if x.shape != y.shape or not np.array_equal(x, y): out["changed"] = True
    if not out["contains"]: return out
    for x, y in zip(fo, fn):
        r = y[dy:dy + go[1], dx:dx + go[0]]; d = np.abs(r.astype(int) - x.astype(int)).max(-1) > 8
        out["inside"] = max(out["inside"], int(d.sum())); ring = np.zeros_like(d)
        if dx > 0: ring[:, 0] = True
        if dx + go[0] < gn[0]: ring[:, -1] = True
        if dy > 0: ring[0, :] = True
        if dy + go[1] < gn[1]: ring[-1, :] = True
        out["seam"] = max(out["seam"], int((d & ring).sum()))
    return out

def load_set(stage, s):
    pub = os.path.join(ART, s["public"]); sd = os.path.join(stage, s["stage"])
    return pub, json.load(open(os.path.join(pub, "manifest.json"))), sd, json.load(open(os.path.join(sd, "manifest.json")))

def report(stage, quiet_same=True):
    st = json.load(open(os.path.join(stage, "stage.json"))); out = {}
    for s in st["sets"]:
        pub, pm, sd, sm = load_set(stage, s); rows = {}; print(f"[{s['public']}]")
        for clip in sorted(set(pm["animations"]) | set(sm["animations"])):
            if clip not in sm["animations"]: print(f"  {clip:14} shipped only (made by another tool; untouched)"); continue
            if clip not in pm["animations"]: print(f"  {clip:14} staged only (not shipped)"); continue
            c = compare(pub, pm, sd, sm, clip); rows[clip] = c
            if quiet_same and not c["changed"]: continue
            print(f"  {clip:14} {c['old']} -> {c['new']} contains={c['contains']} inside-diff={c['inside']:5} seam={c['seam']:3} edge px {c['edge_old']} -> {c['edge_new']}")
        review = os.path.join(stage, "review", s["public"].replace("/", "_")); os.makedirs(review, exist_ok=True)
        for clip, c in rows.items():
            if c["changed"]: strip(pub, pm, sd, sm, clip, os.path.join(review, f"{clip}.png"))
        out[s["public"]] = (s, pub, pm, sd, sm, rows)
    return st, out

def strip(pub, pm, sd, sm, clip, out, scale=3):
    """shipped frames (top) over staged frames (bottom), aligned on the ground origin"""
    fo, go, _ = frames(pub, pm, pm["animations"][clip]); fn, gn, _ = frames(sd, sm, sm["animations"][clip])
    ox, oy = max(go[2], gn[2]), max(go[3], gn[3]); w = ox + max(go[0] - go[2], gn[0] - gn[2]) + 8; h = oy + max(go[1] - go[3], gn[1] - gn[3]) + 8
    cv = Image.new("RGBA", (w * max(len(fo), len(fn)), h * 2), (40, 40, 50, 255))
    for row, (fs, g) in enumerate(((fo, go), (fn, gn))):
        for i, f in enumerate(fs): cv.alpha_composite(Image.fromarray(f), (i * w + 4 + ox - g[2], row * h + 4 + oy - g[3]))
    cv.resize((cv.width * scale, cv.height * scale), Image.NEAREST).save(out)

def compose(pub, pm, sd, sm, clip, keep):
    fo, go, _ = frames(pub, pm, pm["animations"][clip]); fn, gn, cols = frames(sd, sm, sm["animations"][clip]); fn, gn = union(fn, gn, go)
    dx, dy = gn[2] - go[2], gn[3] - go[3]; rows = (len(fn) + cols - 1) // cols; sheet = np.zeros((rows * gn[1], cols * gn[0], 4), np.uint8)
    for i, y in enumerate(fn):
        y = y.copy()
        if keep: y[dy:dy + go[1], dx:dx + go[0]] = fo[i]
        sheet[(i // cols) * gn[1]:(i // cols + 1) * gn[1], (i % cols) * gn[0]:(i % cols + 1) * gn[0]] = y
    return Image.fromarray(sheet), gn

# ---------- publish ----------
def publish(a):
    stage = os.path.abspath(a.stage); st, sets = report(stage)
    if stage_sources_now(st) != st["sources"]: raise SystemExit("sources changed since the render; render again")
    keep = a.pixels == "keep"; bad = []; plans = []
    for name, (s, pub, pm, sd, sm, rows) in sets.items():
        if a.clips == "edges": clips = [c for c, r in rows.items() if r["edge_new"] < r["edge_old"]]
        elif a.clips == "changed": clips = [c for c, r in rows.items() if r["changed"]]
        else: clips = [c for c in a.clips.split(",") if c in rows]
        for clip in clips:
            r = rows[clip]; o, n = pm["animations"][clip], sm["animations"][clip]
            for k in CONTRACT:
                if o.get(k) != n.get(k): bad.append(f"{name} {clip}: contract field {k} {o.get(k)} -> {n.get(k)}")
            if keep and not r["contains"]: bad.append(f"{name} {clip}: the new frame does not contain the shipped one (use --pixels replace for an intended edit)")
            if keep and r["seam"] > a.max_seam: bad.append(f"{name} {clip}: {r['seam']} px differ where new margin joins the shipped frame (max {a.max_seam})")
        if clips: plans.append((s, pub, pm, sd, sm, clips))
    if bad: raise SystemExit("refused:\n  " + "\n  ".join(bad))
    if not plans: print("nothing to publish"); return
    writes = []
    for s, pub, pm, sd, sm, clips in plans:
        out = os.path.join(stage, "publish", s["public"]); man = json.loads(json.dumps(pm))
        for clip in clips:
            im, (fw, fh, ox, oy) = compose(pub, pm, sd, sm, clip, keep); sheet = pm["animations"][clip]["sheet"]; dst = os.path.join(out, sheet)
            if not clip.startswith(joint_gaps.SKIP):   # Target C1: see-through joint slits (boot/cuff/knee) are closed before anything ships
                arr = np.array(im.convert("RGBA")); sealed = joint_gaps.seal_sheet(arr, fw, fh, sm["animations"][clip]["frames"])
                if sealed: im = Image.fromarray(arr); print(f"  {s['public']:16} {clip:14} sealed {sealed} joint px")
            os.makedirs(os.path.dirname(dst), exist_ok=True); im.save(dst, optimize=True)
            man["animations"][clip].update(frame_width=fw, frame_height=fh, origin_px=[ox, oy]); writes.append((dst, os.path.join(pub, sheet)))
            print(f"  {s['public']:16} {clip:14} -> {fw}x{fh} @ {ox},{oy}")
        mp = os.path.join(out, "manifest.json")
        with open(mp, "w", encoding="utf-8") as f: json.dump(man, f, indent=1)
        writes.append((mp, os.path.join(pub, "manifest.json")))
        if s.get("twin"):
            twin = os.path.join(ROOT, s["twin"]); tm = json.load(open(os.path.join(twin, "manifest.json")))
            for clip in clips:
                if clip not in tm["animations"]: continue
                tm["animations"][clip].update({k: man["animations"][clip][k] for k in ("frame_width", "frame_height", "origin_px")})
                writes.append((os.path.join(out, pm["animations"][clip]["sheet"]), os.path.join(twin, os.path.basename(tm["animations"][clip]["sheet"]))))
            tp = os.path.join(out, "twin-manifest.json")
            with open(tp, "w", encoding="utf-8") as f: json.dump(tm, f, indent=1)
            writes.append((tp, os.path.join(twin, "manifest.json")))
    print(f"plan: {len(writes)} files in {len(plans)} set(s)")
    if not a.apply: print("dry run: nothing written outside the stage (add --apply)"); return
    before = anchor_hashes(); backup = os.path.join(stage, "backup"); done = []
    try:
        for src, dst in writes:
            b = os.path.join(backup, os.path.relpath(dst, ROOT)); os.makedirs(os.path.dirname(b), exist_ok=True); shutil.copy2(dst, b); done.append((dst, b))
            shutil.copyfile(src, dst + ".p06tmp"); os.replace(dst + ".p06tmp", dst)
        if anchor_hashes() != before: raise RuntimeError("gameplay anchor files changed")
        for folder in sorted({s["public"].split("/")[0] for s, *_ in plans} if not a.defer else []): outfits(folder)
    except BaseException as e:
        for dst, b in reversed(done): shutil.copyfile(b, dst)
        raise SystemExit(f"publish failed, restored {len(done)} files: {e}")
    print(f"published; backup in {os.path.relpath(backup, ROOT)}")
    if a.defer: print("deferred: run scripts/art/outfits.py --publish and scripts/art/packs.py build after the last set"); return
    print(run([sys.executable, os.path.join(ROOT, "scripts", "art", "packs.py"), "build"], ROOT, os.environ)[-300:])   # Rush load packs that hold a published sheet

# ---------- companion growth sheets (cell grids) ----------
FAMS = ("dragon", "fox", "phoenix", "guardian", "orvath")

def render_fam(a):
    ids = a.ids or list(FAMS); stage = new_stage("fam")
    run([sys.executable, os.path.join(ROOT, "art", "fam", "b68", "process_b68.py"), *ids], ROOT, dict(os.environ, FAM_OUT=stage))
    save_stage(stage, kind="fam", ids=ids, sources=tree_hashes([os.path.join(ROOT, "art", "fam", "b68", "process_b68.py")] + [os.path.join(ROOT, "art", "fam", "b68", f"{i}_s{s}.png") for i in ids for s in (2, 3)]))
    print("staged", stage); fam_plan(stage)

def fam_plan(stage):
    """per sheet, the cells whose drawing moved (alpha silhouettes differ); lossy re-encode noise alone never selects a cell"""
    man = json.load(open(os.path.join(ART, "fam", "manifest.json"))); new_man = json.load(open(os.path.join(stage, "public", "art", "fam", "manifest.json"))); plan = []
    for k in man:
        if "_s" in k and man[k] != new_man.get(k): raise SystemExit(f"{k}: staged grid geometry differs from the shipped manifest")
    for p in sorted(glob.glob(os.path.join(stage, "public", "art", "fam", "*_s[23]_f*.webp"))):
        n = os.path.basename(p); g = man[n.rsplit("_f", 1)[0]]; fw, fh = g["fw"], g["fh"]
        old = np.array(Image.open(os.path.join(ART, "fam", n)).convert("RGBA")); new = np.array(Image.open(p).convert("RGBA")); cells = []
        for i in range(g["cols"] * g["rows"]):
            sl = (slice((i // g["cols"]) * fh, (i // g["cols"] + 1) * fh), slice((i % g["cols"]) * fw, (i % g["cols"] + 1) * fw))
            if int(((old[sl][..., 3] > 40) ^ (new[sl][..., 3] > 40)).sum()) > 400: cells.append(i)
        if cells: plan.append((n, g, cells)); print(f"  {n:24} cells {cells}")
    return plan

def publish_fam(a):
    stage = os.path.abspath(a.stage); st = json.load(open(os.path.join(stage, "stage.json"))); plan = fam_plan(stage)
    if not plan: print("nothing to publish"); return
    out = os.path.join(stage, "publish"); os.makedirs(out, exist_ok=True); writes = []
    for n, g, cells in plan:
        old = Image.open(os.path.join(ART, "fam", n)).convert("RGBA"); new = Image.open(os.path.join(stage, "public", "art", "fam", n)).convert("RGBA"); fw, fh = g["fw"], g["fh"]
        for i in cells:
            box = ((i % g["cols"]) * fw, (i // g["cols"]) * fh, (i % g["cols"] + 1) * fw, (i // g["cols"] + 1) * fh); old.paste(new.crop(box), box[:2])
        dst = os.path.join(out, n); old.save(dst, "WEBP", quality=88, method=6, exact=True); writes.append((dst, os.path.join(ART, "fam", n)))
    print(f"plan: {len(writes)} sheets")
    if not a.apply: print("dry run: nothing written outside the stage (add --apply)"); return
    backup = os.path.join(stage, "backup"); done = []
    try:
        for src, dst in writes:
            b = os.path.join(backup, os.path.relpath(dst, ROOT)); os.makedirs(os.path.dirname(b), exist_ok=True); shutil.copy2(dst, b); done.append((dst, b))
            shutil.copyfile(src, dst + ".p06tmp"); os.replace(dst + ".p06tmp", dst)
    except BaseException as e:
        for dst, b in reversed(done): shutil.copyfile(b, dst)
        raise SystemExit(f"publish failed, restored {len(done)} files: {e}")
    print(f"published; backup in {os.path.relpath(backup, ROOT)}")

def outfits(folder):
    o = os.path.join(ART, "outfits")
    if any(os.path.isdir(os.path.join(o, x, folder)) for x in os.listdir(o)):
        print(run([sys.executable, os.path.join(ROOT, "scripts", "art", "outfits.py"), "--form", folder, "--publish"], ROOT, os.environ)[-400:])

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); sp = ap.add_subparsers(dest="cmd", required=True)
    sp.add_parser("list"); sp.add_parser("check")
    r = sp.add_parser("render-rig"); r.add_argument("hero", choices=sorted({h for h, _ in RIGS})); r.add_argument("form", choices=["base", "f1", "f2", "f3"])
    r.add_argument("--pad-left", type=int, default=48); r.add_argument("--pad-right", type=int, default=0); r.add_argument("--pad-top", type=int, default=0); r.add_argument("--add", nargs="*"); r.add_argument("--only", nargs="*"); r.add_argument("--dir", default="south", choices=["south", "east", "west", "north"])
    s = sp.add_parser("render-astra"); s.add_argument("--form", nargs="*", choices=list(ASTRA))
    f = sp.add_parser("render-fam"); f.add_argument("ids", nargs="*")
    pf = sp.add_parser("publish-fam"); pf.add_argument("stage"); pf.add_argument("--apply", action="store_true")
    d = sp.add_parser("diff"); d.add_argument("stage")
    p = sp.add_parser("publish"); p.add_argument("stage"); p.add_argument("--clips", required=True); p.add_argument("--apply", action="store_true")
    p.add_argument("--pixels", choices=["keep", "replace"], default="keep"); p.add_argument("--max-seam", type=int, default=24); p.add_argument("--defer", action="store_true", help="many sets in a row: leave the outfits and load packs to one run at the end")
    a = ap.parse_args()
    if a.cmd == "list":
        for (h, f), rec in RIGS.items(): print(f"rig   {h:4} {f:5} art/characters/{rec['south']:40} + {rec['dirs']}/<dir> -> public/art/{rec['public']}/<dir>")
        for f, folder in ASTRA.items(): print(f"astra {f:10} art/characters/astra/poses/{f:4} -> public/art/{folder}/<dir>")
    elif a.cmd == "check": sys.exit(subprocess.call("npm run characters:check", cwd=ROOT, shell=True) or subprocess.call([sys.executable, os.path.join(ROOT, "scripts", "art", "joint_gaps.py")], cwd=ROOT))
    elif a.cmd == "render-rig": (render_rig if a.dir == "south" else render_dir)(a)
    elif a.cmd == "render-astra": render_astra(a)
    elif a.cmd == "render-fam": render_fam(a)
    elif a.cmd == "publish-fam": publish_fam(a)
    elif a.cmd == "diff": report(os.path.abspath(a.stage), quiet_same=False)
    else: publish(a)

if __name__ == "__main__": main()
