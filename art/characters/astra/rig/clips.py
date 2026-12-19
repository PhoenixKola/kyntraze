"""ASTRA clip library: every clip is a list of (key pose, hold frames[, dx, dy]) plus events. Key poses come from poses/<form>/<view>/frames (p<sheet>_<n>).
Sheet content: p1 idle,inhale,hurt,hurt2,dash1,dash2,guard,victory | p2 run x8 | p3 strike x4, castQ x4 | p4 castE x4, castR x4 | p5 ult x4, death x4 | p6 transform x4, fuse x4 | p7 run-and-attack x8 | p8 walk x8 (city stroll) | p9 death/hover/victory in-betweens
Feel pass in-betweens: p10 idle x4 + dash x4 | p11 strike x4 + castQ x4 | p12 castE x4, castR x3, hurt recovery | p13 victory x3, transform x2, fuse x3 | p14 hover loop x8 | p15 ultimate in-betweens x8.
Every clip keeps its frame count, fps and event indices (the clipstage publish contract; Tactics previews play every Idle as 16 frames); the in-betweens replace held duplicates."""
def seq(*items):
    out = []
    for it in items:
        pose, n = it[0], it[1]; dx, dy = (it[2], it[3]) if len(it) > 2 else (0, 0)
        out += [(pose, dx, dy)] * n
    return out
def bob(frames, amp, period):
    import math
    return [(p, dx, dy + round(amp * math.sin(2 * math.pi * i / period))) for i, (p, dx, dy) in enumerate(frames)]
I, B = "p1_1", "p10_2"   # B: the level-headed breath pose (the old inhale pose looked upward)
CLIPS = {
 "Idle": dict(fps=10, loop=True, frames=seq((I, 3), ("p1_1s", 1), ("p1_1b", 2), ("p1_1w", 4), ("p1_1b", 2), ("p1_1s", 1), (I, 3)), events={}),   # P07 approved idle (src/tests/p07/astraIdle.test.ts locks head and ground to the neutral frame); life comes from the procedural sway of the hair below the head and the hem
 "Run": dict(fps=14, loop=True, frames=seq(*[(f"p2_{i}", 1) for i in range(1, 9)]), events={"foot_contact_near": 0, "foot_contact_far": 4}),
 "Strike": dict(fps=16, loop=False, frames=seq((I, 1), ("p11_1", 1), ("p3_1", 1), ("p11_2", 1), ("p3_2", 1, 0, -1), ("p11_3", 1, 2, 0), ("p3_3", 2, 3, 0), ("p11_4", 1), ("p3_4", 2), (I, 3)), events={"anticipation_start": 1, "impact": 5, "recover_start": 8, "interruptible_from": 11}),
 "CastQ": dict(fps=20, loop=False, frames=seq((I, 1), ("p11_5", 1), ("p3_5", 2), ("p11_6", 1), ("p3_6", 2), ("p3_6", 1, 0, -2), ("p3_7", 1, 0, 1), ("p3_7", 4, 0, 0), ("p3_7", 1, 1, 0), ("p11_7", 1), ("p3_8", 2), ("p3_8", 1, 0, -1), ("p11_8", 2), (I, 4)), events={"gather_start": 0, "raise": 5, "hold": 9, "hold_end": 12, "release": 8, "recover_start": 18, "interruptible_from": 21}),
 "CastE": dict(fps=20, loop=False, frames=seq(("p12_1", 1), ("p4_1", 1), ("p12_2", 1), ("p4_2", 1), ("p12_3", 1), ("p4_3", 4), ("p4_3", 2, 0, -1), ("p12_4", 1), ("p4_4", 4), ("p4_4", 3, 0, 1), (B, 3), (I, 4)), events={"gather_start": 0, "release": 4, "recover_start": 18, "interruptible_from": 22}),
 "CastR": dict(fps=20, loop=False, frames=seq((I, 1), ("p12_5", 1), ("p4_5", 3), ("p12_6", 1), ("p4_6", 6), ("p12_7", 1), ("p4_7", 4), ("p4_7", 3, 0, 1), ("p4_8", 4), (I, 4)), events={"gather_start": 0, "release": 6, "hold": 7, "hold_end": 11, "recover_start": 20, "interruptible_from": 24}),
 "Ult": dict(fps=18, loop=False, frames=seq(("p15_1", 2), ("p5_1", 1, 0, -2), ("p15_2", 1, 0, -3), ("p15_2", 1, 0, -4), ("p5_2", 2, 0, -5), ("p15_3", 1, 0, -7), ("p5_3", 1, 0, -8), ("p15_4", 2, 0, -9), ("p5_3", 1, 0, -9), ("p15_5", 2, 0, -9), ("p5_3", 1, 0, -9), ("p15_6", 1, 0, -5), ("p5_4", 2, 0, 0), ("p15_7", 4), ("p15_8", 2), (B, 2), (I, 2)), events={"gather_start": 0, "release": 8, "hold": 9, "hold_end": 14, "recover_start": 22, "interruptible_from": 25}),
 "Dash": dict(fps=22, loop=False, frames=seq(("p10_5", 1), ("p1_5", 1, 0, 1), ("p10_6", 1, 0, -1), ("p1_6", 1, 0, -3), ("p1_6", 1, 0, -4), ("p10_7", 1, 0, -3), ("p10_7", 1, 0, -2), ("p10_8", 1, 0, 1), ("p10_8", 1), ("p10_5", 1)), events={"anticipation_start": 0, "burst_start": 2, "travel_end": 6, "recover_start": 7}),
 "Hurt": dict(fps=20, loop=False, frames=seq(("p1_3", 1), ("p1_3", 1, 0, -1), ("p1_3", 1), ("p1_4", 1), ("p1_4", 2, 0, 1), ("p1_4", 1, 0, 2), ("p12_8", 1, 0, 1), (B, 1, 0, 1), (B, 1), ("p10_1", 1), (I, 1)), events={"impact": 0, "interruptible_from": 8}),
 "Death": dict(fps=14, loop=False, frames=seq(("p5_5", 2), ("p9_1", 2), ("p9_2", 2), ("p5_6", 1), ("p5_7", 1), ("p9_3", 2), ("p9_4", 1), ("p5_8", 7)), events={"hit": 0, "ground_contact": 7, "settled": 11}, terminal="hold_last_frame"),
 "Victory": dict(fps=10, loop=True, frames=bob(seq(("p1_8", 3), ("p13_2", 3), ("p9_7", 2), ("p9_8", 3), ("p13_3", 3), ("p13_1", 2)), 1, 16), events={}),
 "Walk": dict(fps=9, loop=True, frames=seq(*[(f"p8_{i}", 1) for i in range(1, 9)]), events={"foot_contact_near": 0, "foot_contact_far": 4}),
 "RunStrike": dict(fps=14, loop=True, frames=seq(*[(f"p7_{i}", 1) for i in range(1, 9)]), events={"foot_contact_near": 0, "foot_contact_far": 4}),
 "Fly": dict(fps=10, loop=True, frames=seq(("p14_1", 2, 0, -2), ("p14_2", 1, 0, -3), ("p14_3", 2, 0, -4), ("p14_4", 1, 0, -4), ("p14_5", 2, 0, -3), ("p14_6", 1, 0, -2), ("p14_7", 2, 0, -1), ("p14_8", 1, 0, -1)), events={}),
 "Fuse": dict(fps=16, loop=False, frames=seq(("p13_6", 2), ("p6_5", 3), ("p6_6", 4, 0, -1), ("p13_7", 2, 0, -3), ("p6_7", 6, 0, -6), ("p6_8", 3, 0, -3), ("p13_8", 2, 0, -1), (I, 2)), events={"gather_start": 0, "fuse_commit": 11, "interruptible_from": 22}),
}
# Transform: frames before form_commit use the PREVIOUS form's costume (prev poses), the commit frame and after use this form's
TRANSFORM = dict(fps=14, loop=False, pre=seq(("p6_1", 3), ("p13_4", 2), ("p6_2", 2), ("p6_2", 2, 0, -2), ("p6_3", 2, 0, -5)), post=seq(("p6_3", 2, 0, -6), ("p6_3", 2, 0, -5), ("p13_5", 2, 0, -3), ("p6_4", 3, 0, -1), ("p6_4", 2), (I, 3)),
                 events=lambda pre: {"anticipation_start": 0, "gather_start": 3, "release_start": pre - 2, "form_commit": pre, "reveal_hold": pre + 3, "interruptible_from": pre + 8})
# procedural hair / hem sway (sway.py): whole wave cycles per loop of these clips
SWAY_CYCLES = {"Idle": 2, "Victory": 2, "Fly": 1, "Fuse": 3}
SWAY_STRENGTH = {"Idle": 1.6}
# where the hair zone starts (share of the figure height); Idle leaves the head untouched (P07 lock on the top 22%)
SWAY_HAIR_FROM = {"Idle": 0.26}
