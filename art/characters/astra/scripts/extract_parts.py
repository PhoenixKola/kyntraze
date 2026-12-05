"""ASTRA parts: ImageGen sheets (magenta key) -> native-scale, palette-mapped part PNGs (no painted pixels).
python extract_parts.py <form> <view> [--report]
Each component is read in reading order, matched to the part name list of make_prompts.py, then reduced to its TARGET native height (TARGET table, px at the 160 px figure scale) with the Kai extractor's mode-per-cell reduction onto the form's own palette. Output: <view>/parts/<form>/<name>.png + parts.json (source size, native size)."""
import importlib.util, json, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KX = os.path.join(os.path.dirname(HERE), "kai", "base", "production-south-candidate", "tools", "extract.py")
spec = importlib.util.spec_from_file_location("kx", KX); kx = importlib.util.module_from_spec(spec); spec.loader.exec_module(kx)
NAMES = {
 "base": [["head", "hair_back"], ["torso", "hips"], ["coat_tail_l", "coat_tail_r", "pauldron"], ["upper_arm", "forearm", "hand", "crescent"], ["thigh", "shin", "boot"]],
 "dom": [["head", "hair_back"], ["torso", "hips", "halo"], ["coat_tail_l", "coat_tail_r", "shard_sh_a", "shard_sh_b", "shard_waist"], ["upper_arm", "forearm", "hand", "crescent", "crescent_b"], ["thigh", "shin", "boot"]],
 "emp": [["head", "hair_back"], ["hair_arc_l", "hair_arc_r", "torso"], ["hips", "mantle_l", "mantle_r", "shard_long"], ["shard_a", "shard_b", "shard_c", "shard_d", "pauldron_l", "pauldron_r"], ["halo", "crescent_a", "crescent_b", "crescent_c", "crown_spike"], ["upper_arm", "forearm", "hand", "thigh", "shin", "boot"]],
}
# native heights (px) at the 160 px figure scale; widths follow the drawn aspect. Tuned against the turnaround by eye (see review/).
TARGET = {"head": 46, "hair_back": 84, "torso": 44, "hips": 40, "coat_tail_l": 64, "coat_tail_r": 64, "pauldron": 24, "upper_arm": 30, "forearm": 28, "hand": 16, "crescent": 30, "thigh": 38, "shin": 36, "boot": 22,
          "halo": 34, "shard_sh_a": 22, "shard_sh_b": 22, "shard_waist": 18, "crescent_b": 22, "hair_arc_l": 110, "hair_arc_r": 110, "mantle_l": 74, "mantle_r": 74, "shard_long": 40, "shard_a": 24, "shard_b": 28, "shard_c": 22, "shard_d": 26,
          "pauldron_l": 34, "pauldron_r": 34, "crescent_a": 38, "crescent_c": 24, "crown_spike": 26}
FORM_TARGET = {"dom": {"head": 52, "hair_back": 88, "hips": 42, "coat_tail_l": 66, "coat_tail_r": 66, "halo": 30}, "emp": {"head": 54, "hair_back": 76, "torso": 48, "hips": 46, "halo": 78, "hair_arc_l": 92, "hair_arc_r": 92, "mantle_l": 60, "mantle_r": 60, "pauldron_l": 26, "pauldron_r": 26, "shard_long": 34, "shard_a": 20, "shard_b": 24, "shard_c": 18, "shard_d": 22, "crescent_a": 30, "crescent_b": 24, "crescent_c": 18, "crown_spike": 24}}
def palette(form, n=48):
    a = np.array(Image.open(os.path.join(HERE, "concept", f"astra-px-{form}.png")).convert("RGB")); bg = kx.background(a); px = a[~bg]
    q = Image.fromarray(px.reshape(1, -1, 3), "RGB").quantize(colors=n, method=Image.Quantize.MEDIANCUT); return np.array(q.getpalette()[:n * 3], np.int32).reshape(n, 3)
def ordered(boxes):
    bs = sorted(boxes, key=lambda b: (b[1] + b[3]) / 2); med = float(np.median([b[3] - b[1] for b in bs])); rows = []
    for b in bs:
        yc = (b[1] + b[3]) / 2
        if rows and abs(yc - np.mean([(r[1] + r[3]) / 2 for r in rows[-1]])) < 0.5 * med: rows[-1].append(b)
        else: rows.append([b])
    return [b for r in rows for b in sorted(r, key=lambda b: (b[0] + b[2]) / 2)]
def groups(mask, dilate=25):
    """components of the dilated mask (so a crown or a loose lock a few px away stays with its head), tightened back to the real pixels"""
    from PIL import ImageFilter
    d = np.array(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(dilate))) > 0; out = []
    for b in kx.components(d):
        x0, y0, x1, y1 = (int(v) for v in b[:4]); sub = mask[y0:y1, x0:x1]; ys, xs = np.nonzero(sub)
        if len(xs): out.append((x0 + int(xs.min()), y0 + int(ys.min()), x0 + int(xs.max()) + 1, y0 + int(ys.max()) + 1))
    return out
def run(form, view, report=False):
    pal = palette(form); out = os.path.join(HERE, view, "parts", form); os.makedirs(out, exist_ok=True); info = {}
    for i, names in enumerate(NAMES[form], 1):
        path = os.path.join(HERE, view, "source", form, f"astra-{form}-{view}-s{i}.png"); rgb = np.array(Image.open(path).convert("RGB")); boxes = ordered(groups(~kx.background(rgb)))
        if (form, view, i) == ('emp', 'north', 5) and len(boxes) == 6:   # the broken halo is drawn as two arcs on the back view: one ring part
            a, b = boxes[0], boxes[1]; boxes = [(min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3]))] + boxes[2:]
        if len(boxes) != len(names): print(f"!! {form} {view} s{i}: found {len(boxes)} components, expected {len(names)} {names}"); 
        for name, b in zip(names, boxes):
            pad = 6; x0, y0, x1, y1 = max(0, b[0] - pad), max(0, b[1] - pad), min(rgb.shape[1], b[2] + pad), min(rgb.shape[0], b[3] + pad); crop = rgb[y0:y1, x0:x1].copy()
            if (form, view, name) == ('emp', 'north', 'hips'):   # this sheet draws the skirt plates together with both leg armours: keep the skirt, the legs come from the leg parts
                cut = b[1] + int((b[3] - b[1]) * 0.55); crop = crop[:cut - y0 + 0].copy(); b = (b[0], b[1], b[2], cut)
            th = FORM_TARGET.get(form, {}).get(name, TARGET[name]); sc = (b[3] - b[1]) / th
            nat = kx.trim(kx.to_native(crop, (sc, sc), pal), margin=0); Image.fromarray(nat).save(os.path.join(out, name + ".png")); info[name] = {"src": [b[2] - b[0], b[3] - b[1]], "native": [nat.shape[1], nat.shape[0]], "sheet": i}
    json.dump(info, open(os.path.join(out, "parts.json"), "w"), indent=1); print(form, view, {k: v["native"] for k, v in info.items()})
if __name__ == "__main__":
    run(sys.argv[1], sys.argv[2])
