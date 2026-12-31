/** What each family of abilities aims at and does. */
import { type U, SUMMON_UID, BRAND_TICKS, type Battlefield } from './shared';
import { RANK_ABILITY, SUMMONS, type Ability } from '../../content/units';
import { distance, neighbors } from '../hex';
import { allies, enemies, spot, freeAround, mk, ev, adjAllies, nearest } from './field';
import { interrupt, applyStatus, deal, heal, shield, giveEnergy } from './harm';

export function woundedAlly(bt: Battlefield, u: U, within: number, strict: boolean): U | null {
  let best: U | null = null,
    f = strict ? 1 : 2;
  for (const o of allies(bt, u)) {
    const r = o.hp / o.max;
    if (r < f - 1e-9 && distance(u.cell, o.cell) <= within) {
      f = r;
      best = o;
    }
  }
  return best;
}
export function dashTarget(bt: Battlefield, u: U, ab: Ability): U | null {
  const p = ab.p,
    list = enemies(bt, u).filter(
      o => distance(u.cell, spot(o)) <= (p.radius ?? 5) && (distance(u.cell, spot(o)) === 1 || freeAround(bt, spot(o)).length > 0),
    );
  if (!list.length) return null;
  return list.sort(
    (a, b) =>
      (p.mode === 'strongest' ? b.atk - a.atk : a.hp - b.hp) || distance(u.cell, spot(a)) - distance(u.cell, spot(b)) || a.uid - b.uid,
  )[0];
}
const farthest = (u: U, list: U[], reach: number): U | null =>
  list
    .filter(o => distance(u.cell, o.cell) <= reach)
    .sort((a, b) => distance(u.cell, b.cell) - distance(u.cell, a.cell) || a.uid - b.uid)[0] ?? null;
/** the farthest foe a chain can reach and has room to bring in */
function hookTarget(bt: Battlefield, u: U, reach: number): U | null {
  if (!freeAround(bt, u.cell).length) return null;
  const list = enemies(bt, u).filter(o => o.dest < 0 && distance(u.cell, o.cell) > 1);
  return farthest(u, list, reach);
}
/** the ability's target for this decision, or null when casting now would do nothing */
export function castTarget(bt: Battlefield, u: U, tgt: U): U | null {
  const ab = u.d.ability,
    p = ab.p,
    inRange = distance(u.cell, tgt.cell) <= u.d.range;
  switch (ab.family) {
    case 'strike':
    case 'bolt':
    case 'knock':
      return (p.pull ? hookTarget(bt, u, p.pull) : null) ?? (inRange ? tgt : null);
    case 'brand':
      return inRange && tgt.brandT <= 0 ? tgt : null;
    case 'volley':
      return enemies(bt, u).some(o => distance(u.cell, o.cell) <= u.d.range) ? tgt : null;
    case 'spin':
      return enemies(bt, u).some(o => distance(u.cell, o.cell) === 1) ? u : null;
    case 'root':
    case 'expose':
    case 'burst':
    case 'zone':
      if (p.lob) return farthest(u, enemies(bt, u), p.lob);
      if (p.center === 'self') return enemies(bt, u).some(o => distance(u.cell, o.cell) <= (p.radius ?? 1)) ? u : null;
      return inRange ? tgt : null;
    case 'dash':
      return dashTarget(bt, u, ab);
    case 'shield':
      return p.mode === 'ally' ? woundedAlly(bt, u, 4, false) : u;
    case 'heal':
      return p.mode === 'area'
        ? allies(bt, u).some(o => o.hp < o.max && distance(u.cell, o.cell) <= (p.radius ?? 2))
          ? u
          : null
        : woundedAlly(bt, u, 4, true);
    case 'energize':
      return allies(bt, u).some(o => o !== u && o.energy < 100 && distance(u.cell, o.cell) <= (p.radius ?? 3)) ? u : null;
    case 'summon':
      return bt.units.filter(o => o.alive && o.owner === u.idx).length < (p.cap ?? 2) && freeAround(bt, u.cell).length > 0 ? u : null;
  }
}
export function spawnSummon(bt: Battlefield, u: U, id: string, ttl: number, cell: number) {
  const sd = SUMMONS[id],
    uid = SUMMON_UID + bt.summonSeq++,
    s = mk(bt, { uid, def: id, rank: 1, side: u.side, cell }, sd, u);
  s.ttl = ttl;
  s.energy = 0;
  bt.occ[cell] = s.idx;
  ev(bt, 'summon', { actor: uid, target: u.uid, cell, hp: s.hp, amount: s.max, ability: id, dur: ttl });
  return s;
}
export function pushed(bt: Battlefield, u: U, tgt: U, n: number) {
  for (let i = 0; i < n; i++) {
    if (tgt.dest >= 0 || !tgt.alive) return;
    const d0 = distance(u.cell, tgt.cell);
    const opts = neighbors(tgt.cell)
      .filter(c => bt.occ[c] === -1 && distance(u.cell, c) > d0)
      .sort((a, b) => distance(u.cell, b) - distance(u.cell, a) || a - b);
    if (!opts.length) return;
    const to = opts[0],
      from = tgt.cell;
    bt.occ[from] = -1;
    bt.occ[to] = tgt.idx;
    tgt.cell = to;
    interrupt(bt, tgt);
    ev(bt, 'knock', { actor: u.uid, target: tgt.uid, from, to, cell: to });
  }
}
function hauled(bt: Battlefield, u: U, tgt: U) {
  const to = freeAround(bt, u.cell).sort((a, b) => distance(tgt.cell, a) - distance(tgt.cell, b) || a - b)[0];
  if (to === undefined || tgt.dest >= 0) return;
  const from = tgt.cell;
  bt.occ[from] = -1;
  bt.occ[to] = tgt.idx;
  tgt.cell = to;
  interrupt(bt, tgt);
  ev(bt, 'knock', { actor: u.uid, target: tgt.uid, from, to, cell: to, ability: 'pull' });
}
export function effect(bt: Battlefield, u: U, ab: Ability, tgt: U): boolean {
  const p = ab.p,
    pw = (ab.power * u.ps) / 100,
    raw = u.atk * pw,
    id = ab.id;
  const st = (o: U) => {
    if (p.status && o.alive) applyStatus(bt, u, o, p.status);
  };
  switch (ab.family) {
    case 'strike': {
      for (let i = 0; i < (p.hits ?? 1); i++) deal(bt, u, tgt, raw, { ability: id });
      if (p.splash)
        for (const n of enemies(bt, u)) if (n !== tgt && distance(n.cell, tgt.cell) === 1) deal(bt, u, n, raw * p.splash, { ability: id });
      return true;
    }
    case 'spin': {
      const hit = enemies(bt, u).filter(o => distance(o.cell, u.cell) === 1);
      if (!hit.length) return false;
      for (const n of hit) {
        deal(bt, u, n, raw, { ability: id });
        st(n);
      }
      if (p.selfHeal) heal(bt, u, u, (u.max * p.selfHeal * RANK_ABILITY[u.rank]) / 100);
      return true;
    }
    case 'bolt':
      {
        const dealt = deal(bt, u, tgt, raw, { ability: id, pierce: p.pierce }),
          hurt = p.mend ? woundedAlly(bt, u, 9, true) : null;
        if (hurt) heal(bt, u, hurt, dealt * p.mend!, true);
      }
      return true;
    case 'brand': {
      if (tgt.brandT > 0 || bt.units.filter(o => o.alive && o.brandT > 0 && o.brandSrc === u.idx).length >= 2) return false;
      deal(bt, u, tgt, raw * 0.5, { ability: id });
      if (tgt.alive && tgt.hp > 0) {
        tgt.brandT = BRAND_TICKS;
        tgt.brandSrc = u.idx;
        tgt.brandRaw = raw * 0.9;
        ev(bt, 'status', { actor: u.uid, target: tgt.uid, cell: tgt.cell, ability: 'brand', dur: BRAND_TICKS });
      }
      return true;
    }
    case 'volley': {
      const list = enemies(bt, u)
        .filter(o => distance(u.cell, o.cell) <= u.d.range)
        .sort((a, b) => distance(u.cell, a.cell) - distance(u.cell, b.cell) || a.uid - b.uid)
        .slice(0, p.n ?? 3);
      for (const o of list) deal(bt, u, o, raw, { ability: id });
      return list.length > 0;
    }
    case 'burst': {
      const c = p.center === 'self' ? u.cell : tgt.cell,
        hit = enemies(bt, u).filter(o => distance(o.cell, c) <= (p.radius ?? 1));
      if (!hit.length) return false;
      for (const o of hit) {
        deal(bt, u, o, o === tgt || p.center === 'self' ? raw : raw * (p.splash ?? 0.6), { ability: id });
        st(o);
        if (p.drain && o.energy > 0) {
          const n = Math.min(o.energy, p.drain);
          o.energy -= n;
          ev(bt, 'energy', { actor: u.uid, target: o.uid, cell: o.cell, amount: -n, energy: o.energy });
        }
      }
      return true;
    }
    case 'shield': {
      if (p.mode === 'area') {
        for (const o of allies(bt, u).filter(a => distance(a.cell, u.cell) <= (p.radius ?? 3)))
          shield(bt, u, o, (o.max * pw * (o === u ? 1.4 : (p.side ?? 1))) / 1, true);
        return true;
      }
      const c = p.mode === 'ally' ? tgt : u;
      shield(bt, u, c, c.max * pw, true);
      for (const o of adjAllies(bt, c)) shield(bt, u, o, o.max * pw * (p.side ?? 0.6), true);
      return true;
    }
    case 'heal': {
      if (p.mode === 'area') {
        let any = false;
        for (const o of allies(bt, u).filter(a => a.hp < a.max && distance(a.cell, u.cell) <= (p.radius ?? 2))) {
          heal(bt, u, o, o.max * pw, true);
          any = true;
        }
        return any;
      }
      heal(bt, u, tgt, tgt.max * pw, true);
      if (p.energy) giveEnergy(bt, u, tgt, Math.floor(p.energy * (1 + u.m.support / 100)));
      return true;
    }
    case 'root': {
      if (p.center === 'self') {
        const hit = enemies(bt, u).filter(o => distance(o.cell, u.cell) <= (p.radius ?? 1));
        if (!hit.length) return false;
        for (const o of hit) {
          deal(bt, u, o, raw, { ability: id });
          st(o);
        }
        return true;
      }
      deal(bt, u, tgt, raw, { ability: id });
      st(tgt);
      if (p.splash) {
        const o = nearest(
          bt,
          u,
          enemies(bt, u).filter(x => x !== tgt),
          tgt.cell,
        );
        if (o) deal(bt, u, o, raw * p.splash, { ability: id });
      }
      return true;
    }
    case 'knock':
      if (p.pull && distance(u.cell, tgt.cell) > 1) hauled(bt, u, tgt);
      deal(bt, u, tgt, raw, { ability: id });
      if (!p.pull) pushed(bt, u, tgt, p.push ?? 1);
      st(tgt);
      return true;
    case 'expose': {
      if (p.center === 'self') {
        const hit = enemies(bt, u).filter(o => distance(o.cell, u.cell) <= (p.radius ?? 2));
        if (!hit.length) return false;
        for (const o of hit) {
          deal(bt, u, o, raw, { ability: id });
          st(o);
        }
        return true;
      }
      deal(bt, u, tgt, raw, { ability: id });
      st(tgt);
      return true;
    }
    case 'zone': {
      const c = p.center === 'self' ? u.cell : tgt.cell;
      for (let i = bt.zones.length - 1; i >= 0; i--) if (bt.zones[i].owner === u.idx) bt.zones.splice(i, 1);
      bt.zones.push({
        owner: u.idx,
        side: u.side,
        cell: c,
        radius: p.radius ?? 1,
        left: p.pulses ?? 3,
        next: bt.tick + (p.gap ?? 10),
        gap: p.gap ?? 10,
        raw,
        status: p.status,
        type: u.d.type,
        ability: id,
      });
      ev(bt, 'zone', { actor: u.uid, cell: c, amount: p.radius ?? 1, dur: (p.pulses ?? 3) * (p.gap ?? 10), ability: id });
      return true;
    }
    case 'dash': {
      const t = dashTarget(bt, u, ab);
      if (!t) return false;
      let to = u.cell;
      if (distance(u.cell, spot(t)) > 1) {
        const c = freeAround(bt, spot(t)).sort((a, b) => distance(u.cell, a) - distance(u.cell, b) || a - b)[0];
        if (c === undefined) return false;
        to = c;
      }
      if (to !== u.cell) {
        const from = u.cell;
        bt.occ[from] = -1;
        bt.occ[to] = u.idx;
        u.cell = to;
        ev(bt, 'dash', { actor: u.uid, target: t.uid, from, to, cell: to, ability: id });
      }
      u.tgt = t.idx;
      deal(bt, u, t, raw, { ability: id });
      st(t);
      if (p.splash)
        for (const n of enemies(bt, u)) if (n !== t && distance(n.cell, t.cell) === 1) deal(bt, u, n, raw * p.splash, { ability: id });
      return true;
    }
    case 'summon': {
      const have = bt.units.filter(o => o.alive && o.owner === u.idx).length;
      let n = 0;
      for (let i = 0; i < (p.count ?? 1) && have + n < (p.cap ?? 2); i++) {
        const c = freeAround(bt, u.cell)[0];
        if (c === undefined) break;
        spawnSummon(bt, u, p.summon!, p.ttl ?? 160, c);
        n++;
      }
      return n > 0;
    }
    case 'energize': {
      const list = allies(bt, u)
        .filter(o => o !== u && o.energy < 100 && distance(u.cell, o.cell) <= (p.radius ?? 3))
        .sort((a, b) => a.energy - b.energy || a.uid - b.uid)
        .slice(0, p.n ?? 2);
      for (const o of list) giveEnergy(bt, u, o, Math.floor(p.energy! * RANK_ABILITY[u.rank] * (1 + u.m.support / 100)));
      return list.length > 0;
    }
  }
}
