import { describe, expect, it } from 'vitest';
import { HUNT_IDS } from '../../tactics/content/encounters';
import { ABILITIES, ENCOUNTERS, HEROES, HERO_IDS, LINK_ABILITIES, validateContent } from '../../tactics/content';
import { CONTRACTS, OPTIONAL_CONTRACTS, MILESTONES } from '../../tactics/content/contracts';
import { ITEMS, ITEM_IDS, SLOTS, SUPPLY_CAP } from '../../tactics/content/items';
import { createBattle, preview, react, submit } from '../../tactics/core/engine';
import { restore, serialize } from '../../tactics/core/save';
import { extraAbilities, whyNot } from '../../tactics/core/options';
import { actorOf } from '../../tactics/core/actors';
import { RULES } from '../../tactics/core/rules';
import type { BattleState } from '../../tactics/core/types';
import { LEVEL_CAP, levelFor, xpFor } from '../../tactics/progression/levels';
import { CAPS, heroNumbers } from '../../tactics/progression/stats';
import {
  blankProfile,
  buy,
  claimVictory,
  contractOptions,
  contractSeed,
  equip,
  hasUltimate,
  levelOf,
  rest,
  sanitiseProfile,
  sell,
  spendSupplies,
  unequip,
  unlockedForms,
  whyNotBuy,
  type Profile,
} from '../../tactics/progression/profile';
import { SAVE_KEY, blankSave, loadSave, validate, writeSave, type KV } from '../../tactics/save/save';

const mem = (): KV => {
  const d = new Map<string, string>();
  return {
    getItem: k => d.get(k) ?? null,
    setItem: (k, v) => {
      d.set(k, v);
    },
    removeItem: k => {
      d.delete(k);
    },
  };
};
const must = (r: { ok: boolean; profile?: Profile; reason?: string }): Profile => {
  expect(r.reason).toBeUndefined();
  return r.profile!;
};
/** a battle where the named hero acts first and the foes wait */
function ready(party: string[], opts: Parameters<typeof createBattle>[2] = {}, who = party[0]): BattleState {
  const s = createBattle('patrol', 3, { party, ...opts });
  for (const a of s.actors) {
    a.hp = a.maxHp = 100000;
    if (a.side === 'enemy') a.nextAct = 1e9;
    else {
      a.nextAct = a.defId === who ? 0 : 1000;
      a.famCd = 99;
    }
  }
  const h = s.actors.find(a => a.defId === who)!;
  s.active = h.id;
  s.phase = 'command';
  s.tick = 0;
  return s;
}
const hero = (s: BattleState, id: string) => s.actors.find(a => a.defId === id)!;
const turnTo = (s: BattleState, id: string) => {
  s.active = hero(s, id).id;
  s.phase = 'command';
};
/** a finished, won contract battle for `party` */
function won(p: Profile, contract: string, party: string[]): BattleState {
  const o = contractOptions(p, contract, party);
  expect(o.ok).toBe(true);
  const s = createBattle(contract, contractSeed(p, contract), (o as { options: object }).options);
  s.outcome = 'won';
  s.phase = 'won';
  return s;
}
const clearTo = (p: Profile, contract: string, party = ['kai']): Profile => {
  let next = p;
  for (const c of CONTRACTS) {
    next = claimVictory(rest(next), c.id, won(rest(next), c.id, party)).profile;
    if (c.id === contract) break;
  }
  return next;
};

describe('levels and hero numbers', () => {
  it('uses the stated cumulative thresholds up to the cap', () => {
    expect([1, 2, 3, 5, 20].map(xpFor)).toEqual([0, 100, 300, 1000, 19000]);
    for (let l = 1; l <= LEVEL_CAP; l++) {
      expect(levelFor(xpFor(l))).toBe(l);
      if (l > 1) expect(levelFor(xpFor(l) - 1)).toBe(l - 1);
    }
    expect(levelFor(1e9)).toBe(LEVEL_CAP);
  });
  it('level 1 with nothing worn is the contract baseline, growth is linear and rounded once', () => {
    for (const id of HERO_IDS) expect(heroNumbers(id, 1)).toMatchObject({ maxHp: HEROES[id].maxHp, stats: HEROES[id].stats, perks: [] });
    expect(heroNumbers('kai', 11)).toMatchObject({
      maxHp: Math.round(HEROES.kai.maxHp * 1.5),
      stats: {
        atk: Math.round(HEROES.kai.stats.atk * 1.4),
        def: Math.round(HEROES.kai.stats.def * 1.3),
        spd: Math.round(HEROES.kai.stats.spd * 1.1),
      },
    });
  });
  it('equipment adds capped percentages and a perk never stacks', () => {
    const n = heroNumbers('kai', 1, ['oathforged_claw', 'null_aegis', 'bond_knot', 'bond_knot']);
    for (const k of Object.keys(CAPS) as (keyof typeof CAPS)[]) expect(n.bonus[k]).toBeLessThanOrEqual(CAPS[k]);
    expect(n.perks.filter(x => x === 'link')).toHaveLength(1);
  });
  it('ships 18 items over three slots and three rarities, and the content is consistent', () => {
    expect(validateContent()).toEqual([]);
    expect(ITEM_IDS.length).toBeGreaterThanOrEqual(16);
    expect(new Set(ITEM_IDS.map(i => ITEMS[i].slot))).toEqual(new Set(SLOTS));
    expect(new Set(ITEM_IDS.map(i => ITEMS[i].rarity)).size).toBe(3);
  });
});

describe('equipment, shop and rest', () => {
  it('equips by slot with a level gate, moves an instance instead of doubling it, and removes safely', () => {
    let p = blankProfile();
    p = must(equip(p, 'kai', 1));
    expect(p.heroes.kai.gear.armor).toBe(1);
    p = must(equip(p, 'ren', 1));
    expect(p.heroes.ren.gear.armor).toBe(1);
    expect(p.heroes.kai.gear.armor).toBeNull();
    p = must(unequip(p, 'ren', 'armor'));
    expect(p.heroes.ren.gear.armor).toBeNull();
    expect(unequip(p, 'ren', 'armor').ok).toBe(false);
    p.inventory.push({ uid: 9, item: 'null_aegis' });
    expect(equip(p, 'kai', 9)).toMatchObject({ ok: false, reason: 'Needs level 8' });
    expect(equip(p, 'kai', 77).ok).toBe(false);
  });
  it('buys and sells in whole shards without going negative or duplicating, with stock and carry limits', () => {
    let p = blankProfile();
    const start = p.shards;
    p = must(buy(p, 'vial'));
    expect(p.shards).toBe(start - 45);
    expect(p.supplies.vial).toBe(2);
    expect(whyNotBuy(p, 'warden_mantle')).toMatch(/Warden/);
    expect(whyNotBuy(p, 'null_aegis')).toMatch(/Seraph/);
    p.shards = 10;
    expect(buy(p, 'draught')).toMatchObject({ ok: false, reason: 'Not enough shards' });
    expect(p.shards).toBe(10);
    p.shards = 5000;
    p.supplies.draught = SUPPLY_CAP;
    expect(buy(p, 'draught').ok).toBe(false);
    p.milestones = ['ms_warden', 'ms_seraph'];
    expect(whyNotBuy(p, 'null_aegis')).toMatch(/Ashen Ember/);
    p.materials.ashen_ember = 7;
    p = must(buy(p, 'null_aegis'));
    expect(p.materials.ashen_ember).toBe(1);
    const uid = p.inventory.at(-1)!.uid;
    p.heroes.kai.xp = xpFor(8);
    p = must(equip(p, 'kai', uid));
    expect(sell(p, uid)).toMatchObject({ ok: false });
    p = must(unequip(p, 'kai', 'armor'));
    const before = p.shards;
    p = must(sell(p, uid));
    expect(p.shards).toBe(before + Math.floor(ITEMS.null_aegis.price * 0.4));
    expect(sell(p, uid).ok).toBe(false);
  });
  it('only resting heals; gear changes keep wounds', () => {
    let p = blankProfile();
    p.heroes.kai.hp = 0.4;
    p.heroes.ren.ko = true;
    p.heroes.ren.hp = 0;
    p = must(equip(p, 'kai', 1));
    expect(p.heroes.kai.hp).toBe(0.4);
    const o = contractOptions(p, 'patrol', ['kai', 'ren']);
    expect(o.ok && o.options.heroes!.ren.hp).toBe(0);
    expect(contractOptions(p, 'patrol', ['ren'])).toMatchObject({ ok: false });
    expect(contractOptions(p, 'warden', ['kai'])).toMatchObject({ ok: false });
    p = rest(p);
    expect(p.heroes.ren).toMatchObject({ ko: false, hp: 1 });
  });
});

describe('contracts and rewards', () => {
  it('a new profile fields level 1 base heroes only, with scaling and the bag', () => {
    const o = contractOptions(blankProfile(), 'patrol', ['kai']);
    if (!o.ok) throw new Error(o.reason);
    const s = createBattle('patrol', 1, o.options);
    expect(s.actors[0]).toMatchObject({ level: 1, forms: [0], arts: false });
    expect(s.items).toEqual({ draught: 2, vial: 1 });
    s.actors[0].drive = 100;
    s.active = 'h0';
    expect(whyNot(s, s.actors[0], ABILITIES.transform)).toBe('No form awakened yet');
  });
  it('pays a first clear once: XP shares, shards, material, item and the milestone; a replayed claim changes nothing', () => {
    const p = blankProfile(),
      s = won(p, 'patrol', ['kai', 'ren']);
    hero(s, 'ren').ko = true;
    hero(s, 'ren').hp = 0;
    hero(s, 'kai').hp = Math.round(hero(s, 'kai').maxHp / 2);
    const { profile, reward } = claimVictory(p, 'patrol', s);
    expect(reward).toMatchObject({ first: true, already: false, shards: 70, items: ['wraps_apprentice'], milestones: ['ms_training'] });
    expect(profile.heroes.kai.xp).toBe(100);
    expect(profile.heroes.ren.xp).toBe(50);
    expect(profile.heroes.sora.xp).toBe(60);
    expect(profile.heroes.kai.hp).toBeCloseTo(0.5, 1);
    expect(profile.heroes.ren.ko).toBe(true);
    expect(levelOf(profile, 'kai')).toBe(2);
    expect(unlockedForms(profile, 'kai')).toEqual([0, 1]);
    const again = claimVictory(profile, 'patrol', s);
    expect(again.reward.already).toBe(true);
    expect(again.profile).toBe(profile);
  });
  it('keeps the seed until a win, then pays a repeat less and with no item', () => {
    const p = blankProfile(),
      seed = contractSeed(p, 'patrol');
    expect(contractSeed(p, 'patrol')).toBe(seed);
    const first = claimVictory(p, 'patrol', won(p, 'patrol', ['kai'])).profile;
    expect(contractSeed(first, 'patrol')).not.toBe(seed);
    const second = claimVictory(first, 'patrol', won(first, 'patrol', ['kai']));
    expect(second.reward).toMatchObject({ first: false, shards: Math.floor(70 * 0.35), items: [] });
    expect(second.profile.heroes.kai.xp).toBe(100 + 35);
  });
  it('a lost or unfinished battle pays nothing', () => {
    const p = blankProfile(),
      s = won(p, 'patrol', ['kai']);
    s.outcome = 'lost';
    expect(claimVictory(p, 'patrol', s).profile).toBe(p);
  });
  it('takes only what was used since the last write from the bag, leaving later purchases alone', () => {
    const p = blankProfile();
    p.supplies.draught = 5;
    const next = spendSupplies(p, { draught: 2, vial: 1 }, { draught: 1, vial: 1 });
    expect(next.supplies).toMatchObject({ draught: 4, vial: 1 });
  });
  it('the whole route can be walked: every contract opens in order and every form and ultimate gets earned', () => {
    const p = clearTo(blankProfile(), 'void_sovereign', ['kai', 'ren', 'sora']);
    expect(Object.keys(p.cleared)).toHaveLength(CONTRACTS.length - HUNT_IDS.length);
    for (const id of ['kai', 'ren', 'sora']) {
      expect(unlockedForms(p, id)).toEqual(HEROES[id].forms.map(f => f.id));
      expect(hasUltimate(p, id)).toBe(true);
    }
    expect(unlockedForms(p, 'vex')).toEqual([0]);
    expect(hasUltimate(p, 'vex')).toBe(false);
    const v = clearTo(blankProfile(), 'void_sovereign', ['vex']);
    expect(unlockedForms(v, 'vex')).toEqual([0, 1, 2]);
    expect(hasUltimate(v, 'vex')).toBe(true);
  });
  it('recommended levels follow the route’s own XP, with rewards inside the stated bands', () => {
    let xp = 0;
    for (const c of CONTRACTS.filter(q => HUNT_IDS.includes(q.id))) {
      const after = CONTRACTS.find(q => q.id === c.after)!;
      expect(c.level).toBe(after.level + 1);
      expect(ENCOUNTERS[c.id].arena).toBe(ENCOUNTERS[after.id].arena);
      expect(c.xp).toBeLessThanOrEqual(250);
    }
    for (const c of CONTRACTS.filter(q => !HUNT_IDS.includes(q.id))) {
      expect(c.level).toBe(levelFor(xp));
      if (!OPTIONAL_CONTRACTS.includes(c.id)) xp += c.xp;
      const t = ENCOUNTERS[c.id].tier;
      const [lo, hi] = t === 'normal' ? [60, 120] : t === 'boss' ? [300, 600] : [150, 250];
      expect(c.xp, c.id).toBeGreaterThanOrEqual(lo);
      expect(c.xp, c.id).toBeLessThanOrEqual(hi);
    }
    expect(MILESTONES.every(m => m.id.startsWith('ms_'))).toBe(true);
  });
});

describe('the Ultimate', () => {
  it('fills once per damaging action and per hurtful hostile action, costs the whole gauge and builds nothing from itself', () => {
    const s = ready(['kai']),
      k = hero(s, 'kai');
    expect(k.ult).toBe(0);
    expect(whyNot(s, k, ABILITIES.ult_kai)).toBe('Ultimate 0 / 100');
    submit(s, { ability: 'kai_attack0', target: 'e0' });
    expect(k.ult).toBe(RULES.ult.onAction);
    s.active = k.id;
    s.phase = 'command';
    k.ult = 100;
    const drive = k.drive;
    expect(submit(s, { ability: 'ult_kai' }).ok).toBe(true);
    expect(k.ult).toBe(0);
    expect(k.drive).toBe(drive);
  });
  it('is hidden until learned', () => {
    const s = ready(['kai'], { heroes: { kai: { ...heroNumbers('kai', 1), level: 1, hp: 500, forms: [], perks: [], arts: false } } });
    expect(extraAbilities(s, hero(s, 'kai')).some(a => a.kind === 'ultimate')).toBe(false);
    expect(whyNot(s, hero(s, 'kai'), ABILITIES.ult_kai)).toBe('Not yet learned');
  });
  it('Zenith Phoenix also mends the party', () => {
    const s = ready(['sora', 'kai']),
      k = hero(s, 'kai'),
      o = hero(s, 'sora');
    k.hp = k.maxHp - 50000;
    o.ult = 100;
    turnTo(s, 'sora');
    submit(s, { ability: 'ult_sora' });
    expect(k.hp).toBe(k.maxHp - 30000);
  });
});

describe('Link techniques', () => {
  it('there are the ten pairs and two trios, each using every named hero', () => {
    expect(LINK_ABILITIES.filter(l => l.heroes!.length === 2)).toHaveLength(10);
    expect(LINK_ABILITIES.filter(l => l.heroes!.length === 3)).toHaveLength(2);
    expect(new Set(LINK_ABILITIES.filter(l => l.heroes!.length === 2).map(l => [...l.heroes!].sort().join('+'))).size).toBe(10);
  });
  it.each(LINK_ABILITIES.map(l => [l.id, l] as const))(
    '%s spends the gauge, strikes with each hero and delays the partners without an extra turn',
    (id, def) => {
      const s = ready(def.heroes!),
        actor = hero(s, def.heroes![0]);
      s.link = 100;
      turnTo(s, actor.defId);
      const before = s.actors
        .filter(a => a.side === 'hero' && a !== actor)
        .map(a => ({ a, at: a.nextAct, energy: a.energy, drive: a.drive, ult: a.ult }));
      const pv = preview(s, actor.id, id, 'e0');
      expect(pv.ok).toBe(true);
      expect(pv.targets.length).toBeGreaterThan(0);
      const from = s.evSeq;
      expect(submit(s, { ability: id, target: def.target === 'all' ? undefined : 'e0' }).ok).toBe(true);
      const hits = s.events.filter(e => e.seq >= from && e.t === 'hit');
      expect(new Set(hits.map(e => (e.t === 'hit' ? e.source : '')))).toEqual(
        new Set(s.actors.filter(a => def.heroes!.includes(a.defId)).map(a => a.id)),
      );
      expect(hits.some(e => e.t === 'hit' && e.assist)).toBe(false);
      expect(s.link).toBe(0);
      expect(actor.ult).toBe(0);
      for (const p of before) {
        expect(p.a.nextAct).toBeGreaterThanOrEqual(Math.max(p.at, Math.ceil((RULES.tickBase * def.partnerDelay!) / (p.a.stats.spd * 1.2))));
        expect(p.a).toMatchObject({ energy: p.energy, drive: p.drive, ult: p.ult });
      }
    },
  );
  it('needs a full gauge and every named hero standing', () => {
    const s = ready(['kai', 'ren']),
      k = hero(s, 'kai');
    expect(whyNot(s, k, ABILITIES.link_kai_ren, 'e0')).toBe('Link 0 / 100');
    s.link = 100;
    hero(s, 'ren').ko = true;
    expect(whyNot(s, k, ABILITIES.link_kai_ren, 'e0')).toBe('Ren is down');
    expect(extraAbilities(s, k).some(a => a.id === 'link_kai_sora')).toBe(false);
  });
  it('the gauge grows when a different hero follows up, on a weakness once per action, and on a perfect defence; never solo', () => {
    const s = ready(['kai', 'sora']);
    submit(s, { ability: 'kai_attack0', target: 'e0' });
    expect(s.link).toBe(0);
    turnTo(s, 'sora');
    submit(s, { ability: 'sora_attack0', target: 'e0' });
    expect(s.link).toBe(RULES.link.relay + RULES.link.edge);
    turnTo(s, 'sora');
    submit(s, { ability: 'sora_attack0', target: 'e0' });
    expect(s.link).toBe(RULES.link.relay + 2 * RULES.link.edge);
    const solo = ready(['kai']);
    submit(solo, { ability: 'kai_attack0', target: 'e0' });
    expect(solo.link).toBe(0);
    const d = createBattle('patrol', 9, { party: ['kai', 'ren'] });
    for (let i = 0; i < 40 && d.phase !== 'reaction'; i++) submit(d, { ability: 'guard' });
    expect(d.phase).toBe('reaction');
    const at = d.link;
    react(d, { kind: 'dodge', grade: 'perfect' });
    expect(d.link).toBe(Math.min(100, at + RULES.link.edge));
  });
});

describe('supplies and perks', () => {
  it('a draught heals, a vial restores Energy, an ember raises the fallen; each costs a turn and one supply', () => {
    const s = ready(['kai', 'ren'], { supplies: { draught: 1, vial: 1, ember: 1 } }),
      k = hero(s, 'kai'),
      r = hero(s, 'ren');
    expect(whyNot(s, k, ABILITIES.item_ember)).toBe('No one is down');
    r.hp = 1000;
    submit(s, { ability: 'item_draught', target: r.id });
    expect(r.hp).toBe(1000 + 35000);
    expect(s.items.draught).toBe(0);
    expect(whyNot(s, k, ABILITIES.item_draught)).toBe('None left');
    turnTo(s, 'kai');
    r.energy = 0;
    submit(s, { ability: 'item_vial', target: r.id });
    expect(r.energy).toBe(50);
    turnTo(s, 'kai');
    r.ko = true;
    r.hp = 0;
    submit(s, { ability: 'item_ember', target: r.id });
    expect(r).toMatchObject({ ko: false, hp: 30000 });
    expect(s.link).toBe(0);
  });
  it('perks change the battle they are worn into', () => {
    const base = heroNumbers('kai', 1),
      s = createBattle('patrol', 2, {
        party: ['kai'],
        heroes: { kai: { ...base, level: 1, hp: base.maxHp, forms: [], perks: ['kindled', 'surge', 'warded', 'zenith'], arts: true } },
      });
    expect(s.actors[0]).toMatchObject({ energy: RULES.startEnergy + 20, drive: 20, ult: 30, shield: Math.round(base.maxHp * 0.15) });
  });
});

describe('saving progression', () => {
  it('migrates a B41 save and resumes its suspended battle as practice', () => {
    const live = createBattle('warden', 5, { party: ['kai', 'vex'], training: true }),
      old = JSON.parse(serialize(live));
    old.v = 3;
    for (const k of ['link', 'lastStriker', 'items', 'scale']) delete old[k];
    for (const a of old.actors) for (const k of ['level', 'forms', 'perks', 'ult', 'arts']) delete a[k];
    const v1 = {
      v: 1,
      settings: { timing: 'extended', quick: true, reduced: false },
      party: ['kai', 'vex'],
      records: { patrol: { wins: 2, losses: 0, bestTurns: 9 } },
      session: { encounter: 'warden', seed: 5, training: true, party: ['kai', 'vex'], snapshot: JSON.stringify(old), at: 1 },
    };
    const s = validate(v1)!;
    expect(s.v).toBe(3);
    expect(s.campaign).toBeNull();
    expect(s.records.patrol.wins).toBe(2);
    expect(s.profile).toEqual(blankProfile());
    expect(s.session?.mode).toBe('practice');
    const back = restore(s.session!.snapshot)!;
    expect(back.v).toBe(4);
    expect(back.actors[0].forms).toEqual([0, 1, 2, 3]);
    expect(submit(back, { ability: 'guard' }).ok || back.phase === 'reaction').toBe(true);
  });
  it('round-trips a profile and repairs hostile values', () => {
    const kv = mem();
    const p = clearTo(blankProfile(), 'warden', ['kai', 'ren']);
    expect(writeSave(kv, { ...blankSave(), profile: p })).toBe(true);
    expect(loadSave(kv, SAVE_KEY).save.profile).toEqual(p);
    const bad = sanitiseProfile({
      shards: -50,
      inventory: [
        { uid: 1, item: 'nope' },
        { uid: 2, item: 'travel_vest' },
        { uid: 2, item: 'travel_vest' },
      ],
      heroes: { kai: { xp: -3, hp: 9, gear: { armor: 2, focus: 2 } }, ren: { xp: 0, gear: { armor: 2 } } },
      supplies: { draught: 99 },
      milestones: ['ms_fake', 'ms_warden', 'ms_warden'],
      cleared: { patrol: -1 },
    });
    expect(bad.shards).toBe(0);
    expect(bad.inventory).toEqual([{ uid: 2, item: 'travel_vest' }]);
    expect(bad.heroes.kai.gear).toEqual({ focus: null, armor: 2, charm: null });
    expect(bad.heroes.ren.gear.armor).toBeNull();
    expect(bad.heroes.kai.hp).toBe(1);
    expect(bad.supplies.draught).toBe(SUPPLY_CAP);
    expect(bad.milestones).toEqual(['ms_warden']);
    expect(bad.cleared).toEqual({});
    expect(bad.nextUid).toBe(3);
  });
  it('a corrupt main save falls back to the backup with its progression', () => {
    const kv = mem();
    const p = clearTo(blankProfile(), 'patrol');
    writeSave(kv, { ...blankSave(), profile: p });
    writeSave(kv, { ...blankSave(), profile: p });
    kv.setItem(SAVE_KEY, '{');
    const l = loadSave(kv);
    expect(l.recovered).toBe('backup');
    expect(l.save.profile.cleared.patrol).toBe(1);
  });
  it('a battle snapshot carries the meters, the bag, forms, perks and scaling', () => {
    const s = ready(['kai', 'sora'], { supplies: { vial: 2 }, scale: { hp: 1.5, atk: 1.2, def: 1.1, spd: 1 } });
    s.link = 55;
    hero(s, 'kai').ult = 40;
    const back = restore(serialize(s))!;
    expect(back.link).toBe(55);
    expect(back.items).toEqual({ vial: 2 });
    expect(back.scale.hp).toBe(1.5);
    expect(actorOf(back, 'h0').ult).toBe(s.actors[0].ult);
  });
});
