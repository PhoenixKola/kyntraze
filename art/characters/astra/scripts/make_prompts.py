"""Writes the ImageGen prompts for ASTRA's parts sheets: python make_prompts.py <form: base|dom|emp> <view: south|east|north>.
Output: <view>/source/<form>/astra-<form>-<view>-s<N>-prompt.txt. Attachments at run time: Kai style ref, the form's turnaround (identity)."""
import os, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRE = ("Pixel-art PARTS SHEET for a 2D cutout (paper-doll) game rig. Attached: (1) the existing game hero KAI magnified 6x with nearest-neighbour (style and scale reference: chunky pixel blocks, thin dark outline, 3-4 tone cel shading, limited palette, no anti-aliasing); "
       "(2) ASTRA's approved pixel-art turnaround for this form (identity: face, hair, costume, palette). Draw the listed body pieces of ASTRA in the SAME pixel-block size and scale as in her turnaround, in the {view_desc} view, "
       "all as separate complete objects on flat solid magenta #ff00ff with generous clear gaps, none touching or overlapping, nothing cropped. Limbs straight and vertical with round overlapping joint caps at both ends, seams hidden under cuffs and belts. "
       "Keep the exact costume design, colours (ivory, antique gold, dark graphite, thin teal) and details of the turnaround for this form. Chunky pixel blocks, no finer detail, no anti-aliasing, no gradients. No grid, labels, text, shadows, duplicates, watermark. Pieces: ")
VIEW = {"south": "SOUTH (three-quarter front, same as the turnaround's left figure)", "east": "EAST (pure side profile facing right, same as the turnaround's middle figure)", "north": "NORTH (back view, same as the turnaround's right figure)"}
SHEETS = {
 "base": [
  "1 HEAD with her hair, face, gold crescent hair clasp and pale streak, and a short neck stub; 2 HAIR_BACK: the long dark wavy hair mass that hangs behind her shoulders (no face), top edge flat so it sits behind the head.",
  "1 TORSO: the layered ivory-and-graphite coat top with the crossing ivory sash and gold-edged collar (no arms, no legs, no skirt); 2 HIPS: the belt with the gold ring clasp, the top of the dark trousers and the short front skirt of the coat.",
  "1 COAT_TAIL_LEFT and 2 COAT_TAIL_RIGHT: the long asymmetric ivory split coat tails with gold edging and teal lining, each hanging straight down as its own piece; 3 PAULDRON: one round graphite shoulder armor plate with gold trim.",
  "1 UPPER_ARM: the ivory puffed sleeve with a round shoulder joint cap, straight; 2 FOREARM: the sleeve end with the gold-banded graphite bracer, straight; 3 HAND: a relaxed open hand with fingers slightly curled, pointing down; 4 CRESCENT: one single golden crescent blade, tall, with a small gold boss.",
  "1 THIGH: dark fitted trousers, straight, round caps; 2 SHIN: trouser leg with the boot top band, straight; 3 BOOT: the graphite boot with gold bands, side-on toe pointing right-forward.",
 ],

 "dom": [
  "1 HEAD with her silver-white hair with deep teal tips, face, gold crescent hair clasp and the angular gold crown ornament, and a short neck stub; 2 HAIR_BACK: the long silver-white wavy hair mass with teal tips, drifting upward and outward as if gravity is altered (no face), top edge flat so it sits behind the head.",
  "1 TORSO: the ivory-and-graphite crossing-sash coat top with gold-edged collar and small graphite shoulder bases (no arms, no legs, no skirt); 2 HIPS: the belt with the gold ring clasp, the top of the dark trousers and the overlapping segmented graphite-and-gold waist mantle plates; 3 HALO: a thin gold orbit ring seen as a flat ellipse.",
  "1 COAT_TAIL_LEFT and 2 COAT_TAIL_RIGHT: the long ivory split coat tails with gold edging and teal lining, each hanging straight down as its own piece; 3 SHOULDER_SHARD_A and 4 SHOULDER_SHARD_B: two floating separated graphite shoulder armor pieces with gold trim, each a curved plate; 5 WAIST_SHARD: one floating separated graphite waist armor plate.",
  "1 UPPER_ARM: the ivory puffed sleeve with a round joint cap, straight; 2 FOREARM: the gold-banded graphite bracer, straight; 3 HAND: an open palm hand, fingers relaxed, pointing down; 4 CRESCENT: one small golden crescent blade with a pale ivory edge; 5 CRESCENT_B: another small golden crescent, slightly different size.",
  "1 THIGH: dark fitted trousers, straight, round caps; 2 SHIN: trouser leg with the boot top band, straight; 3 BOOT: graphite boot with gold bands, toe pointing right-forward, slightly pointed down as if hovering.",
 ],
 "emp": [
  "1 HEAD with her radiant molten-gold hair, face, gold crescent hair clasp and the tall gold crown spike ornament, and a short neck stub; 2 HAIR_BACK: the gold hair mass hanging behind the shoulders fading to ivory-white with teal glints (no face), top edge flat.",
  "1 HAIR_ARC_LEFT and 2 HAIR_ARC_RIGHT: two very long weightless flowing gold-to-ivory hair streamers with teal glints, each a wide sweeping arc shape drawn as its own piece; 3 TORSO: the celestial graphite chest armor with gold edging and cream inlay, high collar, shoulder bases (no arms, no legs, no skirt).",
  "1 HIPS: the graphite-and-gold hip armor with the gold ring clasp and upper leg armor; 2 MANTLE_LEFT and 3 MANTLE_RIGHT: the split floating ivory cloth mantle halves with gold edging and teal lining, each hanging as its own piece; 4 CODPIECE_SHARD: a long pointed graphite-and-gold armor shard.",
  "1 SHARD_A, 2 SHARD_B, 3 SHARD_C, 4 SHARD_D: four different floating pointed graphite-and-gold armor shards of different sizes; 5 PAULDRON_L and 6 PAULDRON_R: two large floating winged graphite shoulder armor pieces with gold trim.",
  "1 HALO: the large broken asymmetric monumental gold halo ring, a ring with a gap, drawn as a flat ring with segmented teal inlay; 2 CRESCENT_A, 3 CRESCENT_B, 4 CRESCENT_C: three golden crescent blades of different sizes with ivory edges; 5 CROWN_SPIKE: the tall gold crown spike with its small ring.",
  "1 UPPER_ARM: sleeve with armor bands, straight, round joint cap; 2 FOREARM: gold-banded graphite armored bracer, straight; 3 HAND: an open hand with fingers extended, pointing down; 4 THIGH: graphite armored legging with gold inlay, straight; 5 SHIN: armored shin, straight; 6 BOOT: pointed graphite boot with gold edge, toe pointing down as if floating.",
 ],
}
if __name__ == "__main__":
    form, view = sys.argv[1], sys.argv[2]; d = os.path.join(HERE, view, "source", form); os.makedirs(d, exist_ok=True)
    for i, s in enumerate(SHEETS[form], 1):
        open(os.path.join(d, f"astra-{form}-{view}-s{i}-prompt.txt"), "w", encoding="utf8").write(PRE.format(view_desc=VIEW[view]) + s)
    print("wrote", len(SHEETS[form]), "prompts in", d)
