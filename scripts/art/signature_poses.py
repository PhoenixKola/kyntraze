"""Write a hero's signature Idle / Run / BasicPunch (art/characters/_shared/signature.py) into the committed rig data, or preview them without Blender.
  python scripts/art/signature_poses.py preview HERO FORM DIR out.png [Clip]      numpy preview
  python scripts/art/signature_poses.py write HERO [FORM] [DIR]                   replace those clips in rig/anim-data.json (every other clip stays byte-identical)
  python scripts/art/signature_poses.py anchors                                   hand points of the basic strike -> public/art/<hero>-anchors.json, src/content/heroAnchors.ts
Then: clipstage.py render-rig HERO FORM --dir DIR, and clipstage.py publish STAGE --clips Idle,Run,BasicPunch,RunLower,RunPunchUpper --pixels replace --apply"""
import importlib, json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import clipstage as cs
CLIPS = ("Idle", "Run", "BasicPunch", "RunLower", "RunPunchUpper"); DIRS = ("south", "east", "west", "north")


def load(hero, form, d):
    rec = cs.RIGS[(hero, form)]; south = d == "south"; code = os.path.join(cs.CH, rec["south_code" if south else "dirs_code"])
    os.environ.update(rec["env"] if south else rec["dir_env"]); os.environ["KAI_PAD_TOP"] = str(rec["pad_top"]); os.environ["KAI_DIR"] = d
    if rec["pose"]: os.environ["POSE_STYLE"] = rec["pose"]
    else: os.environ["POSE_STYLE"] = "ren_ecl"
    root = os.path.join(cs.CH, rec["south"] if south else rec["dirs"]); os.environ[rec["root_env"] if south else "KAI_ROOT"] = root
    if south: os.environ["KAI_PAD_LEFT"] = "48"
    sys.path[:0] = [code, os.path.join(cs.CH, "_shared")]; os.chdir(code)
    m = importlib.import_module("anim" if south else "danim"); r = importlib.import_module("rig" if south else "drig")
    if south: ids = {p["id"] for p in r.PARTS}; m.LINING_GATE = tuple((i, s, 6.0) for i, s in (("lining_f", "f"), ("lining_n", "n"), ("lining_w", "n")) if i in ids)   # the arm linings only belong to the old hand-on-hip pose
    import signature, pose_style
    fns = signature.install(m, hero, d); sx = {"east": 1.0, "west": -1.0}.get(d, 0.0)
    # the style layer still tells a hero's forms apart; its stance offsets are halved because the signature stance already carries the hero's own
    if pose_style.NAME in pose_style.STYLES:
        s = pose_style.STYLES[pose_style.NAME]; s.update({k: s[k] * 0.5 for k in ("low", "lean", "drop", "wide", "arm_u", "arm_f", "twist", "headrot", "hunch")}, commit=s["commit"] * 0.5)
    return m, r, {n: pose_style.apply(f(), sx) for n, f in fns.items()}, os.path.join(root, "rig" if south else os.path.join(d, "rig"), "anim-data.json")


def frames(m, c):
    out = []
    for ch, order, errs, slots in m.solve_clip(c):
        out.append({"bones": {b: {"rot": round(v.get("rot", 0.0), 5), "loc": list(v.get("loc", (0, 0))), "sy": round(v.get("sy", 1.0), 5)} for b, v in ch.items()}, "far_leg_front": 1 if order else 0, "slots": slots, "planted_err": errs})
    return out


def strike_hands(m, r, clip):
    """centroid of each visible fist per frame, in sprite px from the ground origin (the schema of the *-anchors.json files)"""
    import numpy as np
    imgs, res = r.load_images(), []
    for ch, order, errs, slots in m.solve_clip(clip):
        W = r.fk(ch); fr = {}
        for p in r.visible(slots):
            side = p["bone"][-1]
            if p["bone"] not in ("hand_n", "hand_f") or not p["id"].startswith("fist"): continue
            img = imgs[p["id"]][0]; Ap, tp = r.part_rest(p); Ab, tb, _ = W[p["bone"]]; ys, xs = np.nonzero(img[..., 3] > 0)
            c = (((Ab @ Ap) @ np.stack([xs + 0.5, ys + 0.5])).T + Ab @ tp + tb).mean(0) - np.array(r.ROOT); fr[side] = [round(float(c[0]), 2), round(float(c[1]), 2)]
        fr["m"] = [round((fr["n"][k] + fr["f"][k]) / 2, 2) for k in (0, 1)]; res.append(fr)
    return res


def one(cmd, hero, form, d, *rest):
    out = os.path.abspath(rest[0]) if rest else None; m, r, clips, path = load(hero, form, d)
    if cmd == "preview":
        import numpy as np
        from PIL import Image
        names = rest[1:] or ("Idle", "Run", "BasicPunch"); i1 = r.load_images(); W, H = r.CANVAS; im = Image.new("RGBA", (W * 14, H * len(names)), (60, 60, 72, 255))
        for j, n in enumerate(names):
            for i, (ch, order, errs, slots) in enumerate(m.solve_clip(clips[n])[:14]): f = Image.fromarray(r.render(ch, i1, 1, slots, order)); im.paste(f, (i * W, j * H), f)
        im.save(out); return
    if cmd == "hands": print(json.dumps(strike_hands(m, r, clips["BasicPunch"]))); return
    raw = open(path, encoding="utf-8").read(); data = json.loads(raw); have = {c["name"]: c for c in data["clips"]}
    for n in CLIPS:
        c, o = clips[n], have[n]; fr = frames(m, c)
        assert (len(fr), c["fps"], c["loop"], c["events"]) == (len(o["frames"]), o["fps"], o["loop"], o["events"]), (n, "contract")
        worst = max([e for f in fr for e in f["planted_err"].values()] or [0]); o["frames"] = fr
        if worst > 1.5: print(f"  {hero}-{form}/{d} {n}: a planted sole misses its spot by {worst:.1f} px")
    with open(path, "w", encoding="utf-8", newline="\r\n" if "\r\n" in raw else "\n") as f: json.dump(data, f, indent=1)
    print("wrote", os.path.relpath(path, cs.ROOT))


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "anchors":
        for hero in ("ren", "sora", "vex"):
            p = os.path.join(cs.ROOT, "public", "art", f"{hero}-anchors.json"); out = json.load(open(p))
            ps = {(f, d): subprocess.Popen([sys.executable, __file__, "hands", hero, f, d], stdout=subprocess.PIPE, text=True) for f in out["forms"] for d in DIRS}
            for (f, d), q in ps.items(): out["forms"][f][d]["BasicPunch"] = json.loads(q.communicate()[0].strip().splitlines()[-1])
            json.dump(out, open(p, "w"), separators=(",", ":"))
        sys.exit(subprocess.call(["node", os.path.join(cs.ROOT, "scripts", "build-hero-anchors.cjs")], cwd=cs.ROOT))
    if a[0] == "write" and len(a) < 4:
        forms = [a[2]] if len(a) > 2 else ["base", "f1", "f2"]; ps = [subprocess.Popen([sys.executable, __file__, "write", a[1], f, d]) for f in forms for d in DIRS]; sys.exit(max(p.wait() for p in ps))
    one(*a)
