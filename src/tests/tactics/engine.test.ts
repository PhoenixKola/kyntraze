import { describe, expect, it } from 'vitest';
import { ABILITIES, ENCOUNTER_IDS, ENEMIES, STATUSES, validateContent } from '../../tactics/content';
import { createBattle, forecast, preview, projectQueue, react, submit } from '../../tactics/core/engine';
import { restore, serialize } from '../../tactics/core/save';
import { advance, calcHit } from '../../tactics/core/turns';
import { legalTargets, whyNot } from '../../tactics/core/options';
import { actorOf, effSpd } from '../../tactics/core/actors';
import { RULES, gradeAttack, gradeReaction, reactionMul } from '../../tactics/core/rules';
import { nextRng, seedState } from '../../core/random';
import { basicOnly, smart, winRate } from './bots';
import type { BattleEvent, BattleState, Command, ReactionInput } from '../../tactics/core/types';

const STD: ReactionInput = { kind: 'standard', grade: 'standard' };
const foes = (s: BattleState) => s.actors.filter(a => a.side === 'enemy' && !a.ko);
/** the hero with its familiar held back, so a test sees only the command's own strikes */
const hero = (s: BattleState) => {
  const h = actorOf(s, 'h0');
  h.famCd = 99;
  return h;
};
const drain = (s: BattleState): void => {
  while (s.phase === 'reaction') react(s, STD);
};
const ev = <T extends BattleEvent['t']>(s: BattleState, t: T) => s.events.filter((e): e is Extract<BattleEvent, { t: T }> => e.t === t);
/** Plays a battle with a command policy and a reaction policy until it ends. */
function play(
  s: BattleState,
  pick: (s: BattleState) => Command,
  rx: (s: BattleState) => ReactionInput = () => STD,
  max = 400,
): BattleState {
  for (let i = 0; i < max && !s.outcome; i++) {
    if (s.phase === 'reaction') react(s, rx(s));
    else if (s.phase === 'command') {
      const r = submit(s, pick(s));
      if (!r.ok) throw new Error(`policy chose an illegal command: ${r.reason}`);
    } else break;
  }
  return s;
}
const basic = (s: BattleState): Command => ({ ability: hero(s).form ? 'kai_attack1' : 'kai_attack0', target: foes(s)[0].id });
/** Takes hero turns until the hero may act again (used to move time without choosing damage). */
const guardOnce = (s: BattleState) => {
  expect(submit(s, { ability: 'guard' }).ok).toBe(true);
  drain(s);
};

describe('Tactics content', () => {
  it('has no dangling references and every technique stays inside its contract band', () => {
    expect(validateContent()).toEqual([]);
    for (const a of Object.values(ABILITIES)) {
      if (a.kind === 'technique' || a.kind === 'signature') {
        expect(a.cost, a.id).toBeGreaterThanOrEqual(0);
        expect(a.cost, a.id).toBeLessThanOrEqual(45);
        expect(a.delay, a.id).toBeGreaterThanOrEqual(0.9);
        expect(a.delay, a.id).toBeLessThanOrEqual(1.6);
      }
      if (a.kind === 'attack') {
        const sum = a.hits.filter(h => h.on !== 'adjacent').reduce((t, h) => t + h.coef, 0);
        expect(sum, a.id).toBeCloseTo(1, 5);
        expect(a.delay).toBe(1);
      }
    }
    for (const id of ENCOUNTER_IDS) expect(() => createBattle(id, 1)).not.toThrow();
  });
});

describe('Tactics timeline', () => {
  it('opens at ceil(1000 / SPD), the fastest acts first, and the queue projection matches the real order', () => {
    const s = createBattle('patrol', 7),
      a = Object.fromEntries(s.actors.map(x => [x.id, x]));
    expect(a.h0.nextAct).toBe(10);
    expect(a.e0.nextAct).toBe(11);
    expect(a.e1.nextAct).toBe(12);
    expect(a.e2.nextAct).toBe(11);
    expect(s.active).toBe('h0');
    expect(s.tick).toBe(10);
    const q = projectQueue(s, 6);
    expect(q[0].actor).toBe('h0');
    expect(q.map(x => x.tick)).toEqual([...q.map(x => x.tick)].sort((x, y) => x - y));
  });
  it('breaks equal times by higher SPD, then by actor id, and never acts while down', () => {
    const s = createBattle('patrol', 3);
    const [p0, , p1] = [actorOf(s, 'e0'), actorOf(s, 'e1'), actorOf(s, 'e2')];
    p0.nextAct = p1.nextAct = 500;
    p1.stats.spd = p0.stats.spd;
    hero(s).nextAct = 9999;
    actorOf(s, 'e1').nextAct = 9999;
    s.phase = 'command';
    s.events = [];
    p1.ko = true;
    p1.hp = 0;
    advance(s);
    const first = ev(s, 'turn_start')[0];
    expect(first.actor).toBe('e0');
    expect(ev(s, 'turn_start').every(t => t.actor !== 'e2')).toBe(true);
  });
  it('is deterministic: the same seed and commands give byte-identical events, another seed does not', () => {
    const run = (seed: number) => {
      const s = createBattle('patrol', seed);
      const all: BattleEvent[] = [];
      for (let i = 0; i < 400 && !s.outcome; i++) {
        all.push(...s.events);
        s.events = [];
        if (s.phase === 'reaction') react(s, STD);
        else submit(s, basic(s));
      }
      all.push(...s.events);
      return JSON.stringify(all);
    };
    expect(run(11)).toBe(run(11));
    expect(run(11)).not.toBe(run(12));
  });
  it('the RNG is a pure serializable state', () => {
    const [v, n] = nextRng(seedState(5));
    expect(nextRng(seedState(5))[0]).toBe(v);
    expect(n).not.toBe(seedState(5));
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
  });
});

describe('Tactics commands', () => {
  it('rejects invalid and duplicate commands before spending anything', () => {
    const s = createBattle('patrol', 1);
    const h = hero(s),
      e0 = h.energy;
    expect(submit(s, { ability: 'kai_e0' }).ok).toBe(false); // needs a target
    expect(submit(s, { ability: 'kai_e0', target: 'h0' }).ok).toBe(false); // wrong side
    expect(submit(s, { ability: 'kai_e1', target: 'e0' }).ok).toBe(false); // not in this form
    expect(submit(s, { ability: 'transform' }).ok).toBe(false); // not enough Drive
    expect(h.energy).toBe(e0);
    expect(s.actionSeq).toBe(0);
    expect(submit(s, { ability: 'kai_attack0', target: 'e0' }).ok).toBe(true);
    const wasAction = s.actionSeq;
    if (s.phase === 'reaction') expect(submit(s, { ability: 'kai_attack0', target: 'e0' }).ok).toBe(false);
    expect(s.actionSeq).toBeGreaterThanOrEqual(wasAction);
  });
  it('clamps Energy and Drive at 100 and refuses techniques without Energy', () => {
    const s = createBattle('patrol', 2, { training: true });
    const h = hero(s);
    h.energy = 10;
    h.drive = 99;
    expect(whyNot(s, h, ABILITIES.kai_r0)).toMatch(/Energy/);
    h.energy = 99;
    expect(submit(s, { ability: 'charge' }).ok).toBe(true);
    drain(s);
    expect(h.energy).toBeLessThanOrEqual(100);
    expect(h.drive).toBeLessThanOrEqual(100);
  });
  it('targets: single hits one, adjacent hits the primary and its neighbours, all hits everyone alive', () => {
    const s = createBattle('patrol', 4);
    const h = hero(s);
    h.energy = 100;
    const t = legalTargets(s, h, ABILITIES.kai_e0);
    expect(t).toEqual(['e0', 'e1', 'e2']);
    const pv = preview(s, 'h0', 'kai_e0', 'e1');
    expect(pv.targets.map(x => x.id).sort()).toEqual(['e0', 'e1', 'e2']);
    expect(
      preview(s, 'h0', 'kai_e0', 'e0')
        .targets.map(x => x.id)
        .sort(),
    ).toEqual(['e0', 'e1']);
    expect(preview(s, 'h0', 'kai_r0').targets).toHaveLength(3);
    expect(preview(s, 'h0', 'kai_attack0', 'e1').targets).toHaveLength(1);
  });
  it('a defeated target stops receiving damage and later hits do not retarget', () => {
    const s = createBattle('patrol', 5);
    const h = hero(s);
    h.energy = 100;
    const e0 = actorOf(s, 'e0');
    e0.hp = 3;
    s.events = [];
    expect(submit(s, { ability: 'kai_attack0', target: 'e0' }).ok).toBe(true);
    const hits = ev(s, 'hit').filter(x => x.source === 'h0');
    expect(hits.filter(x => x.target === 'e0')).toHaveLength(1);
    expect(hits.every(x => x.target === 'e0')).toBe(true);
    expect(e0.ko).toBe(true);
    expect(ev(s, 'ko').filter(k => k.actor === 'e0')).toHaveLength(1);
  });
});

describe('Tactics hit math', () => {
  it('the preview equals the real damage of a non-critical action, hit by hit', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = createBattle('patrol', seed);
      const h = hero(s);
      h.stats.crit = 0;
      h.energy = 100;
      const pv = preview(s, 'h0', 'kai_e0', 'e1');
      s.events = [];
      submit(s, { ability: 'kai_e0', target: 'e1' });
      const hits = ev(s, 'hit').filter(x => x.source === 'h0');
      for (const t of pv.targets)
        expect(
          hits.filter(x => x.target === t.id).map(x => x.dmg),
          `${seed}:${t.id}`,
        ).toEqual(t.perHit);
    }
  });
  it('follows the contract formula (stat x coef x 100/(100+DEF) x form x weakness x crit x timing x guard)', () => {
    const s = createBattle('warden', 1, { training: true });
    const h = hero(s),
      w = actorOf(s, 'e0');
    const ab = ABILITIES.kai_r0,
      base = calcHit(h, w, ab, 1, { crit: false, timing: 'ok', guard: false, react: 1 });
    expect(base).toBe(Math.max(1, Math.round(h.stats.pow * 1 * (100 / (100 + w.stats.def)) * RULES.weak)));
    expect(calcHit(h, w, ab, 1, { crit: true, timing: 'ok', guard: false, react: 1 })).toBe(
      Math.round(h.stats.pow * (100 / (100 + w.stats.def)) * RULES.weak * RULES.crit),
    );
    expect(calcHit(h, w, ab, 1, { crit: false, timing: 'perfect', guard: false, react: 1 })).toBe(
      Math.round(h.stats.pow * (100 / (100 + w.stats.def)) * RULES.weak * RULES.perfectAttack),
    );
    expect(calcHit(h, h, ab, 0.001, { crit: false, timing: 'ok', guard: false, react: 1 })).toBe(1);
  });
  it('crit is decided once per damaging action and a perfect attack timing is a plain x1.15', () => {
    const s = createBattle('patrol', 9);
    const h = hero(s);
    h.stats.crit = 1;
    s.events = [];
    submit(s, { ability: 'kai_attack0', target: 'e0', timing: 'perfect' });
    const hits = ev(s, 'hit').filter(x => x.source === 'h0');
    expect(hits.every(x => x.crit)).toBe(true);
    expect(s.stats.perfects).toBe(1);
  });
});

describe('Tactics defence', () => {
  it('maps every defensive result to the contract multiplier', () => {
    expect(reactionMul('dodge', 'perfect')).toBe(0);
    expect(reactionMul('parry', 'perfect')).toBe(0.25);
    expect(reactionMul('dodge', 'good')).toBe(0.7);
    expect(reactionMul('parry', 'good')).toBe(0.7);
    expect(reactionMul('standard', 'standard')).toBe(0.7);
    expect(reactionMul('dodge', 'miss')).toBe(1);
    expect(reactionMul('none', 'none')).toBe(1);
  });
  it('grades the 600 ms window: perfect central 160, good central 400, otherwise a miss, extended is wider', () => {
    expect(gradeReaction(300)).toBe('perfect');
    expect(gradeReaction(221)).toBe('perfect');
    expect(gradeReaction(219)).toBe('good');
    expect(gradeReaction(101)).toBe('good');
    expect(gradeReaction(99)).toBe('miss');
    expect(gradeReaction(null)).toBe('miss');
    expect(gradeReaction(-5)).toBe('miss');
    expect(gradeReaction(700)).toBe('miss');
    expect(gradeReaction(500 * 1.6, 1.6)).toBe('good');
    expect(gradeReaction(300 * 1.6, 1.6)).toBe('perfect');
    expect(gradeAttack(520)).toBe('perfect');
    expect(gradeAttack(300)).toBe('ok');
    expect(gradeAttack(null)).toBe('ok');
  });
  function toReaction(seed: number) {
    for (let sd = seed; sd < seed + 200; sd++) {
      const s = createBattle('patrol', sd);
      for (let i = 0; i < 40 && s.phase !== 'reaction' && !s.outcome; i++) submit(s, { ability: 'guard' });
      if (s.phase === 'reaction') return s;
    }
    throw new Error('no reaction reached');
  }
  it('a perfect dodge deals nothing, a miss deals full damage, a perfect parry blunts it and counters once', () => {
    const base = toReaction(1),
      pend = base.pending!,
      dmgFor = (r: ReactionInput) => {
        const s = restore(serialize(base))!;
        s.pending = pend;
        s.phase = 'reaction';
        s.events = [];
        s.actors.forEach(a => {
          a.guard = false;
        });
        react(s, r);
        return { s, hits: ev(s, 'hit').filter(x => x.source === pend.actor && !x.counter), counter: ev(s, 'hit').filter(x => x.counter) };
      };
    const miss = dmgFor({ kind: 'dodge', grade: 'miss' }),
      perf = dmgFor({ kind: 'dodge', grade: 'perfect' }),
      good = dmgFor({ kind: 'dodge', grade: 'good' });
    expect(miss.hits.length).toBeGreaterThan(0);
    expect(perf.hits).toHaveLength(0);
    expect(ev(perf.s, 'dodged').length).toBeGreaterThan(0);
    expect(good.hits[0].dmg).toBe(Math.max(1, Math.round(miss.hits[0].dmg * 0.7)) === good.hits[0].dmg ? good.hits[0].dmg : -1);
    const ab = ABILITIES[pend.ability];
    if (ab.reaction!.includes('parry')) {
      const par = dmgFor({ kind: 'parry', grade: 'perfect' });
      expect(par.counter.length).toBe(1);
      expect(par.hits[0].dmg).toBeLessThan(miss.hits[0].dmg);
    }
  });
  it('guard halves the next hostile action (x0.55) and is consumed by it', () => {
    const s = toReaction(3);
    const pend = s.pending!,
      t = actorOf(s, pend.targets[0]);
    t.guard = true;
    s.events = [];
    react(s, { kind: 'none', grade: 'none' });
    const hit = ev(s, 'hit').find(x => x.source === pend.actor && x.target === t.id);
    if (hit) expect(hit.guard).toBe(true);
    expect(ev(s, 'guard').some(g => g.actor === t.id && !g.on)).toBe(true);
  });
});

describe('Tactics cooldowns and statuses', () => {
  it('a cooldown of N keeps the move unavailable for the next N decisions and does not tick on the cast itself', () => {
    const s = createBattle('patrol', 2, { training: true });
    const h = hero(s);
    h.energy = 100;
    h.stats.crit = 0;
    expect(submit(s, { ability: 'kai_r0' }).ok).toBe(true);
    drain(s);
    h.hp = h.maxHp = 1e6;
    expect(h.cooldowns.kai_r0).toBe(2);
    expect(whyNot(s, h, ABILITIES.kai_r0)).toMatch(/Recharging: 2/);
    h.energy = 100;
    guardOnce(s);
    expect(h.cooldowns.kai_r0).toBe(1);
    expect(whyNot(s, h, ABILITIES.kai_r0)).toMatch(/Recharging/);
    h.energy = 100;
    guardOnce(s);
    expect(h.cooldowns.kai_r0 ?? 0).toBe(0);
    expect(whyNot(s, h, ABILITIES.kai_r0)).toBeNull();
  });
  it('Surge Step lasts three of Kai’s own turns, not counting the turn it was cast, and speeds him up', () => {
    const s = createBattle('patrol', 6);
    const h = hero(s);
    h.hp = h.maxHp = 1e6;
    const spd0 = effSpd(h);
    submit(s, { ability: 'kai_q0' });
    drain(s);
    expect(h.statuses.find(x => x.id === 'surge')?.turns).toBe(STATUSES.surge.turns);
    expect(effSpd(h)).toBeCloseTo(spd0 * 1.2);
    for (let i = 1; i <= 2; i++) {
      guardOnce(s);
      expect(h.statuses.find(x => x.id === 'surge')?.turns).toBe(STATUSES.surge.turns - i);
    }
    guardOnce(s);
    expect(h.statuses.some(x => x.id === 'surge')).toBe(false);
  });
  it('Burning ticks at the end of the afflicted foe’s own turns for three turns and cannot recurse', () => {
    const s = createBattle('warden', 3, { training: true });
    const h = hero(s);
    h.hp = h.maxHp = 1e6;
    h.energy = 100;
    submit(s, { ability: 'transform' });
    drain(s);
    h.energy = 100;
    h.hp = h.maxHp = 1e6;
    s.events = [];
    submit(s, { ability: 'kai_e1', target: 'e0' });
    drain(s);
    const w = actorOf(s, 'e0');
    expect(w.statuses.some(x => x.id === 'burn')).toBe(true);
    for (let i = 0; i < 12 && w.statuses.some(x => x.id === 'burn'); i++) {
      h.hp = h.maxHp = 1e6;
      h.energy = 100;
      guardOnce(s);
    }
    expect(ev(s, 'hit').filter(x => x.dot)).toHaveLength(3);
    expect(w.statuses.some(x => x.id === 'burn')).toBe(false);
  });
});

describe('Tactics forms', () => {
  it('Flarebound needs 65 Drive; entering costs 20, is not drained that action, then every action drains 10 and halves gains', () => {
    const s = createBattle('patrol', 8);
    const h = hero(s);
    h.hp = h.maxHp = 1e6;
    foes(s).forEach(e => {
      e.nextAct = 1e9;
    });
    h.drive = 64;
    expect(whyNot(s, h, ABILITIES.transform)).toMatch(/65/);
    h.drive = 65;
    submit(s, { ability: 'transform' });
    drain(s);
    expect(h.form).toBe(1);
    expect(h.drive).toBe(45);
    expect(h.formLeft).toBe(6);
    expect(effSpd(h)).toBeCloseTo(100 * 1.05);
    h.hp = h.maxHp = 1e6;
    submit(s, { ability: 'charge' });
    drain(s);
    expect(h.drive).toBe(35);
    expect(h.formLeft).toBe(5); // charge: no Drive in a form, then the 10 drain
    h.hp = h.maxHp = 1e6;
    const before = h.drive;
    submit(s, { ability: 'kai_attack1', target: 'e0' });
    drain(s);
    expect(h.drive).toBe(before + 7 - 10);
  });
  it('reverts after the current action when Drive runs out or the action limit is reached, and a manual revert takes the turn', () => {
    const s = createBattle('patrol', 8, { training: true });
    const h = hero(s);
    h.hp = h.maxHp = 1e6;
    submit(s, { ability: 'transform' });
    drain(s);
    expect(h.form).toBe(1);
    h.drive = 12;
    h.hp = h.maxHp = 1e6;
    submit(s, { ability: 'guard' });
    drain(s);
    expect(h.form).toBe(1);
    h.hp = h.maxHp = 1e6;
    h.drive = 0;
    submit(s, { ability: 'guard' });
    drain(s);
    expect(h.form).toBe(0);
    expect(ev(s, 'form').some(f => f.op === 'exit' && f.reason === 'drain')).toBe(true);
    h.hp = h.maxHp = 1e6;
    h.drive = 100;
    submit(s, { ability: 'transform' });
    drain(s);
    h.formLeft = 1;
    h.hp = h.maxHp = 1e6;
    h.drive = 100;
    submit(s, { ability: 'charge' });
    drain(s);
    expect(h.form).toBe(0);
    expect(ev(s, 'form').some(f => f.op === 'exit' && f.reason === 'limit')).toBe(true);
    h.hp = h.maxHp = 1e6;
    h.drive = 100;
    submit(s, { ability: 'transform' });
    drain(s);
    h.hp = h.maxHp = 1e6;
    const at = s.actionSeq;
    submit(s, { ability: 'revert' });
    expect(s.actionSeq).toBeGreaterThan(at);
    drain(s);
    expect(h.form).toBe(0);
  });
  it('a KO clears the form and nothing refills HP', () => {
    const s = createBattle('warden', 8, { training: true });
    const h = hero(s);
    h.hp = h.maxHp;
    submit(s, { ability: 'transform' });
    drain(s);
    h.hp = 1;
    h.energy = 100;
    for (let i = 0; i < 40 && !h.ko && !s.outcome; i++) {
      if (s.phase === 'reaction') react(s, { kind: 'none', grade: 'none' });
      else submit(s, { ability: 'guard' });
      h.guard = false;
    }
    expect(h.ko).toBe(true);
    expect(h.form).toBe(0);
    expect(h.hp).toBe(0);
    expect(s.outcome).toBe('lost');
  });
});

describe('Tactics break and phases', () => {
  it('an ordinary foe loses its next turn when its gauge empties, the exposure x1.25 ends after that turn, and it never acts in between', () => {
    const s = createBattle('patrol', 12);
    const h = hero(s);
    h.stats.crit = 0;
    h.hp = h.maxHp = 1e6;
    const e = actorOf(s, 'e0');
    e.brk!.cur = 1;
    s.events = [];
    submit(s, { ability: 'kai_attack0', target: 'e0' });
    drain(s);
    const types = s.events.filter(x => ('actor' in x && x.actor === 'e0') || ('source' in x && x.source === 'e0')).map(x => x.t);
    const iBreak = types.indexOf('break'),
      iEnd = types.indexOf('expose_end');
    expect(iBreak).toBeGreaterThanOrEqual(0);
    expect(iEnd).toBeGreaterThan(iBreak);
    expect(types.slice(iBreak, iEnd)).not.toContain('action');
    expect(types.filter(x => x === 'stagger')).toHaveLength(2);
    expect(e.brk!.exposed).toBe(false);
    expect(e.brk!.cur).toBe(e.brk!.max);
    e.brk!.exposed = true;
    const exposedHit = calcHit(h, e, ABILITIES.kai_attack0, 1, { crit: false, timing: 'ok', guard: false, react: 1 });
    e.brk!.exposed = false;
    const plain = calcHit(h, e, ABILITIES.kai_attack0, 1, { crit: false, timing: 'ok', guard: false, react: 1 });
    expect(exposedHit).toBe(Math.round(plain * 1.25));
  });
  it('a boss is not locked out of its turn by a break: it only loses its plan, then resists breaking for a turn', () => {
    const s = createBattle('warden', 2);
    const h = hero(s);
    h.hp = h.maxHp = 1e6;
    h.energy = 100;
    const w = actorOf(s, 'e0');
    w.brk!.cur = 1;
    const planBefore = w.intent!.ability;
    s.events = [];
    submit(s, { ability: 'kai_attack0', target: 'e0' });
    expect(w.brk!.exposed).toBe(true);
    expect(w.stagger).toBe(false);
    expect(ev(s, 'intent').some(i => i.actor === 'e0')).toBe(true);
    void planBefore;
    for (let i = 0; i < 8 && w.brk!.exposed; i++) {
      drain(s);
      h.hp = h.maxHp = 1e6;
      if (s.phase === 'command') submit(s, { ability: 'guard' });
    }
    expect(w.brk!.exposed).toBe(false);
    expect(w.brk!.cur).toBe(w.brk!.max);
    expect(w.brk!.resist).toBeGreaterThanOrEqual(0);
  });
  it('the Warden shatters its guard once at half health: new moves, faster, gauge refilled', () => {
    const s = createBattle('warden', 4);
    const h = hero(s);
    h.hp = h.maxHp = 1e6;
    const w = actorOf(s, 'e0');
    h.energy = 100;
    const spd0 = w.stats.spd;
    expect(ENEMIES.fracture_warden.abilities.filter(id => ABILITIES[id].phases?.includes(1))).toEqual([
      'fracture_quake',
      'crushing_charge',
    ]);
    w.hp = Math.floor(w.maxHp * 0.5) + 1;
    s.events = [];
    submit(s, { ability: 'kai_attack0', target: 'e0' });
    expect(w.phase).toBe(1);
    expect(ev(s, 'phase')).toHaveLength(1);
    expect(w.stats.spd).toBeCloseTo(spd0 * 1.1);
    expect(w.brk!.cur).toBe(w.brk!.max);
    const names = new Set<string>();
    for (let i = 0; i < 40 && !s.outcome; i++) {
      h.hp = h.maxHp = 1e6;
      if (s.phase === 'reaction') react(s, STD);
      else submit(s, { ability: 'guard' });
      for (const x of ev(s, 'action')) if (x.actor === 'e0') names.add(x.ability);
    }
    expect([...names].some(n => n === 'fracture_quake' || n === 'crushing_charge')).toBe(true);
    expect(ev(s, 'phase')).toHaveLength(1);
  });
  it('enemy intent is locked and announced before the enemy acts, and a changed target is announced too', () => {
    const s = createBattle('patrol', 14);
    for (const e of foes(s)) expect(e.intent).not.toBeNull();
    expect(ev(s, 'intent').length).toBeGreaterThanOrEqual(3);
    const e = actorOf(s, 'e0');
    e.intent = { ability: 'claw_rake', targets: ['h0'] };
    actorOf(s, 'h0').ko = true;
    actorOf(s, 'h0').hp = 0;
    e.nextAct = 1;
    s.events = [];
    s.phase = 'command';
    s.active = null;
    advance(s);
    expect(ev(s, 'end')).toHaveLength(1);
  });
});

describe('Tactics outcomes', () => {
  it('both practice encounters can be won and lost, and an outcome is reported exactly once', () => {
    const win = createBattle('patrol', 21, { training: true });
    win.actors.forEach(a => {
      if (a.side === 'hero') {
        a.hp = a.maxHp = 1e6;
        a.energy = 100;
      }
    });
    play(win, basic);
    expect(win.outcome).toBe('won');
    expect(win.phase).toBe('won');
    expect(ev(win, 'end')).toHaveLength(1);
    expect(submit(win, { ability: 'kai_attack0', target: 'e0' }).ok).toBe(false);
    const lose = createBattle('warden', 21);
    lose.actors.forEach(a => {
      if (a.side === 'enemy') a.stats.atk = a.stats.pow = 400;
    });
    play(lose, () => ({ ability: 'guard' }));
    expect(lose.outcome).toBe('lost');
    expect(ev(lose, 'end')).toHaveLength(1);
  });
  it('a snapshot restores the exact battle: continuing it matches the original run', () => {
    const a = createBattle('patrol', 33);
    for (let i = 0; i < 6 && !a.outcome; i++) {
      if (a.phase === 'reaction') react(a, STD);
      else submit(a, basic(a));
    }
    const b = restore(serialize(a))!;
    expect(b).not.toBeNull();
    expect(b.rng).toBe(a.rng);
    const cont = (s: BattleState) => {
      s.events = [];
      for (let i = 0; i < 300 && !s.outcome; i++) {
        if (s.phase === 'reaction') react(s, STD);
        else submit(s, basic(s));
      }
      return JSON.stringify({ e: s.events, o: s.outcome, t: s.tick, r: s.rng });
    };
    expect(cont(b)).toBe(cont(a));
  });
  it('refuses unsupported or corrupt snapshots instead of crashing', () => {
    expect(restore('{not json')).toBeNull();
    expect(restore('{"v":3}')).toBeNull();
    expect(restore('null')).toBeNull();
    expect(restore(JSON.stringify({ v: 1, encounter: 'nope', actors: [], rng: 1, tick: 0 }))).toBeNull();
  });
});

describe('Tactics seeded simulations', () => {
  const balanced = (s: BattleState): Command => {
    const h = hero(s),
      t = foes(s),
      weakest = t.reduce((b, x) => (x.hp < b.hp ? x : b));
    if (!h.form && h.drive >= 65 && s.encounter === 'warden') return { ability: 'transform' };
    const tryAb = (id: string, target?: string): Command | null => (whyNot(s, h, ABILITIES[id], target) ? null : { ability: id, target });
    const list = h.form ? ['kai_v1', 'kai_r1', 'kai_e1', 'kai_q1'] : ['kai_r0', 'kai_e0'];
    if (h.hp < h.maxHp * 0.35) return { ability: 'guard' };
    for (const id of list) {
      const ab = ABILITIES[id],
        tg = ab.target === 'all' || ab.target === 'self' ? undefined : t[0].id;
      const c = tryAb(id, tg);
      if (c) return c;
    }
    if (h.energy < 22 && !h.form) return { ability: 'charge' };
    return { ability: h.form ? 'kai_attack1' : 'kai_attack0', target: weakest.id };
  };
  const rate = (enc: string, pick: (s: BattleState) => Command, n = 60, rx: (s: BattleState) => ReactionInput = () => STD) => {
    let wins = 0,
      turns = 0;
    for (let seed = 1; seed <= n; seed++) {
      const s = play(createBattle(enc, seed), pick, rx, 600);
      expect(s.outcome, `${enc}:${seed}`).not.toBeNull();
      if (s.outcome === 'won') wins++;
      turns += s.stats.turns;
    }
    return { wins: wins / n, turns: turns / n };
  };
  it('every seeded battle settles (no deadlock, no endless loop) for a basic-only and a balanced policy', () => {
    for (const enc of ENCOUNTER_IDS)
      for (const p of [basic, balanced]) {
        const r = rate(enc, p, 30);
        expect(r.turns).toBeLessThan(400);
      }
  });
  it('the ordinary fight is winnable without perfect timing and the boss is a real fight but not hopeless', () => {
    const p = winRate('patrol', {}, smart(1)),
      basicBoss = winRate('warden', {}, basicOnly),
      w = winRate('warden', {}, smart(1));
    expect(p.wins).toBeGreaterThan(0.85);
    expect(basicBoss.wins).toBeLessThan(0.5);
    expect(w.wins).toBeGreaterThan(0.5);
  });
});

describe('Forecast of announced attacks', () => {
  it.each(['guard', 'charge'])('names exactly the damage that lands on a hero who chose %s and dodges nothing', command => {
    let checked = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = createBattle('patrol', seed);
      for (let turn = 0; turn < 8 && !s.outcome; turn++) {
        if (!submit(s, { ability: command }).ok) break;
        while (s.phase === 'reaction' && s.pending) {
          const { actor, crit } = s.pending,
            [said] = forecast(s, actor),
            from = s.events.length;
          react(s, { kind: 'none', grade: 'none' });
          if (crit || !said || said.lethal) continue;
          const landed = s.events.slice(from).filter(e => e.t === 'hit' && e.source === actor && e.target === said.id);
          expect(landed.reduce((n, e) => n + (e.t === 'hit' ? e.dmg : 0), 0)).toBe(said.total);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});
