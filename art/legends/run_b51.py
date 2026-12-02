"""B51 Fracture Legends art (ImageGen): the online friend-duel lobby backdrop.
python art/legends/run_b51.py   then it writes public/art/legends/lobby_bg.webp and you add 'lobby_bg' to src/legends/content/artList.ts."""
import os
from PIL import Image
from run_b44 import D, run as b44_run, J as B44_JOBS

TAIL = " No text, no letters, no numbers, no symbols that look like writing, no UI, no watermark, no logo."
J = {'lobby_bg': ("A grand empty duelling hall at twilight: a circular glowing card table in the centre of a floating stone platform, two facing arches of gold and violet light on either side as if two players will meet, "
                  "drifting holographic cards and distant lantern-lit sky islands, a calm dark centre so panels laid over it read clearly. Premium anime card-game illustration, landscape 16:9, crisp line art, cel shading, rich painterly detail, cinematic lighting, no people, no characters." + TAIL, [])}
if __name__ == '__main__':
    B44_JOBS.update(J)
    for n in J:
        if not os.path.exists(f'{D}/{n}.png'): print(b44_run(n)[:2], flush=True)
        if os.path.exists(f'{D}/{n}.png'):
            Image.open(f'{D}/{n}.png').convert('RGB').resize((1600, 900), Image.LANCZOS).save(f'public/art/legends/{n}.webp', quality=80); print('wrote', n)
