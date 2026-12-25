import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ABILITIES, ENCOUNTERS, HEROES, HERO_IDS, STATUSES, validateContent } from '../../tactics/content';
import { createBattle, preview, react, submit } from '../../tactics/core/engine';
import { restore, serialize } from '../../tactics/core/save';
import { hitPlan, needsTarget, whyNot, whyNotForm } from '../../tactics/core/options';
import { actorOf, effSpd, normalizeParty } from '../../tactics/core/actors';
import { RULES } from '../../tactics/core/rules';
import type { Actor, BattleEvent, BattleState, Command, ReactionInput } from '../../tactics/core/types';
import { CHOREO, REVEAL, STATUS_FX, fxFiles, fxKeysFor } from '../../tactics/presentation/choreo';
import { STD, basicOnly, smart, winRate } from './bots';

const ev = <T extends BattleEvent['t']>(s: BattleState, t: T) => s.events.filter((e): e is Extract<BattleEvent, { t: T }> => e.t === t);
const MISS: ReactionInput = { kind: 'dodge', grade: 'miss' };
const KITS = HERO_IDS.flatMap(h => HEROES[h].forms.map(f => ({ hero: h, form: f })));
const strikes = (id: string) => ['attack', 'technique', 'signature'].includes(ABILITIES[id].kind);

/** A battle with the chosen hero acting first, unkillable actors, no crits and every foe waiting far in the future. */
function stage(hero: string, form = 0, party: string[] = [hero], encounter = 'patrol') {
  const s = createBattle(encounter, 5, { party });
  const a = s.actors.find(x => x.defId === hero)!;
  for (const x of s.actors) {
    x.hp = x.maxHp = 100000;
    x.stats.crit = -1;
    x.statuses = [];
    if (x.brk) x.brk.cur = x.brk.max = 100000;
    if (x.side === 'enemy') {
      x.nextAct = 100000;
      x.intent = { ability: x.intent!.ability, targets: [a.id] };
    } else if (x !== a) x.nextAct = 90000;
  }
  while (s.phase === 'reaction') react(s, STD);
  s.phase = 'command';
  s.pending = null;
  s.active = a.id;
  for (const x of s.actors) x.famCd = 99;
  a.od = 100;
  a.energy = 100;
  a.drive = 100;
  a.form = form;
  a.formLeft = form ? HEROES[hero].forms[form].maxActs : 0;
  s.events = [];
  return { s, a, foes: s.actors.filter(x => x.side === 'enemy') };
}
/** Lets a foe take its turn at the hero now, answered as given. */
function foeStrikes(s: BattleState, foe: Actor, target: Actor, r: ReactionInput = MISS, ability = 'claw_rake') {
  const a = actorOf(s, s.active!);
  foe.intent = { ability, targets: [target.id] };
  foe.nextAct = s.tick;
  for (const x of s.actors) if (x.side === 'enemy' && x !== foe) x.nextAct = 100000;
  expect(submit(s, { ability: 'guard' }).ok).toBe(true);
  a.guard = false;
  expect(s.phase).toBe('reaction');
  react(s, r);
}
const again = (s: BattleState, a: Actor) => {
  s.phase = 'command';
  s.active = a.id;
  a.energy = 100;
};

describe('Tactics roster content', () => {
  it('has five heroes and sixteen kits with their live names, and passes the content self-check', () => {
    expect(validateContent()).toEqual([]);
    expect(KITS.map(k => `${HEROES[k.hero].name}/${k.form.name}`)).toEqual([
      'Kai/Base',
      'Kai/Flarebound',
      'Kai/Cometheart',
      'Kai/Stillfire Apex',
      'Ren/Base',
      'Ren/Crimson Ascendant',
      'Ren/Ashen Eclipse',
      'Sora/Base',
      'Sora/Azure Sovereign',
      'Sora/Eventide Seraph',
      'Vex/Base',
      'Vex/Riftbound',
      'Vex/Voidheart Exile',
      'Astra/Base',
      'Astra/Astral Dominion',
      'Astra/Singularity Empress',
    ]);
    const names = (h: string, f: number) => HEROES[h].forms[f].abilities.filter(strikes).map(id => ABILITIES[id].name);
    expect(names('kai', 1)).toEqual(['Solar Barrage', 'Scatter Burst', 'Rising Flare', 'Sunfall Crucible', 'Solar Vortex']);
    expect(names('kai', 2)).toEqual(['Thunder Fangs', 'Meteor Drive', 'Dragonfang Rush', 'Cometbreaker Cannon', 'Thunderstar Breaker']);
    expect(names('kai', 3)).toEqual(['Phantom Strikes', 'Silver Echo', 'Silver Rift', 'Instinct Reversal', 'Singularity Palm']);
    expect(names('ren', 0)).toEqual(['Hammer Chain', 'Crimson Break', 'Meteor Rush', 'Bloodstar Impact']);
    expect(names('ren', 2)).toEqual(['Cinderfang Chain', 'Eclipse Maul', 'Ninefold Rupture', 'Ashen Cataclysm', 'Eclipse Fang']);
    expect(names('sora', 1)).toEqual(['Astral Blades', 'Azure Prison', 'Heaven’s Spear', 'Celestial Collapse', 'Astral Devastation']);
    expect(names('sora', 2)).toEqual(['Prism Feathers', 'Constellation Pierce', 'Seraph’s Descent', 'Eventide Judgment', 'Astral Rebirth']);
    expect(names('vex', 1)).toEqual(['Phantom Edge', 'Mirror Guard', 'Rift Execution', 'Oath of Ruin', 'Abyssal Fang']);
    expect(names('vex', 2)).toEqual([
      'Invisible Judgment',
      'Phantom Legion',
      'Dimensional Severance',
      'Domain of the Exile',
      'Event Horizon',
    ]);
  });
  it('stays inside the contract bands: basics about 1.0 on the primary, techniques priced and timed', () => {
    for (const k of KITS)
      for (const id of k.form.abilities.filter(strikes)) {
        const a = ABILITIES[id];
        if (a.kind === 'attack') {
          expect(
            a.hits.filter(h => h.on !== 'adjacent').reduce((t, h) => t + h.coef, 0),
            id,
          ).toBeCloseTo(1, 5);
          expect(a.cost).toBe(0);
          expect(a.delay).toBe(1);
          continue;
        }
        expect(a.cost, id).toBeGreaterThanOrEqual(10);
        expect(a.cost, id).toBeLessThanOrEqual(45);
        expect(a.delay, id).toBeGreaterThanOrEqual(0.9);
        expect(a.delay, id).toBeLessThanOrEqual(1.6);
        // the most one target can take from one cast
        const primary = a.target === 'chain' ? a.hits.slice(0, a.cap ?? a.hits.length) : a.hits.filter(h => h.on !== 'adjacent');
        expect(
          primary.reduce((t, h) => t + h.coef, 0),
          id,
        ).toBeLessThanOrEqual(a.target === 'all' ? 2.35 : 3.5);
      }
  });
  it('gives every form a distinct edge and limit and never sits above its tier ceiling', () => {
    for (const { form } of KITS.filter(k => k.form.id)) {
      expect(form.edge.length).toBeGreaterThan(10);
      expect(form.limit.length).toBeGreaterThan(10);
      const t = RULES.tiers[form.tier as 1 | 2 | 3];
      expect(form.dmg).toBeLessThanOrEqual(t.dmg);
      expect(form.spd).toBeLessThanOrEqual(t.spd);
      expect(form.drain).toBe(t.drain);
      expect(form.maxActs).toBe(t.acts);
    }
    expect(new Set(KITS.filter(k => k.form.id).map(k => k.form.edge)).size).toBe(11);
    expect(HEROES.kai.forms[1].entry).toBe(65);
    for (const { hero, form } of KITS) if (form.id && !(hero === 'kai' && form.id === 1)) expect(form.entry).toBe(100);
  });
});

describe('Tactics presentation coverage', () => {
  const manifest = (hero: string, f: number) =>
    JSON.parse(readFileSync(`public/art/${f ? `${hero}-f${f}` : hero}/east/manifest.json`, 'utf8')) as {
      frame_width: number;
      frame_height: number;
      animations: Record<string, { sheet: string; frames: number; frame_width?: number; frame_height?: number }>;
    };
  it('every hero ability has choreography whose clips exist on that form’s sheets', () => {
    for (const { hero, form } of KITS) {
      const m = manifest(hero, form.id);
      for (const id of form.abilities.filter(strikes)) {
        const c = CHOREO[id];
        expect(c, id).toBeDefined();
        for (const clip of c.clips) {
          expect(m.animations[clip], `${id}: ${hero} f${form.id} lacks ${clip}`).toBeDefined();
          expect(existsSync(`public/art/${form.id ? `${hero}-f${form.id}` : hero}/east/${m.animations[clip].sheet}`)).toBe(true);
        }
      }
      for (const clip of ['Idle', 'Run', 'Hurt', 'Death', 'Dash']) expect(m.animations[clip], `${hero} f${form.id} ${clip}`).toBeDefined();
      if (form.id) expect(m.animations.Transform, `${hero} f${form.id} Transform`).toBeDefined();
    }
  });
  it('every effect texture, status prop, reveal and icon exists on disk', () => {
    const keys = fxKeysFor(
      HERO_IDS,
      KITS.flatMap(k => k.form.abilities),
    );
    for (const k of keys) {
      const files = fxFiles(k);
      expect(files.length, k).toBeGreaterThan(0);
      for (const [, path] of files) expect(existsSync(`public/${path}`), path).toBe(true);
    }
    for (const a of Object.values(ABILITIES)) expect(existsSync(`public/ui/icons/${a.icon}.png`), a.icon).toBe(true);
    for (const st of Object.values(STATUSES)) expect(existsSync(`public/ui/icons/${st.icon}.png`), st.icon).toBe(true);
    for (const h of HERO_IDS) expect(REVEAL[h]).toHaveLength(HEROES[h].forms.length);
    for (const id of Object.keys(STATUS_FX)) expect(STATUSES[id]).toBeDefined();
    for (const h of HERO_IDS)
      for (let f = 0; f < HEROES[h].forms.length; f++)
        expect(
          existsSync(
            h === 'kai'
              ? `public/ui/kai-portrait-${f ? `f${f}` : 'base'}.png`
              : `public/ui/heroes/${h}-portrait-${f ? `f${f}` : 'base'}.webp`,
          ),
        ).toBe(true);
  });
});

describe('every kit command works', () => {
  for (const { hero, form } of KITS)
    it(`${HEROES[hero].name} ${form.name}: each command resolves, spends, and matches its preview`, () => {
      for (const id of form.abilities) {
        const ab = ABILITIES[id];
        if (ab.kind === 'transform') continue;
        const { s, a, foes } = stage(hero, form.id);
        const target = ab.target === 'ally' ? a.id : needsTarget(ab) ? foes[1].id : undefined;
        if (ab.kind === 'revert') {
          expect(submit(s, { ability: id }).ok, id).toBe(true);
          expect(a.form).toBe(0);
          continue;
        }
        const pv = preview(s, a.id, id, target);
        expect(pv.reason, id).toBeNull();
        expect(submit(s, { ability: id, target }).ok, id).toBe(true);
        const own = ev(s, 'hit').filter(h => h.source === a.id && !h.counter && !h.dot && !h.det && !h.consume && !h.echo && !h.pulse);
        for (const t of pv.targets)
          expect(
            own.filter(h => h.target === t.id).map(h => h.dmg),
            `${id}→${t.id}`,
          ).toEqual(t.perHit);
        expect(own.length, id).toBe(pv.targets.reduce((n, t) => n + t.perHit.length, 0));
        for (const st of ab.status ?? [])
          expect(
            ev(s, 'status').some(e => e.id === st.id && e.op === 'apply'),
            `${id}:${st.id}`,
          ).toBe(true);
        const action = ev(s, 'action')[0];
        expect(action.ability).toBe(id);
        if (ab.cooldown) expect(a.cooldowns[id], id).toBe(ab.cooldown);
      }
    });
  it('Drive is gained once per action, not per hit, and halved in a form', () => {
    for (const { hero, form } of KITS)
      for (const id of form.abilities.filter(strikes)) {
        const { s, a, foes } = stage(hero, form.id);
        a.drive = 40;
        const ab = ABILITIES[id];
        submit(s, { ability: id, target: ab.target === 'ally' ? a.id : needsTarget(ab) ? foes[0].id : undefined });
        const gain = form.id ? Math.floor((ab.gain.drive ?? 0) / 2) : (ab.gain.drive ?? 0);
        expect(a.drive, id).toBe(Math.min(100, 40 + gain) - (form.id ? form.drain : 0));
      }
  });
});

describe('transformations', () => {
  for (const { hero, form } of KITS.filter(k => k.form.id))
    it(`${HEROES[hero].name} → ${form.name}: threshold, cost, HP kept, drain, limit and revert`, () => {
      const { s, a } = stage(hero);
      a.hp = 321;
      a.drive = form.entry - 1;
      expect(whyNot(s, a, ABILITIES.transform, undefined, form.id)).toMatch(new RegExp(String(form.entry)));
      expect(submit(s, { ability: 'transform', form: form.id }).ok).toBe(false);
      a.drive = form.entry;
      const spd = effSpd(a);
      a.cooldowns[`${hero}_r0`] = 2;
      expect(submit(s, { ability: 'transform', form: form.id }).ok).toBe(true);
      expect(a.form).toBe(form.id);
      expect(a.hp).toBe(321);
      expect(a.drive).toBe(form.entry - RULES.transform.cost);
      expect(a.formLeft).toBe(form.maxActs);
      expect(effSpd(a)).toBeCloseTo(spd * form.spd);
      expect(a.cooldowns[`${hero}_r0`]).toBe(1); // cooldowns persist by ability and are not reset
      expect(whyNotForm(a, form.id === 1 ? 2 : 1)).toMatch(/Revert/); // no switching or refreshing while transformed
      a.drive = 100;
      let acts = 0;
      while (a.form && acts < 12) {
        again(s, a);
        submit(s, { ability: 'guard' });
        acts++;
        a.drive = a.form ? 100 : a.drive;
      }
      expect(acts).toBe(form.maxActs);
      expect(ev(s, 'form').some(f => f.op === 'exit' && f.reason === 'limit')).toBe(true);
      expect(a.cooldowns[`${hero}_r0`] ?? 0).toBe(0);
      again(s, a);
      a.drive = 100;
      submit(s, { ability: 'transform', form: form.id });
      again(s, a);
      a.drive = form.drain - 5;
      submit(s, { ability: 'guard' });
      expect(a.form).toBe(0);
      expect(ev(s, 'form').some(f => f.reason === 'drain')).toBe(true);
    });
  it('a KO ends the form and drops its statuses', () => {
    const { s, a, foes } = stage('vex', 2, ['vex', 'kai']);
    again(s, a);
    a.statuses.push({ id: 'legion', source: a.id, turns: 3, stacks: 1, appliedAt: 0, power: 0, stored: 0 });
    a.hp = 1;
    foeStrikes(s, foes[0], a);
    expect(a.ko).toBe(true);
    expect(a.form).toBe(0);
    expect(a.statuses).toEqual([]);
    expect(s.outcome).toBeNull();
  });
});

describe('signature mechanics', () => {
  it('Ash Brand: strikes stack to three, the fourth bursts them with a splash and does not re-mark', () => {
    const { s, a, foes } = stage('ren', 2);
    const t = foes[1];
    for (let i = 1; i <= 3; i++) {
      again(s, a);
      a.drive = 100;
      a.formLeft = 5;
      submit(s, { ability: 'ren_attack2', target: t.id });
      expect(t.statuses.find(x => x.id === 'brand')?.stacks).toBe(i);
    }
    again(s, a);
    a.drive = 100;
    a.formLeft = 5;
    s.events = [];
    const pv = preview(s, a.id, 'ren_attack2', t.id);
    expect(pv.targets[0].consume).toBeGreaterThan(0);
    submit(s, { ability: 'ren_attack2', target: t.id });
    const burst = ev(s, 'hit').filter(h => h.consume === 'brand');
    expect(burst.map(h => h.target)).toEqual([t.id, foes[0].id, foes[2].id]);
    expect(burst[0].dmg).toBe(pv.targets[0].consume);
    expect(burst[1].dmg).toBeLessThan(burst[0].dmg);
    expect(t.statuses.some(x => x.id === 'brand')).toBe(false);
  });
  it('Eclipse Maul spends any number of brands once', () => {
    const { s, a, foes } = stage('ren', 2);
    foes[0].statuses.push({ id: 'brand', source: a.id, turns: 3, stacks: 1, appliedAt: 0, power: 0, stored: 0 });
    submit(s, { ability: 'ren_q2', target: foes[0].id });
    expect(ev(s, 'hit').filter(h => h.consume === 'brand' && h.target === foes[0].id)).toHaveLength(1);
  });
  it('Star Trace: feathers seed it, a constellation bursts it once', () => {
    const { s, a, foes } = stage('sora', 2);
    submit(s, { ability: 'sora_attack2', target: foes[0].id });
    again(s, a);
    submit(s, { ability: 'sora_attack2', target: foes[0].id });
    expect(foes[0].statuses.find(x => x.id === 'trace')?.stacks).toBe(2);
    again(s, a);
    a.drive = 100;
    a.formLeft = 5;
    s.events = [];
    submit(s, { ability: 'sora_e2' });
    expect(
      ev(s, 'hit')
        .filter(h => h.consume === 'trace')
        .map(h => h.target),
    ).toEqual([foes[0].id]);
    expect(foes[0].statuses.some(x => x.id === 'trace')).toBe(false);
  });
  it('Heaven’s Spear lands at the start of the foe’s turn, before it can act, and breaks its guard', () => {
    const { s, a, foes } = stage('sora', 1);
    const t = foes[0];
    t.brk!.cur = 5;
    submit(s, { ability: 'sora_e1', target: t.id });
    expect(ev(s, 'hit')).toHaveLength(0);
    expect(t.statuses.map(x => x.id)).toEqual(['spearfall']);
    again(s, a);
    t.nextAct = s.tick;
    s.events = [];
    submit(s, { ability: 'guard' });
    const types = s.events.filter(e => ('actor' in e && e.actor === t.id) || ('target' in e && e.target === t.id)).map(e => e.t);
    expect(types.indexOf('hit')).toBeGreaterThan(types.indexOf('turn_start'));
    expect(types).toContain('break');
    expect(types).not.toContain('action');
    expect(ev(s, 'hit').filter(h => h.det === 'spearfall').length).toBe(2); // the marked foe and its neighbour
  });
  it('Azure Prison slows, then shatters at the end of the second turn', () => {
    const { s, a, foes } = stage('sora', 1);
    const t = foes[1],
      spd = effSpd(t);
    submit(s, { ability: 'sora_q1', target: t.id });
    expect(effSpd(t)).toBeCloseTo(spd * 0.7);
    expect(foes.every(f => f.statuses.some(x => x.id === 'prison'))).toBe(true);
    for (let i = 0; i < 2; i++) {
      again(s, a);
      foeStrikes(s, t, a, STD);
    }
    expect(ev(s, 'hit').filter(h => h.det === 'prison' && h.target === t.id)).toHaveLength(1);
    expect(effSpd(t)).toBeCloseTo(spd);
  });
  it('an Oath Mark detonates after its fuse and grows with the damage taken meanwhile', () => {
    const run = (extra: boolean) => {
      const { s, a, foes } = stage('vex');
      const t = foes[0];
      submit(s, { ability: 'vex_r0' });
      expect(t.statuses.find(x => x.id === 'oath')?.stacks).toBe(2);
      if (extra) {
        again(s, a);
        submit(s, { ability: 'vex_attack0', target: t.id });
      }
      for (let i = 0; i < 2; i++) {
        again(s, a);
        foeStrikes(s, t, a, STD);
      }
      return ev(s, 'hit').filter(h => h.det === 'oath' && h.target === t.id);
    };
    const plain = run(false),
      fed = run(true);
    expect(plain).toHaveLength(1);
    expect(fed).toHaveLength(1);
    expect(fed[0].dmg).toBeGreaterThan(plain[0].dmg);
  });
  it('Parry Halo softens the next attack and ripostes once, harder on a perfect parry', () => {
    const run = (r: ReactionInput) => {
      const { s, a, foes } = stage('vex');
      submit(s, { ability: 'vex_q0' });
      again(s, a);
      s.events = [];
      foeStrikes(s, foes[0], a, r);
      return { hits: ev(s, 'hit'), a };
    };
    const miss = run(MISS),
      perfect = run({ kind: 'parry', grade: 'perfect' });
    expect(miss.hits.filter(h => h.counter)).toHaveLength(1);
    expect(perfect.hits.filter(h => h.counter)).toHaveLength(1);
    expect(perfect.hits.find(h => h.counter)!.dmg).toBeGreaterThan(miss.hits.find(h => h.counter)!.dmg);
    expect(miss.a.statuses.some(x => x.id === 'halo')).toBe(false);
  });
  it('Mirror Guard answers with two echoes, and Voidheart’s perfect guard marks the attacker', () => {
    const one = stage('vex', 1);
    submit(one.s, { ability: 'vex_q1' });
    again(one.s, one.a);
    one.s.events = [];
    foeStrikes(one.s, one.foes[0], one.a);
    expect(ev(one.s, 'hit').filter(h => h.counter)).toHaveLength(2);
    const two = stage('vex', 2);
    two.a.statuses.push({ id: 'halo', source: two.a.id, turns: 2, stacks: 1, appliedAt: 0, power: 0, stored: 0 });
    foeStrikes(two.s, two.foes[0], two.a, { kind: 'parry', grade: 'perfect' });
    expect(two.foes[0].statuses.some(x => x.id === 'oath')).toBe(true);
  });
  it('Rift Reversal makes the next attack miss, once', () => {
    const { s, a, foes } = stage('vex');
    submit(s, { ability: 'vex_e0', target: foes[0].id });
    again(s, a);
    const hp = a.hp;
    s.events = [];
    foeStrikes(s, foes[0], a);
    expect(a.hp).toBe(hp);
    expect(ev(s, 'dodged').some(d => d.evade)).toBe(true);
    again(s, a);
    foeStrikes(s, foes[0], a);
    expect(a.hp).toBeLessThan(hp);
  });
  it('Stillfire evades one attack every three of Kai’s turns and answers it', () => {
    const { s, a, foes } = stage('kai', 3);
    const hp = a.hp;
    foeStrikes(s, foes[0], a);
    expect(a.hp).toBe(hp);
    expect(ev(s, 'hit').some(h => h.counter && h.source === a.id)).toBe(true);
    again(s, a);
    a.drive = 100;
    a.formLeft = 4;
    foeStrikes(s, foes[0], a);
    expect(a.hp).toBeLessThan(hp);
    for (let i = 0; i < 3; i++) {
      again(s, a);
      a.drive = 100;
      a.formLeft = 4;
      submit(s, { ability: 'guard' });
      a.guard = false;
    }
    const now = a.hp;
    again(s, a);
    a.drive = 100;
    a.formLeft = 4;
    foeStrikes(s, foes[0], a);
    expect(a.hp).toBe(now);
  });
  it('Silver Echo guards a chosen ally and strikes after Kai', () => {
    const { s, a, foes } = stage('kai', 3, ['kai', 'sora']);
    const ally = s.actors.find(x => x.defId === 'sora')!;
    expect(preview(s, a.id, 'kai_q3').legalTargets.sort()).toEqual([a.id, ally.id].sort());
    expect(submit(s, { ability: 'kai_q3', target: foes[0].id }).ok).toBe(false);
    expect(submit(s, { ability: 'kai_q3', target: ally.id }).ok).toBe(true);
    expect(ally.statuses.map(x => x.id)).toEqual(['decoy']);
    expect(a.statuses.map(x => x.id)).toEqual(['echo']);
    again(s, a);
    a.drive = 100;
    a.formLeft = 4;
    s.events = [];
    submit(s, { ability: 'kai_attack3', target: foes[0].id });
    expect(ev(s, 'hit').filter(h => h.echo)).toHaveLength(1);
    again(s, a);
    const hp = ally.hp;
    foeStrikes(s, foes[0], ally);
    expect(ally.hp).toBe(hp);
    expect(ally.statuses).toEqual([]);
  });
  it('Phantom Legion adds three cuts, Domain of the Exile pulses at the end of Vex’s next two turns only', () => {
    const l = stage('vex', 2);
    submit(l.s, { ability: 'vex_q2' });
    expect(ev(l.s, 'hit')).toHaveLength(0);
    again(l.s, l.a);
    l.a.drive = 100;
    submit(l.s, { ability: 'vex_attack2', target: l.foes[0].id });
    expect(ev(l.s, 'hit').filter(h => h.echo)).toHaveLength(3);
    const d = stage('vex', 2);
    submit(d.s, { ability: 'vex_r2' });
    expect(ev(d.s, 'hit').filter(h => h.pulse)).toHaveLength(0);
    for (let i = 0; i < 3; i++) {
      again(d.s, d.a);
      d.a.drive = 100;
      d.a.formLeft = 4;
      submit(d.s, { ability: 'guard' });
    }
    expect(ev(d.s, 'hit').filter(h => h.pulse)).toHaveLength(2 * d.foes.length);
  });
  it('Dragonfang finishes weakened ordinary foes but never a boss', () => {
    const p = stage('kai', 2);
    const t = p.foes[0];
    t.maxHp = 1000;
    t.hp = 300;
    const pv = preview(p.s, p.a.id, 'kai_e2', t.id);
    expect(pv.targets[0].execute).toBe(true);
    submit(p.s, { ability: 'kai_e2', target: t.id });
    expect(t.ko).toBe(true);
    expect(ev(p.s, 'hit').some(h => h.execute)).toBe(true);
    const w = stage('kai', 2, ['kai'], 'warden');
    const b = w.foes[0];
    b.maxHp = 1000;
    b.hp = 300;
    submit(w.s, { ability: 'kai_e2', target: b.id });
    expect(b.ko).toBe(false);
    expect(ev(w.s, 'hit').some(h => h.execute)).toBe(false);
  });
  it('chain techniques round-robin from the chosen foe and respect the per-target cap', () => {
    expect(hitPlan(ABILITIES.ren_e0, ['e0', 'e1', 'e2']).flat()).toEqual(['e0', 'e1', 'e2']);
    expect(hitPlan(ABILITIES.ren_e0, ['e1']).flat()).toEqual(['e1', 'e1', 'e1']);
    expect(hitPlan(ABILITIES.kai_r3, ['e0']).flat()).toHaveLength(6);
    expect(hitPlan(ABILITIES.sora_q2, ['e0']).flat()).toHaveLength(2);
    expect(hitPlan(ABILITIES.sora_q2, ['e2', 'e0']).flat()).toEqual(['e2', 'e0', 'e2', 'e0']);
  });
  it('positional bonuses: Vex hits foes aiming at him harder; Ren’s fury rises as HP falls; marked foes take more from Null Blade', () => {
    const v = stage('vex');
    const aimed = preview(v.s, v.a.id, 'vex_e0', v.foes[0].id).targets[0].total;
    v.foes[0].intent = null;
    expect(preview(v.s, v.a.id, 'vex_e0', v.foes[0].id).targets[0].total).toBeLessThan(aimed);
    const plain = preview(v.s, v.a.id, 'vex_attack0', v.foes[0].id).targets[0].total;
    v.foes[0].statuses.push({ id: 'oath', source: v.a.id, turns: 2, stacks: 1, appliedAt: 0, power: 10, stored: 0 });
    expect(preview(v.s, v.a.id, 'vex_attack0', v.foes[0].id).targets[0].total).toBeGreaterThan(plain);
    const r = stage('ren', 1);
    const full = preview(r.s, r.a.id, 'ren_e1', r.foes[0].id).targets[0].total;
    r.a.hp = r.a.maxHp * 0.1;
    expect(preview(r.s, r.a.id, 'ren_e1', r.foes[0].id).targets[0].total).toBeGreaterThan(full);
  });
});

describe('parties', () => {
  it('takes one to three distinct heroes and forms them front to back by role', () => {
    expect(normalizeParty()).toEqual(['kai']);
    expect(normalizeParty(['sora', 'sora', 'nobody'])).toEqual(['sora']);
    expect(normalizeParty(['sora', 'vex', 'kai', 'ren'])).toEqual(['kai', 'vex', 'sora']);
    const s = createBattle('patrol', 1, { party: ['sora', 'vex', 'ren'] });
    expect(s.actors.filter(a => a.side === 'hero').map(a => [a.id, a.defId])).toEqual([
      ['h0', 'ren'],
      ['h1', 'vex'],
      ['h2', 'sora'],
    ]);
  });
  it('scales every encounter with party size, within four foes', () => {
    for (const enc of Object.values(ENCOUNTERS)) {
      const hp = [1, 2, 3].map(n => createBattle(enc.id, 1, { party: HERO_IDS.slice(0, n) }).actors.filter(a => a.side === 'enemy'));
      expect(hp.every(f => f.filter(a => !a.partOf).length <= 4 && f.length <= RULES.foeCap)).toBe(true);
      const total = hp.map(f => f.reduce((t, a) => t + a.maxHp, 0));
      expect(total[1]).toBeGreaterThan(total[0]);
      expect(total[2]).toBeGreaterThan(total[1]);
    }
  });
  it('foes aim at the front more often than the back', () => {
    const count: Record<string, number> = {};
    for (let seed = 1; seed < 400; seed++) {
      const s = createBattle('patrol', seed, { party: ['kai', 'vex', 'sora'] });
      for (const e of s.actors)
        if (e.side === 'enemy' && e.intent && e.intent.targets.length === 1 && ABILITIES[e.intent.ability].pick === 'random')
          count[e.intent.targets[0]] = (count[e.intent.targets[0]] ?? 0) + 1;
    }
    expect(count.h0).toBeGreaterThan(count.h1);
    expect(count.h1).toBeGreaterThan(count.h2);
  });
  it('a downed hero leaves the queue, the fight goes on, and it is lost only when the whole party is down', () => {
    const s = createBattle('warden', 3, { party: ['kai', 'sora'] });
    const boss = actorOf(s, 'e0');
    boss.stats.atk = boss.stats.pow = 4000;
    for (let i = 0; i < 80 && !s.outcome; i++) {
      if (s.phase === 'reaction') react(s, { kind: 'none', grade: 'none' });
      else {
        const down = s.actors.filter(a => a.ko).map(a => a.id);
        expect(down).not.toContain(s.active);
        submit(s, { ability: 'guard' });
      }
    }
    expect(s.outcome).toBe('lost');
    expect(ev(s, 'ko').filter(k => k.actor.startsWith('h'))).toHaveLength(2);
    const ko = ev(s, 'ko')[0];
    expect(s.events.filter(e => e.seq > ko.seq && e.t === 'turn_start' && e.actor === ko.actor)).toHaveLength(0);
  });
  it('a three-hero battle with live statuses saves and resumes exactly', () => {
    const a = createBattle('patrol', 44, { party: ['kai', 'sora', 'vex'], training: true });
    const pick = smart(2);
    for (let i = 0; i < 14 && !a.outcome; i++) {
      if (a.phase === 'reaction') react(a, STD);
      else submit(a, pick(a));
    }
    const b = restore(serialize(a))!;
    expect(b).not.toBeNull();
    const run = (s: BattleState) => {
      s.events = [];
      const log: string[] = [];
      for (let i = 0; i < 600 && !s.outcome; i++) {
        if (s.phase === 'reaction') react(s, STD);
        else submit(s, pick(s));
        log.push(...s.events.map(e => JSON.stringify(e)));
        s.events = [];
      }
      return log.join('\n');
    };
    expect(run(b)).toBe(run(a));
  });
  it('refuses snapshots with unknown forms or statuses', () => {
    const s = createBattle('patrol', 1, { party: ['ren'] });
    const bad = JSON.parse(serialize(s));
    bad.actors[0].form = 9;
    expect(restore(JSON.stringify(bad))).toBeNull();
    bad.actors[0].form = 0;
    bad.actors[0].statuses = [{ id: 'nope' }];
    expect(restore(JSON.stringify(bad))).toBeNull();
  });
});

describe('seeded battles with every roster', () => {
  const parties = [
    ...HERO_IDS.map(h => [h]),
    ['kai', 'ren', 'sora'],
    ['kai', 'ren', 'vex'],
    ['kai', 'sora', 'vex'],
    ['ren', 'sora', 'vex'],
  ];
  const policies: [string, (s: BattleState) => Command][] = [
    ['basic', basicOnly],
    ['form1', smart(1)],
    ['form2', smart(2)],
  ];
  it('always settles, for one and three heroes, every policy and both encounters', () => {
    for (const enc of ['patrol', 'warden'])
      for (const party of parties)
        for (const [name, p] of policies) {
          const r = winRate(enc, { party, training: name !== 'basic' }, p, 12);
          expect(r.settled, `${enc} ${party} ${name}`).toBe(1);
          expect(r.longest).toBeLessThan(500);
        }
  });
  it('shows no dead kit: each hero alone beats the patrol, and with a form can beat the Warden', () => {
    for (const h of HERO_IDS) {
      expect(winRate('patrol', { party: [h] }, smart(1), 30).wins, h).toBeGreaterThan(0.85);
      expect(winRate('warden', { party: [h] }, smart(1), 40).wins, h).toBeGreaterThan(0.35);
    }
  });
});
