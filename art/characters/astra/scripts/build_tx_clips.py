"""Astra's Tactics side-view clips (TxIdle, TxGuard, TxWindup, TxRecover), composed only from frames of her own approved sheets (no new paint):
guard = the arms-overhead brace of CastQ, wind-up = the open-armed gather of CastE, recover = the follow-through of Strike. Each clip is re-framed on one canvas around its feet origin.
python art/characters/astra/scripts/build_tx_clips.py"""
import json, os
import numpy as np
from PIL import Image
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
PLAN = {'TxGuard': ('CastQ', [2, 3, 4, 5, 6, 7, 7, 5, 3, 2], 20, {'parry': 3, 'recover_start': 7}),
        'TxWindup': ('CastE', [0, 1, 2, 3, 4, 5, 5, 5], 16, {'hold': 5}),
        'TxRecover': ('Strike', [8, 9, 10, 11, 12, 13, 13, 13], 16, {'recover_start': 2})}
for form in ['astra', 'astra-f1', 'astra-f2']:
    d = os.path.join(REPO, 'public', 'art', form, 'east'); mp = os.path.join(d, 'manifest.json'); m = json.load(open(mp)); A = m['animations']
    for name, (src, idx, fps, ev) in PLAN.items():
        a = A[src]; fw, fh = a['frame_width'], a['frame_height']; ox, oy = a.get('origin_px', m['origin_px']); sheet = np.array(Image.open(os.path.join(d, a['sheet'])).convert('RGBA'))
        fr = [sheet[:fh, i * fw:(i + 1) * fw] for i in idx]
        cw, ch = int(ox) + int(fw - ox), int(oy) + int(fh - oy)
        out = np.zeros((fh, fw * len(fr), 4), np.uint8)
        for k, f in enumerate(fr): out[:, k * fw:(k + 1) * fw] = f
        rel = f'sheets/{form.replace("-f", "_f") if False else "astra"}_east_{name.lower()}.png'
        rel = f'sheets/{form}_east_{name.lower()}.png'
        Image.fromarray(out).save(os.path.join(d, rel))
        A[name] = {'sheet': rel, 'frames': len(fr), 'fps': fps, 'loop': False, 'duration_s': round(len(fr) / fps, 4), 'blender_action': name, 'events': ev, 'frame_width': fw, 'frame_height': fh, 'origin_px': [ox, oy], 'terminal': 'once'}
    A['TxIdle'] = {**A['Idle'], 'blender_action': 'TxIdle', 'terminal': 'once'}
    json.dump(m, open(mp, 'w'), indent=1); print(form, 'ok')
