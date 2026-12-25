import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SPACES, SPACE_IDS, W, H, PLAZA_GATES, anchorOf } from '../../nexus/content';
import { LAYERS, MOMENT_ART, layerUrl } from '../../nexus/layers';
import { ALL_SPEAKER_IDS, GUIDE_LINES, linesFor, lineCount } from '../../nexus/dialogue';
import { GAMES, GAME_IDS, safeShortcut } from '../../nexus/registry';
import {
  PROFILE_KEY,
  PROFILE_QA_KEY,
  PROFILE_UNLOCK_KEY,
  blankProfile,
  parseProfile,
  loadProfile,
  saveProfile,
  resetProfile,
} from '../../nexus/save/profile';
import { STATUS_KEYS, newReactions, previewStatus, readBeastIds, readEarnedForms, readStatuses } from '../../nexus/status';
import { NavGrid, inPoly } from '../../nexus/world/nav';
import { Avatar, Follower, Patroller, SPRINT, WALK, facing } from '../../nexus/world/sim';
import { SAVE_KEY as ARENA, QA_KEY as ARENA_QA } from '../../arena/save/save';
import { SAVE_KEY as BEASTS, QA_KEY as BEASTS_QA } from '../../beasts/save/save';
import { SAVE_KEY as CONV, QA_KEY as CONV_QA } from '../../convergence/save/save';
import { SAVE_KEY as LEG, QA_KEY as LEG_QA } from '../../legends/save/save';
import { SAVE_KEY as TAC, QA_KEY as TAC_QA } from '../../tactics/save/save';
import { QA_SAVE_KEY, SAVE_KEY as RUSH } from '../../sim/SaveSystem';

const grids = Object.fromEntries(SPACE_IDS.map(id => [id, new NavGrid({ w: W, h: H, walk: SPACES[id].walk, block: SPACES[id].block })]));
const mem = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  const calls: string[] = [];
  return {
    m,
    calls,
    getItem: (k: string) => {
      calls.push(`get ${k}`);
      return m.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      calls.push(`set ${k}`);
      m.set(k, v);
    },
    removeItem: (k: string) => {
      calls.push(`remove ${k}`);
      m.delete(k);
    },
  };
};

describe('registry', () => {
  it('has six unique games, districts and portals', () => {
    expect(GAME_IDS).toHaveLength(6);
    expect(new Set(GAME_IDS.map(g => GAMES[g].district)).size).toBe(6);
    expect(new Set(GAME_IDS.map(g => GAMES[g].testId)).size).toBe(6);
    for (const g of GAME_IDS) {
      expect(SPACES[g].portal?.game).toBe(g);
      expect(SPACES[g].name).toBe(GAMES[g].district);
    }
  });
  it('only exposes real shortcuts', () => {
    expect(safeShortcut('arena', 'cup')).toBe('cup');
    expect(safeShortcut('arena', 'bogus')).toBeNull();
    expect(safeShortcut('beasts', 5)).toBeNull();
    expect(safeShortcut('rush', 'heroes')).toBe('heroes');
  });
});

describe('city content', () => {
  it('has seven spaces: the plaza and six districts', () => {
    expect(SPACE_IDS.sort()).toEqual(['arena', 'beasts', 'convergence', 'legends', 'plaza', 'rush', 'tactics']);
  });
  it('plaza reaches every district gate and every gate is walkable', () => {
    const plaza = SPACES.plaza,
      start = anchorOf(plaza, 'start').at;
    expect(plaza.exits).toHaveLength(6);
    for (const g of PLAZA_GATES) {
      expect(grids.plaza.walkable(...g.at)).toBe(true);
      expect(grids.plaza.reachable(start, g.at)).toBe(true);
    }
    for (const g of GAME_IDS) {
      const ex = plaza.exits.find(e => e.to === g)!;
      expect(ex).toBeTruthy();
      expect(SPACES[g].anchors.some(a => a.id === ex.arrive)).toBe(true);
      expect(anchorOf(plaza, `from_${g}`).id).toBe(`from_${g}`);
    }
  });
  it('every district has a return path, reachable anchors, portal and interactions', () => {
    for (const g of GAME_IDS) {
      const s = SPACES[g],
        nav = grids[g],
        arrive = anchorOf(s, 'from_plaza').at,
        back = s.exits.find(e => e.to === 'plaza')!;
      expect(back).toBeTruthy();
      expect(anchorOf(SPACES.plaza, back.arrive).id).toBe(back.arrive);
      expect(nav.walkable(...back.at)).toBe(true);
      expect(nav.reachable(arrive, back.at)).toBe(true);
      for (const a of s.anchors) {
        expect(nav.walkable(...a.at)).toBe(true);
        expect(nav.reachable(arrive, a.at)).toBe(true);
      }
      expect(nav.reachable(arrive, s.portal!.spot)).toBe(true);
      for (const sp of s.spots) {
        expect(nav.walkable(...sp.at)).toBe(true);
        expect(nav.reachable(arrive, sp.at)).toBe(true);
      }
      if (s.host) {
        expect(nav.walkable(s.host.at[0], s.host.at[1])).toBe(true);
        expect(nav.reachable(arrive, s.host.at)).toBe(true);
      }
      expect(s.ambient.length).toBeGreaterThanOrEqual(3);
    }
  });
  it('hero posts and decor stay inside the world', () => {
    for (const id of SPACE_IDS) {
      const s = SPACES[id];
      for (const p of s.heroPost?.path ?? []) expect(grids[id].walkable(...p)).toBe(true);
      for (const d of s.decor) {
        expect(d.at[0]).toBeGreaterThan(0);
        expect(d.at[0]).toBeLessThan(W);
        expect(d.at[1]).toBeGreaterThan(0);
        expect(d.at[1]).toBeLessThan(H + 1);
      }
    }
  });
  it('the other three heroes are spread across the city for any avatar', () => {
    const posts = SPACE_IDS.flatMap(id => (SPACES[id].heroPost ? [SPACES[id].heroPost!.hero] : []));
    expect(new Set(posts).size).toBe(4);
  });
  it('ships every referenced art file', () => {
    const base = 'public/art/nexus/',
      files = [
        'title.webp',
        'map.webp',
        'swirl.webp',
        ...SPACE_IDS.map(s => `${s}.webp`),
        ...GAME_IDS.flatMap(g => [`portal-${g}.webp`, `portal-${g}-hole.webp`, `crest-${g}.webp`, `launch/${g}.webp`]),
        ...SPACE_IDS.flatMap(s => SPACES[s].decor.map(d => `decor-${s}-${d.cell}.webp`)),
        ...SPACE_IDS.flatMap(s => (SPACES[s].host ? [`host-${SPACES[s].host!.id}.webp`, `host-${SPACES[s].host!.id}-portrait.webp`] : [])),
      ];
    expect(files.filter(f => !existsSync(base + f))).toEqual([]);
  });
  it('ships every authored layer and moment image, with unique ids, sane placement and paired ring halves', () => {
    const files = [
      ...SPACE_IDS.flatMap(s => LAYERS[s].map(layerUrl)),
      ...SPACE_IDS.flatMap(s => (MOMENT_ART[s] ?? []).map(n => `p05c/${n}.webp`)),
    ];
    expect(files.filter(f => !existsSync(`public/art/nexus/${f}`))).toEqual([]);
    for (const s of SPACE_IDS) {
      const ids = LAYERS[s].map(L => L.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(LAYERS[s].length).toBeGreaterThan(3);
      for (const L of LAYERS[s]) {
        expect(L.at[0]).toBeGreaterThanOrEqual(-100);
        expect(L.at[0]).toBeLessThanOrEqual(W + 100);
        expect(L.h).toBeGreaterThan(0);
        if (L.sync) expect(ids.includes(L.sync) || LAYERS[s].filter(o => o.sync === L.sync).length > 1).toBe(true);
        if (L.half) expect(LAYERS[s].some(o => o !== L && o.sync === L.sync && o.half && o.half !== L.half)).toBe(true);
      }
    }
  });
});

describe('navigation', () => {
  const nav = new NavGrid({
    w: 400,
    h: 300,
    walk: [
      [10, 10],
      [390, 10],
      [390, 290],
      [10, 290],
    ],
    block: [{ cx: 200, cy: 150, rx: 60, ry: 90 }],
  });
  it('routes around an obstacle and rejects an unreachable goal', () => {
    expect(nav.walkable(200, 150)).toBe(false);
    const p = nav.path([50, 150], [350, 150])!;
    expect(p).toBeTruthy();
    expect(p.length).toBeGreaterThan(1);
    let prev: [number, number] = [50, 150];
    for (const q of p) {
      expect(nav.clear(prev, q)).toBe(true);
      prev = q;
    }
    expect(nav.path([50, 150], [200, 150])).not.toBeNull();
    expect(nav.nearest(200, 150)).not.toEqual([200, 150]);
    expect(
      inPoly(
        [50, 50],
        [
          [0, 0],
          [100, 0],
          [100, 100],
          [0, 100],
        ],
      ),
    ).toBe(true);
  });
  it('slides along walls instead of stopping', () => {
    const p = nav.step([15, 100], -20, 5);
    expect(p[0]).toBe(15);
    expect(p[1]).toBe(105);
  });
  it('recovers an invalid saved position to a walkable point', () => {
    const a = new Avatar(nav, [200, 150]);
    expect(nav.walkable(...a.pos)).toBe(true);
  });
});

describe('movement', () => {
  const nav = grids.plaza;
  it('normalises diagonals and caps walk / sprint speed', () => {
    const a = new Avatar(nav, [800, 640]);
    for (let i = 0; i < 60; i++) a.update(0.016, { x: 1, y: 1, sprint: false });
    expect(Math.hypot(a.vel[0], a.vel[1])).toBeLessThanOrEqual(WALK + 0.5);
    for (let i = 0; i < 90; i++) a.update(0.016, { x: 1, y: 0, sprint: true });
    expect(Math.hypot(a.vel[0], a.vel[1])).toBeLessThanOrEqual(SPRINT + 0.5);
    expect(a.vel[0]).toBeGreaterThan(WALK);
  });
  it('is frozen while a dialog is open and clamps a huge frame time', () => {
    const a = new Avatar(nav, [800, 640]);
    a.frozen = true;
    a.update(0.016, { x: 1, y: 0, sprint: true });
    expect(a.pos).toEqual([800, 640]);
    a.frozen = false;
    a.update(5, { x: 1, y: 0, sprint: false });
    expect(a.pos[0] - 800).toBeLessThan(10);
  });
  it('never leaves the walkable area and decelerates to a stop', () => {
    const a = new Avatar(nav, [800, 640]);
    for (let i = 0; i < 400; i++) a.update(0.016, { x: 0, y: -1, sprint: true });
    expect(nav.walkable(...a.pos)).toBe(true);
    for (let i = 0; i < 60; i++) a.update(0.016, { x: 0, y: 0, sprint: false });
    expect(a.moving).toBe(false);
  });
  it('walks a click path to the goal', () => {
    const a = new Avatar(nav, [800, 640]);
    expect(a.walkTo([400, 800])).toBe(true);
    for (let i = 0; i < 600; i++) a.update(0.016, { x: 0, y: 0, sprint: false });
    expect(Math.hypot(a.pos[0] - 400, a.pos[1] - 800)).toBeLessThan(24);
  });
  it('facing has hysteresis and keeps the last facing when still', () => {
    expect(facing('south', 100, 0)).toBe('east');
    expect(facing('east', 0, 0)).toBe('east');
    expect(facing('east', 100, 105)).toBe('east');
    expect(facing('east', 40, 160)).toBe('south');
  });
  it('the familiar follows, catches up when left far behind, and stays walkable', () => {
    const f = new Follower(nav, [800, 640]);
    let jumped = false;
    for (let i = 0; i < 40; i++) f.update(0.016, [820, 650], 'east');
    expect(nav.walkable(...f.pos)).toBe(true);
    for (let i = 0; i < 4; i++) jumped = f.update(0.016, [100, 800], 'west') || jumped;
    expect(jumped).toBe(true);
    expect(f.catchUp).toBeGreaterThan(0);
  });
  it('residents patrol their route and stop to look at a nearby avatar', () => {
    const p = new Patroller(nav, SPACES.plaza.heroPost!.path, 1, 1);
    const start = [...p.pos];
    for (let i = 0; i < 900; i++) p.update(0.016, null);
    expect(p.pos).not.toEqual(start);
    p.update(0.016, [p.pos[0] + 40, p.pos[1]]);
    expect(p.moving).toBe(false);
    expect(p.face).toBe('east');
  });
});

describe('Nexus profile', () => {
  it('uses its own isolated keys', () => {
    expect(new Set([PROFILE_KEY, PROFILE_QA_KEY, PROFILE_UNLOCK_KEY]).size).toBe(3);
    for (const g of GAME_IDS) expect(Object.values(STATUS_KEYS[g])).not.toContain(PROFILE_KEY);
  });
  it('rejects bad data and repairs bad fields without coordinates', () => {
    expect(parseProfile(null)).toBeNull();
    expect(parseProfile('{')).toBeNull();
    expect(parseProfile('{"v":2}')).toBeNull();
    expect(parseProfile('x'.repeat(9000))).toBeNull();
    const p = parseProfile(
      JSON.stringify({
        v: 1,
        avatar: 'zed',
        appearance: 99,
        anchor: { space: '../x', id: 'a b', x: 5, y: 9 },
        welcomed: 'yes',
        lastQuick: 'nope',
        prefs: { hideFamiliar: 1, textSpeed: 'fast' },
      }),
    )!;
    expect(p.avatar).toBe('kai');
    expect(p.appearance).toBe(0);
    expect(p.anchor).toEqual(blankProfile().anchor);
    expect(p.welcomed).toBe(false);
    expect(p.lastQuick).toBe('rush');
    expect(p.prefs.textSpeed).toBe('fast');
    expect(p.prefs.hideFamiliar).toBe(false);
    expect(JSON.stringify(p)).not.toContain('"x"');
  });
  it('round-trips, resets only its own key and never touches game saves', () => {
    const kv = mem({ [RUSH]: '{"keep":1}', [TAC]: '{"keep":2}' });
    const p = { ...blankProfile(), avatar: 'vex' as const, welcomed: true };
    expect(saveProfile(p, kv, 'k')).toBe(true);
    expect(loadProfile(kv, 'k')).toEqual(p);
    resetProfile(kv, 'k');
    expect(kv.m.has('k')).toBe(false);
    expect(kv.m.get(RUSH)).toBe('{"keep":1}');
    expect(kv.m.get(TAC)).toBe('{"keep":2}');
    expect(kv.calls.filter(c => c.startsWith('set') || c.startsWith('remove')).every(c => / k(-bak)?$/.test(c))).toBe(true);
  });
});

describe('district status adapters', () => {
  it('use exactly the keys the games use', () => {
    expect(STATUS_KEYS.rush).toMatchObject({ normal: RUSH, qa: QA_SAVE_KEY });
    expect(STATUS_KEYS.tactics).toMatchObject({ normal: TAC, qa: TAC_QA });
    expect(STATUS_KEYS.legends).toMatchObject({ normal: LEG, qa: LEG_QA });
    expect(STATUS_KEYS.convergence).toMatchObject({ normal: CONV, qa: CONV_QA });
    expect(STATUS_KEYS.beasts).toMatchObject({ normal: BEASTS, qa: BEASTS_QA });
    expect(STATUS_KEYS.arena).toMatchObject({ normal: ARENA, qa: ARENA_QA });
  });
  it('are read-only and neutral on a fresh save', () => {
    const kv = mem();
    const s = readStatuses(kv);
    readEarnedForms(kv);
    readBeastIds(kv);
    expect(kv.calls.every(c => c.startsWith('get '))).toBe(true);
    for (const g of GAME_IDS) {
      expect(s[g].state).toBe('unearned');
      expect(s[g].level).toBe(0);
    }
  });
  it('mark damaged data unreadable and never write or reset it', () => {
    const kv = mem({ [RUSH]: '{nope', [ARENA]: '[1,2]', [LEG]: '"x"', [TAC]: '{"campaign":{"step":"zz","quests":5}}' });
    const s = readStatuses(kv);
    expect(s.rush.state).toBe('unreadable');
    expect(s.arena.state).toBe('unreadable');
    expect(s.legends.state).toBe('unreadable');
    expect(['unearned', 'earned']).toContain(s.tactics.state);
    expect(kv.calls.some(c => !c.startsWith('get '))).toBe(false);
    expect(kv.m.get(RUSH)).toBe('{nope');
  });
  it('derive display reactions from real fields', () => {
    const kv = mem({
      [RUSH]: JSON.stringify({
        unlocks: { cometheart: true, ren: true },
        b22: { vexForms: [true, false], chronicles: { done: ['a', 'b'] } },
      }),
      [ARENA]: JSON.stringify({ totals: { matches: 4, cupsFinished: 1, cupsWon: 0 } }),
      [CONV]: JSON.stringify({ progress: { played: 3, best: 2, firstPlaces: 0 } }),
      [BEASTS]: JSON.stringify({ owned: { cinderling: 1 }, seen: { cinderling: 1, mossprig: 1 } }),
      [LEG]: JSON.stringify({ wins: { kai: 2, ren: 0 }, academy: { graduated: true } }),
    });
    const s = readStatuses(kv);
    expect(s.rush.state).toBe('earned');
    expect(s.rush.level).toBe(4);
    expect(s.arena.level).toBe(2);
    expect(s.convergence.level).toBe(2);
    expect(s.beasts.level).toBe(2);
    expect(s.legends.level).toBe(2);
    expect(readEarnedForms(kv)).toEqual({ kai: 2, ren: 1, sora: 0, vex: 1, astra: 0 });
    const kv2 = mem({ [RUSH]: JSON.stringify({ earned: { astra: 2 } }) });
    expect(readEarnedForms(kv2).astra).toBe(2);
    expect(readEarnedForms(mem({ [RUSH]: JSON.stringify({ earned: { astra: 1 } }) })).astra).toBe(1);
    expect(readEarnedForms(mem({ [RUSH]: JSON.stringify({ earned: { astra: 'x' } }) })).astra).toBe(0);
    expect(readBeastIds(kv).sort()).toEqual(['cinderling', 'mossprig']);
  });
  it('counts a Rush form only when the save says true, like the Rush loader', () => {
    const s = readStatuses(
      mem({ [RUSH]: JSON.stringify({ unlocks: { cometheart: 'yes', stillfire: 1, ren: true }, b22: { renF2: 'true', soraF2: {} } }) }),
    );
    expect(s.rush.level).toBe(2);
    expect(s.rush.label).toBe('2 forms attuned');
  });
  it('preview never reads ordinary progress', () => {
    const kv = mem({ [RUSH]: '{}' });
    const s = readStatuses(kv, { preview: true });
    expect(kv.calls).toEqual([]);
    for (const g of GAME_IDS) {
      expect(s[g].state).toBe('preview');
      expect(s[g].level).toBe(s[g].max);
    }
    expect(Object.keys(previewStatus())).toHaveLength(6);
  });
  it('announces only genuinely new reactions, once', () => {
    const a = readStatuses(mem()),
      b = readStatuses(mem({ [ARENA]: JSON.stringify({ totals: { cupsFinished: 1 } }) }));
    expect(newReactions(a, b)).toHaveLength(1);
    expect(newReactions(b, b)).toEqual([]);
    expect(newReactions(null, b)).toEqual([]);
  });
});

describe('dialogue', () => {
  it('has at least 24 short lines with first, revisit and earned variants', () => {
    expect(lineCount()).toBeGreaterThanOrEqual(24);
    expect(GUIDE_LINES.length).toBeGreaterThan(0);
    for (const id of ALL_SPEAKER_IDS)
      for (const ctx of [{ visits: 0 }, { visits: 3 }, { visits: 1, status: { state: 'earned' } as never }]) {
        const l = linesFor(id, ctx);
        expect(l.length).toBeGreaterThan(0);
        for (const t of l) {
          expect(t.length).toBeLessThan(240);
          expect(t.split(/[.!?]\s/).length).toBeLessThanOrEqual(3);
        }
      }
    expect(linesFor('nobody', { visits: 0 })).toEqual([]);
  });
});
