"""Fracture Tactics side-view clips for every hero rig (active only when KAI_TX=1; ordinary builds never see them).
  TxGuard   10 f  the parry: brace, snap the guard out to meet the blow, give ground, recover (event `parry`)
  TxWindup   8 f  the anticipation held before a heavy technique: coil and load, trembling (event `hold`)
  TxRecover  8 f  the follow-through after it: overshoot, settle, hair and cloth still travelling
  TxIdle    16 f  the battle stance with stronger hair and cloth follow-through (loop)
Poses are offsets from each rig's own stance, so every hero keeps its anatomy, outfit and weapon. Stance widening stays within a few px (owner QA rule);
the separate rear-hair bone (transformed rigs) follows the body through the rig's own with_hair pass, with extra head and cloth motion here to drive it."""
import copy, math


def clips(a):
    SX, D, L, R = a.SX, a.D, a.LEAD, a.REAR
    Lu, Lf, Ru, Rf = a.LU[L], a.LF[L], a.LU[R], a.LF[R]
    arm, sx = a.arm, SX

    def pose(**kw):
        p = a.stance()
        legs = kw.pop('legs', None)
        for k, v in kw.items():
            p[k] = v
        if legs:
            lead, rear = legs
            p[f'leg_{L}'] = {'sole': (a.SOLES[L][0] + sx * lead, a.SOLES[L][1])}
            p[f'leg_{R}'] = {'sole': (a.SOLES[R][0] - sx * rear, a.SOLES[R][1])}
        return p

    def body(px, py, spine, cloth, head=None, head_rot=0.0, chest=None):
        return dict(pelvis=(px * sx, py), chest=chest or (round(px * 1.2) * sx, max(0, py - 1)), head=head or (round(px * 0.5) * sx, max(0, py - 2)),
                    head_rot=sx * head_rot, spine_rot=sx * spine, sash=cloth * sx)

    blade = any(part['id'] == 'blade' for part in a.r.PARTS)       # Vex: a counter-blade rides the near hand

    def both(lead, rear):
        out = {f'arm_{L}': lead, f'arm_{R}': rear}
        near = out['arm_n']
        if blade and near.get('slot') == 'side':                     # the rig's own rule: fist and blade follow the forearm
            out['arm_n'] = dict(near, hand=a.POINT['fist_side_n'])
        return out

    lead_g, rear_g = copy.deepcopy(a.LEAD_GUARD), copy.deepcopy(a.REAR_WAIST)
    # ---------------------------------------------------------------- parry
    brace = both(arm(sx * 48, Lu * 0.9, sx * 168, Lf * 0.9, 0.0, 'guard'), arm(sx * 6, Ru * 0.92, sx * 118, Rf * 0.85, 0.0, 'guard'))
    meet = both(arm(sx * 82, Lu, sx * 158, Lf, 0.0, 'guard'), arm(sx * 40, Ru * 0.95, sx * 140, Rf * 0.92, 0.0, 'guard'))
    held = both(arm(sx * 72, Lu * 0.94, sx * 174, Lf * 0.95, 0.0, 'guard'), arm(sx * 30, Ru * 0.92, sx * 150, Rf * 0.9, 0.0, 'guard'))
    ease = both(arm(sx * 46, Lu * 0.88, sx * 150, Lf * 0.85, 0.0, 'guard'), arm(-sx * 18, Ru * 0.96, sx * 62, Rf * 0.92, 0.0, 'guard'))
    guard = [
        pose(),
        pose(**body(-2, 4, 5, 5), **brace, legs=(1, 2)),
        pose(**body(-3, 6, 7, 11, head_rot=-3), **brace, legs=(2, 3)),
        pose(**body(2, 5, -5, -22, head_rot=5), **meet, legs=(5, 3)),           # the snap: the guard goes out to meet the blow
        pose(**body(-4, 7, 10, 17, head_rot=-6), **held, legs=(4, 5)),          # the weight of it lands
        pose(**body(-6, 8, 12, 24, head_rot=-8), **held, legs=(4, 6)),
        pose(**body(-5, 6, 8, 12, head_rot=-4), **held, legs=(4, 5)),
        pose(**body(-3, 4, 4, -6), **ease, legs=(2, 3)),
        pose(**body(-1, 2, 1, -9, head_rot=2), **both(lead_g, rear_g), legs=(1, 1)),
        pose(sash=2.0 * sx),
    ]
    # ---------------------------------------------------------------- anticipation (held from frame 5)
    load = both(arm(sx * 14, Lu * 0.84, -sx * 160, Lf * 0.74, 0.0, 'guard'), arm(-sx * 58, Ru * 0.9, -sx * 8, Rf * 0.9, 0.0, 'side'))
    deep = both(arm(sx * 8, Lu * 0.8, -sx * 168, Lf * 0.7, 0.0, 'guard'), arm(-sx * 72, Ru * 0.86, -sx * 16, Rf * 0.88, 0.0, 'side'))
    half = both(arm(sx * 24, Lu * 0.86, sx * 164, Lf * 0.8, 0.0, 'guard'), arm(-sx * 40, Ru * 0.94, sx * 4, Rf * 0.92, 0.0, 'side'))
    windup = [
        pose(),
        pose(**body(-1, 2, 4, -5), **half, legs=(1, 1)),
        pose(**body(-2, 5, 9, -12, head_rot=-4), **load, legs=(3, 3)),
        pose(**body(-3, 7, 13, -8, head_rot=-6), **deep, legs=(4, 5)),
        pose(**body(-4, 8, 15, 6, head_rot=-7), **deep, legs=(5, 6)),
        pose(**body(-4, 8, 15, 15, head_rot=-6), **deep, legs=(5, 6)),
        pose(**body(-3, 8, 14, 9, head_rot=-7), **deep, legs=(5, 6)),
        pose(**body(-4, 8, 16, 18, head_rot=-5), **deep, legs=(5, 6)),
    ]
    # ---------------------------------------------------------------- follow-through
    thrown = both(arm(sx * 66, Lu, sx * 56, Lf, 0.0, 'side'), arm(-sx * 54, Ru * 0.9, -sx * 48 if blade else -sx * 82, Rf * 0.92, 0.0, 'side'))
    drift = both(arm(sx * 50, Lu * 0.95, sx * 74, Lf * 0.95, 0.0, 'side'), arm(-sx * 54, Ru, -sx * 48, Rf, 0.0, 'side'))
    back = both(arm(sx * 30, Lu * 0.9, sx * 126, Lf * 0.88, 0.0, 'guard'), arm(-sx * 36, Ru, sx * 12, Rf * 0.94, 0.0, 'side'))
    recover = [
        pose(**body(5, 7, -12, -26, head_rot=7), **thrown, legs=(6, 3)),
        pose(**body(6, 8, -13, -18, head_rot=8), **thrown, legs=(6, 3)),
        pose(**body(4, 6, -9, 2, head_rot=5), **drift, legs=(5, 2)),
        pose(**body(2, 4, -4, 20, head_rot=1), **drift, legs=(3, 1)),
        pose(**body(0, 2, 1, 22, head_rot=-3), **back, legs=(2, 1)),
        pose(**body(-1, 1, 3, 9, head_rot=-2), **back, legs=(1, 0)),
        pose(**body(0, 1, 1, -8, head_rot=1), **both(lead_g, rear_g)),
        pose(sash=-3.0 * sx),
    ]
    # ---------------------------------------------------------------- battle stance
    idle = copy.deepcopy(a.idle()['frames'])
    for i, p in enumerate(idle):
        t = 2 * math.pi * i / len(idle)
        p['sash'] = p.get('sash', 0.0) * 1.5 + sx * (8.0 * math.sin(t - 2.4) + 4.0 * math.sin(2 * t - 3.1))
        p['head_rot'] = p.get('head_rot', 0.0) * 1.6
    mk = lambda name, fps, loop, frames, events: (lambda: {'name': name, 'fps': fps, 'loop': loop, 'frames': copy.deepcopy(frames), 'events': events})
    return [mk('TxGuard', 20, False, guard, {'parry': 3, 'recover_start': 7}),
            mk('TxWindup', 16, False, windup, {'hold': 5}),
            mk('TxRecover', 16, False, recover, {'recover_start': 2}),
            mk('TxIdle', 10, True, idle, {})]
