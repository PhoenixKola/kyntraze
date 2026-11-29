"""B48 Fracture Legends art (ImageGen): the card library backdrop, one emblem per allegiance and the reward chest.
python art/legends/run_b48.py   then python art/legends/process_b44.py."""
import concurrent.futures as cf, os

from run_b44 import D, run as b44_run, J as B44_JOBS

CREST = (" A single ornate circular emblem for a fantasy card game, perfectly centred and filling the square, polished metal relief with an inner glow, on a plain very dark navy background."
         " No text, no letters, no numbers, no watermark, no characters, no people.")
J = {
    'lib_bg': ("A grand celestial card library, landscape 16:9: tall dark bookshelves and floating glowing card cases around an open central hall, warm gold and indigo light, a starry domed ceiling. "
               "Calm, dim and low-contrast in the middle so a user interface reads clearly on top. No text, no letters, no cards with writing, no UI, no watermark, no people.", []),
    'crest_kai': ("A golden solar dragon coiled around a blazing sun." + CREST, []),
    'crest_ren': ("A crimson nine-tailed fox head wreathed in ember flame." + CREST, []),
    'crest_sora': ("A blue and pearl phoenix with a constellation star behind it." + CREST, []),
    'crest_vex': ("A violet abyssal guardian shield split by a thin rift." + CREST, []),
    'crest_neutral': ("A teal crystal shard star inside an ancient machine ring." + CREST, []),
    'reward': ("An ornate open reward chest releasing glowing violet-gold echo crystal shards upward, dark backdrop, premium game reward illustration. No text, no letters, no watermark, no people.", []),
}

if __name__ == '__main__':
    B44_JOBS.update(J)
    names = [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(4) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]):
            print(r.result()[:2], flush=True)
    print('missing:', [n for n in J if not os.path.exists(f'{D}/{n}.png')])
