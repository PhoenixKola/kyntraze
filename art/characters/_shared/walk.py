"""P05 closeout C2: a city Walk cycle for every rigged hero, built from that hero's own Run pose table and stance in the same pipeline (so it inherits the
direction, costume, hair, sash and form style). A walk is not a slowed run: strides are shorter, the knee lifts a third as high, the hips barely bob,
arms swing loosely instead of pumping, both feet stay planted for most of the cycle (no flight phase), and the head and chest stay upright.
walk_from(run_clip, rest_pose=None) -> clip named "Walk", 8 frames at 9 fps, same contact events as Run. The rest it damps toward is the run cycle's own
mean pose (same facing, guard and costume), with the soles on the run's ground line, not the combat stance."""
import copy, math

K = {"leg": 0.40, "arm": 0.6, "pelvis": 0.35, "chest": 0.4, "spine_rot": 0.45, "head": 0.3, "head_rot": 0.45, "sash": 0.55}
SOLE_X, SOLE_Y = 0.9, 0.3      # a walk keeps most of the run's reach (stride length) but only a third of its foot lift
ARM_FRONT = 0.45              # front/back views: arm swing kept from the run
RELAX = 0.2                   # forearm bend kept from the run's pumping guard: walking arms hang and swing from the shoulder


def _mix(rest, run, k):
    if isinstance(run, bool) or isinstance(rest, bool): return run
    if isinstance(run, (int, float)) and isinstance(rest, (int, float)): return rest + (run - rest) * k
    if isinstance(run, (tuple, list)) and isinstance(rest, (tuple, list)) and len(run) == len(rest):
        out = [_mix(a, b, k) for a, b in zip(rest, run)]; return tuple(out) if isinstance(run, tuple) else out
    if isinstance(run, dict) and isinstance(rest, dict): return {key: (_mix(rest[key], v, k) if key in rest else v) for key, v in run.items()}
    return run


def mean_pose(frames):
    avg = copy.deepcopy(frames[0])
    for i, f in enumerate(frames[1:], start=2): avg = _mix(avg, f, 1.0 / i)
    for s in ("n", "f"):
        k = f"leg_{s}"
        if isinstance(avg.get(k), dict) and "sole" in avg[k]: avg[k]["sole"] = (avg[k]["sole"][0], max(fr[k]["sole"][1] for fr in frames))
    return avg


def walk_from(run_clip, rest_pose=None):
    rest_pose = mean_pose(run_clip["frames"]); frames = []
    # profile view when the feet travel more across the screen than up and down it: there the arms swing loose from the shoulder; front and back
    # views keep the run's carried fists (relaxing them there splays the hands sideways)
    xs = [f[k]["sole"][0] for f in run_clip["frames"] for k in ("leg_n", "leg_f") if isinstance(f.get(k), dict) and "sole" in f[k]]
    ys = [f[k]["sole"][1] for f in run_clip["frames"] for k in ("leg_n", "leg_f") if isinstance(f.get(k), dict) and "sole" in f[k]]
    side = bool(xs) and (max(xs) - min(xs)) > (max(ys) - min(ys))
    for i, p in enumerate(run_clip["frames"]):
        w = copy.deepcopy(p)
        for key, v in p.items():
            if key not in rest_pose: continue
            k = K["leg"] if key.startswith("leg_") else (K["arm"] if side else ARM_FRONT) if key.startswith("arm_") else K.get(key)
            if k is not None: w[key] = _mix(rest_pose[key], v, k)
            if key.startswith("leg_") and isinstance(v, dict) and "sole" in v and "sole" in rest_pose[key]:
                (rx, ry), (vx, vy) = rest_pose[key]["sole"], v["sole"]; w[key]["sole"] = (rx + (vx - rx) * SOLE_X, ry + (vy - ry) * SOLE_Y)
            if side and key.startswith("arm_") and isinstance(w[key], dict) and isinstance(w[key].get("u"), tuple) and isinstance(w[key].get("f"), tuple):
                u, f = w[key]["u"][0], w[key]["f"][0]; w[key]["f"] = (u + (f - u) * RELAX,) + tuple(w[key]["f"][1:])
        for s in ("n", "f"):
            leg = w.get(f"leg_{s}")
            if isinstance(leg, dict) and "sole" in leg and f"leg_{s}" in rest_pose:
                lift = rest_pose[f"leg_{s}"]["sole"][1] - leg["sole"][1]        # px above the rest sole
                leg["planted"] = bool(lift < 3.0); leg["slack"] = 2.0 if leg["planted"] else 2.5
                for f in ("fs_t", "fs_s"):
                    if f in leg: leg[f] = 1.0 + (leg[f] - 1.0) * 0.5           # less knee fold: foreshortening halves
        if isinstance(w.get("leg_n"), dict) and isinstance(w.get("leg_f"), dict): w["far_leg_front"] = bool(w["leg_f"]["sole"][1] > w["leg_n"]["sole"][1])
        for key in ("pelvis", "chest", "head"):
            if isinstance(w.get(key), tuple): w[key] = tuple(round(x) for x in w[key])
        frames.append(w)
    ev = dict(run_clip.get("events", {}))
    return {"name": "Walk", "fps": 9, "loop": True, "frames": frames, "events": ev}
