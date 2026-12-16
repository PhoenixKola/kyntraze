"""B54 per-form pose styles: a stance and strike-commitment layer applied to a hero's pose tables before the Blender solve (POSE_STYLE=<name>), so the
rendered frames themselves change. Frame counts, fps, loops and events are untouched. sx = facing sign (0 for the back/front view)."""
import copy, math, os
# low: pelvis sink (px, negative = taller); lean: forward chest/head shift (px); drop: chest drop; spine: strike/idle spine-rotation gain; twist: constant spine offset;
# wide: stance widening (px); arm_u/arm_f: hanging-arm opening (deg); sash: secondary-motion gain; commit: extra sink + chest push on strike impact; headrot: head turn
STYLES = {
    "ren_ecl":   dict(low=6, lean=3, drop=3, spine=(1.2, 1.5), twist=4, wide=5, arm_u=9, arm_f=14, sash=1.6, commit=2, headrot=5, hunch=3),
    "ren_base":  dict(low=4, lean=2, drop=2, spine=(1.1, 1.35), twist=2, wide=5, arm_u=4, arm_f=6, sash=1.3, commit=2, headrot=2, hunch=1),
    "ren_asc":   dict(low=3, lean=4, drop=2, spine=(1.25, 1.55), twist=3, wide=4, arm_u=6, arm_f=10, sash=1.5, commit=3, headrot=3, hunch=2),
    "kai_base":  dict(low=2, lean=2, drop=1, spine=(1.1, 1.3), twist=2, wide=3, arm_u=2, arm_f=4, sash=1.2, commit=2, headrot=2, hunch=1),
    "kai_f1":    dict(low=3, lean=4, drop=1, spine=(1.2, 1.5), twist=3, wide=3, arm_u=5, arm_f=8, sash=1.5, commit=3, headrot=3, hunch=1),
    "kai_f2":    dict(low=5, lean=6, drop=2, spine=(1.2, 1.5), twist=3, wide=4, arm_u=4, arm_f=7, sash=1.6, commit=3, headrot=3, hunch=2),
    "kai_f3":    dict(low=-1, lean=0, drop=0, spine=(0.8, 1.0), twist=0, wide=-1, arm_u=-3, arm_f=-4, sash=1.4, commit=0, headrot=0, hunch=0),
    "sora_base": dict(low=1, lean=2, drop=0, spine=(1.1, 1.2), twist=2, wide=1, arm_u=2, arm_f=3, sash=1.3, commit=1, headrot=2, hunch=0),
    "sora_f1":   dict(low=-1, lean=1, drop=0, spine=(1.0, 1.2), twist=1, wide=0, arm_u=5, arm_f=6, sash=1.6, commit=1, headrot=1, hunch=0),
    "sora_f2":   dict(low=-2, lean=0, drop=0, spine=(0.9, 1.1), twist=0, wide=-1, arm_u=8, arm_f=10, sash=1.8, commit=0, headrot=0, hunch=0),
    "vex_base":  dict(low=2, lean=1, drop=1, spine=(1.0, 1.2), twist=1, wide=2, arm_u=-2, arm_f=-3, sash=1.2, commit=1, headrot=1, hunch=1),
    "vex_f1":    dict(low=3, lean=3, drop=1, spine=(1.15, 1.4), twist=2, wide=3, arm_u=2, arm_f=4, sash=1.4, commit=2, headrot=2, hunch=1),
    "vex_f2":    dict(low=-1, lean=1, drop=0, spine=(0.9, 1.0), twist=0, wide=-1, arm_u=-4, arm_f=-6, sash=1.5, commit=0, headrot=0, hunch=0),
}
NAME = os.environ.get("POSE_STYLE") or ("ren_ecl" if os.environ.get("REN_ECLIPSE") else "")
SCALE = {"Idle": 1.0, "Run": 0.85, "Walk": 0.7, "RunLower": 0.85, "RunPunchUpper": 0.85, "BasicPunch": 1.0,
         "Beam": 0.8, "Sphere": 0.8, "Lunge": 0.8, "Uppercut": 0.8, "Slam": 0.8, "Kick": 0.8, "Riposte": 0.8,
         "Dash": 0.6, "Hurt": 0.6, "Victory": 0.6, "Guard": 0.6}
STRIKES = ("BasicPunch", "RunPunchUpper", "Beam", "Sphere", "Lunge", "Uppercut", "Slam", "Kick", "Riposte")
LIGHT = ("Death", "Glide", "Dive", "Transform")   # airborne / floor / transform clips: secondary motion only (no pelvis sink or sole change)

def apply(c, sx=0.0):
    st = STYLES.get(NAME)
    if not st: return c
    if c["name"] in LIGHT: return light(c, st, sx)
    if c["name"] not in SCALE: return c
    c = copy.deepcopy(c); name = c["name"]; k = SCALE[name]; n = len(c["frames"]); strike = name in STRIKES; ev = c.get("events", {}); imp = ev.get("impact", ev.get("release", n // 2))
    for i, p in enumerate(c["frames"]):
        t = 2 * math.pi * i / n; near = 1.0 if not strike else max(0.0, 1 - abs(i - imp) / 3.0)
        pel = p.get("pelvis", (0, 0)); p["pelvis"] = (pel[0] + sx * st["lean"] * 0.5, pel[1] + st["low"] * k + st["commit"] * near)
        ch = p.get("chest", (0, 0)); p["chest"] = (ch[0] + sx * (st["lean"] + st["commit"] * near), ch[1] + st["drop"] + st["hunch"] * near * 0.5)
        hd = p.get("head", (0, 0)); p["head"] = (hd[0] + sx * (st["lean"] + 1 + st["commit"] * near * 0.7), hd[1] + st["drop"])
        g = st["spine"][1 if strike else 0]
        p["spine_rot"] = p.get("spine_rot", 0.0) * g + (st["twist"] if sx == 0 else -sx * (st["twist"] + st["lean"] * 0.3)) + (1.5 * math.sin(t) if not strike and st["low"] > 3 else 0)
        p["head_rot"] = p.get("head_rot", 0.0) + (-sx * st["headrot"] if sx else st["headrot"] * 0.6)
        for s, o in (("n", -1), ("f", 1)):
            gl = p.get(f"leg_{s}")
            if gl and "sole" in gl:
                x, y = gl["sole"]; w = st["wide"]; gl["sole"] = (x + (o * w if sx == 0 else (-sx * w * 1.2 if s == "f" else sx * w * 1.2)), y)
        if not strike and (st["arm_u"] or st["arm_f"]):
            for s in ("n", "f"):
                a = p.get(f"arm_{s}")
                if a and abs(a["u"][0]) < 75:
                    sg = 1 if a["u"][0] >= 0 else -1 if sx == 0 else (1 if s == "f" else -1)
                    a["u"] = (a["u"][0] + sg * st["arm_u"], a["u"][1]); a["f"] = (a["f"][0] + sg * st["arm_f"], a["f"][1])
        p["sash"] = p.get("sash", 0.0) * st["sash"]
    return c


def light(c, st, sx):
    c = copy.deepcopy(c)
    for p in c["frames"]:
        p["spine_rot"] = p.get("spine_rot", 0.0) + (st["twist"] if sx == 0 else -sx * st["twist"]) * 0.5
        p["head_rot"] = p.get("head_rot", 0.0) + (-sx * st["headrot"] if sx else st["headrot"] * 0.6) * 0.7
        p["sash"] = p.get("sash", 0.0) * st["sash"]
        if c["name"] != "Death":
            for s in ("n", "f"):
                a = p.get(f"arm_{s}")
                if a and abs(a["u"][0]) < 75:
                    sg = 1 if a["u"][0] >= 0 else -1 if sx == 0 else (1 if s == "f" else -1)
                    a["u"] = (a["u"][0] + sg * st["arm_u"] * 0.5, a["u"][1]); a["f"] = (a["f"][0] + sg * st["arm_f"] * 0.5, a["f"][1])
    return c
