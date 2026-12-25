// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Rng } from '../../arena/core/rng';
import { HERO_IDS, defaultSeatHero, type HeroId } from '../../arena/core/types';
import { newCup } from '../../arena/core/cup';
import { buildLineup, ALIASES } from '../../arena/core/lineup';
import { startServer } from '../../server';
import { ARENA_PATH, ARENA_PROTOCOL, contentHash } from '../../arena/net/protocol';

describe('P01 closeout A16: seeded unbiased shuffle', () => {
  it('is a permutation, deterministic per seed, and close to uniform', () => {
    const base = [0, 1, 2, 3];
    for (let seed = 1; seed < 50; seed++) {
      const a = new Rng(seed).shuffle(base),
        b = new Rng(seed).shuffle(base);
      expect(a).toEqual(b);
      expect([...a].sort()).toEqual(base);
    }
    expect(base).toEqual([0, 1, 2, 3]);
    const counts = new Map<string, number>(),
      r = new Rng(12345),
      N = 48_000;
    for (let i = 0; i < N; i++) {
      const k = r.shuffle(base).join('');
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    expect(counts.size).toBe(24);
    const exp = N / 24;
    for (const c of counts.values()) expect(Math.abs(c - exp) / exp).toBeLessThan(0.08);
  });
  it('cups and lineups stay deterministic per seed and legal', () => {
    const mk = (seed: number) => newCup({ seed, difficulty: 'adept', hero: 'kai', clubName: 'Test FC', crest: 0 });
    for (const seed of [1, 7, 99]) {
      const a = mk(seed),
        b = mk(seed);
      expect(a.clubs).toEqual(b.clubs);
      expect(new Set(a.clubs.map(c => c.crest)).size).toBe(6);
      for (const c of a.clubs.slice(1)) expect([...c.heroes].sort()).toEqual([...HERO_IDS].sort());
      const l = buildLineup({
        mode: '3v3',
        hero: 'kai',
        difficulty: 'adept',
        seed,
        clubName: 'A',
        arena: 'gloam',
        duration: 120,
        goalLimit: 0,
      });
      expect(l).toEqual(
        buildLineup({ mode: '3v3', hero: 'kai', difficulty: 'adept', seed, clubName: 'A', arena: 'gloam', duration: 120, goalLimit: 0 }),
      );
      for (const s of l.seats.filter(x => !x.human)) expect(ALIASES).toContain(s.name);
    }
  });
});

describe('P01 closeout A15: default seat hero follows the whole roster', () => {
  it('seat n is offered the nth roster hero, wrapping at the roster length (not a fixed 4)', () => {
    expect(HERO_IDS.length).toBeGreaterThanOrEqual(5);
    HERO_IDS.forEach((h, i) => expect(defaultSeatHero(i)).toBe(h));
    expect(defaultSeatHero(HERO_IDS.length)).toBe(HERO_IDS[0]);
    const ext = [...HERO_IDS, 'fixture-six' as HeroId, 'fixture-seven' as HeroId];
    expect(defaultSeatHero(5, ext)).toBe('fixture-six');
    expect(defaultSeatHero(6, ext)).toBe('fixture-seven');
    expect(defaultSeatHero(7, ext)).toBe(ext[0]);
  });
  it('a live 3v3 room gives six players unique heroes per team; the fifth seat is offered the fifth roster hero', async () => {
    const srv = await startServer({ port: 0, legends: false });
    try {
      const open = async (name: string) => {
        const ws = new WebSocket(`ws://127.0.0.1:${srv.port}${ARENA_PATH}`),
          msgs: any[] = [];
        ws.onmessage = e => msgs.push(JSON.parse(String(e.data)));
        await new Promise<void>(r => {
          ws.onopen = () => r();
        });
        ws.send(JSON.stringify({ t: 'hello', v: ARENA_PROTOCOL, name, hash: contentHash() }));
        for (let i = 0; i < 200 && !msgs.some(m => m.t === 'welcome'); i++) await new Promise(r => setTimeout(r, 10));
        return { ws, msgs };
      };
      const host = await open('P0');
      host.ws.send(JSON.stringify({ t: 'create' }));
      for (let i = 0; i < 200 && !host.msgs.some(m => m.t === 'room'); i++) await new Promise(r => setTimeout(r, 10));
      const code = host.msgs.find(m => m.t === 'room').room.code as string;
      for (let i = 1; i < 6; i++) {
        const c = await open(`P${i}`);
        c.ws.send(JSON.stringify({ t: 'join', code }));
        for (let k = 0; k < 200 && !c.msgs.some(m => m.t === 'room'); k++) await new Promise(r => setTimeout(r, 10));
      }
      const room = srv.arena.rooms.get(code)!,
        seats = room.players.filter(Boolean) as { hero: HeroId; team: 0 | 1 }[];
      expect(seats.length).toBe(6);
      for (const t of [0, 1]) {
        const hs = seats.filter(s => s.team === t).map(s => s.hero);
        expect(new Set(hs).size).toBe(hs.length);
      }
      const fifth = room.players[4]!;
      const sameTeam = seats.filter((s, i) => s.team === fifth.team && i < 4).map(s => s.hero);
      expect(fifth.hero).toBe(sameTeam.includes(HERO_IDS[4]) ? HERO_IDS.find(h => !sameTeam.includes(h)) : HERO_IDS[4]);
    } finally {
      srv.close();
    }
  });
});
