import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERO_FX_GROUPS, rushAssetPlan, type HeroFxGroup } from '../../game/assetPlan';
import { HERO_IDS } from '../../content/heroes';

const GROUPS = Object.keys(HERO_FX_GROUPS) as HeroFxGroup[];
const owned = (h: string) => GROUPS.filter(g => HERO_FX_GROUPS[g].owner === h).sort();

describe('P01 C: Rush asset plan', () => {
  it('every exclusive group belongs to a shipped hero', () => {
    for (const g of GROUPS) expect(HERO_IDS).toContain(HERO_FX_GROUPS[g].owner);
  });
  it.each(HERO_IDS)("a %s solo run loads exactly that hero's exclusive groups", h => {
    expect([...rushAssetPlan([h])].sort()).toEqual(owned(h));
  });
  it('an Astra-only run loads no legacy exclusive effects, only her own Pass E plates', () => {
    expect([...rushAssetPlan(['astra'])]).toEqual(['astraVfx']);
  });
  it.each(HERO_IDS.flatMap(a => HERO_IDS.map(b => [a, b] as const)))('co-op %s + %s loads the union of both owners', (a, b) => {
    expect([...rushAssetPlan([a, b])].sort()).toEqual([...new Set([...owned(a), ...owned(b)])].sort());
  });
  it('a four-player online room loads every group its players own and no other', () => {
    expect([...rushAssetPlan(['ren', 'astra', 'vex', 'ren'])].sort()).toEqual([...owned('ren'), ...owned('astra'), ...owned('vex')].sort());
  });
  it('BootScene gates every exclusive group on the plan', () => {
    const src = readFileSync(new URL('../../game/scenes/BootScene.ts', import.meta.url), 'utf8');
    for (const g of GROUPS) expect(src, g).toContain(`this.plan.has('${g}')`);
    for (const loader of [
      'KK_FX',
      'B32_FX',
      'SERA_FX',
      'ASH_FX',
      'ECL_NAMES',
      'KP_NAMES',
      'VX_NAMES',
      'EV_NAMES',
      'SP_NAMES',
      'RF_NAMES',
      'KO_NAMES',
      'INC_NAMES',
      'DRAGON_NAMES',
    ]) {
      const line = src.split('\n').find(l => l.includes(`${loader}.forEach`));
      expect(line, loader).toMatch(/if \(this\.plan\.has\('/);
    }
  });
});
