/** Deterministic auto-battle on the 7x8 board at 20 ticks per second. Pure: unit specs plus a seed in, a full event log out. Policy (versioned with RULES_VERSION):
 *  - units act in ascending uid order; damage lands immediately but deaths are swept at the end of the tick, so same-tick hits are simultaneous and nobody dies twice;
 *  - movement reserves the destination cell when it starts; dashes and knockbacks only use cells that are free and unreserved;
 *  - basic attack = windup, impact check (target alive and in range, else a miss), recovery; energy +10 (+trait) per basic hit dealt, +5 per hit taken; cast at 100 when the ability has a valid target;
 *  - mitigation damage*100/(100+defence), minimum 1, shield first; shields last 8 s and are capped at half of max HP;
 *  - stun and root refresh (never stack) and grant 1 s of immunity afterwards, so nothing can be chain-locked; slow and expose refresh to the strongest value;
 *  - summons: lifetime and a cap per summoner, expire with their summoner, never count as survivors, for the HP comparison or for ending a fight;
 *  - the fight ends when a side has no living real units, or at 30 logical seconds (survivor HP fraction, then survivor count, else a draw). */
import { mk, ev, pr, recoverFor, stepFor } from './battle/field';
import { applyForm, endOd, detonate, transform, canFuse, fuse, processReforms } from './battle/forms';
import { shield, deal, applyStatus, heal, gainRes, gainBond } from './battle/harm';
import { castTarget, effect } from './battle/abilities';
import { pickTarget, stepToward, sweepDeaths } from './battle/turns';
import { type Battlefield, type BattleSpec, type BattleOpts, type BattleResult, CAP_TICKS, STUN_IMM, BLOCK_WAIT } from './battle/shared';
import { FORM_COUNT, BOND, FAM_OF, HERO_FORMS, RES, formOf } from '../content/forms';
import { defOf } from '../content/units';
import { Rng, hash32 } from './rng';
import { CELLS, distance } from './hex';

export function simulate(specs: readonly BattleSpec[], seed: number, opts: BattleOpts = {}): BattleResult {
  const bt: Battlefield = {
    forms: opts.forms !== false,
    rng: new Rng(hash32(seed, 'battle')),
    events: [],
    tally: {},
    lastHit: new Map<number, number>(),
    zones: [],
    stalls: 0,
    summonSeq: 0,
    units: [],
    occ: new Int16Array(CELLS).fill(-1),
    markPct: [0, 0],
    tick: 0,
  };

  for (const s of [...specs].sort((a, b) => a.uid - b.uid)) {
    const d = defOf(s.def);
    if (!d) throw new Error(`unknown unit ${s.def}`);
    mk(bt, s, d, null);
  }

  for (const u of bt.units) {
    if (bt.occ[u.cell] !== -1) throw new Error(`cell ${u.cell} occupied twice`);
    bt.occ[u.cell] = u.idx;
  }

  for (const u of bt.units) bt.markPct[u.side] = Math.max(bt.markPct[u.side], u.m.markPct);

  if (bt.forms)
    for (const side of [0, 1] as const) {
      const fams = bt.units.filter(f => f.real && f.side === side && f.d.familiar);
      for (const h of bt.units.filter(x => x.real && x.side === side && x.hero)) {
        const f = fams.find(x => x.pair < 0 && x.d.familiar === FAM_OF[h.hero!]);
        if (f) {
          h.pair = f.idx;
          f.pair = h.idx;
        }
      }
    }
  for (const u of bt.units) ev(bt, 'spawn', { actor: u.uid, cell: u.cell, hp: u.hp, energy: u.energy, amount: u.max });
  if (bt.forms)
    for (const u of bt.units)
      if (u.hero) {
        const f0 = Math.min(FORM_COUNT[u.hero] - 1, opts.form0?.[u.uid] ?? 0);
        if (f0 > 0) {
          applyForm(u, f0);
          u.res = Math.max(u.res, HERO_FORMS[u.hero][f0].need);
          ev(bt, 'form', {
            actor: u.uid,
            cell: u.cell,
            amount: f0,
            hp: u.hp,
            to: u.max,
            energy: u.energy,
            dur: 0,
            ability: formOf(u.hero, f0).id,
          });
        }
        u.res = Math.max(u.res, opts.res0?.[u.uid] ?? 0);
        u.bond = Math.min(BOND.full, opts.bond0?.[u.uid] ?? 0);
      }

  for (const u of bt.units) if (u.m.shieldStart > 0) shield(bt, u, u, (u.max * u.m.shieldStart) / 100);
  const realAlive = (side: 0 | 1) => bt.units.filter(u => pr(u) && u.real && u.side === side).length;
  let winner: 0 | 1 | null = null,
    reason: BattleResult['reason'] = 'cap',
    ended = false;
  while (bt.tick < CAP_TICKS && !ended) {
    bt.tick++;
    for (const z of bt.zones)
      if (z.left > 0 && bt.tick >= z.next) {
        z.left--;
        z.next += z.gap;
        const o = bt.units[z.owner];
        for (const f of bt.units.filter(x => pr(x) && x.side !== z.side && distance(x.cell, z.cell) <= z.radius)) {
          if (o.alive) deal(bt, o, f, z.raw, { ability: z.ability });
          if (z.status && f.alive) applyStatus(bt, o, f, z.status);
        }
      }
    for (const u of bt.units) {
      if (!u.alive || u.merged) continue;
      if (u.od > 0 && bt.tick >= u.od) endOd(bt, u);
      if (u.brandT > 0 && --u.brandT === 0) detonate(bt, u);
      if (u.stun > 0 && --u.stun === 0) u.immStun = STUN_IMM;
      else if (u.immStun > 0 && u.stun === 0) u.immStun--;
      if (u.root > 0 && --u.root === 0) u.immRoot = STUN_IMM;
      else if (u.immRoot > 0 && u.root === 0) u.immRoot--;
      if (u.slow > 0) u.slow--;
      if (u.expose > 0) u.expose--;
      if (u.mark[0] > 0) u.mark[0]--;
      if (u.mark[1] > 0) u.mark[1]--;
      if (u.ttl > 0) u.ttl--;
      if (u.shield > 0 && --u.shieldT <= 0) {
        ev(bt, 'shield', { actor: u.uid, target: u.uid, cell: u.cell, amount: -u.shield, hp: u.hp });
        u.shield = 0;
      }
      if (u.m.regen > 0 && bt.tick % 20 === 0 && u.hp > 0) heal(bt, u, u, Math.max(1, (u.max * u.m.regen) / 100));
      if (u.phase === 'idle') continue;
      if (u.phase === 'move') {
        if (--u.t <= 0) {
          bt.occ[u.cell] = -1;
          u.cell = u.dest;
          u.dest = -1;
          u.phase = 'idle';
        }
        continue;
      }
      if (--u.t > 0) continue;
      if (u.phase === 'windup') {
        const tg = u.tgt >= 0 ? bt.units[u.tgt] : null;
        if (tg && pr(tg) && distance(u.cell, tg.cell) <= u.d.range) deal(bt, u, tg, u.atk, { basic: true });
        else ev(bt, 'miss', { actor: u.uid, target: tg?.uid ?? -1, cell: u.cell });
        u.phase = 'recover';
        u.t = recoverFor(u, u.d.recover);
      } else if (u.phase === 'cast') {
        const ab = u.d.ability;
        let tg = u.castTgt >= 0 ? bt.units[u.castTgt] : null;
        if (!tg || !pr(tg)) tg = castTarget(bt, u, pickTarget(bt, u) ?? u);
        const done = tg ? effect(bt, u, ab, tg) : false;
        if (!done) ev(bt, 'miss', { actor: u.uid, ability: ab.id, cell: u.cell });
        else {
          gainRes(u, RES.cast);
          gainBond(bt, u, u.hero ? BOND.heroCast : BOND.famCast);
        }
        u.phase = 'recover';
        u.t = recoverFor(u, ab.recover);
      } else if (u.phase === 'recover' || u.phase === 'transform') u.phase = 'idle';
    }
    for (const u of bt.units) {
      if (!u.alive || u.merged || u.hp <= 0 || u.phase !== 'idle' || u.stun > 0) continue;
      if (u.hero) {
        const nx = HERO_FORMS[u.hero][u.form + 1];
        if (nx && u.res >= nx.need) {
          transform(bt, u);
          continue;
        }
        if (canFuse(bt, u)) {
          fuse(bt, u);
          continue;
        }
      }
      const tg = pickTarget(bt, u);
      u.tgt = tg ? tg.idx : -1;
      if (!tg) continue;
      if (u.energy >= 100 && u.real) {
        const ct = castTarget(bt, u, tg);
        if (ct) {
          u.energy = 0;
          u.castTgt = ct.idx;
          u.phase = 'cast';
          u.t = u.d.ability.windup;
          bt.tally[u.uid].casts++;
          ev(bt, 'cast', { actor: u.uid, target: ct.uid, cell: u.cell, ability: u.d.ability.id, dur: u.t, energy: 0 });
          continue;
        }
      }
      if (distance(u.cell, tg.cell) <= u.d.range) {
        u.phase = 'windup';
        u.t = u.d.windup;
        ev(bt, 'attack', { actor: u.uid, target: tg.uid, cell: u.cell, dur: u.t });
        continue;
      }
      if (u.root > 0) {
        u.phase = 'recover';
        u.t = BLOCK_WAIT;
        continue;
      }
      const step = stepToward(bt, u, tg);
      if (step >= 0) {
        bt.occ[step] = u.idx;
        u.dest = step;
        u.phase = 'move';
        u.t = stepFor(u);
        ev(bt, 'move', { actor: u.uid, from: u.cell, to: step, cell: u.cell, dur: u.t });
      } else {
        u.phase = 'recover';
        u.t = BLOCK_WAIT;
        bt.stalls++;
      }
    }
    sweepDeaths(bt);
    processReforms(bt);
    for (const u of bt.units)
      if (u.dirty) {
        u.dirty = false;
        ev(bt, 'charge', { actor: u.uid, target: u.pair >= 0 ? bt.units[u.pair].uid : -1, amount: u.res, dur: u.bond });
      }
    const a = realAlive(0),
      b = realAlive(1);
    if (a === 0 || b === 0) {
      ended = true;
      reason = a === 0 && b === 0 ? 'draw' : 'wipe';
      winner = a === 0 && b === 0 ? null : a > 0 ? 0 : 1;
    }
  }
  const hpLeft: [number, number] = [0, 0],
    count: [number, number] = [0, 0],
    hpReal: [number, number] = [0, 0];
  for (const u of bt.units) if (u.real) hpReal[u.side] += u.max;
  for (const u of bt.units)
    if (pr(u) && u.real) {
      hpLeft[u.side] += Math.max(0, u.hp);
      count[u.side]++;
    }
  if (!ended) {
    const fa = hpReal[0] ? hpLeft[0] / hpReal[0] : 0,
      fb = hpReal[1] ? hpLeft[1] / hpReal[1] : 0;
    winner = fa > fb + 1e-9 ? 0 : fb > fa + 1e-9 ? 1 : count[0] > count[1] ? 0 : count[1] > count[0] ? 1 : null;
    reason = winner === null ? 'draw' : 'cap';
  }
  ev(bt, 'end', { amount: winner === null ? -1 : winner, ability: reason });
  let h = hash32(seed, specs.length);
  for (const e of bt.events) h = hash32(h, e.tick, e.kind, e.actor, e.target, e.amount, e.hp, e.cell, e.to);
  return {
    winner,
    reason,
    ticks: bt.tick,
    survivors: bt.units.filter(u => pr(u) && u.real).map(u => u.uid),
    events: bt.events,
    hash: h,
    tally: bt.tally,
    hpLeft,
    hpStart: hpReal,
    stalls: bt.stalls,
  };
}
