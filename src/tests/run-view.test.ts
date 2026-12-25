/** What the HUD and the result screens say about a run, read from the run's own plan, and what a run leaves in the save. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameBridge } from '../bridge/GameBridge';
import { CooldownPeaks, blankPeaks } from '../bridge/cooldownPeaks';
import { runHud } from '../bridge/runHud';
import { CLASSIC_PLAN, ENDLESS_PLAN, bossRushPlan, expeditionPlan, vexChapterPlan, type RunPlan } from '../b22/plan';
import { CHRONICLE_BY_ID } from '../b31/chronicles';
import type { HeroId } from '../content/heroes';
import { browserKV } from '../core/profileStore';
import { blankClientState, applySnapshot, toSnapshot } from '../net/snapshot';
import type { Simulation } from '../sim/Simulation';
import { NO_CONFIG } from '../sim/RunConfig';
import { blankMeta, finalizeRun, type RunResult } from '../sim/MetaSystem';
import { policyOf } from '../sim/FormSystem';
import { inSlot } from '../sim/CoopSystem';
import { loadSave, patchSave, storeSave } from '../sim/SaveSystem';
import { blankSave, loadSave as loadTactics, writeSave as writeTactics } from '../tactics/save/save';
import { loadProfile, writeProfile } from '../convergence/save/save';
import { quiet } from './b22util';

const store = new Map<string, string>();
let full = false;
beforeEach(() => {
  store.clear();
  full = false;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('quota');
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  });
});
const at = (plan: RunPlan, time: number, set: (s: Simulation['state']) => void = () => {}) => {
  const { s } = quiet({ plan, arena: plan.arena ?? 'gloam' });
  s.time = time;
  s.enemies = [];
  set(s);
  return runHud(s);
};
const beat = (s: Simulation['state'], id: string, t = 1) => {
  s.encounter.spawned[id] = true;
  s.encounter.doneAt[id] = t;
  s.bossesDefeated++;
};

describe('the arrival line and the track', () => {
  it('Classic is as it always was', () => {
    const r = at(CLASSIC_PLAN, 60);
    expect(r).toMatchObject({ nextLabel: 'FRACTURE WARDEN', nextIn: 420, bossTotal: 2, beaten: '' });
    expect(r.track).toEqual({
      fill: 60 / 900,
      marks: [
        { at: 480 / 900, state: 'ahead' },
        { at: 1, state: 'ahead' },
      ],
    });
    expect(at(CLASSIC_PLAN, 500, s => beat(s, 'warden'))).toMatchObject({
      nextLabel: 'NULL SERAPH',
      nextIn: 400,
      beaten: 'FRACTURE WARDEN',
    });
  });
  it('an Expedition names its shrine, its siege and its own boss', () => {
    const p = expeditionPlan('aetherfall');
    expect(at(p, 30)).toMatchObject({ nextLabel: 'RELIC SHRINE', nextIn: 300 });
    expect(
      at(p, 400, s => {
        s.encounter.spawned.shrine1 = true;
        s.encounter.doneAt.shrine1 = 330;
      }),
    ).toMatchObject({ nextLabel: 'ELITE WAVE', nextIn: 200, beaten: '' });
    const open = (s: Simulation['state']) => {
      s.encounter.spawned.shrine1 = true;
      s.encounter.doneAt.shrine1 = 330;
      s.encounter.spawned.gauntlet = true;
    };
    expect(at(p, 620, open)).toMatchObject({ nextLabel: 'BREAK THE WAVE', nextIn: 0 });
    const r = at(p, 700, s => {
      open(s);
      s.encounter.doneAt.gauntlet = 650;
    });
    expect(r).toMatchObject({ nextLabel: 'CROWNLESS CASTELLAN', nextIn: 380 });
    expect(r.track!.marks.map(m => m.state)).toEqual(['done', 'done', 'ahead']);
  });
  it('Boss Rush counts fights, not minutes', () => {
    const p = bossRushPlan('initiation'),
      [a, b] = p.steps;
    expect(at(p, 1)).toMatchObject({ nextLabel: 'FRACTURE WARDEN', nextIn: 3, bossTotal: 3 });
    const r = at(p, 100, s => beat(s, a.id, 95));
    expect(r).toMatchObject({ nextLabel: 'CROWNLESS CASTELLAN', nextIn: 3 });
    expect(r.track!.fill).toBeCloseTo(1 / 3);
    expect(
      at(p, 100, s => {
        beat(s, a.id, 60);
        s.encounter.spawned[b.id] = true;
        s.enemies = [{ id: 1, kind: 'castellan', hp: 9 }] as never;
      }),
    ).toMatchObject({ nextLabel: 'DEFEAT CROWNLESS CASTELLAN', nextIn: 0 });
  });
  it('Endless counts to the next boss of the rotation, then to the extraction', () => {
    const leg = (s: Simulation['state']) => {
      s.b22.endless = { fromT: 900, cycle: 1, bossAt: 0, offered: true, extracted: false };
    };
    expect(at(ENDLESS_PLAN, 1260, leg)).toMatchObject({ nextLabel: 'NULL SERAPH', nextIn: 60, bossTotal: 0 });
    const r = at(ENDLESS_PLAN, 1400, s => {
      leg(s);
      beat(s, 'endless_1', 1390);
    });
    expect(r).toMatchObject({ nextLabel: 'EXTRACTION', nextIn: 100, beaten: 'NULL SERAPH' });
    expect(r.track!.fill).toBeCloseTo(200 / 300);
  });
  it('the last boss is the latest one, whatever order it was stored in', () => {
    expect(
      at(bossRushPlan('veteran'), 300, s => {
        const st = s.plan.steps;
        beat(s, st[1].id, 200);
        beat(s, st[0].id, 90);
      }).beaten,
    ).toBe('NULL SERAPH');
  });
  it('a fight against the clock of 3 seconds has no track', () => {
    expect(at(vexChapterPlan(3), 1).track).toBeNull();
  });
});

describe('what a victory says', () => {
  const won = (plan: RunPlan, set: (s: Simulation['state']) => void) =>
    at(plan, 1200, s => {
      set(s);
      s.phase = 'victory';
    }).wonText;
  it('names the boss that was beaten, or the trial, mission or extraction', () => {
    expect(
      won(CLASSIC_PLAN, s => {
        beat(s, 'warden', 480);
        beat(s, 'seraph', 990);
      }),
    ).toBe('NULL SERAPH DEFEATED');
    expect(won(expeditionPlan('paradox'), s => beat(s, 'regent', 1190))).toBe('PARADOX REGENT DEFEATED');
    expect(won(vexChapterPlan(1), () => {})).toBe('TRIAL COMPLETE');
    expect(
      won(ENDLESS_PLAN, s => {
        s.b22.endless = { fromT: 600, cycle: 2, bossAt: 0, offered: true, extracted: true };
      }),
    ).toBe('EXTRACTED AFTER 10:00');
    for (const c of Object.values(CHRONICLE_BY_ID))
      expect(
        won(c.plan, s => {
          for (const st of c.plan.steps) beat(s, st.id, 100);
        }),
      ).toMatch(/DEFEATED|COMPLETE/);
  });
  it('an online player gets the same line: steps, beaten bosses and the count travel with the snapshot', () => {
    const plan = expeditionPlan('aetherfall'),
      { sim, s } = quiet({ plan, arena: 'aetherfall' });
    sim.joinPartner({ ...NO_CONFIG, hero: 'ren' });
    s.time = 700;
    s.encounter.spawned = { shrine1: true, gauntlet: true };
    s.encounter.doneAt = { shrine1: 330, gauntlet: 650 };
    s.bossesDefeated = 0;
    const c = blankClientState(1, 'aetherfall');
    applySnapshot(c, JSON.parse(JSON.stringify(toSnapshot(s, 1, 1))), plan);
    expect(runHud(c)).toEqual(runHud(s));
    beat(s, 'castellan', 1100);
    applySnapshot(c, JSON.parse(JSON.stringify(toSnapshot(s, 2, 1))), plan);
    expect(runHud(c).beaten).toBe('CROWNLESS CASTELLAN');
    expect(c.bossesDefeated).toBe(1);
  });
});

describe('cooldown rings', () => {
  it('are full at the start whatever set the cooldown, and shrink against that length', () => {
    const p = {
        ...blankPeaks(),
        sigCd: 0,
        qCooldown: 0,
        dashCooldown: 0,
        beamCooldown: 0,
        sphereCooldown: 0,
        formCooldown: 0,
        dragonCooldown: 0,
        cometCooldown: 0,
        riftCooldown: 0,
        reversalCooldown: 0,
        evadeCooldown: 0,
      },
      k = new CooldownPeaks();
    expect(k.read(p).form).toBe(0);
    p.formCooldown = 8;
    expect(k.read(p).form).toBe(8);
    p.formCooldown = 3;
    expect(k.read(p).form).toBe(8);
    p.formCooldown = 6;
    expect(k.read(p).form).toBe(6);
    p.formCooldown = 0;
    expect(k.read(p).form).toBe(0);
    p.formCooldown = 2.5;
    expect(k.read(p).form).toBe(2.5);
  });
  it('a transformation that ends shows its own cooldown for every hero and form', () => {
    for (const [hero, forms] of [
      ['kai', 3],
      ['ren', 2],
      ['sora', 2],
      ['vex', 2],
      ['astra', 2],
    ] as [HeroId, number][])
      for (let f = 1; f <= forms; f++) {
        const { sim, s } = quiet({ hero }),
          b = new GameBridge({ ...loadSave(), hero });
        b.bind(sim);
        s.player.form = f as never;
        b.publish(true);
        policyOf(hero).end(s);
        b.publish(true);
        expect(s.player.formCooldown).toBeGreaterThan(0);
        expect(b.snapshot().cdMax.form, `${hero} ${f}`).toBeCloseTo(s.player.formCooldown);
      }
  });
});

describe('what a run leaves in the save', () => {
  it('a menu edit keeps what the run wrote after the menu read its copy', () => {
    const menu = loadSave();
    storeSave({ ...menu, meta: { ...menu.meta, marks: 500 }, unlocks: { cometheart: true } });
    patchSave(cur => ({ ...cur, settings: { ...menu.settings, mute: true } }));
    const s = loadSave();
    expect(s.meta.marks).toBe(500);
    expect(s.unlocks!.cometheart).toBe(true);
    expect(s.settings.mute).toBe(true);
  });
  it('both fighters of a shared screen keep what they unlocked', () => {
    const { sim, s } = quiet({ hero: 'kai' });
    sim.joinPartner({ ...NO_CONFIG, hero: 'ren' });
    const b = new GameBridge(loadSave());
    b.bind(sim);
    s.cometUnlockedNow = true;
    inSlot(s, 1, () => {
      s.heroFormUnlockedNow = true;
      s.renF2Now = true;
    });
    b.publish(true);
    const v = loadSave();
    expect(v.unlocks).toMatchObject({ cometheart: true, ren: true });
    expect(v.b22!.renF2).toBe(true);
    expect(inSlot(s, 1, () => s.renF2Now)).toBe(false);
  });
  it('a partner Vex keeps Riftbound and a partner Astra her stage', () => {
    for (const hero of ['vex', 'astra'] as HeroId[]) {
      const { sim, s } = quiet({ hero: 'kai' });
      sim.joinPartner({ ...NO_CONFIG, hero });
      const b = new GameBridge(loadSave());
      b.bind(sim);
      inSlot(s, 1, () => {
        s.heroFormUnlockedNow = true;
      });
      b.publish(true);
    }
    const v = loadSave();
    expect(v.b22!.vexForms).toEqual([true, false]);
    expect(v.earned).toEqual({ astra: 1 });
  });
  it('a mode that picks the hero does not change the player’s own choice', () => {
    storeSave({ ...loadSave(), hero: 'sora' });
    const { sim, s } = quiet({ hero: 'vex' }),
      b = new GameBridge(loadSave(), 'vex');
    expect(b.getRunConfig().hero).toBe('vex');
    b.bind(sim);
    s.heroFormUnlockedNow = true;
    b.publish(true);
    expect(loadSave().hero).toBe('sora');
  });
  it('a won run of another mode is neither a Classic win nor a death', () => {
    const r: RunResult = {
      runId: 'a',
      arena: 'gloam',
      won: false,
      seconds: 600,
      kills: 10,
      level: 5,
      score: 1,
      wardenKills: 0,
      seraphKills: 0,
      formsUsed: [],
      maxCategoryStacks: 0,
      contract: null,
    };
    const a = finalizeRun(blankMeta(), { ...r, cleared: true }).meta.counters;
    expect(a).toMatchObject({ runs: 1, wins: 0, deaths: 0 });
    expect(finalizeRun(blankMeta(), r).meta.counters.deaths).toBe(1);
  });
  it('when the browser refuses to write, the session still keeps its progress', () => {
    const v = loadSave();
    full = true;
    expect(storeSave({ ...v, meta: { ...v.meta, marks: 77 } })).toBe(false);
    expect(loadSave().meta.marks).toBe(77);
    full = false;
    browserKV().removeItem('kyntraze-b00-v1');
  });
  it('Tactics keeps an unreadable or newer save aside instead of overwriting it', () => {
    const kv = browserKV(),
      key = 'kt-test';
    kv.setItem(key, '{broken');
    expect(loadTactics(kv, key).recovered).toBe('fresh');
    expect(kv.getItem(`${key}.quarantine`)).toBe('{broken');
    kv.setItem(key, '{"v":99}');
    loadTactics(kv, key);
    writeTactics(kv, blankSave(), key);
    expect(kv.getItem(`${key}.quarantine`)).toBe('{"v":99}');
  });
  it('a Convergence match keeps a seed above two billion', () => {
    const kv = browserKV(),
      key = 'kc-test',
      p = loadProfile(kv, key);
    p.progress.history = [{ id: 'm1', seed: 4_000_000_000 } as never];
    writeProfile(kv, p, key);
    expect(loadProfile(kv, key).progress.history[0].seed).toBe(4_000_000_000);
  });
});
