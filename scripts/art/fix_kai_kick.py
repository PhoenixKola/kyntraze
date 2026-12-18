"""Target C1.1: repair the kicking leg of Kai's Kick clip in every form and facing.

The authored data bent the knee the wrong way during chamber/recovery (shin past straight), counter-rotated the
boot ~115 deg to keep it upright at full extension (dislocated ankle, hollow boot top showing) and stretched the shin
1.3x. Only the kicking leg's thigh scale, shin and boot channels of frames 1-12 change; frame count, fps, events,
timing, the support leg, arms and torso stay as authored. Idempotent: rerunning gives the same file.

    python scripts/art/fix_kai_kick.py [--check]
"""
import io, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CH = os.path.join(ROOT, "art", "characters", "kai")
DIRS = {"base": ("base/production-south-candidate", "base/production-other-directions-candidate")}
for f in ("form-i", "form-ii", "form-iii"): DIRS[f] = (f"{f}/south", f)

# facing -> (kicking leg suffix, sign that makes a positive thigh rotation raise the leg toward the kick)
LEG = {"south": ("f", 1), "east": ("f", 1), "north": ("f", 1), "west": ("n", -1)}
# knee flexion (negative = shin folds back behind the thigh) and ankle (0 = neutral right angle to the shin)
KNEE = {1: -88, 2: -100, 3: -48, 4: -7, 5: -6, 6: -6, 7: -10, 8: -52, 9: -92, 10: -102, 11: -104, 12: -108}
ANKLE = {1: 14, 2: 10, 3: 2, 4: -12, 5: -12, 6: -12, 7: -8, 8: 4, 9: 14, 10: 20, 11: 26, 12: 34}
EXTEND = {3, 4, 5, 6, 7, 8}


def fix_clip(clip, facing):
    leg, s = LEG[facing]; side = facing in ("east", "west")
    for i, fr in enumerate(clip["frames"]):
        if i not in KNEE: continue
        b = fr["bones"]; th, sh, bo = b[f"thigh_{leg}"], b[f"shin_{leg}"], b[f"boot_{leg}"]
        floor = (1.0 if i in EXTEND else 0.8) if side else (0.95 if i in EXTEND else 0.62)
        th["sy"] = round(max(th["sy"], floor), 5)
        sh["rot"] = float(s * KNEE[i]); sh["sy"] = round(min(1.06, max(0.8, sh["sy"])), 5) if i in EXTEND else round(min(1.0, max(0.8, sh["sy"])), 5)
        bo["rot"] = float(s * ANKLE[i])


def main():
    check = "--check" in sys.argv; dirty = []
    for form, (south, dirs) in DIRS.items():
        for facing in ("south", "east", "west", "north"):
            p = os.path.join(CH, south if facing == "south" else f"{dirs}/{facing}", "rig", "anim-data.json")
            raw = io.open(p, encoding="utf-8", newline="").read(); d = json.loads(raw)
            for c in d["clips"]:
                if c["name"] == "Kick": fix_clip(c, facing)
            out = json.dumps(d, indent=1)
            if "\r\n" in raw: out = out.replace("\n", "\r\n")
            if raw.endswith("\n"): out += "\r\n" if "\r\n" in raw else "\n"
            if json.loads(out) != json.loads(raw):
                dirty.append(os.path.relpath(p, ROOT))
                if not check: io.open(p, "w", encoding="utf-8", newline="").write(out)
    print(("would change " if check else "changed ") + str(len(dirty)), *dirty, sep="\n  ")
    if check and dirty: sys.exit(1)


if __name__ == "__main__":
    main()
