import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drillConfig } from '../../arena/core/drills';
import { Match } from '../../arena/core/sim';
import { putSpot, takeSpot } from '../../arena/core/spot';
import { NO_INPUT } from '../../arena/core/types';
import { CLIP_ALIAS, type Clip } from '../../arena/presentation/assets';
import { DEFAULT_BINDINGS, type Bindings } from '../../arena/presentation/input';
import { blankProfile, exportProfile, parseProfile } from '../../arena/save/save';

/** the keys a save from before the slide holds */
const before: Partial<Bindings> = { ...DEFAULT_BINDINGS, pass: ['Mouse2', 'KeyK'], ping: ['KeyC'] };
delete before.slide;
const load = (keys: Partial<Bindings>) => {
  const raw = JSON.parse(exportProfile(blankProfile()));
  (raw.profile ?? raw).settings.bindings = keys;
  const r = parseProfile(JSON.stringify(raw));
  if (!r.ok) throw new Error(r.why);
  return r.profile.settings.bindings;
};

describe('keys of older saves', () => {
  it('untouched keys become the new ones', () => {
    expect(load(before)).toEqual(DEFAULT_BINDINGS);
  });
  it('keys chosen by the player stay, and nothing shares a key', () => {
    const k = load({ ...before, pass: ['KeyT'], ping: ['KeyC'], dash: ['KeyZ'] });
    expect(k).toMatchObject({ pass: ['KeyT'], dash: ['KeyZ'] });
    expect(k.slide[0]).toBe('Mouse2');
    const all = Object.values(k).flat();
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('a remembered moment in the sky', () => {
  it('puts player and core back up there', () => {
    const m = new Match(drillConfig(null, 'kai', 7, 'aetherfall'));
    const still = () => m.step(m.players.map(() => NO_INPUT));
    for (let i = 0; i < 600 && m.phase !== 'live'; i++) still();
    const p = m.players.find(q => q.human)!;
    Object.assign(p, { air: 2, alt: 1 });
    Object.assign(m.core, { deck: 1, alt: 1 });
    const s = takeSpot(m)!;
    Object.assign(p, { air: 0, alt: 0 });
    Object.assign(m.core, { deck: 0, alt: 0 });
    putSpot(m, s);
    expect([p.air, p.alt, m.core.deck, m.core.alt]).toEqual([2, 1, 1, 1]);
  });
});

describe('the moves are drawn for everyone', () => {
  const sets = ['kai', 'ren', 'sora', 'vex', 'astra'].flatMap(h => [h, `${h}-f1`, `${h}-f2`, ...(h === 'kai' ? ['kai-f3'] : [])]);
  it.each(sets)('%s has a picture of its own for every new move, from every side', set => {
    for (const dir of ['east', 'west', 'north', 'south']) {
      const at = `public/art/${set}/${dir}`,
        clips = JSON.parse(readFileSync(`${at}/manifest.json`, 'utf8')).animations;
      for (const c of ['Slide', 'Down', 'Rise', 'Hover', 'Soar', 'Fall', 'Plunge', 'Slam'] as Clip[]) {
        const found = (CLIP_ALIAS[c] ?? []).filter(a => /^(Ar|Fly)/.test(a)).find(a => clips[a]);
        expect(found, `${dir} ${c}`).toBeTruthy();
        expect(existsSync(`${at}/${clips[found!].sheet}`), `${dir} ${c}`).toBe(true);
      }
    }
  });
});
