import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { migrateSave } from '../../sim/SaveSystem';
import { parseProfile as nexus } from '../../nexus/save/profile';
import { parseProfile as legends } from '../../legends/save/save';
import { parseProfile as convergence } from '../../convergence/save/save';
import { parseProfile as arena } from '../../arena/save/save';
import { loadSave as tactics } from '../../tactics/save/save';

/** Profiles produced by the clean pre-B64 build (git 3beee31) with synthetic progress: see legacy/manifest.json. They are immutable fixtures; no personal save was opened. */
const raw = (n: string) => readFileSync(new URL(`./legacy/pre-b64-${n}.json`, import.meta.url), 'utf8');
const json = (n: string) => JSON.parse(raw(n)) as any;
const kv = (text: string, key = 'k') => ({
  getItem: (k: string) => (k === key ? text : null),
  setItem: () => undefined,
  removeItem: () => undefined,
});

describe('B64.1 pre-B64 profiles load unchanged on the current build', () => {
  it('Rush: unlocks, per-hero second forms, Vex forms, selected hero, arena and best run survive; migration is idempotent', () => {
    const a = migrateSave(json('rush'));
    expect(a.unlocks).toMatchObject({ cometheart: true, stillfire: false, ren: true, sora: true });
    expect(a.hero).toBe('sora');
    expect(a.arena).toBe('gloam');
    expect(a.b22?.vexForms).toEqual([true, false]);
    expect(a.b22?.renF2).toBe(true);
    expect(a.b22?.soraF2).toBeFalsy();
    expect(a.best?.hero).toBe('ren');
    expect(a.best?.victory).toBe(true);
    expect(a.settings.master).toBe(0.5);
    expect(migrateSave(JSON.parse(JSON.stringify(a)))).toEqual(a);
    expect(JSON.stringify(migrateSave(JSON.parse(JSON.stringify(migrateSave(a)))))).toBe(JSON.stringify(a));
  });
  it('Rush: a save naming an unknown, draft or fixture hero never selects it and never grants forms', () => {
    for (const hero of ['fixture-hero', '__proto__', 'KAI', 'astra-ii', 7, null]) {
      const s = migrateSave({
        ...json('rush'),
        hero,
        best: { ...json('rush').best, hero },
        unlocks: { cometheart: false, stillfire: false, ren: false, sora: false, 'fixture-hero': true },
      });
      expect(s.hero).toBe('kai');
      expect(s.best?.hero).toBeUndefined();
      expect(s.unlocks?.ren).toBeUndefined();
      expect(JSON.stringify(s)).not.toContain('fixture-hero');
    }
    expect(migrateSave({ b22: { v: 1, vexForms: ['yes', 1], renF2: 'true', soraF2: 1 } }).b22?.renF2).toBeFalsy();
  });
  it('Rush: Astra (B65) is a valid hero; her earned stage is clamped to her form count and never granted by another hero or by garbage', () => {
    const a = migrateSave({ ...json('rush'), hero: 'astra', earned: { astra: 9, kai: 5, ren: 1, 'fixture-hero': 2, bogus: 'x' } });
    expect(a.hero).toBe('astra');
    expect(a.earned?.astra).toBe(2);
    expect(a.earned?.kai).toBeUndefined();
    expect(a.earned?.ren).toBeUndefined();
    expect(JSON.stringify(a)).not.toContain('fixture-hero');
    const b = migrateSave({ ...json('rush'), hero: 'astra', earned: { astra: -3 } });
    expect(b.earned?.astra ?? 0).toBe(0);
    expect(migrateSave({ ...json('rush'), earned: 'x' }).earned ?? {}).toEqual({});
  });
  it('Nexus: avatar, appearance, anchor, lastQuick and preferences are kept; an unknown avatar falls back to the default without touching the rest', () => {
    const p = nexus(raw('nexus'))!;
    expect(p).toMatchObject({
      avatar: 'vex',
      appearance: 2,
      lastQuick: 'legends',
      welcomed: true,
      anchor: { space: 'plaza', id: 'start' },
      prefs: { hideFamiliar: true, textSpeed: 'fast', showHints: false },
    });
    expect(nexus(JSON.stringify(p))).toEqual(p);
    const f = nexus(JSON.stringify({ ...p, avatar: 'fixture-hero' }))!;
    expect(f.avatar).toBe('kai');
    expect(f.lastQuick).toBe('legends');
    expect(nexus(JSON.stringify({ ...p, v: 2 }))).toBeNull();
    expect(nexus('{')).toBeNull();
  });
  it('Legends, Convergence and Arena: progress, selections and records round-trip through the current parsers', () => {
    const l = legends(raw('legends'));
    expect(l.ok).toBe(true);
    if (l.ok) {
      expect(l.save.shards).toBe(340);
      expect(l.save.deck).toBe('ren');
      expect(l.save.wins.kai).toBe(3);
      expect(l.save.wins.vex).toBe(1);
      const again = legends(JSON.stringify(l.save));
      expect(again.ok && again.save).toEqual(l.save);
    }
    const c = convergence(raw('convergence'));
    expect(c.ok).toBe(true);
    if (c.ok) {
      expect(c.profile.trial.won).toBe(3);
      expect(c.profile.progress.firstPlaces).toBe(2);
      const again = convergence(JSON.stringify(c.profile));
      expect(again.ok && again.profile).toEqual(c.profile);
    }
    const a = arena(raw('arena'));
    expect(a.ok).toBe(true);
    if (a.ok) {
      expect(a.profile.setup.hero).toBe('vex');
      expect(a.profile.totals.wins).toBe(4);
      expect(a.profile.totals.finalForms).toBe(2);
      const again = arena(JSON.stringify(a.profile));
      expect(again.ok && again.profile).toEqual(a.profile);
    }
  });
  it('Tactics: the party and its settings load; an unknown party member is dropped, not promoted', () => {
    const ok = tactics(kv(raw('tactics')), 'k');
    expect((ok as any).save?.party ?? (ok as any).party).toEqual(['kai', 'ren', 'sora']);
    const forged = tactics(
      kv(JSON.stringify({ ...json('tactics'), party: ['kai', 'fixture-hero', '__proto__', 'constructor', 'toString', 'sora'] })),
      'k',
    );
    const party = (forged as any).save?.party ?? (forged as any).party;
    expect(party).not.toContain('fixture-hero');
    expect(party).toEqual(['kai', 'sora']);
    expect(party).toContain('kai');
  });
  it('a future save version or malformed payload never unlocks content or throws', () => {
    expect(legends(JSON.stringify({ ...json('legends'), v: 99 })).ok).toBe(false);
    expect(convergence(JSON.stringify({ ...json('convergence'), v: 99 })).ok).toBe(false);
    expect(arena(JSON.stringify({ ...json('arena'), v: 99 })).ok).toBe(false);
    for (const bad of ['', '{', '[]', 'null', '"x"']) {
      expect(legends(bad).ok).toBe(false);
      expect(arena(bad).ok).toBe(false);
      expect(convergence(bad).ok).toBe(false);
      expect(
        migrateSave(
          bad === ''
            ? null
            : (() => {
                try {
                  return JSON.parse(bad);
                } catch {
                  return null;
                }
              })(),
        ).unlocks?.ren,
      ).toBeUndefined();
    }
  });
});
