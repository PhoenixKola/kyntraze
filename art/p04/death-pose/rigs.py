import os as _os, tempfile as _tf
ROOT = _os.path.abspath(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", ".."))
WORK = _os.environ.get("P04_WORK") or _os.path.join(_tf.gettempdir(), "p04-art")   # renders, patched sheets and reports (never the repo)
_os.makedirs(WORK, exist_ok=True)
import os
A = f"{ROOT}/art/characters"
def rigs():
    out = []
    K = f"{A}/kai"; KD = f"{K}/base/production-other-directions-candidate"; KS = f"{K}/base/production-south-candidate/rig"
    kforms = {"kai": ({}, None, {}), "kai-f1": ({"KAI_ROOT": f"{K}/form-i", "KAI_FORM": "f1"}, f"{K}/form-i", {}),
              "kai-f2": ({"KAI_ROOT": f"{K}/form-ii", "KAI_FORM": "f1", "KAI_PAD_TOP": "24"}, f"{K}/form-ii", {"KAI_PAD_LEFT": "16"}),
              "kai-f3": ({"KAI_ROOT": f"{K}/form-iii", "KAI_FORM": "f1", "KAI_F3": "1", "KAI_F3_SCRIPTS": f"{K}/form-iii/scripts", "KAI_PAD_TOP": "24"}, f"{K}/form-iii", {"KAI_PAD_LEFT": "16"})}
    for pub, (env, root, sx) in kforms.items():
        for d in ("east", "west", "north"):
            out.append((pub, d, "drig", f"{KD}/scripts", dict(env, KAI_DIR=d), f"{root or KD}/{d}/rig/anim-data.json"))
        senv = {k: v for k, v in env.items() if k != "KAI_ROOT"}; senv.update(sx)
        if root: senv["KAI_ROOT_SOUTH"] = f"{root}/south"
        out.append((pub, "south", "rig", KS, senv, f"{root}/south/rig/anim-data.json" if root else f"{KS}/anim-data.json"))
    for h in ("ren", "vex"):
        H = f"{A}/{h}"
        for form in ("base", "f1", "f2"):
            env = {"KAI_PAD_TOP": "28"}
            if form != "base": env["KAI_FORM"] = "f1"
            if h == "ren" and form == "f2": env["REN_ECLIPSE"] = "1"
            if h == "vex" and form != "base": env["VEX_STYLE"] = form
            root = H if form == "base" else f"{H}/{form}"; pub = h if form == "base" else f"{h}-{form}"
            for d in ("east", "west", "north"): out.append((pub, d, "drig", f"{H}/rig_dirs", dict(env, KAI_ROOT=root, KAI_DIR=d), f"{root}/{d}/rig/anim-data.json"))
            senv = dict(env); senv[f"{h.upper()}_ROOT_SOUTH"] = f"{root}/south"
            out.append((pub, "south", "rig", f"{H}/rig", senv, f"{root}/south/rig/anim-data.json"))
    S = f"{A}/sora"
    for pub, dd, sd, env, sx in (("sora", "dirs", "south", {}, {}), ("sora-f1", "dirs-f1", "south-f1", {"KAI_FORM": "f1", "KAI_PAD_TOP": "24"}, {"KAI_PAD_LEFT": "16"}), ("sora-f2", "dirs-f2", "south-f2", {"KAI_FORM": "f1", "KAI_PAD_TOP": "24"}, {"KAI_PAD_LEFT": "16"})):
        for d in ("east", "west", "north"): out.append((pub, d, "drig", f"{S}/dirs/scripts", dict(env, KAI_ROOT=f"{S}/{dd}", KAI_DIR=d), f"{S}/{dd}/{d}/rig/anim-data.json"))
        senv = dict(env, **sx)
        if pub != "sora": senv["KAI_ROOT_SOUTH"] = f"{S}/{sd}"
        out.append((pub, "south", "rig", f"{S}/south/rig", senv, f"{S}/{sd}/rig/anim-data.json"))
    return out
