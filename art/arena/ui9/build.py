"""Cuts the Arena art and writes the shipped files. python art/arena/ui9/build.py [name-filter ...]
 pitch-<arena>.png -> public/art/arena/pitch/<arena>.webp   the painted floor, 16:9
 goal.png          -> public/art/arena/goal.webp            the goal frame, opening to the left (the game mirrors and tints it)
 tile-<name>.png   -> public/art/arena/home/<name>.webp     a picture tile of the home screen
 star-<hero>.png   -> public/art/arena/star/<hero>.webp     the celebrating scorer, bottom edge kept on the picture edge"""
import os, sys
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(H))); OUT = os.path.join(ROOT, 'public', 'art', 'arena')
sys.path.insert(0, os.path.join(ROOT, 'art', 'forms')); from build import biggest, key  # noqa: E402

def box(im): return im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox()
def pitch(n):
    im = Image.open(os.path.join(H, n + '.png')).convert('RGB'); im.resize((1600, 900), Image.LANCZOS).save(os.path.join(OUT, 'pitch', n[6:] + '.webp'), quality=82, method=6)
def goal(n):
    im = biggest(key(Image.open(os.path.join(H, n + '.png'))), 0.02); im = im.crop(box(im)); im.thumbnail((400, 800), Image.LANCZOS); im.save(os.path.join(OUT, 'goal.webp'), quality=88, alpha_quality=92, method=6); print('goal', im.size)
def star(n):
    im = biggest(key(Image.open(os.path.join(H, n + '.png'))), 0.02); b = box(im); im = im.crop((b[0], b[1], b[2], im.height)); im.thumbnail((900, 900), Image.LANCZOS); im.save(os.path.join(OUT, 'star', n[5:] + '.webp'), quality=84, alpha_quality=90, method=6); print(n, im.size)
def tile(n):
    im = Image.open(os.path.join(H, n + '.png')).convert('RGB'); im.resize((1100, 733), Image.LANCZOS).save(os.path.join(OUT, 'home', n[5:] + '.webp'), quality=86, method=6)
if __name__ == '__main__':
    for d in ('pitch', 'star'): os.makedirs(os.path.join(OUT, d), exist_ok=True)
    for f in sorted(os.listdir(H)):
        n, e = os.path.splitext(f)
        if e == '.png' and (len(sys.argv) < 2 or any(a in n for a in sys.argv[1:])):
            {'pitch': pitch, 'goal': goal, 'star': star, 'tile': tile}.get(n.split('-')[0], lambda _: None)(n)
