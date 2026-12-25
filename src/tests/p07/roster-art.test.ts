import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ultIcon } from '../../b22/artIcons';
import { CHARACTER_IDS } from '../../characters/catalog';
import { PAINTED_HEROES } from '../../characters/painted';
import { ULT_FX } from '../../game/render/ultFxFiles';

describe('every hero has the pictures the shared screens ask for', () => {
  it.each(CHARACTER_IDS)('%s has an ultimate icon', hero => {
    expect(existsSync(`public/${ultIcon(hero)}`), ultIcon(hero)).toBe(true);
  });
  it.each(PAINTED_HEROES)('%s has the whole painted set', hero => {
    const files = [
      `art/arena/star/${hero}.webp`,
      `art/legends/table/table_${hero}.webp`,
      `art/tactics/fx/hit_${hero}.webp`,
      ...ULT_FX.map(n => `art/fx/p03/ult-${hero}/${n}.png`),
    ];
    expect(files.filter(f => !existsSync(`public/${f}`))).toEqual([]);
  });
});
