import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD } from '../../legends/content/cards';
import INSETS from '../../legends/content/frameInsets.json';
import { frameOf } from '../../legends/ui/Card';

const file = (n: string) => `public/art/legends/b53/${n}.webp`;
describe('B53 card frame family', () => {
  it('every card wears one of nine frames whose art and window insets exist', () => {
    const used = new Set<string>();
    for (const c of Object.values(CARD)) {
      const k = frameOf(c);
      used.add(k);
      expect(INSETS, c.id).toHaveProperty(k);
      expect(existsSync(`public/art/legends/living/cf_${k}.webp`), `${c.id} -> cf_${k}`).toBe(true);
    }
    expect([...used].sort()).toEqual(
      ['awakened', 'champion', 'deliberate', 'familiar', 'field', 'overdrive', 'reactive', 'relic', 'unit'].sort(),
    );
  });
  it('kind and timing pick the frame; rarity never changes the silhouette', () => {
    const by = (kind: string, timing?: string) => Object.values(CARD).find(c => c.kind === kind && (!timing || c.timing === timing))!;
    expect(frameOf(by('technique', 'reactive'))).toBe('reactive');
    expect(frameOf(by('technique', 'deliberate'))).toBe('deliberate');
    expect(frameOf(by('form'))).toBe('awakened');
    expect(frameOf(by('overdrive'))).toBe('overdrive');
    expect(frameOf(by('fracture'))).toBe('field');
    const units = Object.values(CARD).filter(c => c.kind === 'unit');
    expect(new Set(units.map(frameOf)).size).toBe(1);
  });
  it('the two card backs, Core vessels, status, resource, action, node and slot emblems are all present', () => {
    const names = [
      'back_you',
      'back_foe',
      'core_you',
      'core_foe',
      'ly_clouds',
      'tile_duel',
      'tile_paths',
      'tile_online',
      ...['barrier', 'ward', 'breach', 'guard', 'ash', 'trace', 'oath', 'tired', 'relic', 'overdrive'].map(n => `st_${n}`),
      ...['energy', 'reserve', 'shard', 'glint', 'socket', 'core'].map(n => `rs_${n}`),
      ...['attack', 'block', 'react', 'pass', 'confirm', 'cancel'].map(n => `ac_${n}`),
      ...['common', 'rare', 'epic', 'champion'].map(n => `ra_${n}`),
      ...['duel', 'elite', 'cache', 'shrine', 'rest', 'boss', 'shop', 'unknown'].map(n => `nd_${n}`),
      ...['unit', 'relic', 'field', 'fused'].map(n => `sl_${n}`),
    ];
    for (const n of names) expect(existsSync(file(n)), n).toBe(true);
  });
});
