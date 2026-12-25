import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD } from '../../legends/content/cards';
import FITS from '../../legends/content/living.json';
import { FORMS, FUSION_IDS, PAINTED, formArtUrl, fusionIdOf } from '../../presentation/forms/forms';

const art = (n: string) => existsSync(`public/art/legends/${n}.webp`),
  FIT = FITS as unknown as Record<string, number[]>;
const HEROES = ['kai', 'ren', 'sora', 'vex', 'astra'];
/** B4 of the UI overhaul: units stand on the table as their own painted card, never as a borrowed sprite */
describe('Legends living cards', () => {
  const units = Object.values(CARD).filter(c => c.atk !== undefined);
  it('every card with attack and health has its painting, its cut-out figure and a place to stand', () => {
    expect(units.length).toBeGreaterThan(60);
    for (const c of units) {
      const id = c.base ?? c.id;
      expect(art(`cards/${id}`), `${c.id} painting`).toBe(true);
      expect(art(`living/${id}`), `${c.id} figure`).toBe(true);
      expect(FIT[id], `${c.id} fit`).toHaveLength(3);
    }
  });
  it('figures fill their card and stay inside the lane', () => {
    for (const [id, [size, x, y]] of Object.entries(FIT)) {
      expect(size, id).toBeGreaterThanOrEqual(140);
      expect(size, id).toBeLessThanOrEqual(230);
      expect(Math.abs(x), id).toBeLessThan(40);
      expect(Math.abs(y), id).toBeLessThan(60);
    }
  });
  it('a grown companion has a painting and a figure for both later stages', () => {
    for (const h of HEROES)
      for (const s of [2, 3]) {
        const id = `${h}_beast_s${s}`;
        expect(art(`cards/${id}`), id).toBe(true);
        expect(art(`living/${id}`), id).toBe(true);
        expect(FIT[id], id).toHaveLength(3);
      }
  });
  it('every frame exists for both sides, every rarity has its gem, every hero has an awakened table', () => {
    for (const k of ['unit', 'epic', 'champion', 'awakened'])
      for (const s of ['', '_foe']) expect(art(`living/uf_${k}${s}`), k + s).toBe(true);
    for (const r of new Set(Object.values(CARD).map(c => c.rarity))) expect(art(`living/gem_${r}`), r).toBe(true);
    for (const h of HEROES) expect(art(`table/table_${h}_up`), h).toBe(true);
    expect(art('table/tb_skull')).toBe(true);
  });
  it('each fusion has its own painted moment, named like its card', () => {
    expect(FUSION_IDS).toHaveLength(5);
    for (const h of HEROES) {
      const id = fusionIdOf(h)!,
        f = PAINTED[id];
      expect(f.hero).toBe(h);
      expect(f.stage).toBe(0);
      expect(CARD[`${h}_od`].name).toBe(`${f.name.join(' ')} ${f.who}`);
      for (const p of ['hero', 'back'] as const) expect(existsSync(`public${formArtUrl(id, p)}`), `${id}-${p}`).toBe(true);
    }
    expect(Object.keys(FORMS)).not.toContain('kaiod');
    expect(fusionIdOf('nobody')).toBeNull();
  });
});
