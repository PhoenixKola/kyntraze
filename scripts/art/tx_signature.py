"""Ren, Sora and Vex stand in their own stance in Fracture Tactics too: TxIdle becomes their signature Idle, and the parry, wind-up and recovery start from and return to it.
Run after publishing a new east Idle (or after art/tactics/build_hero_clips.py): python scripts/art/tx_signature.py. Safe to run again."""
import json, os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SWAP = {"TxIdle": {i: i for i in range(16)}, "TxGuard": {0: 0, 9: 0}, "TxWindup": {0: 0}, "TxRecover": {6: 14, 7: 15}}   # Tactics frame -> Idle frame

for form in [f"{h}{s}" for h in ("ren", "sora", "vex") for s in ("", "-f1", "-f2")]:
    d = os.path.join(ROOT, "public", "art", form, "east"); p = os.path.join(d, "manifest.json"); text = open(p, encoding="utf-8", newline="").read(); m = json.loads(text); A = m["animations"]
    def frames(clip):
        a = A[clip]; w, h = a.get("frame_width", m["frame_width"]), a.get("frame_height", m["frame_height"]); ox, oy = a.get("origin_px") or m["origin_px"]; im = Image.open(os.path.join(d, a["sheet"])).convert("RGBA")
        out = []
        for i in range(a["frames"]):
            f = im.crop((i * w, 0, i * w + w, h)); b = f.getbbox(); out.append((f.crop(b), b[0] - round(ox), b[1] - round(oy)))
        return out
    idle = frames("Idle")
    for clip, swap in SWAP.items():
        fr = frames(clip)
        for k, i in swap.items(): fr[k] = idle[i]
        l, t = min(x for _, x, _ in fr) - 1, min(y for *_, y in fr) - 1; r, b = max(x + f.width for f, x, _ in fr) + 1, max(y + f.height for f, _, y in fr) + 1
        sh = Image.new("RGBA", ((r - l) * len(fr), b - t))
        for k, (f, x, y) in enumerate(fr): sh.paste(f, (k * (r - l) + x - l, y - t))
        a = A[clip]; sh.save(os.path.join(d, a["sheet"]), optimize=True); a.update(frame_width=r - l, frame_height=b - t, origin_px=[float(-l), float(-t)])
    ind = 1 if '\n "' in text else 2 if '\n  "' in text else None; open(p, "w", encoding="utf-8", newline="\r\n" if "\r\n" in text else "\n").write(json.dumps(m, indent=ind) + ("\n" if text.endswith("\n") else ""))
    print(form, "ok")
