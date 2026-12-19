"""Astra's Tactics side-view clips (TxIdle, TxGuard, TxWindup, TxRecover), composed only from frames of her own approved sheets (no new paint):
guard = the arms-overhead brace of CastQ, wind-up = the open-armed gather of CastE, recover = the follow-through of Strike, with a dip through its first in-between, into the breathing Idle. Each clip is re-framed on one canvas around its feet origin.
python art/characters/astra/scripts/build_tx_clips.py"""
import json, os
import numpy as np
from PIL import Image
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
PLAN = {'TxGuard': ('CastQ', [2, 3, 4, 5, 6, 7, 7, 5, 3, 2], 20, {'parry': 3, 'recover_start': 7}),
        'TxWindup': ('CastE', [0, 1, 2, 3, 4, 5, 5, 5], 16, {'hold': 5}),
        'TxRecover': ('Strike', [8, 1, 9, 10, ('Idle', 1), ('Idle', 2), ('Idle', 4), ('Idle', 6)], 16, {'recover_start': 2})}
for form in ['astra', 'astra-f1', 'astra-f2']:
    d = os.path.join(REPO, 'public', 'art', form, 'east'); mp = os.path.join(d, 'manifest.json'); m = json.load(open(mp)); A = m['animations']
    for name, (src, idx, fps, ev) in PLAN.items():
        picks = [i if isinstance(i, tuple) else (src, i) for i in idx]; used = {c for c, _ in picks}; geo = {c: (A[c]['frame_width'], A[c]['frame_height'], *(int(v) for v in A[c].get('origin_px', m['origin_px']))) for c in used}
        ox, oy = max(g[2] for g in geo.values()), max(g[3] for g in geo.values()); fw, fh = ox + max(g[0] - g[2] for g in geo.values()), oy + max(g[1] - g[3] for g in geo.values())
        sheets = {c: np.array(Image.open(os.path.join(d, A[c]['sheet'])).convert('RGBA')) for c in used}; fr = picks; out = np.zeros((fh, fw * len(fr), 4), np.uint8)
        for k, (c, i) in enumerate(picks):
            w, h, gx, gy = geo[c]; out[oy - gy:oy - gy + h, k * fw + ox - gx:k * fw + ox - gx + w] = sheets[c][:h, i * w:(i + 1) * w]
        rel = f'sheets/{form}_east_{name.lower()}.png'
        Image.fromarray(out).save(os.path.join(d, rel))
        A[name] = {'sheet': rel, 'frames': len(fr), 'fps': fps, 'loop': False, 'duration_s': round(len(fr) / fps, 4), 'blender_action': name, 'events': ev, 'frame_width': fw, 'frame_height': fh, 'origin_px': [ox, oy], 'terminal': 'once'}
    A['TxIdle'] = {**A['Idle'], 'blender_action': 'TxIdle', 'terminal': 'once'}
    json.dump(m, open(mp, 'w'), indent=1); print(form, 'ok')
