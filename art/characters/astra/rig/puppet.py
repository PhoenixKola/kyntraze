"""ASTRA 2D cutout rig: native-scale parts (scripts/extract_parts.py) posed by forward kinematics and composited with nearest-neighbour rotation. No third-party animation tool: a pose is a dict of joint angles / offsets, a clip is a function of time, a sheet is the clip sampled frame by frame. y is DOWN, ground = (0, 0), figure coordinates are native px relative to the ground point between the feet; a frame canvas places that point at the manifest origin."""
import json, math, os
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def load_parts(view, form):
    d = os.path.join(HERE, view, "parts", form); out = {}
    for f in os.listdir(d):
        if f.endswith(".png"): out[f[:-4]] = Image.open(os.path.join(d, f)).convert("RGBA")
    return out
def flip(img): return img.transpose(Image.FLIP_LEFT_RIGHT)

class Joint:
    def __init__(self, name, parent, rest): self.name, self.parent, self.rest = name, parent, rest        # rest: world position (x, y) in the rest pose
class Rig:
    """joints: {name: (parent, (x, y))}; parts: list of dicts {name, joint, pivot:(fx, fy) fraction of the image that sits on the joint, z, [flip], [alpha], [scale]}."""
    def __init__(self, joints, parts, images):
        self.j = {n: Joint(n, p, r) for n, (p, r) in joints.items()}; self.parts = sorted(parts, key=lambda p: p["z"]); self.img = images
    def world(self, pose):
        """world position and cumulative angle (deg, + = clockwise on screen because y is down) of every joint"""
        out = {}
        def solve(n):
            if n in out: return out[n]
            j = self.j[n]; off = pose.get("off", {}).get(n, (0, 0)); ang = pose.get("rot", {}).get(n, 0.0)
            if j.parent is None: out[n] = ((j.rest[0] + off[0], j.rest[1] + off[1]), ang); return out[n]
            (px, py), pa = solve(j.parent); pr = self.j[j.parent].rest; dx, dy = j.rest[0] - pr[0], j.rest[1] - pr[1]; c, s = math.cos(math.radians(pa)), math.sin(math.radians(pa))
            out[n] = ((px + dx * c - dy * s + off[0], py + dx * s + dy * c + off[1]), pa + ang); return out[n]
        for n in self.j: solve(n)
        return out
    def render(self, pose, size, origin, extra=()):
        """size (w, h) canvas; origin (ox, oy): where the ground point lands. `extra`: free parts [{name|img, x, y, rot, z, alpha, scale, pivot}] (orbiting blades, halos, hair streamers) in figure coordinates."""
        W, H = size; canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0)); w = self.world(pose); items = []
        hide = set(pose.get("hide", ())); swap = pose.get("swap", {})
        for p in self.parts:
            if p["name"] in hide: continue
            (x, y), a = w[p["joint"]]; key = p.get("key", p["name"]); fl = pose.get("float", {}).get(key, (0, 0, 0)); dx, dy = p.get("dx", 0) + fl[0], p.get("dy", 0) + fl[1]; c, sn = math.cos(math.radians(a)), math.sin(math.radians(a))
            if p.get("dxy_world"): x, y = x + dx, y + dy
            else: x, y = x + dx * c - dy * sn, y + dx * sn + dy * c
            items.append((p["z"] + pose.get("z", {}).get(key, 0), p, x, y, a + p.get("rot", 0) + fl[2] + pose.get("prot", {}).get(key, 0)))
        for e in extra: items.append((e.get("z", 50), e, e["x"], e["y"], e.get("rot", 0)))
        items.sort(key=lambda t: t[0])
        for _, p, x, y, a in items:
            im = p["img"] if "img" in p else self.img[swap.get(p["name"], p["name"])]
            if p.get("flip"): im = flip(im)
            fx, fy = p.get("pivot", (0.5, 0.5)); sc = p.get("scale", 1.0)
            if sc != 1.0: im = im.resize((max(1, round(im.width * sc)), max(1, round(im.height * sc))), Image.NEAREST)
            px, py = fx * im.width, fy * im.height
            if abs(a) > 0.01:
                # rotate about the pivot with nearest-neighbour sampling (hard pixel edges, no new colours)
                pad = int(math.hypot(im.width, im.height)); big = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0)); big.paste(im, (pad, pad))
                big = big.rotate(-a, resample=Image.NEAREST, center=(pad + px, pad + py)); im, px, py = big, pad + px, pad + py
            al = p.get("alpha", 1) * pose.get("alpha", {}).get(p.get("key", p.get("name")), 1)
            if al < 1: im = im.copy(); im.putalpha(im.getchannel("A").point(lambda v: int(v * al)))
            if p.get("shade", 1) < 1: im = im.copy(); r, g, b, a_ = im.split(); k = p["shade"]; im = Image.merge("RGBA", (r.point(lambda v: int(v * k)), g.point(lambda v: int(v * k)), b.point(lambda v: int(v * k)), a_))
            canvas.alpha_composite(im, (int(round(origin[0] + x - px)), int(round(origin[1] + y - py)))) if 0 <= round(origin[0] + x - px) and 0 <= round(origin[1] + y - py) else self._paste(canvas, im, int(round(origin[0] + x - px)), int(round(origin[1] + y - py)))
        return canvas
    @staticmethod
    def _paste(canvas, im, x, y):
        sx, sy = max(0, -x), max(0, -y); ex, ey = min(im.width, canvas.width - x), min(im.height, canvas.height - y)
        if ex > sx and ey > sy: canvas.alpha_composite(im.crop((sx, sy, ex, ey)), (x + sx, y + sy))
