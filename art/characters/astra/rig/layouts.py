"""Rest layouts (joints + part attachments) per view and form. Coordinates: native px, y DOWN, ground (0, 0) between the feet.
A part spec: name (image key), key (animation handle, defaults to name), joint, pivot (fraction of the image on the joint), z (draw order), dx/dy (offset in the joint's frame), flip, scale, shade, rot."""
from puppet import Rig, load_parts

def joints(view):
    if view == "east":
        return {"root": (None, (0, 0)), "pelvis": ("root", (0, -76)), "spine": ("pelvis", (0, -94)), "neck": ("spine", (2, -126)), "hair": ("neck", (0, -142)),
          "sh_a": ("spine", (1, -117)), "el_a": ("sh_a", (3, -92)), "wr_a": ("el_a", (4, -68)), "sh_b": ("spine", (-1, -118)), "el_b": ("sh_b", (1, -93)), "wr_b": ("el_b", (2, -68)),
          "hip_a": ("pelvis", (3, -78)), "kn_a": ("hip_a", (4, -44)), "an_a": ("kn_a", (4, -20)), "hip_b": ("pelvis", (-3, -78)), "kn_b": ("hip_b", (-2, -44)), "an_b": ("kn_b", (-2, -20)),
          "ct_a": ("pelvis", (-5, -88)), "ct_b": ("pelvis", (-9, -88))}
    return {"root": (None, (0, 0)), "pelvis": ("root", (0, -76)), "spine": ("pelvis", (0, -94)), "neck": ("spine", (0, -126)), "hair": ("neck", (0, -142)),
      "sh_a": ("spine", (-20, -117)), "el_a": ("sh_a", (-23, -92)), "wr_a": ("el_a", (-25, -68)), "sh_b": ("spine", (20, -117)), "el_b": ("sh_b", (23, -92)), "wr_b": ("el_b", (25, -68)),
      "hip_a": ("pelvis", (-9, -78)), "kn_a": ("hip_a", (-10, -44)), "an_a": ("kn_a", (-10, -20)), "hip_b": ("pelvis", (9, -78)), "kn_b": ("hip_b", (10, -44)), "an_b": ("kn_b", (10, -20)),
      "ct_a": ("pelvis", (-13, -88)), "ct_b": ("pelvis", (13, -88))}

def parts(view, form):
    P = lambda name, joint, pivot, z, **k: dict(name=name, joint=joint, pivot=pivot, z=z, **k)
    e, n = view == "east", view == "north"; fb = not e   # south / north: the b side is the mirrored limb; east: the far limb is the same part, shaded and behind
    L = []
    zb = 2 if not e else 1.2   # legs
    L += [P("thigh", "hip_a", (0.5, 0.08), 2), P("shin", "kn_a", (0.5, 0.05), 2.1), P("boot", "an_a", (0.45, 0.1), 2.2)]
    L += [P("thigh", "hip_b", (0.5, 0.08), zb, flip=fb, shade=0.0 + (1 if not e else 0.8), key="thigh_b"), P("shin", "kn_b", (0.5, 0.05), zb + 0.1, flip=fb, shade=1 if not e else 0.8, key="shin_b"), P("boot", "an_b", (0.55 if fb else 0.45, 0.1), zb + 0.2, flip=fb, shade=1 if not e else 0.8, key="boot_b")]
    L += [P("hips", "pelvis", (0.5, 0.3), 5), P("torso", "spine", (0.5, 0.94), 6)]
    arm_z = 7 if not e else 7
    L += [P("upper_arm", "sh_a", (0.5, 0.1), arm_z), P("forearm", "el_a", (0.5, 0.08), arm_z + 0.1), P("hand", "wr_a", (0.5, 0.06), arm_z + 0.2)]
    L += [P("upper_arm", "sh_b", (0.5, 0.1), arm_z if not e else 4.5, flip=fb, shade=1 if not e else 0.78, key="upper_arm_b"), P("forearm", "el_b", (0.5, 0.08), (arm_z if not e else 4.5) + 0.1, flip=fb, shade=1 if not e else 0.78, key="forearm_b"), P("hand", "wr_b", (0.5, 0.06), (arm_z if not e else 4.5) + 0.2, flip=fb, shade=1 if not e else 0.78, key="hand_b")]
    L += [P("head", "neck", (0.5 if not e else 0.42, 0.92), 9)]
    hair_z = 0 if not n else 8   # on the back view the hair falls over the back
    hp = (0.5, 0.06) if not e else (0.72, 0.06)
    if form == "base":
        L += [P("hair_back", "hair", hp, hair_z, scale=0.9), P("coat_tail_l", "ct_a", (0.55, 0.0), 1 if not n else 5.5), P("coat_tail_r", "ct_b", (0.45, 0.0), 1 if not n else 5.5)]
        if e: L = [q for q in L if q["name"] != "coat_tail_r"]
    elif form == "dom":
        L += [P("hair_back", "hair", hp, hair_z, scale=0.9), P("coat_tail_l", "ct_a", (0.55, 0.0), 1 if not n else 5.5), P("coat_tail_r", "ct_b", (0.45, 0.0), 1 if not n else 5.5)]
        if e: L = [q for q in L if q["name"] != "coat_tail_r"]
        L += [P("halo", "hair", (0.5, 0.5), 10, dy=-4, key="halo"), P("shard_sh_a", "spine", (0.5, 0.5), 8, dx=-30 if not e else -8, dy=-30, key="sh_shard_a"), P("shard_sh_b", "spine", (0.5, 0.5), 8, dx=30 if not e else 12, dy=-30, key="sh_shard_b"), P("shard_waist", "pelvis", (0.5, 0.5), 5.2, dx=0 if not e else 8, dy=8, key="waist_shard")]
    else:
        L += [P("hair_back", "hair", hp, hair_z, scale=0.9), P("mantle_l", "pelvis", (0.7, 0.04), 1 if not n else 5.5, dx=-12, dy=-12), P("mantle_r", "pelvis", (0.3, 0.04), 1 if not n else 5.5, dx=12, dy=-12)]
        if e: L = [q for q in L if q["name"] != "mantle_r"]
        L += [P("hair_arc_l", "hair", (0.9, 0.12), 0.5, dx=-6, key="arc_l"), P("hair_arc_r", "hair", (0.1, 0.12), 0.5, dx=6, key="arc_r"), P("shard_long", "pelvis", (0.5, 0.0), 1.5, dy=20, key="shard_long")]
        if e: L = [q for q in L if q["name"] != "hair_arc_r"]
        L += [P("halo", "neck", (0.5, 0.5), -2, dy=-34, key="halo"), P("crown_spike", "hair", (0.5, 0.9), 10, dy=-4, key="crown"), P("pauldron_l", "spine", (0.5, 0.5), 8, dx=-30 if not e else -4, dy=-26, key="pl"), P("pauldron_r", "spine", (0.5, 0.5), 8, dx=30 if not e else 8, dy=-26, key="pr"),
              P("shard_a", "pelvis", (0.5, 0.5), 5.2, dx=-24, dy=6, key="shard_a"), P("shard_b", "pelvis", (0.5, 0.5), 5.2, dx=24, dy=4, key="shard_b"), P("shard_c", "spine", (0.5, 0.5), 8, dx=-34, dy=-4, key="shard_c"), P("shard_d", "spine", (0.5, 0.5), 8, dx=34, dy=-6, key="shard_d")]
    return L
def make(view, form):
    return Rig(joints(view), parts(view, form), load_parts(view, form))
