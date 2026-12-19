"""Signature body language for Ren, Sora and Vex: each hero's own Idle, Run and BasicPunch (and the RunLower / RunPunchUpper layers made from them), authored on the
shared pose solver. Kai keeps the original tables. Frame counts, fps, loops and events are the shipped contract and never change; every strike still lands its hand
at shoulder height in front of the body on frame 5, where the effects and the hit test expect it.
  ren   boxer: crouched, both fists at the chin, bouncing on his feet; runs head down with short pumping fists; a looping hook swung up from behind the hip
  sora  duelist: upright on the back foot, open lead palm reaching out, other hand low behind; runs with both arms streaming back; a level palm thrust
  vex   stalker: deep and narrow, blade arm cocked back, free hand low in front; runs bent over with the blade trailing; a drawn blade cut
install(mod, hero, d) swaps the tables inside an anim.py / danim.py module. Angles: 0 = down the screen, + = screen right (profile tables use + = forward)."""
import copy, math

HEROES = ("ren", "sora", "vex")
PUNCH_STEPS = (1, 3, 4, 5, 7, 9)
EV = {"anticipation_start": 1, "impact": 5, "recover_start": 8, "interruptible_from": 11}
# which arm strikes: the lead arm, except Vex, whose blade is always in the near hand


class Body:
    """one facing of one hero: arms by forward angle and length factor, feet, and the sign that mirrors east to west"""
    def __init__(self, m, hero, d):
        self.m, self.hero, self.d = m, hero, d; self.side = d in ("east", "west"); self.sx = {"east": 1, "west": -1}.get(d, 1)
        self.lead = m.LEAD if d != "south" else "f"; self.rear = "n" if self.lead == "f" else "f"
        self.hit = "n" if hero == "vex" else self.lead; self.off = "f" if self.hit == "n" else "n"
        if d == "south": self.L = {s: (m.rest_len(f"upper_arm_{s}"), m.rest_len(f"forearm_{s}")) for s in "nf"}
        else: self.L = {s: (m.LU[s], m.LF[s]) for s in "nf"}

    def arm(self, s, u, f, slot="side", lu=1.0, lf=1.0, hand=0.0, cap=None):
        """profile: angles measured toward the facing. front / back: measured outward from the body on that arm's own side"""
        g = self.sx if self.side else (1 if s == "f" else -1)
        return self.m.arm(g * u, self.L[s][0] * lu, g * f, self.L[s][1] * lf, g * hand, slot, cap)

    def x(self, v): return self.sx * v


def _ren(b):
    side = b.side
    if side:
        near = b.lead == "n"   # west: the lead arm is drawn over the body, so its fist sits under the chin instead of across the face
        guard = lambda s, w=0.0, v=0.0: b.arm(s, ((46 if near else 38) if s == b.lead else 14) + w, ((128 if near else 158) if s == b.lead else 142) + v, "guard" if s == b.lead else "side", 0.86, 0.92, 0, 1.3)
        stance = dict(pelvis=(b.x(-1), 5), chest=(b.x(3), 3), head=(b.x(3), 3), spine=b.x(-7), head_rot=b.x(3), feet=((18, 156), (57, 146)))
    elif b.d == "south":
        guard = lambda s, w=0.0, v=0.0: b.arm(s, (30 if s == "f" else 34) + w, (176 if s == "f" else 196) + v, "guard" if s == "f" else "hang", 0.9, 0.85, 0)
        stance = dict(pelvis=(0, 5), chest=(0, 3), head=(0, 3), spine=2.0, head_rot=0.0, feet=None)
    else:
        guard = lambda s, w=0.0, v=0.0: b.arm(s, 24 + w, 176 + v, "side", 0.9, 0.42, 0, 1.3)
        stance = dict(pelvis=(0, 5), chest=(0, 3), head=(0, 3), spine=0.0, head_rot=0.0, feet=None)

    def idle(i, t):     # two light bounces per loop, fists rolling against each other
        hop = abs(math.sin(t)); roll = math.sin(2 * t - 0.6)
        return dict(pelvis=(b.x(1.2 * math.sin(t)), 1.6 - 3.0 * hop), chest=(b.x(0.8 * math.sin(t - 0.5)), -0.8 * hop), head=(0, -0.6 * hop), spine=1.6 * math.sin(t - 0.7), head_rot=-1.0 * math.sin(t - 0.9),
                    arms={s: guard(s, (5 if s == b.lead else -5) * roll, (8 if s == b.lead else -8) * math.sin(2 * t - 1.2)) for s in "nf"}, sash=9 * math.sin(2 * t - 1.6))

    def run(i, ph, c, fw):
        arms = {}
        for s in "nf":
            w = fw[s]
            arms[s] = (b.arm(s, -58 + 100 * w, 46 + 100 * w, "side", 0.95, 0.95) if side else
                       b.arm(s, 34 - 4 * w, (178 + 14 * w) if b.d == "south" else (160 + 14 * w), "hang" if s == "n" and b.d == "south" else None if b.d == "south" else "side", 0.95, 0.45 + 0.5 * w if b.d == "south" else 0.4 + 0.2 * w))
        return dict(dpelvis=(0, 2), dchest=(b.x(4) if side else 0, 2), dhead=(b.x(3) if side else 0, 2), spine=(b.x(-9) if side else 0) + 1.6 * c, head_rot=b.x(5) if side else 0.0, arms=arms, sash=1.2)

    H, O = b.hit, b.off
    def swing(u, f, lu=1.0, lf=1.0, cap=None, slot="side"): return b.arm(H, u, f, slot, lu, lf, 0, cap)
    if side: wind = [swing(-26, 60), swing(-64, -6), swing(-76, -22), swing(18, 34), swing(72, 82, 1.08, 1.05, 1.22), swing(78, 92, 1.08, 1.05, 1.22), swing(70, 104, 0.98, 0.95), swing(56, 124, 0.9, 0.9)]   # kept under the chin: any higher and the arm crosses his own face
    elif b.d == "south": wind = [swing(48, 10, slot="angle"), swing(78, 30, slot="side"), swing(86, 34, slot="side"), swing(74, 64, slot="side"), swing(84, 92, 1.5, 1.35, 1.22), swing(96, 112, 1.5, 1.35, 1.22), swing(96, 140, 1.3, 1.1), swing(60, 170, 1.0, 0.9, slot="guard")]
    else: wind = [swing(40, 10, 1, .8), swing(62, 20, 1, .9), swing(70, 26, 1, .9), swing(96, 96, 1, .8), swing(150, 166, .95, .7), swing(160, 178, .95, .7), swing(140, 190, .85, .6), swing(70, 184, .9, .5)]
    body = [((-2, 2), (-3, 1), 5), ((-5, 5), (-7, 4), 14), ((-6, 6), (-8, 5), 17), ((3, 4), (3, 3), -4), ((8, 3), (9, 2), -14), ((9, 4), (10, 3), -17), ((6, 3), (6, 2), -10), ((3, 2), (3, 1), -4)]
    if side: body[4:7] = [((8, 3), (9, 1), -8), ((9, 4), (10, 2), -9), ((6, 3), (6, 1), -6)]
    return stance, idle, run, (wind, body, lambda k: guard(O, -4 * k, 4 * k), {H: guard(H)}, 7)


def _sora(b):
    side = b.side
    if side:
        lead = lambda w=0.0, v=0.0: b.arm(b.lead, 44 + w, 106 + v, "side", 0.86, 0.94, 22, 1.3); rear = lambda w=0.0, v=0.0: b.arm(b.rear, -34 + w, -8 + v, "side", 0.96, 0.95, 0, 1.3)
        stance = dict(pelvis=(b.x(-3), -1), chest=(b.x(-1), -1), head=(b.x(-1), -1), spine=b.x(5), head_rot=b.x(-1), feet=((22, 155), (54, 148)))
    elif b.d == "south":
        lead = lambda w=0.0, v=0.0: b.arm("f", 54 + w, 112 + v, "side", 1.0, 1.0, 0, 1.1); rear = lambda w=0.0, v=0.0: b.arm("n", 26 + w, 4 + v, "hang", 1.0, 1.0)
        stance = dict(pelvis=(0, 1), chest=(0, -1), head=(0, -1), spine=2.0, head_rot=-1.0, feet=None)
    else:
        lead = lambda w=0.0, v=0.0: b.arm(b.lead, 46 + w, 92 + v, "side", 0.95, 0.75, 0, 1.3); rear = lambda w=0.0, v=0.0: b.arm(b.rear, 20 + w, 2 + v, "side", 0.98, 0.95, 0, 1.3)
        stance = dict(pelvis=(0, -1), chest=(0, -1), head=(0, -1), spine=0.0, head_rot=0.0, feet=None)

    def idle(i, t):     # one long breath: the palm drifts up and down, everything trails
        br = math.sin(t)
        return dict(pelvis=(b.x(0.9 * math.sin(t - 1.0)), 0.6 * (br < -0.4)), chest=(0, -1 if br > 0.2 else 0), head=(b.x(0.5 * math.sin(t - 1.4)), -1 if math.sin(t - 0.5) > 0.3 else 0), spine=1.0 * math.sin(t - 1.2),
                    head_rot=1.6 * math.sin(t - 1.5), arms={b.lead: lead(6 * math.sin(t - 0.7), 8 * math.sin(t - 1.3)), b.rear: rear(3 * math.sin(t - 1.6), 5 * math.sin(t - 2.2))}, sash=11 * math.sin(t - 2.2))

    def run(i, ph, c, fw):
        arms = {}
        for s in "nf":
            q = 1 if s == "n" else -1; fl = math.sin(ph * 2 - 0.8 + (0.9 if s == "f" else 0))
            arms[s] = (b.arm(s, -62 + 5 * q + 4 * fl, -74 + 4 * q + 7 * fl, "side", 0.98, 0.98) if side else
                       b.arm(s, 40 + 3 * fl, (34 if b.d == "south" else 30) + 6 * fl, ("hang" if s == "n" else "side") if b.d == "south" else "side", 1.0, 1.0 if b.d == "south" else 0.9))
        return dict(dpelvis=(0, 1 if b.d == "south" else -1), dchest=(b.x(3) if side else 0, 0), dhead=(b.x(3) if side else 0, 0), spine=(b.x(-11) if side else 0) - 1.4 * c, head_rot=(b.x(7) if side else 0.0) + 0.8 * c, arms=arms, sash=1.5)

    H = b.hit
    def palm(u, f, lu=1.0, lf=1.0, cap=None, hand=0.0): return b.arm(H, u, f, "side", lu, lf, hand, cap)
    if side: wind = [palm(30, 128, .9, .9), palm(-12, 112, .9, .85), palm(-20, 106, .9, .85), palm(56, 84), palm(82, 90, cap=1.22, hand=14), palm(84, 91, cap=1.22, hand=20), palm(80, 92, hand=20), palm(68, 96, .97, .97, hand=18)]
    elif b.d == "south": wind = [palm(52, 120), palm(34, 140, .9, .85), palm(28, 146, .85, .8), palm(62, 84, 1.3, 1.2), palm(80, 90, 1.55, 1.4, 1.22), palm(82, 91, 1.6, 1.4, 1.22), palm(76, 93, 1.4, 1.25), palm(68, 97, 1.2, 1.15)]
    else: wind = [palm(46, 110, .9, .7), palm(34, 130, .85, .6), palm(30, 136, .85, .6), palm(96, 120, .9, .65), palm(148, 166, .8, .62), palm(152, 168, .8, .62), palm(120, 140, .8, .65), palm(70, 106, .9, .72)]
    body = [((-1, 1), (-2, 0), 3), ((-3, 2), (-4, 1), 7), ((-3, 2), (-5, 1), 8), ((4, 2), (4, 1), -5), ((9, 3), (9, 2), -12), ((10, 3), (10, 2), -13), ((7, 2), (6, 1), -8), ((2, 1), (2, 0), -2)]
    rear_k = (lambda k: b.arm(b.off, -34 - 6 * k, -8 - 11 * k, "side", 0.98, 0.98, 0, 1.3)) if side else (lambda k: rear(5 * k, 5 * k))
    return stance, idle, run, (wind, body, rear_k, {H: lead()}, 8)


def _vex(b):
    side = b.side; H, O = b.hit, b.off
    if side:
        blade = lambda w=0.0, v=0.0: b.arm(H, -50 + w, 22 + v, "side", 0.95, 0.95, 62, 1.3); free = lambda w=0.0, v=0.0: b.arm(O, (24 if b.d == "west" else 40) + w, (88 if b.d == "west" else 104) + v, "side", 0.9, 0.9, 0, 1.3)
        stance = dict(pelvis=(b.x(-2), 9), chest=(b.x(4), 4), head=(b.x(4), 4), spine=b.x(-11), head_rot=b.x(8), feet=((12, 156), (60, 148)))
    elif b.d == "south":
        blade = lambda w=0.0, v=0.0: b.arm("n", 56 + w, 20 + v, "side", 1.1, 1.0, 0, 1.1); free = lambda w=0.0, v=0.0: b.arm("f", 30 + w, -58 + v, None, 1.0, 1.0)
        stance = dict(pelvis=(0, 8), chest=(0, 4), head=(0, 4), spine=-4.0, head_rot=3.0, feet=None)
    else:
        blade = lambda w=0.0, v=0.0: b.arm("n", 50 + w, 22 + v, "side", 1.0, 0.9, 0, 1.3); free = lambda w=0.0, v=0.0: b.arm("f", 28 + w, 150 + v, "side", 0.9, 0.5, 0, 1.3)
        stance = dict(pelvis=(0, 8), chest=(0, 4), head=(0, 4), spine=2.0, head_rot=-2.0, feet=None)

    def idle(i, t):     # a predator's stillness: hips creep from foot to foot, the blade hand turns, the head stays level
        w = math.sin(t)
        return dict(pelvis=(b.x(2.4 * w), 1.0 * abs(w)), chest=(b.x(-1.4 * w), 0), head=(b.x(-0.6 * w), 0), spine=-2.0 * w * b.sx, head_rot=1.6 * w * b.sx,
                    arms={H: blade(4 * math.sin(t - 0.8), 10 * math.sin(t - 1.2)), O: free(3 * math.sin(t + 1.2), 6 * math.sin(t + 0.6))}, sash=7 * math.sin(t - 1.8))

    def run(i, ph, c, fw):
        fl = math.sin(ph * 2 - 0.6)
        if side: arms = {H: b.arm(H, -62 + 3 * fl, -78 + 5 * fl, "side", 1.0, 1.0, 78), O: b.arm(O, 26 + 16 * fw[O], 92 + 18 * fw[O], "side", 0.92, 0.92)}
        elif b.d == "south": arms = {H: b.arm("n", 58 + 3 * fl, 40 + 5 * fl, "side", 1.05, 1.0), O: b.arm("f", 30 - 6 * fw[O], -40 - 30 * fw[O], None, 1.0, 1.0)}
        else: arms = {H: b.arm("n", 54 + 3 * fl, 38 + 5 * fl, "side", 1.0, 0.95), O: b.arm("f", 26, 150 + 14 * fw[O], "side", 0.9, 0.5)}
        return dict(dpelvis=(0, 4), dchest=(b.x(6) if side else 0, 3), dhead=(b.x(5) if side else 0, 3), spine=(b.x(-17) if side else -3) + 1.0 * c, head_rot=b.x(13) if side else 2.0, arms=arms, sash=1.3)

    def cut(u, f, lu=1.0, lf=1.0, cap=None, hand=0.0): return b.arm(H, u, f, "side", lu, lf, hand, cap)
    if side: wind = [cut(-70, -30, hand=40), cut(-104, -140, hand=-20), cut(-112, -152, hand=-30), cut(-10, 60, hand=70), cut(62, 84, 1.08, 1.05, 1.3, hand=66), cut(54, 62, 1.08, 1.05, 1.3, hand=52), cut(44, 26, hand=40), cut(0, 16, hand=50)]
    elif b.d == "south": wind = [cut(70, 60), cut(96, 140, 1.1), cut(102, 150, 1.1), cut(70, 40, 1.1), cut(-44, -80, 1.35, 1.35, 1.22, hand=-62), cut(-38, -62, 1.3, 1.3, 1.22, hand=-50), cut(8, -30, 1.1, 1.1, hand=-24), cut(40, 6)]
    else: wind = [cut(60, 60, 1, .8), cut(84, 130, 1, .7), cut(90, 138, 1, .7), cut(120, 150, 1, .7), cut(160, -172, .9, .7), cut(168, -150, .9, .7), cut(120, 160, .85, .6), cut(64, 40, 1, .8)]
    body = [((-2, 1), (-3, 0), 5), ((-5, 3), (-7, 2), 13), ((-6, 3), (-8, 2), 15), ((4, 2), (4, 2), -6), ((9, 3), (9, 3), -13), ((10, 4), (10, 4), -16), ((6, 3), (6, 2), -9), ((2, 1), (2, 1), -3)]
    if side: body[4:7] = [((9, 3), (9, 2), -8), ((10, 4), (10, 2), -10), ((6, 3), (6, 1), -6)]
    pull = (lambda k: b.arm(O, 12 + 14 * k, 128 - 10 * k, "side", 0.86, 0.9, 0, 1.3)) if side else (lambda k: free(2 * k, 0))
    return stance, idle, run, (wind, body, pull, {H: blade()}, 8)


TABLE = {"ren": _ren, "sora": _sora, "vex": _vex}


def install(m, hero, d):
    b = Body(m, hero, d); st, idle_fn, run_fn, (wind, body, off_fn, home, step) = TABLE[hero](b); base_stance, base_run = m.stance, m.run
    R = lambda p: tuple(round(v) for v in p); add = lambda a, c: (a[0] + c[0], a[1] + c[1])

    def stance():
        p = base_stance(); a = idle_fn(0, 0.0)["arms"]; p.update(pelvis=st["pelvis"], chest=st["chest"], head=st["head"], spine_rot=st["spine"], head_rot=st["head_rot"]); p.update({f"arm_{s}": v for s, v in a.items()})
        if st["feet"]: p[f"leg_{b.rear}"] = {"sole": m.canv(*st["feet"][0])}; p[f"leg_{b.lead}"] = {"sole": m.canv(*st["feet"][1])}
        return p

    def idle():
        fr = []
        for i in range(16):
            q = idle_fn(i, 2 * math.pi * i / 16); p = stance()
            for k in ("pelvis", "chest", "head"): p[k] = R(add(p[k], q[k]))
            p["spine_rot"] += q["spine"]; p["head_rot"] += q["head_rot"]; p["sash"] = q["sash"] * b.sx; p.update({f"arm_{s}": v for s, v in q["arms"].items()}); fr.append(p)
        return {"name": "Idle", "fps": 10, "loop": True, "frames": fr, "events": {}}

    def run():
        c0 = base_run()
        for i, p in enumerate(c0["frames"]):
            ph = 2 * math.pi * i / 8; c = math.cos(ph); q = run_fn(i, ph, c, {"n": (1 - c) / 2, "f": (1 + c) / 2})
            for k in ("pelvis", "chest", "head"): p[k] = R(add(p.get(k, (0, 0)), q["d" + k]))
            p["spine_rot"] = p.get("spine_rot", 0.0) + q["spine"]; p["head_rot"] = p.get("head_rot", 0.0) + q["head_rot"]; p["sash"] = p.get("sash", 0.0) * q["sash"]; p.update({f"arm_{s}": v for s, v in q["arms"].items()})
        return c0

    def punch():
        fr = []; sg = b.sx if b.side else 1 if b.d == "south" and b.hit == "f" else -0.4 if b.d == "south" else 0.35
        wk = (1, 2, 2.4, 1.2, 0.3, 0, 0.5, 0.6)
        for i in range(14):
            p = stance()
            if 1 <= i <= 8:
                (px, py), (cx, cy), sp = body[i - 1]; p["pelvis"] = R(add(p["pelvis"], (sg * px, py))); p["chest"] = R(add(p["chest"], (sg * cx, cy))); p["head"] = R(add(p["head"], (sg * cx * 0.5, cy))); p["spine_rot"] += sg * sp
                p["head_rot"] -= sg * sp * 0.45; p[f"arm_{b.hit}"] = copy.deepcopy(wind[i - 1]); p[f"arm_{b.off}"] = off_fn(wk[i - 1]); p["sash"] = sg * (4, 8, 10, -8, -18, -22, -14, -6)[i - 1]
                if i >= 4 and b.side: x, y = p[f"leg_{b.lead}"]["sole"]; p[f"leg_{b.lead}"] = {"sole": (x + b.sx * (step if i < 8 else step // 2), y)}
            elif 9 <= i <= 11:
                k = (12 - i) / 4; p["pelvis"] = R(add(p["pelvis"], (0, 2 * k))); p["chest"] = R(add(p["chest"], (0, k))); p["sash"] = sg * 6 * k
                p[f"arm_{b.hit}"] = mix(home[b.hit], wind[7], k * 0.7)
            fr.append(p)
        return {"name": "BasicPunch", "fps": 16, "loop": False, "frames": fr, "events": dict(EV)}

    def run_lower():
        fr = [dict(p, layer=1) for p in run()["frames"]]; return {"name": "RunLower", "fps": 14, "loop": True, "frames": fr, "events": {}}

    def run_punch_upper():
        base = run()["frames"]; pk = punch()["frames"]; s0 = stance(); fr = []
        for kk in PUNCH_STEPS:
            src = pk[kk]
            for i in range(8):
                p = copy.deepcopy(base[i]); p["layer"] = 2
                for s in "nf": p[f"arm_{s}"] = copy.deepcopy(src[f"arm_{s}"])
                p["spine_rot"] += 0.7 * (src["spine_rot"] - s0["spine_rot"]); dx = src["chest"][0] - s0["chest"][0]; hx = src["head"][0] - s0["head"][0]
                p["chest"] = (p["chest"][0] + round(0.5 * dx), p["chest"][1]); p["head"] = (p["head"][0] + round(0.5 * hx), p["head"][1]); p["sash"] = 0.5 * p["sash"] + 0.8 * src["sash"]; fr.append(p)
        return {"name": "RunPunchUpper", "fps": 16, "loop": False, "frames": fr, "events": {"impact": 3 * 8}}

    return {"Idle": idle, "Run": run, "BasicPunch": punch, "RunLower": run_lower, "RunPunchUpper": run_punch_upper}


def mix(a, c, k):
    """blend two arm poses (the hand art stays the first one's)"""
    o = copy.deepcopy(a)
    for q in ("u", "f"): o[q] = (a[q][0] + (c[q][0] - a[q][0]) * k, a[q][1] + (c[q][1] - a[q][1]) * k)
    return o
