"""B54 Ashen Eclipse pose style: a predator's low, wide, forward-hunched body for Idle / Run / strikes, applied to the pose tables before the Blender solve
so the rendered frames themselves change (REN_ECLIPSE=1). Frame counts, fps, loops and events are untouched. sx = facing sign (0 for the back view)."""
import copy, math, os
ON = bool(os.environ.get("REN_ECLIPSE"))
LOW = {"Idle": 6, "Run": 5, "RunLower": 5, "RunPunchUpper": 5, "BasicPunch": 6}

def apply(c, sx=0.0):
    if not ON or c["name"] not in LOW: return c
    c = copy.deepcopy(c); name = c["name"]; low = LOW[name]; n = len(c["frames"]); strike = name in ("BasicPunch", "RunPunchUpper"); imp = c["events"].get("impact", n // 2)
    for i, p in enumerate(c["frames"]):
        t = 2 * math.pi * i / n
        near = 1.0 if not strike else max(0.0, 1 - abs(i - imp) / 3.0)           # strike frames commit harder around the impact
        pel = p.get("pelvis", (0, 0)); p["pelvis"] = (pel[0] + sx * 1.5, pel[1] + low + 2 * near)
        ch = p.get("chest", (0, 0)); p["chest"] = (ch[0] + sx * (3 + 3 * near), ch[1] + 3 + near)
        hd = p.get("head", (0, 0)); p["head"] = (hd[0] + sx * (4 + 2 * near), hd[1] + 3)
        p["spine_rot"] = p.get("spine_rot", 0.0) * (1.5 if strike else 1.2) + (3.0 if sx == 0 else -sx * 4.0) + 1.5 * math.sin(t) * (0 if strike else 1)
        p["head_rot"] = p.get("head_rot", 0.0) + (-sx * 5.0 if sx else 3.0)
        for s, o in (("n", -1), ("f", 1)):
            g = p.get(f"leg_{s}")
            if g and "sole" in g:
                x, y = g["sole"]; g["sole"] = (x + (o * 5 if sx == 0 else (-sx * 6 if s == "f" else sx * 6)), y)   # wider, split stance
        if not strike:
            for s, o in (("n", -1), ("f", 1)):
                a = p.get(f"arm_{s}")
                if a and abs(a["u"][0]) < 75:                                      # hanging arms drop away from the body, claws open
                    sg = 1 if a["u"][0] >= 0 else -1 if sx == 0 else (1 if s == "f" else -1)
                    a["u"] = (a["u"][0] + sg * 9, a["u"][1]); a["f"] = (a["f"][0] + sg * 14, a["f"][1])
        p["sash"] = p.get("sash", 0.0) * 1.6
    return c
