"""Cuts the paintings of the Rift host (paint/<kind>.png) for every menu that shows a foe: public/art/convergence/units/<kind>.webp (16:10) and <kind>-face.webp (square). python art/enemies/depth/paint.py"""
import os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "..", "..", "..", "public", "art", "convergence", "units")
# centre x, centre y and side of the face, as shares of width, height, height
FACE = {"chain_warden": (.375, .19, .38), "cinder_mortar": (.6, .6, .58), "null_herald": (.47, .3, .44), "pulse_mender": (.51, .34, .52), "rift_burrower": (.66, .5, .54), "shard_brood": (.7, .58, .52), "shardling": (.67, .31, .5)}
for k, (x, y, s) in FACE.items():
    im = Image.open(os.path.join(HERE, "paint", k + ".png")).convert("RGB"); W, H = im.size; h = min(H, W * 10 / 16); w = h * 1.6
    im.crop((round((W - w) / 2), round((H - h) / 2), round((W + w) / 2), round((H + h) / 2))).resize((768, 480), Image.LANCZOS).save(os.path.join(OUT, k + ".webp"), quality=84, method=6)
    r = s * H / 2; cx, cy = min(max(x * W, r), W - r), min(max(y * H, r), H - r)
    im.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))).resize((192, 192), Image.LANCZOS).save(os.path.join(OUT, k + "-face.webp"), quality=84, method=6)
