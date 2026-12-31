import { describe, expect, it } from 'vitest';
import { HUNT_IDS } from '../../tactics/content/encounters';
import {
  acknowledge,
  areaOpen,
  chapterOf,
  completed,
  markers,
  mark,
  newCampaign,
  objective,
  pending,
  roster,
  sanitiseCampaign,
  takePart,
  talkQuest,
  travel,
  wake,
  partVisible,
  settle,
  type CampaignState,
} from '../../tactics/campaign/state';
import { AREA_IDS, QUESTS, STEPS, TRIALS } from '../../tactics/campaign/steps';
import { SCENES } from '../../tactics/campaign/story';
import { thingsFor, worldView } from '../../tactics/campaign/things';
import { ITEMS, TEMPER_MAX } from '../../tactics/content/items';
import { CONTRACT_BY_ID, MILESTONES } from '../../tactics/content/contracts';
import { ENCOUNTERS } from '../../tactics/content';
import { createBattle } from '../../tactics/core/engine';
import { actorOf } from '../../tactics/core/actors';
import {
  blankProfile,
  buy,
  claimVictory,
  contractOptions,
  contractSeed,
  hasUltimate,
  numbersOf,
  sanitiseProfile,
  sell,
  temper,
  unlockedForms,
  type Profile,
} from '../../tactics/progression/profile';
import { blankSave, loadSave, validate, writeSave, SAVE_KEY, type KV } from '../../tactics/save/save';

const mem = (): KV => {
  const m = new Map<string, string>();
  return {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
    removeItem: k => {
      m.delete(k);
    },
  };
};
/** a battle of this contract, decided for the party without playing it */
function win(p: Profile, encounter: string, party: string[]): Profile {
  const o = contractOptions(p, encounter, party, { story: true });
  if (!o.ok) throw new Error(`${encounter}: ${o.reason}`);
  const s = createBattle(encounter, contractSeed(p, encounter), o.options);
  for (const a of s.actors)
    if (a.side === 'enemy') {
      actorOf(s, a.id).hp = 0;
      a.ko = true;
    }
  s.outcome = 'won';
  return claimVictory(p, encounter, s).profile;
}
/** plays the whole route: every pending card is read, every journey made, every story fight won with a legal party */
function playThrough(trials = true) {
  let p = blankProfile(),
    c: CampaignState = newCampaign();
  const seen: string[] = [],
    order: string[] = [];
  for (let guard = 0; guard < 400 && !completed(c); guard++) {
    const now = pending(c, p);
    if (now) {
      seen.push(now.kind === 'scene' ? now.scene : `chapter ${now.n}`);
      c = acknowledge(c, p, now);
      continue;
    }
    const o = objective(c, p);
    if (c.area !== o.area) {
      const next = travel(c, p, o.area);
      expect(next.area, `travel to ${o.area}`).toBe(o.area);
      c = next;
      continue;
    }
    expect(o.encounter, `stuck at ${STEPS[c.step].id}`).toBeDefined();
    const m = markers(c, p, c.area).find(x => x.encounter === o.encounter)!;
    expect(m.state).toBe('story');
    const joined = [...roster(c)].sort((a, b) => p.bossWins[a].length - p.bossWins[b].length),
      party = [...new Set([m.needs, ...joined].filter((x): x is string => !!x))].slice(0, 3);
    p = win(p, o.encounter!, party);
    order.push(o.encounter!);
    c = acknowledge(c, p, null);
    c = { ...c };
    c = travel({ ...c, area: 'nexus' }, p, o.area);
    if (trials)
      for (const t of TRIALS)
        if (!p.cleared[t.encounter] && markers(c, p, t.area).some(x => x.encounter === t.encounter && x.state === 'trial')) {
          p = win(
            p,
            t.encounter,
            [
              t.needs,
              ...roster(c)
                .filter(h => h !== t.needs)
                .sort((a, b) => p.bossWins[a].length - p.bossWins[b].length),
            ].slice(0, 3),
          );
          order.push(t.encounter);
        }
  }
  return { p, c, seen, order };
}

describe('the campaign route', () => {
  it('runs from a new game to the credits with five chapters, every story scene and every mandatory fight', () => {
    const { p, c, seen, order } = playThrough();
    expect(completed(c)).toBe(true);
    expect(seen.filter(s => s.startsWith('chapter'))).toEqual([1, 2, 3, 4, 5].map(n => `chapter ${n}`));
    for (const s of STEPS) if (s.kind === 'scene') expect(seen, s.scene).toContain(s.scene);
    for (const t of TRIALS) expect(seen).toContain(t.won);
    expect(order.length).toBe(Object.keys(ENCOUNTERS).length - HUNT_IDS.length);
    expect(roster(c)).toEqual(['kai', 'ren', 'sora', 'vex', 'astra']);
    expect(chapterOf(c)).toBe(5);
    expect(p.cleared.void_sovereign).toBe(1);
  });
  it('awakens every form before the final fight when both trials are taken, and every ultimate by the end', () => {
    const { p } = playThrough();
    for (const [h, top] of [
      ['kai', 3],
      ['ren', 2],
      ['sora', 2],
      ['vex', 2],
      ['astra', 2],
    ] as const) {
      expect(unlockedForms(p, h), h).toEqual(Array.from({ length: top + 1 }, (_, i) => i));
      expect(hasUltimate(p, h), h).toBe(true);
    }
    expect(MILESTONES.every(m => p.milestones.includes(m.id))).toBe(true);
  });
  it('finishes without the optional trials, which only cost the two forms they teach', () => {
    const { p, c } = playThrough(false);
    expect(completed(c)).toBe(true);
    expect(unlockedForms(p, 'kai')).toEqual([0, 1, 2, 3]);
    expect(unlockedForms(p, 'ren')).toEqual([0, 1]);
    expect(unlockedForms(p, 'vex')).toEqual([0, 1]);
  });
  it('recruits in order and only lets the story fight of the moment be engaged', () => {
    const p = blankProfile();
    let c = newCampaign();
    expect(roster(c)).toEqual(['kai']);
    expect(areaOpen(c, 'gloam')).toBe(false);
    c = acknowledge(c, p, pending(c, p));
    c = acknowledge(c, p, pending(c, p));
    expect(areaOpen(c, 'gloam')).toBe(true);
    expect(areaOpen(c, 'ashen')).toBe(false);
    expect(travel(c, p, 'seam').area).toBe('nexus');
    c = travel(c, p, 'gloam');
    c = acknowledge(c, p, pending(c, p));
    expect(markers(c, p, 'gloam').map(m => m.encounter)).toEqual(['patrol']);
    expect(worldView(c, p).goal).toBe('fight:patrol');
  });
  it('rematches never move or rewind the story and pay the smaller reward once each', () => {
    const { p, c } = playThrough();
    const before = p.shards,
      again = win(p, 'patrol', ['kai']);
    expect(again.cleared.patrol).toBe(2);
    expect(again.shards - before).toBeLessThan(CONTRACT_BY_ID.patrol.shards + 70);
    expect(again.inventory.length).toBe(p.inventory.length);
    expect(acknowledge(c, again, pending(c, again)).step).toBe(c.step);
    const o = contractOptions(again, 'patrol', ['kai'], { story: true });
    if (!o.ok) throw new Error(o.reason);
    const s = createBattle('patrol', 1, o.options);
    s.outcome = 'won';
    const once = claimVictory(again, 'patrol', s).profile,
      twice = claimVictory(once, 'patrol', s);
    expect(twice.reward.already).toBe(true);
    expect(twice.profile).toBe(once);
  });
  it('a save with earlier contract progress starts the story without repeating those fights', () => {
    let p = blankProfile();
    p = win(p, 'patrol', ['kai']);
    p = win(p, 'gloam_elite', ['kai']);
    let c = newCampaign();
    for (let i = 0; i < 20; i++) {
      const now = pending(c, p);
      if (now) {
        c = acknowledge(c, p, now);
        continue;
      }
      const o = objective(c, p);
      if (c.area !== o.area) {
        c = travel(c, p, o.area);
        continue;
      }
      break;
    }
    expect(objective(c, p).encounter).toBe('gloam_mixed');
    expect(roster(c)).toEqual(['kai', 'ren', 'sora']);
  });
  it('moves on as soon as the story fight is won', () => {
    const p = blankProfile();
    let c = newCampaign();
    c = acknowledge(c, p, pending(c, p));
    c = acknowledge(c, p, pending(c, p));
    c = travel(c, p, 'gloam');
    c = acknowledge(c, p, pending(c, p));
    const after = settle(c, win(p, 'patrol', ['kai']));
    expect(after.step).toBe(c.step + 1);
    expect(settle(after, win(p, 'patrol', ['kai']))).toBe(after);
  });
  it('does not answer an earlier record’s trial before the story reaches it', () => {
    let p = blankProfile();
    p = win(p, 'patrol', ['kai']);
    p = { ...p, cleared: { ...p.cleared, oathkeeper: 1 } };
    expect(pending(newCampaign(), p)).toMatchObject({ kind: 'scene', scene: 'prologue' });
  });
  it('wakes a defeated party at its checkpoint, rested, with nothing earned taken away', () => {
    const p = { ...blankProfile(), shards: 500 };
    p.heroes.kai.ko = true;
    p.heroes.kai.hp = 0;
    const w = wake({ ...newCampaign(), area: 'gloam', checkpoint: 'gloam', x: 9, y: 9 }, p);
    expect(w.profile.heroes.kai).toMatchObject({ ko: false, hp: 1 });
    expect(w.profile.shards).toBe(500);
    expect(w.campaign).toMatchObject({ area: 'gloam', x: -1, y: -1 });
  });
});

describe('side quests and discoveries', () => {
  const late = () => playThrough().c;
  it('has two per realm, each paying its own keepsake', () => {
    for (const area of ['gloam', 'ashen', 'aetherfall', 'paradox']) expect(QUESTS.filter(q => q.area === area)).toHaveLength(2);
    expect(new Set(QUESTS.map(q => q.reward)).size).toBe(8);
    for (const q of QUESTS) expect(ITEMS[q.reward].keepsake).toBe(true);
  });
  it('offers, collects and pays exactly once', () => {
    let c = late(),
      p = blankProfile();
    for (const q of QUESTS) {
      if (q.kind === 'quest') {
        expect(partVisible(c, q.parts[0])).toBe(false);
        c = talkQuest(c, p, q.giver!)!.campaign;
        expect(c.quests[q.id]).toBe('active');
      }
      for (const part of q.parts) {
        const f = takePart(c, p, part)!;
        c = f.campaign;
        p = f.profile;
        expect(takePart(c, p, part)).toBeNull();
      }
      if (q.kind === 'quest') {
        const f = talkQuest(c, p, q.giver!)!;
        expect(f.reward?.item).toBe(q.reward);
        c = f.campaign;
        p = f.profile;
        expect(talkQuest(c, p, q.giver!)).toBeNull();
      }
      expect(c.quests[q.id]).toBe('done');
      expect(p.inventory.filter(o => o.item === q.reward)).toHaveLength(1);
    }
    expect(p.shards).toBe(blankProfile().shards + QUESTS.reduce((t, q) => t + q.shards, 0));
  });
  it('never sells or buys back a keepsake', () => {
    const p = { ...blankProfile(), shards: 5000, inventory: [{ uid: 9, item: 'relay_key' }] };
    expect(sell(p, 9).ok).toBe(false);
    expect(buy(p, 'relay_key').ok).toBe(false);
  });
  it('shows the right things in each area', () => {
    const c = late(),
      p = playThrough().p;
    for (const area of AREA_IDS) {
      const t = thingsFor(c, p, area);
      expect(t.map(x => x.id)).toContain('gate');
      expect(new Set(t.map(x => x.id)).size).toBe(t.length);
    }
  });
});

describe('tempering', () => {
  it('spends shards for a lasting, capped improvement', () => {
    let p: Profile = { ...blankProfile(), shards: 5000 };
    p.heroes.kai.gear.armor = 1;
    const base = numbersOf(p, 'kai').maxHp;
    for (let i = 0; i < TEMPER_MAX; i++) {
      const d = temper(p, 1);
      if (!d.ok) throw new Error(d.reason);
      p = d.profile;
    }
    expect(p.inventory.find(o => o.uid === 1)!.plus).toBe(TEMPER_MAX);
    expect(numbersOf(p, 'kai').maxHp).toBeGreaterThan(base);
    expect(temper(p, 1).ok).toBe(false);
    expect(p.shards).toBe(5000 - 120 - 220 - 360);
    expect(sanitiseProfile(p).inventory.find(o => o.uid === 1)!.plus).toBe(TEMPER_MAX);
    expect(sanitiseProfile({ ...p, inventory: [{ uid: 1, item: 'travel_vest', plus: 99 }] }).inventory[0].plus).toBe(TEMPER_MAX);
  });
});

describe('campaign saving', () => {
  it('round-trips a campaign and repairs hostile values', () => {
    const kv = mem(),
      { c, p } = playThrough();
    const save = { ...blankSave(), campaign: c, profile: p };
    expect(writeSave(kv, save)).toBe(true);
    expect(loadSave(kv, SAVE_KEY).save.campaign).toEqual(c);
    const bad = sanitiseCampaign({
      area: 'moon',
      x: 'a',
      step: 1e9,
      flags: [1, 'lesson:queue'],
      quests: { nope: 'done', q_logs: 'weird' },
      leader: 'bob',
    })!;
    expect(bad).toMatchObject({ area: 'nexus', x: -1, step: STEPS.length - 1, flags: ['lesson:queue'], quests: {}, leader: 'kai' });
    expect(sanitiseCampaign({ area: 'seam', step: 0 })!.area).toBe('nexus');
    expect(sanitiseCampaign(null)).toBeNull();
  });
  it('migrates a version 2 save with no campaign and keeps Stillfire where it was earned', () => {
    const v2 = {
      v: 2,
      settings: {},
      party: ['kai'],
      records: {},
      session: null,
      profile: { ...blankProfile(), milestones: ['ms_seraph'], shards: 77 },
    };
    const s = validate(v2)!;
    expect(s.v).toBe(3);
    expect(s.campaign).toBeNull();
    expect(s.profile.shards).toBe(77);
    expect(s.profile.milestones).toContain('ms_kai_still');
    expect(validate({ ...s, profile: { ...s.profile, milestones: ['ms_seraph'] } })!.profile.milestones).toEqual(['ms_seraph']);
  });
  it('keeps the story save apart from Fracture Rush', () => {
    expect(SAVE_KEY).toBe('kyntraze-tactics-v1');
    expect(mark(newCampaign(), 'a', 'a').flags).toEqual(['a']);
    expect(Object.keys(SCENES).length).toBeGreaterThan(25);
  });
});
