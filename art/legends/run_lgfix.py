"""Legends UI overhaul icons (ImageGen): two 4x4 sheets of medallion icons for options, rules, profile, online and world-travel UI.
python art/legends/run_lgfix.py [name...] (repo root), then python art/legends/process_lgfix.py. Originals stay in art/legends/source (not committed)."""
import sys, os, concurrent.futures as cf
sys.path.insert(0, 'art/legends'); sys.path.insert(0, 'art/odyssey')
from run_b44 import D, run as b44_run, J as B44_JOBS, refs
from run_b53 import ICON

def grid(items): return f"{len(items)} icons in a 4 by 4 grid, left to right then top to bottom: " + ' '.join(f'{i+1} {t};' for i, t in enumerate(items))
A = ['an hourglass with golden sand (speed)', 'a soft glowing eye with calm rays (reduced flashes)', 'a speaker with golden sound waves', 'a round volume dial knob', 'a forward double chevron arrow (auto-pass)', 'a glowing lantern (coach hint)', 'a crowned sword (difficulty)', 'a glowing core crystal in a ring (goal)',
     'a jagged lightning crack through stone (surge)', 'a blue energy orb with a bolt', 'two circling arrows around a token (turns)', 'a crossed blade and shield (attack)', 'a single ornate playing card', 'a hero helm with a crown', 'an unrolled scroll with a seal (keywords)', 'a brass keyboard keycap (controls)']
B = ['a hooded duelist sigil (profile)', 'a box with an outgoing arrow (export)', 'a box with an incoming arrow (import)', 'a flame consuming a page (reset)', 'a watchtower with a banner (host a table)', 'an ornate key and door (join)', 'a glowing beacon crystal (server)', 'a stack of cards (deck)',
     'a golden trophy (milestone)', 'a blueprint scroll with a ruler (template)', 'a training dummy with a target (practice)', 'a glowing eye above a card (preview)', 'a funnel (filter)', 'a magnifying glass (search)', 'a brass compass rose (travel)', 'a quill over a scroll (battle log)']
J = {'lgfix_a': (grid(A) + '.' + ICON, []), 'lgfix_b': (grid(B) + '.' + ICON, [])}
if __name__ == '__main__':
    B44_JOBS.update(J); refs()
    names = sys.argv[1:] or [n for n in J if not os.path.exists(f'{D}/{n}.png')]
    with cf.ThreadPoolExecutor(2) as ex:
        for r in cf.as_completed([ex.submit(b44_run, n) for n in names]): print(r.result(), flush=True)
