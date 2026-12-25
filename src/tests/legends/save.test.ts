import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { KITS, SHOWS } from '../../legends/presentation/kits';
import { MANTLE, REVEAL, fxFiles } from '../../tactics/presentation/choreo';
import { ART } from '../../legends/content/artList';
import { CARD, CARDS } from '../../legends/content/cards';
import { FORMS } from '../../legends/content/champions';
import { ALL_DECKS, deckCards } from '../../legends/content/decks';
import { QA_KEY, SAVE_KEY, UNLOCK_ALL_KEY, activeKey, blankSave, loadSave, writeSave, type KV } from '../../legends/save/save';
import { FOE_ART } from '../../tactics/presentation/foeArt';

const mem = (): KV & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: k => {
      map.delete(k);
    },
  };
};
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Legends save', () => {
  it('has its own keys, and ?unlock=all its own store', () => {
    expect(activeKey()).toBe(SAVE_KEY);
    expect([SAVE_KEY, UNLOCK_ALL_KEY, QA_KEY].every(k => k.startsWith('kyntraze-legends-'))).toBe(true);
    vi.stubGlobal('location', { search: '?unlock=all' });
    expect(activeKey()).toBe(UNLOCK_ALL_KEY);
  });
  it('round-trips, repairs bad values, falls back to the backup and survives corruption', () => {
    const kv = mem();
    writeSave(kv, { ...blankSave(), deck: 'ren' }, SAVE_KEY);
    writeSave(kv, { ...blankSave(), deck: 'ren', record: { wins: 2, losses: 1, draws: 0 } }, SAVE_KEY);
    expect(loadSave(kv, SAVE_KEY).record.wins).toBe(2);
    kv.setItem(SAVE_KEY, '{');
    expect(loadSave(kv, SAVE_KEY).deck).toBe('ren');
    expect(loadSave(mem(), SAVE_KEY)).toEqual(blankSave());
    kv.setItem(SAVE_KEY, JSON.stringify({ v: 1, deck: 'zz', record: { wins: -4 }, settings: { speed: 'warp' } }));
    expect(loadSave(kv, SAVE_KEY)).toMatchObject({ deck: 'kai', record: { wins: 0 }, settings: { speed: 'normal' } });
    expect(loadSave(kv, SAVE_KEY).opponent).toBe('random');
    expect([...kv.map.keys()].some(k => k.endsWith('.quarantine'))).toBe(true);
    expect([...kv.map.keys()].every(k => k.startsWith(SAVE_KEY))).toBe(true);
  });
  it('leaves every card playable from the start, so unlock-all has no card to withhold', () => {
    const used = new Set(ALL_DECKS.flatMap(deckCards));
    for (const c of CARDS) expect(used.has(c.id), c.id).toBe(true);
  });
});
describe('Legends assets', () => {
  it('lists only illustrations that exist, and gives every unit card and champion state real sprite sheets', () => {
    for (const name of ART) expect(existsSync(`public/art/legends/${CARD[name] ? `cards/${name}` : name}.webp`), name).toBe(true);
    for (const c of [...CARDS, ...FORMS]) {
      const a = c.actor;
      if (!a) continue;
      if (a.kind === 'foe' && (a as { own?: boolean }).own) continue;
      if (a.kind === 'foe') {
        expect(FOE_ART[a.art], c.id).toBeTruthy();
        expect(existsSync(`public/art/tactics/foe/${a.art}.webp`)).toBe(true);
      } else if (a.kind === 'familiar') expect(existsSync(`public/art/fam/${a.art}_f0.webp`), c.id).toBe(true);
      else
        for (const side of ['east', 'west']) {
          const dir = `public/art/${a.hero}${c.stage ? `-f${c.stage}` : ''}/${side}`,
            m = JSON.parse(readFileSync(`${dir}/manifest.json`, 'utf8')) as { animations: Record<string, { sheet: string }> };
          for (const clip of ['Idle', 'Run', 'Hurt', 'Death', 'Sphere', KITS[c.id].clip]) {
            const AL: Record<string, string[]> = { BasicPunch: ['Strike'], Beam: ['CastE'], Sphere: ['CastR', 'CastQ'] },
              an = m.animations[clip] ?? (AL[clip] ?? []).map(n => m.animations[n]).find(Boolean);
            expect(an, `${c.id} ${side} ${clip}`).toBeTruthy();
            expect(existsSync(`${dir}/${an.sheet}`)).toBe(true);
          }
        }
      if (c.kind === 'form' || c.kind === 'overdrive' || c.kind === 'champion') {
        const r = REVEAL[c.hero!][c.stage!];
        for (const [, path] of fxFiles(KITS[c.id].fx).concat(
          fxFiles(r.burst),
          fxFiles(r.ground),
          c.kind === 'overdrive' ? MANTLE[c.hero!]![c.stage!]!.flatMap(p => fxFiles(p[0])) : [],
        ))
          expect(existsSync(`public/${path}`), `${c.id} ${path}`).toBe(true);
      }
    }
    for (const show of Object.values(SHOWS)) for (const [, path] of fxFiles(show.fx)) expect(existsSync(`public/${path}`), path).toBe(true);
    for (const s of Object.values(SHOWS)) expect(fxFiles(s.fx).length, s.fx).toBeGreaterThan(0);
    for (const id of Object.keys(SHOWS)) expect(CARD[id], id).toBeTruthy();
  });
});
