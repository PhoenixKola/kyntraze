import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { ABILITIES, ENCOUNTERS, ENEMIES, HERO_IDS } from '../../tactics/content';
import { HUNT_IDS } from '../../tactics/content/encounters';
import { FIELDS } from '../../tactics/content/fields';
import { PERKS } from '../../tactics/content/items';
import { NODE, TALENTS, pointsAt } from '../../tactics/content/talents';
import { actorOf, type BattleOptions } from '../../tactics/core/actors';
import { apply, applyStatus, breakBy, knockOut, settle } from '../../tactics/core/effects';
import { createBattle, forecast, preview, react, submit } from '../../tactics/core/engine';
import { RULES } from '../../tactics/core/rules';
import { enemyTurn, finishAction } from '../../tactics/core/turns';
import type { Actor, BattleState } from '../../tactics/core/types';
import { xpFor } from '../../tactics/progression/levels';
import {
  available,
  blankProfile,
  contractOptions,
  freePoints,
  learn,
  numbersOf,
  resetTalents,
  sanitiseProfile,
  talentsOf,
  unlearn,
  type Profile,
} from '../../tactics/progression/profile';
import { heroNumbers } from '../../tactics/progression/stats';
import { playOut, smart } from './bots';

const fight = (enc: string, party = ['kai', 'sora'], o: BattleOptions = {}) => createBattle(enc, 7, { party, ...o });
const foe = (s: BattleState, def: string) => s.actors.find(a => a.defId === def)!;
const hero = (s: BattleState, def: string) => s.actors.find(a => a.defId === def)!;
const act = (s: BattleState, a: Actor, ability: string, targets: string[]) => {
  s.active = null;
  a.intent = { ability, targets };
  return enemyTurn(s, a);
};
const turnOf = (s: BattleState, a: Actor) => {
  s.active = a.id;
  s.phase = 'command';
  s.pending = null;
  a.energy = 100;
  a.cooldowns = {};
};
const perked = (hero: string, ...perks: string[]): BattleOptions => {
  const n = heroNumbers(hero, 10);
  return {
    party: [hero],
    heroes: { [hero]: { level: 10, maxHp: n.maxHp, hp: n.maxHp, stats: { ...n.stats, crit: 0 }, forms: [0, 1], perks, arts: true } },
  };
};

describe('the Rift host in Tactics', () => {
  it('a Shard Brood hatches three young, and the fight is not over before they are', () => {
    const s = fight('hunt_brood');
    for (const a of s.actors.filter(x => x.side === 'enemy' && x.defId !== 'shard_brood')) knockOut(s, a);
    expect(settle(s)).toBe(false);
    const brood = foe(s, 'shard_brood');
    apply(s, 'h0', brood, 9999, { crit: false, weak: 0, idx: 0, of: 1, guard: false });
    const young = s.actors.filter(a => a.defId === 'shardling');
    expect(young).toHaveLength(3);
    expect(settle(s)).toBe(false);
    for (const y of young) {
      expect(y.intent).not.toBeNull();
      knockOut(s, y);
    }
    expect(settle(s)).toBe(true);
    expect(s.outcome).toBe('won');
  });
  it('a burrower underground shrugs blows off, bursts out next turn and then lies open', () => {
    const s = fight('hunt_burrow', ['kai']),
      b = foe(s, 'rift_burrower');
    turnOf(s, hero(s, 'kai'));
    const plain = preview(s, 'h0', 'kai_attack0', b.id).targets[0].total;
    act(s, b, 'burrow_dive', [b.id]);
    expect(b.intent?.ability).toBe('burrow_erupt');
    turnOf(s, hero(s, 'kai'));
    expect(preview(s, 'h0', 'kai_attack0', b.id).targets[0].total).toBeLessThan(plain * 0.25);
    expect(act(s, b, 'burrow_erupt', ['h0'])).toBe(false);
    expect(s.pending?.kinds).toEqual(['dodge']);
    react(s, { kind: 'dodge', grade: 'perfect' });
    expect(b.statuses.map(x => x.id)).toEqual(['on_its_back']);
    turnOf(s, hero(s, 'kai'));
    expect(preview(s, 'h0', 'kai_attack0', b.id).targets[0].total).toBeGreaterThan(plain * 1.4);
  });
  it('breaking a guard digs a burrower out, spills a loaded mortar, snaps a chain and ends a dome', () => {
    const s = fight('hunt_forge', ['kai', 'sora', 'vex']),
      m = foe(s, 'cinder_mortar'),
      w = foe(s, 'chain_warden'),
      k = hero(s, 'kai');
    act(s, m, 'mortar_load', [m.id]);
    expect(m.intent?.ability).toBe('mortar_barrage');
    breakBy(s, m, 999, 'physical');
    expect([m.intent, m.queued, m.stagger]).toEqual([null, null, true]);
    applyStatus(s, w, k, 'chained', 1);
    expect(k.statuses.some(x => x.id === 'chained')).toBe(true);
    breakBy(s, w, 999, 'physical');
    expect(k.statuses.some(x => x.id === 'chained')).toBe(false);
    const t = fight('hunt_choirless'),
      v = foe(t, 'null_herald'),
      l = foe(t, 'sky_lancer');
    act(t, v, 'herald_dome', [v.id, l.id]);
    expect([v, l].map(a => a.statuses.filter(x => x.id === 'null_dome').length)).toEqual([1, 1]);
    breakBy(t, v, 999, 'solar');
    expect([v, l].map(a => a.statuses.length)).toEqual([0, 0]);
  });
  it('a dome blunts techniques and lets basic attacks through', () => {
    const s = fight('hunt_choirless', ['kai']),
      v = foe(s, 'null_herald'),
      sum = (id: string) => preview(s, 'h0', id, v.id).targets[0].total;
    turnOf(s, hero(s, 'kai'));
    const tech = 'kai_e0',
      before = [sum('kai_attack0'), sum(tech)];
    applyStatus(s, v, v, 'null_dome', 1);
    expect(sum('kai_attack0')).toBe(before[0]);
    expect(sum(tech)).toBeLessThan(before[1] * 0.45);
  });
  it('a Mender heals the weakest ally and its ward closes wounds each turn', () => {
    const s = fight('hunt_chains'),
      j = foe(s, 'pulse_mender'),
      w = foe(s, 'chain_warden');
    w.hp = Math.round(w.maxHp / 2);
    act(s, j, 'mender_thread', [w.id]);
    expect(w.hp / w.maxHp).toBeCloseTo(0.7, 1);
    applyStatus(s, j, w, 'rose_ward', 1);
    const hp = w.hp;
    s.actionSeq++;
    finishAction(s, w, null);
    expect(w.hp - hp).toBe(Math.round(w.maxHp * 0.05));
  });
});

describe('ground conditions', () => {
  it('every hunt stands on a condition, no story fight does, and a battle carries it', () => {
    for (const [id, e] of Object.entries(ENCOUNTERS)) expect(!!e.field, id).toBe(HUNT_IDS.includes(id));
    expect(new Set(HUNT_IDS.map(id => ENCOUNTERS[id].field)).size).toBe(Object.keys(FIELDS).length);
    expect(fight('hunt_shells').field).toBe('burning');
    expect(fight('patrol').field).toBeUndefined();
    for (const f of Object.values(FIELDS)) expect(existsSync(`public/ui/icons/${f.icon}.png`)).toBe(true);
  });
  it('burning ground costs health, spares a guard and never kills', () => {
    const s = fight('patrol', ['kai'], { field: 'burning' }),
      k = hero(s, 'kai');
    turnOf(s, k);
    s.actionSeq++;
    const hp = k.hp;
    finishAction(s, k, ABILITIES.charge);
    expect(hp - k.hp).toBe(Math.round(k.maxHp * RULES.field.burn));
    k.guard = true;
    const held = k.hp;
    finishAction(s, k, ABILITIES.guard);
    expect(k.hp).toBe(held);
    k.guard = false;
    k.hp = 2;
    finishAction(s, k, ABILITIES.charge);
    finishAction(s, k, ABILITIES.charge);
    expect(k.hp).toBe(1);
  });
  it('hardened foes open when broken, resonant weaknesses hit harder, and previews tell the truth', () => {
    const base = fight('patrol', ['kai']),
      hard = fight('patrol', ['kai'], { field: 'hardened' }),
      ring = fight('patrol', ['kai'], { field: 'resonant' });
    const total = (s: BattleState) => {
      turnOf(s, hero(s, 'kai'));
      return preview(s, 'h0', 'kai_attack0', 'e0').targets[0].total;
    };
    const plain = total(base);
    expect(total(hard)).toBeLessThan(plain);
    actorOf(hard, 'e0').brk!.exposed = true;
    actorOf(base, 'e0').brk!.exposed = true;
    expect(total(hard)).toBeGreaterThan(total(base));
    const weak = ENEMIES[actorOf(ring, 'e0').defId].weak.includes(ABILITIES.kai_attack0.element);
    actorOf(base, 'e0').brk!.exposed = false;
    expect(total(ring) > total(base)).toBe(weak);
    const hp = actorOf(hard, 'e0').hp,
      told = total(hard);
    hero(hard, 'kai').stats.crit = 0;
    submit(hard, { ability: 'kai_attack0', target: 'e0' });
    const struck = hard.events
      .filter(e => e.t === 'hit' && e.target === 'e0' && e.source === 'h0' && !e.assist)
      .reduce((t, e) => t + (e.t === 'hit' ? e.dmg : 0), 0);
    expect(struck).toBe(Math.min(told, struck));
    expect(hp).toBeGreaterThan(0);
  });
  it('a duel pays perfect timing and punishes silence', () => {
    const run = (field: 'duel' | undefined, perfect: boolean) => {
      const s = fight('patrol', ['kai'], field ? { field } : {}),
        k = hero(s, 'kai');
      k.energy = 40;
      const hp = k.hp;
      foe(s, 'hollow_pursuer').stats.crit = 0;
      act(s, foe(s, 'hollow_pursuer'), 'claw_rake', ['h0']);
      const seen = forecast(s, foe(s, 'hollow_pursuer').id)[0]?.total;
      react(s, perfect ? { kind: 'dodge', grade: 'perfect' } : { kind: 'none', grade: 'none' });
      return { lost: hp - k.hp, energy: k.energy, seen };
    };
    expect(run('duel', true).energy).toBe(50);
    expect(run(undefined, true).energy).toBe(40);
    expect(run('duel', false).lost).toBeGreaterThan(run(undefined, false).lost);
  });
  it('every condition plays out to the end with every hero', () => {
    for (const id of HUNT_IDS)
      for (const party of [['kai'], ['ren', 'vex'], ['sora', 'vex', 'astra']]) {
        const s = playOut(createBattle(id, 3, { party }), smart('best', { ultimate: true, link: true }));
        expect(s.outcome, `${id} ${party}`).toMatch(/won|lost/);
      }
  });
});

describe('talents', () => {
  const at = (level: number): Profile => {
    const p = blankProfile();
    for (const h of HERO_IDS) p.heroes[h].xp = xpFor(level);
    return p;
  };
  const ok = (d: ReturnType<typeof learn>) => {
    if (!d.ok) throw new Error(d.reason);
    return d.profile;
  };
  it('every hero has three paths of four, each with words, an icon and two perks', () => {
    expect(Object.keys(TALENTS).sort()).toEqual([...HERO_IDS].sort());
    for (const [h, paths] of Object.entries(TALENTS)) {
      expect(paths).toHaveLength(3);
      for (const p of paths) {
        expect(existsSync(`public/ui/icons/${p.icon}.png`), p.icon).toBe(true);
        expect(p.nodes.map(n => !!n.perk)).toEqual([false, true, false, true]);
        for (const n of p.nodes) {
          if (n.perk) expect(PERKS[n.perk]).toBeTruthy();
          expect(existsSync(`public/ui/icons/perk_${n.perk ?? Object.keys(n.bonus!)[0]}.png`), n.id).toBe(true);
          expect(NODE[n.id].hero).toBe(h);
        }
      }
      expect(new Set(paths.flatMap(p => p.nodes.flatMap(n => n.perk ?? []))).size).toBe(6);
    }
    expect(pointsAt(20)).toBeLessThan(12);
  });
  it('are learned in order, paid with points, taken back for free, and count in the numbers', () => {
    let p = at(4);
    const plain = numbersOf(p, 'kai');
    expect(freePoints(p, 'kai')).toBe(2);
    expect(learn(p, 'kai_fist_2')).toEqual({ ok: false, reason: 'Learn Set Shoulders first' });
    p = ok(learn(p, 'kai_fist_1'));
    p = ok(learn(p, 'kai_fist_2'));
    expect(numbersOf(p, 'kai').stats.atk).toBeGreaterThan(plain.stats.atk);
    expect(numbersOf(p, 'kai').perks).toContain('momentum');
    expect(learn(p, 'kai_fist_3')).toEqual({ ok: false, reason: 'No points left' });
    const o = contractOptions(p, 'patrol', ['kai']);
    expect(o.ok && createBattle('patrol', 1, o.options).actors[0].perks).toContain('momentum');
    p = ok(unlearn(p, 'kai_fist_1'));
    expect(talentsOf(p, 'kai')).toEqual([]);
    expect(numbersOf(resetTalents(p, 'kai'), 'kai')).toEqual(plain);
  });
  it('survive a save, and a save that claims too much keeps only what its level pays for', () => {
    const p = ok(learn(at(2), 'sora_tide_1'));
    expect(sanitiseProfile(JSON.parse(JSON.stringify(p)))).toEqual(p);
    const greedy = { ...at(2), talents: { sora: Object.keys(NODE), kai: ['kai_fist_4'], ghost: ['x'] } };
    expect(sanitiseProfile(greedy).talents).toEqual({ sora: ['sora_aim_1'] });
    expect(sanitiseProfile(at(2)).talents).toBeUndefined();
  });
  it('do what they say in battle', () => {
    const strike = (perk: string | null, set?: (s: BattleState) => void) => {
      const s = createBattle('patrol', 5, perked('kai', ...(perk ? [perk] : [])));
      turnOf(s, hero(s, 'kai'));
      set?.(s);
      return preview(s, 'h0', 'kai_attack0', 'e0').targets[0].total;
    };
    const low = (s: BattleState) => {
      const e = actorOf(s, 'e0');
      e.maxHp *= 100;
      e.hp = e.maxHp * 0.3;
    };
    expect(strike('opener')).toBeGreaterThan(strike(null) * 1.25);
    expect(strike('opener', s => (hero(s, 'kai').mem = { struck: 1 }))).toBe(strike(null));
    expect(strike('executioner', low)).toBeGreaterThan(strike(null, low) * 1.15);
    expect(strike('executioner')).toBe(strike(null));
    expect(strike('momentum', s => (hero(s, 'kai').mem = { run: 9 }))).toBeGreaterThan(strike(null) * 1.2);
    expect(strike('markmaster', s => applyStatus(s, hero(s, 'kai'), actorOf(s, 'e0'), 'burn', 1))).toBeGreaterThan(strike(null) * 1.08);

    const s = createBattle('patrol', 5, perked('kai', 'unyielding', 'bastion', 'rally', 'awaken', 'enduring', 'vampiric')),
      k = hero(s, 'kai');
    const fall = () => apply(s, 'e0', k, 9999, { crit: false, weak: 0, idx: 0, of: 1, guard: false });
    fall();
    expect([k.hp, k.ko]).toEqual([1, false]);
    turnOf(s, k);
    submit(s, { ability: 'guard' });
    const guarded = s.events.filter(e => e.t === 'mend').pop();
    expect(guarded).toMatchObject({ actor: 'h0', amount: Math.round(k.maxHp * RULES.perk.rally) });
    turnOf(s, k);
    k.drive = 100;
    submit(s, { ability: 'transform', form: 1 });
    expect(k.formLeft).toBeGreaterThanOrEqual(6);
    k.shield = 0;
    fall();
    expect(k.ko).toBe(true);
  });
  it('keep the hunts closed until the fight before them is won', () => {
    const p = blankProfile(),
      c = { id: 'hunt_burrow', after: 'gloam_mixed' } as Parameters<typeof available>[1];
    expect(available(p, c)).toBe(false);
    p.cleared.gloam_mixed = 1;
    expect(available(p, c)).toBe(true);
  });
});
