"""Cuts the B42 icon sheets into round 128 px icons (public/ui/icons), the hub backdrops (public/art/tactics) and the two effect textures (public/art/tactics/fx). python art/tactics/process_b42.py"""
import os, numpy as np
from PIL import Image, ImageDraw
ICONS = 'public/ui/icons'
SHEETS = {
    'gear_focus': (3, 2, ['gear_wraps_apprentice', 'gear_ember_knuckle', 'gear_starglass_lens', 'gear_breaker_gauntlet', 'gear_prism_edge', 'gear_oathforged_claw']),
    'gear_armor': (3, 2, ['gear_travel_vest', 'gear_shard_plate', 'gear_windrunner_coat', 'gear_warden_mantle', 'gear_phoenix_raiment', 'gear_null_aegis']),
    'gear_charm': (3, 2, ['gear_spark_charm', 'gear_drive_band', 'gear_keen_pendant', 'gear_kinship_bell', 'gear_bond_knot', 'gear_chrono_sigil']),
    'supplies': (4, 2, ['sup_draught', 'sup_vial', 'sup_ember', 'cur_shard', 'mat_gloam_core', 'mat_ashen_ember', 'mat_aether_feather', 'mat_paradox_glass']),
    'arts': (4, 3, ['ult_kai', 'ult_ren', 'ult_sora', 'ult_vex', 'link_kai_ren', 'link_kai_sora', 'link_ren_sora', 'link_kai_vex', 'link_ren_vex', 'link_sora_vex', 'trio_kai_ren_sora', 'trio_ren_sora_vex']),
}
total = 0
for sheet, (cols, rows, names) in SHEETS.items():
    im = Image.open(f'art/tactics/{sheet}.png').convert('RGB'); a = np.asarray(im).astype(np.int16); H, W = a.shape[:2]; cw, ch = W / cols, H / rows
    for i, name in enumerate(names):
        x0, y0 = int((i % cols) * cw), int((i // cols) * ch); cell = a[y0:int(y0 + ch), x0:int(x0 + cw)]
        lit = cell.max(axis=2) > 40; col = np.nonzero(lit.sum(axis=0) > 6)[0]; row = np.nonzero(lit.sum(axis=1) > 6)[0]
        cx, cy, r = x0 + (col[0] + col[-1]) / 2, y0 + (row[0] + row[-1]) / 2, max(col[-1] - col[0], row[-1] - row[0]) / 2
        crop = im.crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r))).resize((384, 384), Image.LANCZOS).convert('RGBA')
        mask = Image.new('L', (384, 384), 0); ImageDraw.Draw(mask).ellipse((2, 2, 381, 381), fill=255); crop.putalpha(mask)
        p = f'{ICONS}/{name}.png'; crop.resize((128, 128), Image.LANCZOS).save(p, optimize=True); total += os.path.getsize(p)
for name in ['hub_bg', 'shop_bg']:
    p = f'public/art/tactics/{name}.webp'; Image.open(f'art/tactics/{name}.png').convert('RGB').resize((1280, 720), Image.LANCZOS).save(p, 'WEBP', quality=84, method=6); total += os.path.getsize(p)
for name, side in [('fx_ult_sigil', 512), ('fx_link', 640)]:
    a = np.asarray(Image.open(f'art/tactics/{name}.png').convert('RGB')).astype(np.float32); a = np.clip((a - 9) * 255 / 246, 0, 255).astype(np.uint8); ys, xs = np.nonzero(a.max(axis=2) > 6); H, W = a.shape[:2]
    r = int(max(abs(xs - W / 2).max(), abs(ys - H / 2).max())) + 2; im = Image.fromarray(a).crop((max(0, W // 2 - r), max(0, H // 2 - r), min(W, W // 2 + r), min(H, H // 2 + r))); k = side / max(im.size); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    p = f'public/art/tactics/fx/{name}.webp'; im.save(p, 'WEBP', quality=88, method=6); total += os.path.getsize(p)
print('total bytes', total)
