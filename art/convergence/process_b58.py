"""B58: arena plates -> public/art/convergence/arenas/<id>.webp (2048 wide)."""
import os
from PIL import Image
SRC, OUT = 'art/legends/source', 'public/art/convergence/arenas'; os.makedirs(OUT, exist_ok=True)
for n in ('gloam', 'ashen', 'paradox'):
    im = Image.open(f'{SRC}/b58_arena_{n}.png').convert('RGB'); s = 2048 / im.width; im = im.resize((2048, round(im.height * s)), Image.LANCZOS); im.save(f'{OUT}/{n}.webp', quality=86, method=6); print(n, im.size, os.path.getsize(f'{OUT}/{n}.webp') // 1024, 'KB')
