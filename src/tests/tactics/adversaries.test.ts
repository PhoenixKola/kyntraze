import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  ARENA_IDS,
  ENCOUNTERS,
  ENCOUNTER_IDS,
  ENEMIES,
  FAMILIARS,
  HEROES,
  HERO_IDS,
  OVERDRIVE,
  STATUSES,
} from '../../tactics/content';
import { createBattle, preview, react, submit } from '../../tactics/core/engine';
import { restore, serialize } from '../../tactics/core/save';
import { guardFactor } from '../../tactics/core/turns';
import { whyNot } from '../../tactics/core/options';
import { actorOf } from '../../tactics/core/actors';
import { RULES } from '../../tactics/core/rules';
import type { Actor, BattleEvent, BattleState, Command, ReactionInput } from '../../tactics/core/types';
import { FOE_ART } from '../../tactics/presentation/foeArt';
import { FOE_MOVE } from '../../tactics/presentation/foeMoves';
import { foeLayout } from '../../tactics/presentation/layout';
import { basicOnly, smart, winRate } from './bots';

const MISS: ReactionInput = { kind: 'dodge', grade: 'miss' };
const ev = <T extends BattleEvent['t']>(s: BattleState, t: T) => s.events.filter((e): e is Extract<BattleEvent, { t: T }> => e.t === t);
/** A battle with the hero to act, unkillable sides, no crits, the familiar held back and every foe waiting. */
function stage(encounter: string, party: string[] = ['kai'], opts: { familiar?: boolean } = {}) {
  const s = createBattle(encounter, 5, { party }),
    a = actorOf(s, 'h0');
  for (const x of s.actors) {
    x.hp = x.maxHp = 100000;
    x.stats.crit = -1;
    x.statuses = [];
    x.queued = null;
    if (x.brk) x.brk.cur = x.brk.max = 100000;
    if (x.side === 'enemy') x.nextAct = 1e6;
    else {
      x.famCd = opts.familiar ? 0 : 99;
      if (x !== a) x.nextAct = 9e5;
    }
  }
  a.stats.spd = 100000; // the hero returns before any foe can act twice
  s.phase = 'command';
  s.pending = null;
  s.active = a.id;
  a.energy = 100;
  a.drive = 100;
  s.events = [];
  const foes = () => s.actors.filter(x => x.side === 'enemy' && !x.ko);
  const of = (def: string) => s.actors.find(x => x.defId === def && !x.ko)!;
  return { s, a, foes, of };
}
const again = (s: BattleState, a: Actor) => {
  s.phase = 'command';
  s.pending = null;
  s.active = a.id;
  a.energy = 100;
  a.cooldowns = {};
};
/** the foe takes its turn now with this move, answered as given */
function turn(s: BattleState, a: Actor, foe: Actor, ability: string, targets: string[] = [a.id], r: ReactionInput = MISS) {
  foe.intent = { ability, targets };
  foe.nextAct = s.tick;
  again(s, a);
  s.events = [];
  expect(submit(s, { ability: 'guard' }).ok).toBe(true);
  a.guard = false;
  if ((s.phase as string) === 'reaction') react(s, r);
  again(s, a);
}
const hit = (s: BattleState, a: Actor, ability: string, target: string) => {
  again(s, a);
  s.events = [];
  expect(submit(s, { ability, target }).ok, ability).toBe(true);
  return ev(s, 'hit').filter(h => h.source === a.id);
};

describe('adversary content', () => {
  const normal = Object.values(ENEMIES).filter(e => !e.boss && !e.part && e.id !== 'halo_sigil'),
    bosses = Object.values(ENEMIES).filter(e => e.boss);
  it('has the twelve normal and elite identities, the seven of the Rift host, nine bosses and four realms', () => {
    expect(normal).toHaveLength(19);
    expect(bosses).toHaveLength(9);
    expect(ARENA_IDS).toEqual(['gloam', 'ashen', 'aetherfall', 'paradox']);
    for (const e of normal) expect(e.abilities.length, e.id).toBeGreaterThanOrEqual(2);
    for (const b of bosses) {
      expect(b.phases?.length ?? 0, b.id).toBeGreaterThanOrEqual(b.id === 'void_sovereign' ? 2 : 1);
      expect(b.abilities.length, b.id).toBeGreaterThanOrEqual(3);
    }
    for (const a of ARENA_IDS)
      for (const tier of ['normal', 'elite', 'mixed', 'boss'])
        expect(
          ENCOUNTER_IDS.some(id => ENCOUNTERS[id].arena === a && ENCOUNTERS[id].tier === tier),
          `${a} ${tier}`,
        ).toBe(true);
    for (const b of bosses)
      expect(
        ENCOUNTER_IDS.filter(id => ENCOUNTERS[id].sizes[0].enemies.includes(b.id)),
        b.id,
      ).toHaveLength(1);
    const used = new Set(ENCOUNTER_IDS.flatMap(id => ENCOUNTERS[id].sizes.flatMap(z => z.enemies)));
    for (const id of [...used]) if (ENEMIES[id].hatch) used.add(ENEMIES[id].hatch.enemy);
    for (const e of normal) expect(used.has(e.id), `${e.id} appears in a fight`).toBe(true);
  });
  it('every foe has packed art, a portrait, a staging for each move and a place to stand', () => {
    for (const e of Object.values(ENEMIES)) {
      const art = FOE_ART[e.art];
      expect(art, e.art).toBeTruthy();
      expect(existsSync(`public/art/tactics/foe/${e.art}.webp`)).toBe(true);
      expect(existsSync(`public/art/tactics/chip/${e.art}.webp`)).toBe(true);
      const f = art.frames;
      for (const i of [f.idle, f.windup, f.strike, f.hurt, ...f.walk, ...f.death]) expect(i, `${e.art} frame`).toBeLessThan(art.count);
      for (const id of e.abilities) expect(FOE_MOVE[id], id).toBeTruthy();
    }
    for (const a of ARENA_IDS) expect(existsSync(`public/art/tactics/${a}_bg.webp`)).toBe(true);
    for (const h of HERO_IDS)
      HEROES[h].forms.forEach((_, f) => {
        expect(existsSync(`public/art/fam/${FAMILIARS[h].art}_f${f}.webp`)).toBe(true);
        for (const k of ['shot', 'burst', 'sigil']) expect(existsSync(`public/art/fam/fx_${FAMILIARS[h].art}_f${f}_${k}.webp`)).toBe(true);
      });
    for (const id of ENCOUNTER_IDS)
      for (const n of [1, 2, 3]) {
        const s = createBattle(id, 1, { party: HERO_IDS.slice(0, n) });
        const spots = s.actors.filter(a => a.side === 'enemy').map(a => foeLayout(s, a.id));
        expect(new Set(spots.map(p => `${p.x}:${p.y}`)).size, `${id} ${n}`).toBe(spots.length);
        for (const p of spots) {
          expect(p.x).toBeGreaterThan(640);
          expect(p.x).toBeLessThanOrEqual(1210);
        }
      }
  });
});

describe('every battle ends', () => {
  it('all encounters at every party size settle under both policies, within the foe cap', () => {
    for (const id of ENCOUNTER_IDS)
      for (const party of [['kai'], ['ren', 'sora'], ['vex', 'sora', 'kai']]) {
        for (const pick of [smart(1), basicOnly]) {
          const r = winRate(id, { party, training: pick !== basicOnly }, pick, 4);
          expect(r.settled, `${id} ${party.join('+')}`).toBe(1);
          expect(r.longest).toBeLessThan(260);
        }
      }
  }, 120000);
  it('summons and parts stay bounded, and the same seed replays exactly', () => {
    for (const id of ['aether_elite', 'paradox_regent', 'void_sovereign', 'hollow_choir']) {
      const run = () => {
        const s = createBattle(id, 9, { party: ['kai', 'sora'] }),
          all: BattleEvent[] = [];
        for (let i = 0; i < 500 && !s.outcome; i++) {
          for (const a of s.actors) if (a.side === 'hero') a.hp = a.maxHp = 1e6;
          all.push(...s.events);
          s.events = [];
          if (s.phase === 'reaction') react(s, MISS);
          else submit(s, smart(1)(s));
          const live = s.actors.filter(a => a.side === 'enemy' && !a.ko);
          expect(live.length).toBeLessThanOrEqual(RULES.foeCap);
          expect(live.filter(a => a.defId === 'halo_sigil').length).toBeLessThanOrEqual(2);
          expect(live.filter(a => a.defId === 'regent_decoy').length).toBeLessThanOrEqual(2);
        }
        all.push(...s.events);
        return { s, text: JSON.stringify(all) };
      };
      const a = run(),
        b = run();
      expect(a.s.outcome, id).toBe('won');
      expect(a.text).toBe(b.text);
    }
  });
});

describe('opponent behaviour', () => {
  it('a wound-up move is locked in for the next turn, and breaking the guard cancels it', () => {
    const { s, a, of } = stage('ashen_normal'),
      f = of('rift_stalker');
    turn(s, a, f, 'stalker_coil', [f.id]);
    expect(f.queued ?? f.intent?.ability).toBe('stalker_dash');
    expect(f.intent?.ability).toBe('stalker_dash');
    expect(f.statuses.some(x => x.id === 'coiled')).toBe(true);
    f.brk!.cur = 1;
    hit(s, a, 'kai_attack0', f.id);
    expect(ev(s, 'break')).toHaveLength(1);
    expect(f.queued).toBeNull();
    expect(f.statuses.some(x => x.id === 'coiled')).toBe(false);
    expect(f.intent).toBeNull();
    expect(f.stagger).toBe(true);
  });
  it('support buffs end when their source is broken or falls', () => {
    const { s, a, of } = stage('gloam_mixed'),
      k = of('rift_cantor'),
      ally = of('rift_stalker');
    turn(s, a, k, 'cantor_rally', [k.id, ally.id]);
    expect(ally.statuses.some(x => x.id === 'rally')).toBe(true);
    expect(k.statuses.some(x => x.id === 'rally')).toBe(false);
    k.brk!.cur = 1;
    hit(s, a, 'kai_attack0', k.id);
    expect(ally.statuses.some(x => x.id === 'rally')).toBe(false);
    k.brk!.resist = 0;
    k.brk!.exposed = false;
    k.stagger = false;
    turn(s, a, k, 'cantor_rally', [k.id, ally.id]);
    k.hp = 1;
    hit(s, a, 'kai_attack0', k.id);
    expect(k.ko).toBe(true);
    expect(ally.statuses.some(x => x.id === 'rally')).toBe(false);
  });
  it('a shield cuts damage until it is shed, and the preview says so', () => {
    const { s, a, of } = stage('gloam_elite'),
      g = of('aegis_bearer');
    const open = preview(s, a.id, 'kai_attack0', g.id).targets[0].total;
    turn(s, a, g, 'aegis_raise', [g.id]);
    again(s, a);
    const held = preview(s, a.id, 'kai_attack0', g.id).targets[0].total;
    expect(held).toBeLessThan(open * 0.5);
    turn(s, a, g, 'aegis_ram');
    expect(g.statuses.map(x => x.id)).toEqual(['off_balance']);
  });
  it('a phased foe lets exactly one action pass through', () => {
    const { s, a, of } = stage('aether_mixed'),
      h = of('phase_harrier');
    turn(s, a, h, 'harrier_blink', [h.id]);
    const hp = h.hp;
    hit(s, a, 'kai_attack0', h.id);
    expect(h.hp).toBe(hp);
    expect(ev(s, 'dodged').length).toBeGreaterThan(0);
    expect(h.statuses.some(x => x.id === 'phased')).toBe(false);
    hit(s, a, 'kai_attack0', h.id);
    expect(h.hp).toBeLessThan(hp);
  });
  it('a mirror returns technique damage but lets basics pass', () => {
    const { s, a, of } = stage('mirror_tyrant'),
      m = of('mirror_tyrant');
    turn(s, a, m, 'mirror_aspect', [m.id]);
    const hp = a.hp;
    hit(s, a, 'kai_attack0', m.id);
    expect(a.hp).toBe(hp);
    const done = hit(s, a, 'kai_e0', m.id);
    expect(a.hp).toBeLessThan(hp);
    expect(ev(s, 'hit').filter(h => h.reflected)).toHaveLength(1);
    expect(done.length).toBeGreaterThan(0);
  });
  it('a true stance ripostes once; a false one only leaves an opening', () => {
    const { s, a, of } = stage('oathkeeper'),
      o = of('oathkeeper');
    turn(s, a, o, 'oath_stance', [o.id]);
    const hp = a.hp;
    hit(s, a, 'kai_attack0', o.id);
    expect(ev(s, 'hit').filter(h => h.counter && h.source === o.id)).toHaveLength(1);
    expect(a.hp).toBeLessThan(hp);
    const mid = a.hp;
    hit(s, a, 'kai_attack0', o.id);
    expect(a.hp).toBe(mid);
    turn(s, a, o, 'oath_feint', [o.id]);
    expect(o.statuses.map(x => x.id)).toContain('off_balance');
  });
  it('summons join the fight, are capped, and are not needed to win', () => {
    const { s, a, foes, of } = stage('aether_normal'),
      sc = of('halo_scribe');
    turn(s, a, sc, 'scribe_inscribe', [sc.id]);
    const sigil = foes().find(f => f.defId === 'halo_sigil')!;
    expect(sigil.summoned).toBe(true);
    expect(ev(s, 'spawn')).toHaveLength(1);
    turn(s, a, sc, 'scribe_inscribe', [sc.id]);
    turn(s, a, sc, 'scribe_inscribe', [sc.id]);
    expect(foes().filter(f => f.defId === 'halo_sigil')).toHaveLength(2);
    for (const f of foes()) if (!f.summoned) f.hp = 1;
    for (let i = 0; i < 6 && !s.outcome; i++) {
      const t = foes().find(f => !f.summoned);
      if (!t) break;
      hit(s, a, 'kai_attack0', t.id);
    }
    expect(s.outcome).toBe('won');
    expect(foes()).toHaveLength(0);
  });
  it('a mimic replays the last technique, bounded', () => {
    const { s, a, of } = stage('paradox_normal'),
      m = of('rift_mimic');
    hit(s, a, 'kai_attack0', m.id);
    expect(s.echo).toMatchObject({ element: 'physical' });
    expect(s.echo!.coef).toBeCloseTo(1);
    const take = () => {
      const hp = a.hp;
      turn(s, a, m, 'mimic_echo');
      return hp - a.hp;
    };
    const small = take();
    hit(s, a, 'kai_e0', m.id);
    const big = take();
    expect(big).toBeGreaterThan(small);
    s.echo = { coef: 99, element: 'solar' };
    expect(take()).toBeLessThanOrEqual(Math.ceil((big * RULES.mimicCap) / Math.min(RULES.mimicCap, 3 * 0.75)) + 2);
  });
  it('gravity slows and drains, and delayed echoes return', () => {
    const { s, a, of } = stage('paradox_elite'),
      u = of('singularity_husk');
    u.intent = { ability: 'husk_well', targets: [a.id] };
    u.nextAct = s.tick;
    again(s, a);
    s.events = [];
    submit(s, { ability: 'guard' });
    const before = a.energy;
    react(s, MISS);
    expect(a.energy).toBeLessThan(before);
    expect(a.statuses.some(x => x.id === 'gravity')).toBe(true);
    const r = stage('chronophage'),
      c = r.of('chronophage');
    turn(r.s, r.a, c, 'echo_slash');
    expect(r.a.statuses.some(x => x.id === 'delayed_echo')).toBe(true);
    const hp = r.a.hp;
    again(r.s, r.a);
    submit(r.s, { ability: 'guard' });
    expect(r.a.statuses.some(x => x.id === 'delayed_echo')).toBe(false);
    expect(r.a.hp).toBeLessThan(hp);
  });
});

describe('multi-part bosses', () => {
  it('the choir core is shielded while voices live, each fallen voice opens it, and its death ends the fight', () => {
    const { s, a, of, foes } = stage('hollow_choir'),
      core = of('hollow_choir');
    expect(foes()).toHaveLength(4);
    expect(guardFactor(s, core)).toBeCloseTo(0.3);
    const voice = of('choir_line');
    voice.hp = 1;
    hit(s, a, 'kai_attack0', voice.id);
    expect(voice.ko).toBe(true);
    expect(core.brk!.exposed).toBe(true);
    for (const d of ['choir_cone', 'choir_ring']) {
      const v = of(d);
      v.hp = 1;
      hit(s, a, 'kai_attack0', v.id);
    }
    expect(guardFactor(s, core)).toBe(1);
    expect(ev(s, 'shield').some(e => !e.on)).toBe(true);
    core.hp = 1;
    hit(s, a, 'kai_attack0', core.id);
    expect(s.outcome).toBe('won');
  });
  it('the core dying takes any surviving parts with it', () => {
    const { s, a, of, foes } = stage('hollow_choir'),
      core = of('hollow_choir');
    core.hp = 1;
    hit(s, a, 'kai_attack0', core.id);
    expect(foes()).toHaveLength(0);
    expect(s.outcome).toBe('won');
  });
  it('the Sovereign: nothing reaches the core until anchors, then limbs, are gone (three phases)', () => {
    const { s, a, of, foes } = stage('void_sovereign'),
      core = of('void_sovereign');
    expect(foes().filter(f => f.defId === 'sov_anchor')).toHaveLength(4);
    expect(preview(s, a.id, 'kai_attack0', core.id).targets[0]).toMatchObject({ total: 0, shield: 0 });
    const hp = core.hp;
    hit(s, a, 'kai_attack0', core.id);
    expect(core.hp).toBe(hp);
    expect(
      ev(s, 'hit')
        .filter(h => h.source === a.id)
        .every(h => h.immune && h.dmg === 0),
    ).toBe(true);
    for (let n = 0; n < 4; n++) {
      const x = of('sov_anchor');
      x.hp = 1;
      hit(s, a, 'kai_attack0', x.id);
    }
    expect(core.phase).toBe(1);
    expect(foes().filter(f => f.defId === 'sov_arm')).toHaveLength(2);
    expect(foes().filter(f => f.defId === 'sov_head')).toHaveLength(1);
    expect(guardFactor(s, core)).toBe(0);
    for (const f of foes().filter(q => q.partOf)) {
      f.hp = 1;
      if (f.brk) f.brk.cur = 1e6;
      hit(s, a, 'kai_attack0', f.id);
    }
    expect(core.phase).toBe(2);
    expect(guardFactor(s, core)).toBe(1);
    core.brk!.exposed = false;
    hit(s, a, 'kai_attack0', core.id);
    expect(core.hp).toBeLessThan(hp);
  });
  it('the Regent splits once per phase, and its illusions shield it', () => {
    const { s, a, of, foes } = stage('paradox_regent'),
      r = of('paradox_regent');
    turn(s, a, r, 'regent_split', [r.id]);
    const decoys = foes().filter(f => f.defId === 'regent_decoy');
    expect(decoys).toHaveLength(2);
    expect(decoys.every(d => d.partOf === r.id)).toBe(true);
    expect(guardFactor(s, r)).toBeCloseTo(0.35);
    expect(r.spent).toContain('regent_split');
    for (const d of decoys) {
      d.hp = 1;
      hit(s, a, 'kai_attack0', d.id);
    }
    expect(guardFactor(s, r)).toBe(1);
  });
  it('every boss reaches its next phase at its threshold', () => {
    for (const id of ENCOUNTER_IDS.filter(e => ENCOUNTERS[e].boss)) {
      const def = ENEMIES[ENCOUNTERS[id].sizes[0].enemies[0]];
      if (def.phases!.some(p => p.partsDown)) continue;
      const { s, a, of } = stage(id),
        b = of(def.id);
      for (const p of s.actors)
        if (p.partOf) {
          p.ko = true;
          p.hp = 0;
        }
      b.maxHp = 1000;
      b.hp = Math.floor(def.phases![0].at * 1000) + 1;
      s.events = [];
      hit(s, a, 'kai_attack0', b.id);
      expect(b.phase, id).toBe(1);
      expect(ev(s, 'phase'), id).toHaveLength(1);
    }
  });
});

describe('familiars', () => {
  it('assist once after a damaging command, rest through the next, and build no meter', () => {
    for (const h of HERO_IDS) {
      const { s, a, foes } = stage('patrol', [h], { familiar: true });
      a.drive = 40;
      const count = () => ev(s, 'hit').filter(x => x.assist).length;
      hit(s, a, HEROES[h].forms[0].abilities[0], foes()[0].id);
      expect(count(), h).toBe(FAMILIARS[h].hits);
      expect(a.drive, h).toBe(55);
      expect(a.od).toBe(0);
      hit(s, a, HEROES[h].forms[0].abilities[0], foes()[0].id);
      expect(count(), `${h} rests`).toBe(0);
      hit(s, a, HEROES[h].forms[0].abilities[0], foes()[0].id);
      expect(count(), `${h} returns`).toBe(FAMILIARS[h].hits);
      again(s, a);
      a.famCd = 0;
      s.events = [];
      submit(s, { ability: 'charge' });
      expect(count()).toBe(0);
    }
  });
  it('stay out of counters and never strike a shielded core', () => {
    const { s, a, of } = stage('void_sovereign', ['kai'], { familiar: true }),
      x = of('sov_anchor');
    hit(s, a, 'kai_attack0', x.id);
    expect(
      ev(s, 'hit')
        .filter(h => h.assist)
        .every(h => h.target !== of('void_sovereign').id),
    ).toBe(true);
    const p = stage('patrol', ['kai'], { familiar: true }),
      f = p.foes()[0];
    p.a.famCd = 0;
    f.intent = { ability: 'claw_rake', targets: [p.a.id] };
    f.nextAct = p.s.tick;
    again(p.s, p.a);
    submit(p.s, { ability: 'guard' });
    p.s.events = [];
    react(p.s, { kind: 'parry', grade: 'perfect' });
    expect(ev(p.s, 'hit').some(h => h.counter)).toBe(true);
    expect(ev(p.s, 'hit').some(h => h.assist)).toBe(false);
  });
});

describe('Overdrive', () => {
  const forms = HERO_IDS.flatMap(h => HEROES[h].forms.slice(1).map(f => ({ h, f })));
  it('exists for all eleven forms and fills only while transformed', () => {
    expect(forms).toHaveLength(11);
    for (const { h, f } of forms) expect(OVERDRIVE[h][f.id], `${h}${f.id}`).toBeTruthy();
    for (const h of HERO_IDS) expect(OVERDRIVE[h][0]).toBeNull();
    const { s, a, foes } = stage('patrol');
    hit(s, a, 'kai_attack0', foes()[0].id);
    expect(a.od).toBe(0);
    expect(whyNot(s, a, ABILITIES.overdrive)).toMatch(/Not available/);
  });
  for (const { h, f } of forms)
    it(`${HEROES[h].name} ${f.name}: merges for two commands with its effect, then lets go`, () => {
      const { s, a, foes } = stage('patrol', [h], { familiar: true });
      a.form = f.id;
      a.formLeft = 9;
      a.drive = 100;
      a.od = 80;
      a.famCd = 0;
      const basic = f.abilities[0],
        t = foes()[0].id;
      expect(whyNot(s, a, ABILITIES.overdrive)).toMatch(/Overdrive 80/);
      hit(s, a, basic, t);
      expect(a.od).toBe(100);
      const before = preview(s, a.id, basic, t).targets[0].total;
      again(s, a);
      a.drive = 100;
      s.events = [];
      expect(submit(s, { ability: 'overdrive' }).ok).toBe(true);
      expect(a.od).toBe(0);
      expect(a.odLeft).toBe(2);
      expect(ev(s, 'overdrive')).toEqual([expect.objectContaining({ on: true, form: f.id })]);
      const o = OVERDRIVE[h][f.id]!;
      if (o.onStart) expect(a.statuses.some(x => x.id === o.onStart)).toBe(true);
      again(s, a);
      a.drive = 100;
      for (const x of foes()) x.statuses = [];
      expect(preview(s, a.id, basic, t).targets[0].total).toBeGreaterThanOrEqual(Math.floor(before * 1.2));
      a.famCd = 0;
      a.hp = 100;
      hit(s, a, basic, t);
      expect(
        ev(s, 'hit').some(x => x.assist),
        'no assist while merged',
      ).toBe(false);
      expect(a.od).toBe(0);
      expect(a.odLeft).toBe(1);
      if (o.onHit)
        expect(
          ev(s, 'status').some(x => x.id === o.onHit && x.op === 'apply'),
          o.onHit,
        ).toBe(true);
      if (o.leech) expect(a.hp).toBeGreaterThan(100);
      expect(STATUSES[o.onHit ?? o.onStart ?? 'surge']).toBeTruthy();
      const saved = restore(serialize(s))!;
      expect(saved.actors[0].odLeft).toBe(1);
      again(s, a);
      a.drive = 100;
      s.events = [];
      submit(s, { ability: 'guard' });
      expect(a.odLeft).toBe(0);
      expect(ev(s, 'overdrive')).toEqual([expect.objectContaining({ on: false, reason: 'spent' })]);
    });
  it('ends exactly once on revert, form expiry and knock-out', () => {
    for (const end of ['revert', 'expiry', 'ko'] as const) {
      const { s, a, foes } = stage('patrol', ['kai', 'ren']);
      a.form = 1;
      a.formLeft = 9;
      a.od = 100;
      submit(s, { ability: 'overdrive' });
      again(s, a);
      s.events = [];
      if (end === 'revert') submit(s, { ability: 'revert' });
      else if (end === 'expiry') {
        a.formLeft = 1;
        submit(s, { ability: 'guard' });
      } else {
        a.hp = 1;
        const f = foes()[0];
        f.intent = { ability: 'claw_rake', targets: [a.id] };
        f.nextAct = s.tick;
        submit(s, { ability: 'guard' });
        a.guard = false;
        react(s, MISS);
      }
      expect(a.odLeft, end).toBe(0);
      expect(
        ev(s, 'overdrive').filter(e => !e.on),
        end,
      ).toHaveLength(1);
    }
  });
});
export type { Command };
