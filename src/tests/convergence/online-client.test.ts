// @vitest-environment node
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ClockSync, Countdown, mmss } from '../../convergence/net/clock';
import { checkServer } from '../../convergence/net/client';
import { blankProfile, parseProfile, ONLINE_MAX, ARENAS } from '../../convergence/save/save';
import { UNITS } from '../../convergence/content/units';
import { HERO_FORMS, FAM_OF, TOTAL_FORMS, TRANSFORMATIONS } from '../../convergence/content/forms';
import { RELICS } from '../../convergence/content/relics';
import { DOCTRINES } from '../../convergence/content/doctrines';
import { ALL_NEUTRALS } from '../../convergence/content/neutrals';
import { LESSONS } from '../../convergence/core/lessons';
import { DIFFICULTY_INFO } from '../../convergence/core/ai';

describe('Convergence online client: server clock', () => {
  it('keeps the least delayed offset sample and survives jitter, delay and reordering', () => {
    const c = new ClockSync();
    const serverAt = (local: number) => local + 5000;
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const frames = Array.from({ length: 60 }, (_, i) => {
      const sent = i * 500,
        delay = 20 + rnd() * 400;
      return { sent, arrive: sent + delay };
    }).sort((a, b) => a.arrive - b.arrive);
    for (const f of frames) c.sample(serverAt(f.sent - 0), f.arrive);
    expect(c.offset).toBeGreaterThan(5000 - 450);
    expect(c.offset).toBeLessThanOrEqual(5000 + 1);
    expect(c.serverNow(1000)).toBe(1000 + c.offset);
  });
  it('a countdown never increases for one deadline, resets for a new one, and clamps at zero', () => {
    const k = new Countdown();
    expect(k.read(10_000, 0)).toBe(10_000);
    expect(k.read(10_000, 2000)).toBe(8000);
    expect(k.read(10_000, 1000)).toBe(8000);
    expect(k.read(10_000, 20_000)).toBe(0);
    expect(k.read(30_000, 20_000)).toBe(10_000);
    expect(k.read(null, 0)).toBeNull();
    expect(mmss(0)).toBe('0:00');
    expect(mmss(45_000)).toBe('0:45');
    expect(mmss(61_001)).toBe('1:02');
    expect(mmss(-5)).toBe('0:00');
  });
});

describe('Convergence online client: server address check', () => {
  it('accepts wss anywhere, ws only for loopback and private addresses, and rejects the rest', () => {
    expect(checkServer('wss://example.com')).toMatchObject({ ok: true });
    expect(checkServer('ws://127.0.0.1:2567')).toMatchObject({ ok: true });
    expect(checkServer('ws://192.168.1.20:2567')).toMatchObject({ ok: true });
    for (const bad of ['ws://example.com', 'http://x.com', 'javascript:alert(1)', '', 'wss://', 'not a url'])
      expect(checkServer(bad), bad).toMatchObject({ ok: false });
    const r = checkServer('wss://example.com');
    expect(r.ok && r.url).toContain('/convergence');
  });
});

describe('Convergence online client: private friend-table notes', () => {
  const note = (i: number) => ({
    id: `cvo-${i.toString(16).padStart(10, '0')}-t-1.0`,
    at: 1_700_000_000_000 + i,
    place: 3,
    humans: 2,
    difficulty: 'adept',
    arena: 'aether',
    receipt: 'ab12cd34ef56ab12cd34ef56',
    rounds: 12,
    abandoned: false,
  });
  it('round-trips through the profile and drops malformed or forged entries without touching progress', () => {
    const p = blankProfile() as any;
    p.online = [note(1), note(2), { ...note(3), id: 'forged' }, { ...note(4), receipt: 'xyz' }, null, 7];
    const back = parseProfile(JSON.stringify(p));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect((back.profile as any).online.map((n: any) => n.id)).toEqual([note(1).id, note(2).id]);
    expect(back.profile.progress).toEqual(p.progress);
  });
  it('caps the list and never creates leaderboard, badge or unlock data', () => {
    const p = blankProfile() as any;
    p.online = Array.from({ length: 80 }, (_, i) => note(i));
    const back = parseProfile(JSON.stringify(p));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect((back.profile as any).online.length).toBeLessThanOrEqual(ONLINE_MAX);
    expect(back.profile.progress.badges).toEqual(blankProfile().progress.badges);
  });
});

describe('Convergence release inventory', () => {
  it('ships exactly the promised content with art present for every item', () => {
    expect(UNITS).toHaveLength(40);
    expect(TRANSFORMATIONS).toBe(11);
    expect(TOTAL_FORMS).toBe(16);
    expect(Object.values(HERO_FORMS).flat()).toHaveLength(16);
    expect(Object.keys(FAM_OF)).toHaveLength(5);
    expect(ARENAS).toHaveLength(4);
    expect(RELICS).toHaveLength(20);
    expect(DOCTRINES).toHaveLength(18);
    expect(ALL_NEUTRALS).toHaveLength(12);
    expect(LESSONS).toHaveLength(6);
    expect(Object.keys(DIFFICULTY_INFO)).toHaveLength(3);
    const art = (p: string) => existsSync(`public/art/convergence/${p}`);
    expect(
      UNITS.filter(u => !art(`units/${u.id}.webp`) || !art(`units/${u.id}-face.webp`) || !art(`abilities/${u.id}.webp`)).map(u => u.id),
    ).toEqual([]);
    expect(RELICS.filter(r => !art(`relics/${r.id}.webp`)).map(r => r.id)).toEqual([]);
    expect(DOCTRINES.filter(d => !art(`doctrines/${d.id}.webp`)).map(d => d.id)).toEqual([]);
    expect(ALL_NEUTRALS.filter(n => !art(`neutrals/${n.id}.webp`)).map(n => n.id)).toEqual([]);
    expect(
      ['aether', 'gloam', 'ashen', 'paradox']
        .flatMap(a => ['', '-floor', '-back', '-card'].map(p => `board/${a}${p}.webp`))
        .filter(f => !art(f)),
    ).toEqual([]);
    expect(art('board/tiles.webp') && art('board/relics.webp')).toBe(true);
    for (const f of ['online/lobby.webp', 'home/online.webp', ...Array.from({ length: 8 }, (_, i) => `online/s${i}.webp`)])
      expect(art(f), f).toBe(true);
  });
});
