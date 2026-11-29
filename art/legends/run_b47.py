"""B47 Fracture Legends art (ImageGen): a duel table for each hero, repainted from the shared table so the card rows still line up.
python art/legends/run_b47.py   then python art/legends/process_b44.py."""
import concurrent.futures as cf, os

from run_b44 import D, run as b44_run, J as B44_JOBS

THEME = {
    'kai': 'a sunlit solar and dragon theme: warm gold dawn sky, floating white marble shrines, carved dragon ornaments, golden inlay',
    'ren': 'an ember and ash theme: black volcanic stone, red lava light far below, torn crimson banners, nine-tailed fox carvings, smoky red sky',
    'sora': 'an astral evening theme: deep blue starry sky with constellations, pearl and silver trim, floating crystal observatories, soft blue light',
    'vex': 'an abyssal exile theme: violet void, broken gothic arches, dark slate with silver-violet inlay, drifting rift shards',
}
J = {f'arena_{h}': (f"Repaint the attached dueling table image with {look}. Keep exactly the same camera angle, composition and table geometry: the same table outline, perspective, centre line and centre ring in the same places, landscape 16:9. "
                    "The flat playing surface stays smooth, fairly dark and uncluttered so cards and characters read clearly on it. No cards, no characters, no creatures, no text, no letters, no UI, no watermark.", [f'{D}/arena.png'])
     for h, look in THEME.items()}

if __name__ == '__main__':
    B44_JOBS.update(J)
    names = [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]):
            print(r.result()[:2], flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
