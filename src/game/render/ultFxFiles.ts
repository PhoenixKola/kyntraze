/** The picture set of an ultimate: one file per part in art/fx/p03/ult-<hero>/. */
export const ULT_FX = ['sigil', 'beam', 'impact', 'pillar', 'slash', 'orb', 'shard', 'nova'] as const;
export const ultFxFolder = (hero: string) => `ult-${hero}`;
