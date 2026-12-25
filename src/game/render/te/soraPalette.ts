export const GY = 12,
  BODY = -10;
export const EDGE = [0x5cc8ff, 0x4a86ff, 0xf2a8d8] as const,
  HOT = [0xd8f4ff, 0xb4e0ff, 0xfff0fa] as const,
  DEEP = [0x0c2a5a, 0x0a1c4a, 0x2a1a44] as const,
  RING = [0x8ad6ff, 0x7aa8ff, 0xf4a6dc] as const;
export const ang = (dx: number, dy: number) => Math.atan2(dy, dx);
export const BAND = ['b_lance', 'f1_beam', 'f2_lance'] as const,
  ORB = ['b_orb', 'f1_orb', 'f2_node'] as const,
  BURST = ['b_burst', 'f1_burst', 'f2_burst'] as const,
  LENS = ['b_lens', 'f1_lens', 'f2_lens'] as const,
  SHARD = ['b_shard', 'f1_shards', 'f2_feather'] as const;
