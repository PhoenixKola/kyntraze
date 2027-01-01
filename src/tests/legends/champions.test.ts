import { describe, expect, it } from 'vitest';
import { CARD, CARDS, CONTENT_VERSION } from '../../legends/content/cards';
import { FORMS, TOP, formId, overdriveId } from '../../legends/content/champions';
import { awakenProblem, defId, goalsOf, nextForm, problem, stats } from '../../legends/core/board';
import { applyAction, createMatch, replay } from '../../legends/core/engine';
import { RULES, type GoalOn, type HeroId, type State, type Unit } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';
import { act, attack, awaken, block, decks, events, fuse, held, pass, play, position, ref, resolve, unit } from './kit';

const HEROES: HeroId[] = ['kai', 'ren', 'sora', 'vex'];
/** progress that satisfies every goal of a stage */
const ready = (hero: HeroId, form: number): Partial<Unit>['progress'] =>
  Object.fromEntries(
    (CARD[form ? formId(hero, form) : `${hero}_champion`].goals ?? []).map(g => [g.on, Array.from({ length: g.need }, (_, i) => `k${i}`)]),
  );
const champion = (hero: HeroId, patch: Partial<Unit> = {}): [string, Partial<Unit>] => [`${hero}_champion`, patch];
const top = (hero: HeroId, patch: Partial<Unit> = {}) => champion(hero, { form: TOP[hero], ...patch });
const back = (s: State) => pass(pass(s));
const have = (s: State, slot: number, on: GoalOn) => unit(s, 0, slot)!.progress[on]?.length ?? 0;

describe('the champion chains', () => {
  it('holds eleven forms and five Overdrive states with the agreed costs and stats, none deckable', () => {
    expect(FORMS.filter(f => f.kind === 'form').length).toBe(11);
    expect(FORMS.filter(f => f.kind === 'overdrive').length).toBe(5);
    expect(CARDS.some(c => c.kind === 'form' || c.kind === 'overdrive')).toBe(false);
    const line = (hero: HeroId) =>
      [`${hero}_champion`, ...Array.from({ length: TOP[hero] }, (_, i) => formId(hero, i + 1))].map(
        id => `${CARD[id].cost}:${CARD[id].atk}/${CARD[id].hp}`,
      );
    expect(line('kai')).toEqual(['3:3/5', '1:4/5', '2:5/7', '3:7/9']);
    expect(line('ren')).toEqual(['3:4/4', '1:5/5', '3:7/8']);
    expect(line('sora')).toEqual(['3:3/5', '1:3/6', '3:5/9']);
    expect(line('vex')).toEqual(['3:3/4', '1:4/6', '3:6/9']);
    expect(line('astra')).toEqual(['3:3/5', '1:4/6', '3:6/9']);
    for (const h of HEROES) {
      expect(CARD[`${h}_beast`].cost).toBeGreaterThanOrEqual(2);
      expect(CARD[`${h}_beast`].cost).toBeLessThanOrEqual(4);
      expect(CARD[overdriveId(h)].cost).toBe(RULES.fusion);
    }
  });
  it('gives every form a goal before it, a passive and a Technique that grows with it', () => {
    for (const h of HEROES)
      for (let stage = 1; stage <= TOP[h]; stage++) {
        expect(CARD[stage > 1 ? formId(h, stage - 1) : `${h}_champion`].goals?.length, `${h} ${stage}`).toBeGreaterThan(0);
        expect(CARD[formId(h, stage)].triggers?.length, `${h} ${stage}`).toBeGreaterThan(0);
        expect(
          CARDS.some(c => c.allegiance === h && c.boost?.at === stage),
          `${h} stage ${stage} needs a Technique`,
        ).toBe(true);
      }
  });
});

describe('awakening', () => {
  it('walks all nine steps, keeping slot, damage, exhaustion, relic, marks and keywords, with no heal', () => {
    let steps = 0;
    for (const h of HEROES) {
      let s = position({
        units: [
          null,
          null,
          champion(h, {
            damage: 2,
            exhausted: true,
            relic: { iid: 900, card: 'n_plate' },
            keywords: { ward: 'permanent' },
            marks: { brand: 1 },
            guard: 1,
          }),
        ],
      });
      for (let stage = 1; stage <= TOP[h]; stage++) {
        const u = unit(s, 0, 2)!;
        expect(nextForm(u)!.id).toBe(formId(h, stage));
        expect(awakenProblem(s, 0, u.iid)).toMatch(/conditions/);
        u.progress = ready(h, stage - 1)!;
        s.priority = 0;
        s.phase = 'main';
        s.players[0].energy = 10;
        u.hurtBy = [];
        const foe = s.players[1].units;
        void foe;
        const before = stats(s, u),
          iid = u.iid;
        s = awaken(s, 0, 2);
        steps++;
        const now = unit(s, 0, 2)!,
          after = stats(s, now),
          def = CARD[formId(h, stage)],
          prior = CARD[stage > 1 ? formId(h, stage - 1) : `${h}_champion`];
        expect(now.iid).toBe(iid);
        expect(defId(now)).toBe(def.id);
        expect(s.players[0].energy).toBe(10 - def.cost);
        expect([now.damage, now.exhausted, now.relic?.card, now.keywords.ward, now.marks.brand, now.guard]).toEqual([
          2,
          true,
          'n_plate',
          'permanent',
          1,
          1,
        ]);
        expect(after.attack - before.attack).toBe(def.atk! - prior.atk!);
        expect(after.health - before.health).toBe(def.hp! - prior.hp!);
        expect(now.progress).toEqual({});
        expect(s.priority).toBe(1);
        expect(problem(s, { type: 'attack', side: 0, attackers: [iid] })).toBeTruthy();
      }
      expect(nextForm(unit(s, 0, 2)!)).toBeNull();
    }
    expect(steps).toBe(9);
  });
  it('needs energy (never reserve), a main turn and the next form in order', () => {
    const s = position({ units: [champion('ren', { progress: ready('ren', 0) })], energy: 0, reserve: 3 });
    expect(awakenProblem(s, 0, unit(s, 0, 0)!.iid)).toMatch(/energy/);
    const w = position({ units: [champion('ren', { progress: ready('ren', 0) })] }, {}, { phase: 'window' });
    expect(applyAction(w, { type: 'awaken', side: 0, unit: unit(w, 0, 0)!.iid }).ok).toBe(false);
    const other = position({ units: ['n_walker'] });
    expect(applyAction(other, { type: 'awaken', side: 0, unit: unit(other, 0, 0)!.iid }).ok).toBe(false);
  });
  it('shows both players the progress; a champion that leaves comes back in its form with the progress gone', () => {
    let s = position({ units: [champion('ren', { progress: ready('ren', 0), form: 0 })], hand: ['n_recall'] });
    expect(viewFor(s, 1).players[0].units[0]!.progress).toEqual(ready('ren', 0));
    s = awaken(s, 0, 0);
    s = pass(s);
    s = resolve(play(s, 0, 'n_recall', [ref(s, 0, 0)]));
    s = pass(s);
    s = play(s, 0, 'ren_champion', [], 0);
    expect([unit(s, 0, 0)!.form, unit(s, 0, 0)!.progress, defId(unit(s, 0, 0)!)]).toEqual([1, {}, 'ren_f1']);
  });
});

describe('progress counts', () => {
  it('Ren: one per combat group with damage; none through a Barrier, none if Ren falls', () => {
    let s = position({ units: [champion('ren')] }, { units: ['n_mimic'] });
    s = resolve(block(attack(s, 0), [0, 0]));
    expect(unit(s, 0, 0)).toBeNull();
    let c = resolve(block(attack(position({ units: [champion('ren')] }), 0)));
    expect(have(c, 0, 'impact')).toBe(1);
    const b = resolve(
      block(attack(position({ units: [champion('ren')] }, { units: [['n_walker', { keywords: { barrier: 'permanent' } }]] }), 0), [0, 0]),
    );
    expect(have(b, 0, 'impact')).toBe(0);
    c = back(back(c));
    c.priority = c.token = 0;
    c.tokenUsed = false;
    c = resolve(block(attack(c, 0)));
    expect(have(c, 0, 'impact')).toBe(2);
    expect(goalsOf(unit(c, 0, 0)!).every(g => g.done)).toBe(true);
  });
  it('Ren: harvest counts each damaged enemy once, only after the stage began', () => {
    let s = position(
      { units: [champion('ren', { form: 1 })], hand: ['ren_cyclone', 'ren_cyclone'] },
      { units: [['n_walker', { damage: 1 }], ['n_walker', { damage: 1 }], 'n_aegis'] },
    );
    s = resolve(play(s, 0, 'ren_cyclone'));
    expect(unit(s, 1, 0)).toBeNull();
    expect(have(s, 0, 'harvest')).toBe(1);
    s = pass(s);
    s = resolve(play(s, 0, 'ren_cyclone'));
    expect(have(s, 0, 'harvest')).toBe(1);
  });
  it('Kai: impact from strikes and Kai Techniques, then offensive chain and signature', () => {
    let s = position({ units: [champion('kai')], hand: ['kai_lance', 'n_spark'] }, { units: ['n_mimic'] });
    s = resolve(play(s, 0, 'n_spark', [ref(s, 1, 0)]));
    expect(have(s, 0, 'impact')).toBe(0);
    s = pass(s);
    s = resolve(play(s, 0, 'kai_lance', [ref(s, 1, 0)]));
    expect(have(s, 0, 'impact')).toBe(1);
    let o = position(
      { units: [champion('kai', { form: 1 })], hand: ['kai_lance', 'kai_lance', 'kai_bloom'] },
      { units: ['n_mimic', 'n_aegis'] },
    );
    o = resolve(play(o, 0, 'kai_lance', [ref(o, 1, 0)]));
    o = pass(o);
    o = resolve(play(o, 0, 'kai_lance', [ref(o, 1, 1)]));
    expect([have(o, 0, 'offensive'), have(o, 0, 'offensiveDamage')]).toEqual([1, 0]);
    o = pass(o);
    o = resolve(play(o, 0, 'kai_bloom'));
    expect(have(o, 0, 'offensive')).toBe(1);
    let a = position({ units: [champion('kai', { form: 2 })], hand: ['kai_fang'] }, { units: ['n_mimic'] });
    a = resolve(play(a, 0, 'kai_fang', [ref(a, 1, 0)]));
    expect(have(a, 0, 'offensiveDamage')).toBe(1);
    a = pass(a);
    a = resolve(block(attack(a, 0)));
    expect(have(a, 0, 'combat')).toBe(1);
  });
  it('Sora: affecting Techniques, then three different ones touching both sides', () => {
    let s = position({ units: [champion('sora')], hand: ['sora_volley', 'n_mend'] }, { units: ['n_mimic'] });
    s = resolve(play(s, 0, 'sora_volley', [ref(s, 1, 0)]));
    expect(have(s, 0, 'affect')).toBe(1);
    let a = position(
      { units: [champion('sora', { form: 1 })], hand: ['sora_volley', 'sora_volley', 'sora_prison'] },
      { units: ['n_mimic'] },
    );
    for (const card of ['sora_volley', 'sora_volley', 'sora_prison']) {
      a = resolve(play(a, 0, card, [ref(a, 1, 0)]));
      a = pass(a);
    }
    expect([have(a, 0, 'distinct'), have(a, 0, 'foeAimed'), have(a, 0, 'allyAimed')]).toEqual([2, 1, 0]);
    let d = position({ units: [champion('sora', { form: 1 })], hand: ['sora_descent'] }, { units: ['n_walker'] });
    d = block(attack(d, 0));
    d = pass(d);
    d = resolve(play(d, 0, 'sora_descent', [ref(d, 0, 0)]));
    expect(have(d, 0, 'allyAimed')).toBe(1);
  });
  it('Vex: only real prevention counts, then reactions and surviving hostile hits', () => {
    let s = position({ units: ['n_walker'] }, { units: [champion('vex', { keywords: { barrier: 'permanent' } })] });
    s = resolve(block(attack(s, 0), [0, 0]));
    expect(s.players[1].units[0]!.progress.prevent?.length).toBe(1);
    let none = position({ units: ['n_walker'] }, { units: [champion('vex')] });
    none = resolve(block(attack(none, 0), [0, 0]));
    expect(none.players[1].units[0]!.progress.prevent).toBeUndefined();
    let g = position({ units: ['n_walker'], hand: ['n_spark'] }, { units: [champion('vex', { form: 1 })], hand: ['vex_halo'] });
    g = play(g, 0, 'n_spark', [ref(g, 1, 0)]);
    g = resolve(play(g, 1, 'vex_halo', [ref(g, 1, 0)]));
    const v = g.players[1].units[0]!;
    expect([v.damage, v.progress.reaction?.length, v.progress.weather?.length]).toEqual([0, 1, 1]);
    let w = position({ hand: ['n_spark'] }, { units: [champion('vex', { form: 0, keywords: { ward: 'permanent' } })] });
    w = resolve(play(w, 0, 'n_spark', [ref(w, 1, 0)]));
    expect(w.players[1].units[0]!.progress.prevent?.length).toBe(1);
  });
});

describe('named marks', () => {
  it('cap at 3 brand, 3 trace and 2 oath, and only ever land on the opposing side', () => {
    let s = position({ hand: ['ren_chain', 'ren_chain', 'ren_chain', 'ren_chain'], energy: 10 }, { units: ['n_mimic'] });
    s.players[1].units[0]!.atk = 0;
    s.players[1].units[0]!.hp = 20;
    for (let i = 0; i < 4; i++) {
      s = resolve(play(s, 0, 'ren_chain', [ref(s, 1, 0)]));
      s = pass(s);
    }
    expect(unit(s, 1, 0)!.marks.brand).toBe(3);
    let o = position({ hand: ['vex_ruin', 'vex_ruin'] }, { units: [['n_mimic', { hp: 20 }]] });
    o = resolve(play(o, 0, 'vex_ruin', [ref(o, 1, 0)]));
    o = pass(o);
    o = resolve(play(o, 0, 'vex_ruin', [ref(o, 1, 0)]));
    expect(unit(o, 1, 0)!.marks.oath).toBe(2);
    expect(stats(o, unit(o, 1, 0)!).attack).toBe(2);
    o = back(o);
    expect(unit(o, 1, 0)!.marks.oath).toBe(1);
    let own = position({ units: ['n_walker'], field: 'n_storm', hand: [] });
    own = back(own);
    expect(unit(own, 0, 0)?.marks ?? {}).toEqual({});
  });
  it('consume once for bounded damage', () => {
    let s = position({ hand: ['sora_lance'] }, { units: [['n_mimic', { hp: 20, marks: { trace: 3 } }]] });
    s = resolve(play(s, 0, 'sora_lance', [ref(s, 1, 0)]));
    expect([unit(s, 1, 0)!.damage, unit(s, 1, 0)!.marks.trace]).toEqual([6, undefined]);
    const e = position({ hand: ['vex_execution'] }, { units: ['n_mimic'] });
    expect(problem(e, { type: 'play', side: 0, card: held(e, 0, 'vex_execution'), targets: [ref(e, 1, 0)] })).toMatch(/target/);
    let r = position({ hand: ['ren_rupture'] }, { units: [['n_mimic', { hp: 20, marks: { brand: 2 } }], 'n_aegis'] });
    r = resolve(play(r, 0, 'ren_rupture'));
    expect(unit(r, 1, 0)!.damage).toBe(4);
    expect(unit(r, 1, 1)!.damage).toBe(0);
  });
  it('Guard soaks the next damage and is gone at round’s end, and Breach counts it', () => {
    let s = position({ units: ['ren_hammer'] }, { units: ['n_walker'], hand: ['vex_halo'] });
    s = block(attack(s, 0), [0, 0]);
    s = resolve(play(s, 1, 'vex_halo', [ref(s, 1, 0)]));
    expect(s.players[1].core).toBe(24);
    expect(unit(s, 1, 0)).toBeNull();
    let g = position({ units: [['n_walker', { guard: 2 }]] });
    g = back(g);
    expect(unit(g, 0, 0)!.guard).toBe(0);
  });
  it('strengthens a Technique only while its own champion has reached the stage', () => {
    const dmg = (units: [string, Partial<Unit>][]) => {
      let s = position({ units, hand: ['kai_vortex'] }, { units: [['n_mimic', { hp: 20 }]] });
      s = resolve(play(s, 0, 'kai_vortex', [ref(s, 1, 0)]));
      return unit(s, 1, 0)!.damage;
    };
    expect(dmg([champion('kai', { form: 1 })])).toBe(2);
    expect(dmg([champion('kai', { form: 2 })])).toBe(3);
    expect(dmg([champion('ren', { form: 2 })])).toBe(2);
    expect(dmg([])).toBe(2);
  });
});

describe('fusion', () => {
  const full = (h: HeroId, patch: Partial<Unit> = {}, beast: Partial<Unit> = {}) =>
    position(
      { units: [top(h, patch), [`${h}_beast`, beast], 'n_walker', 'n_walker', 'n_walker'], hand: ['n_walker', 'n_recall'] },
      { units: [['n_mimic', { hp: 20 }]] },
    );
  it('merges each of the four, holds the slot on a full board, and reforms the familiar exhausted three rounds later', () => {
    for (const h of HEROES) {
      let s = full(h, { damage: 1, exhausted: true }, { damage: 1, relic: { iid: 901, card: 'n_plate' } });
      const champ = unit(s, 0, 0)!.iid,
        beast = unit(s, 0, 1)!.iid;
      s = fuse(s, 0, 0, 1);
      const p = s.players[0],
        u = unit(s, 0, 0)!;
      expect([u.iid, defId(u), u.damage, u.exhausted, p.energy]).toEqual([champ, overdriveId(h), h === 'sora' ? 0 : 1, true, 8]);
      expect(unit(s, 0, 1)).toBeNull();
      expect(p.fused).toMatchObject({ champion: champ, slot: 1, until: s.round + RULES.overdrive });
      expect(p.fused!.beast.iid).toBe(beast);
      expect(p.fused!.beast.relic).toBeNull();
      expect(p.discard.some(c => c.iid === 901)).toBe(true);
      expect(viewFor(s, 1).players[0].fused!.beast.iid).toBe(beast);
      s = pass(s);
      expect(problem(s, { type: 'play', side: 0, card: held(s, 0, 'n_walker'), slot: 1 })).toMatch(/held/);
      expect(problem(s, { type: 'play', side: 0, card: held(s, 0, 'n_recall'), targets: [`u:${beast}`] })).toMatch(/target/);
      const round = s.round;
      for (let i = 1; i <= RULES.overdrive; i++) {
        s = back(s);
        expect(s.round).toBe(round + i);
        expect(unit(s, 0, 0)!.overdrive).toBe(true);
        expect(unit(s, 0, 1)).toBeNull();
      }
      s = back(s);
      const after = unit(s, 0, 0)!;
      expect([after.overdrive, defId(after), after.damage <= 1]).toEqual([false, formId(h, TOP[h]), true]);
      expect(unit(s, 0, 1)!.iid).toBe(beast);
      expect(unit(s, 0, 1)!.damage).toBeLessThanOrEqual(1);
      expect(s.players[0].fused).toBeNull();
      expect(s.players[0].units.filter(x => x?.card === `${h}_beast`).length).toBe(1);
    }
  });
  it('returns the familiar exhausted, which the next round clears', () => {
    events.length = 0;
    let s = fuse(full('ren'), 0, 0, 1);
    for (let i = 0; i <= RULES.overdrive; i++) s = back(s);
    expect(events.find(e => e.type === 'reform')!.snap.players[0].units[1]!.exhausted).toBe(true);
    expect(unit(s, 0, 1)!.exhausted).toBe(false);
  });
  it('delivers each one-time payoff', () => {
    const k = fuse(full('kai'), 0, 0, 1);
    expect(unit(k, 1, 0)!.damage).toBe(2);
    expect(stats(k, unit(k, 0, 0)!)).toMatchObject({ attack: 9, maxHealth: 11 });
    expect(unit(fuse(full('ren'), 0, 0, 1), 1, 0)!.marks.brand).toBe(1);
    const so = fuse(full('sora', { damage: 5 }), 0, 0, 1);
    expect([unit(so, 0, 0)!.damage, unit(so, 1, 0)!.marks.trace]).toEqual([2, 1]);
    const v = fuse(full('vex'), 0, 0, 1);
    expect(unit(v, 0, 2)!.keywords.barrier).toBe('round');
  });
  it('requires the top form, the matching familiar and two normal energy', () => {
    const low = position({ units: [champion('kai', { form: 2 }), 'kai_beast'] });
    expect(problem(low, { type: 'fuse', side: 0, unit: unit(low, 0, 0)!.iid, beast: unit(low, 0, 1)!.iid })).toMatch(/highest/);
    const wrong = position({ units: [top('kai'), 'ren_beast'] });
    expect(problem(wrong, { type: 'fuse', side: 0, unit: unit(wrong, 0, 0)!.iid, beast: unit(wrong, 0, 1)!.iid })).toMatch(/familiar/);
    const poor = position({ units: [top('kai'), 'kai_beast'], energy: 1, reserve: 3 });
    expect(problem(poor, { type: 'fuse', side: 0, unit: unit(poor, 0, 0)!.iid, beast: unit(poor, 0, 1)!.iid })).toMatch(/energy/);
  });
  it('discards the familiar once, with no death of its own, when the champion falls or leaves', () => {
    for (const way of ['death', 'return'] as const) {
      events.length = 0;
      let s = position({ units: [top('ren'), 'ren_beast'] }, { hand: ['n_spark', 'n_recall'] });
      const beast = unit(s, 0, 1)!.iid;
      s = fuse(s, 0, 0, 1);
      if (way === 'death') {
        s.players[0].units[0]!.damage = stats(s, unit(s, 0, 0)!).maxHealth - 1;
        s = resolve(play(s, 1, 'n_spark', [ref(s, 0, 0)]));
      } else s = resolve(play(s, 1, 'n_recall', [ref(s, 0, 0)]));
      expect(unit(s, 0, 0), way).toBeNull();
      expect(s.players[0].fused).toBeNull();
      expect(s.players[0].discard.filter(c => c.iid === beast).length).toBe(1);
      expect(events.filter(e => e.type === 'fusionLost').length).toBe(1);
      expect(events.some(e => e.type === 'death' && e.unit === beast)).toBe(false);
      expect(unit(s, 0, 1)).toBeNull();
    }
  });
  it('defeats a champion whose damage is lethal on reverting, and loses the familiar with it', () => {
    events.length = 0;
    let s = fuse(full('ren'), 0, 0, 1);
    s.players[0].units[0]!.damage = CARD.ren_f2.hp! + 1;
    const beast = s.players[0].fused!.beast.iid;
    for (let i = 0; i <= RULES.overdrive; i++) s = back(s);
    expect(unit(s, 0, 0)).toBeNull();
    expect(unit(s, 0, 1)).toBeNull();
    expect(s.players[0].discard.filter(c => c.iid === beast).length).toBe(1);
    expect(events.filter(e => e.type === 'reform').length).toBe(0);
  });
  it('allows one fusion per champion per match, however it returns', () => {
    let s = position({ units: [top('ren'), 'ren_beast'], hand: ['n_recall'] });
    s = fuse(s, 0, 0, 1);
    s = pass(s);
    s = resolve(play(s, 0, 'n_recall', [ref(s, 0, 0)]));
    s = pass(s);
    s = play(s, 0, 'ren_champion', [], 0);
    const u = unit(s, 0, 0)!;
    u.form = TOP.ren;
    s.players[0].units[1] = { ...u, iid: 4000, card: 'ren_beast', slot: 1, form: 0 };
    s.priority = 0;
    s.players[0].energy = 10;
    expect(problem(s, { type: 'fuse', side: 0, unit: u.iid, beast: 4000 })).toMatch(/already fused/);
  });
  it('counts a fused familiar as present', () => {
    let s = position({ units: [top('ren'), 'ren_beast'], hand: ['ren_beast'] });
    s = fuse(s, 0, 0, 1);
    s = pass(s);
    expect(problem(s, { type: 'play', side: 0, card: held(s, 0, 'ren_beast'), slot: 3 })).toMatch(/familiar is already/);
  });
});

describe('the showcase duel', () => {
  it('opens with champion, familiar and full energy and waives the conditions, for that side only', () => {
    let s = createMatch({ seed: 4, decks: decks(2, 3), showcase: [true, false] }).state;
    expect(s.players[0].hand.map(c => c.card)).toEqual(expect.arrayContaining(['sora_champion', 'sora_beast']));
    s = act(s, { type: 'mulligan', side: 0, cards: [] });
    s = act(s, { type: 'mulligan', side: 1, cards: [] });
    if (s.priority !== 0) s = pass(s);
    expect([s.players[0].energy, s.players[1].energy]).toEqual([10, 1]);
    s = play(s, 0, 'sora_champion', [], 0);
    s = pass(s);
    expect(awakenProblem(s, 0, unit(s, 0, 0)!.iid)).toBeNull();
    expect(awakenProblem({ ...s, players: [{ ...s.players[0], showcase: false }, s.players[1]] }, 0, unit(s, 0, 0)!.iid)).toMatch(
      /conditions/,
    );
    const actions = [{ type: 'mulligan' as const, side: 0 as const, cards: [] }];
    const r = replay({ seed: 4, decks: decks(2, 3), showcase: [true, false], rules: RULES.version, content: CONTENT_VERSION, actions });
    expect(r.players[0].showcase).toBe(true);
  });
});
