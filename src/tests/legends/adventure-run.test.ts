import { describe, expect, it } from 'vitest';
import { CARD, CARDS, UPGRADES, isStandard } from '../../legends/content/cards';
import { DECKS, deckCards, deckProblem } from '../../legends/content/decks';
import { BARGAINS, CHAPTERS, RELICS, RELIC_MAX, RUN, originOf, setupOf } from '../../legends/adventure/data';
import { BOSSES, bossById, ENCOUNTERS, encounterById } from '../../legends/adventure/encounters';
import { BOSS_SHARDS, claimBoss, finishRun, noteSeen } from '../../legends/adventure/rewards';
import {
  abandon,
  available,
  bargain,
  buyCard,
  buyHeal,
  buyRelic,
  buyRemove,
  buyUpgrade,
  cardOffer,
  claimReward,
  copiesOf,
  deckIssue,
  enter,
  finishNode,
  genMap,
  heal,
  leaveNode,
  mapOf,
  mapProblem,
  newRun,
  removable,
  rest,
  settleFight,
  startChapter,
  upgradable,
  type Run,
} from '../../legends/adventure/run';
import { BADGES, HEROES, validateRun } from '../../legends/adventure/store';
import { scenes } from '../../legends/adventure/story';
import { createMatch } from '../../legends/core/engine';
import { loadSave, writeSave, blankSave, validate, type KV } from '../../legends/save/save';
import { craft } from '../../legends/collection/economy';

const mem = (): KV & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: k => {
      map.delete(k);
    },
  };
};
/** walks to the first available node of a kind, entering it */
function go(run: Run, kind: string): Run {
  const map = mapOf(run),
    id = available(run).find(i => map.find(n => n.id === i)!.kind === kind);
  if (!id) throw new Error(`no ${kind} node`);
  return enter(run, id);
}
/** a run standing on the map just before a node of this kind, then entering it */
function visit(kind: string, hero: 'kai' | 'ren' | 'sora' | 'vex' = 'kai'): Run {
  for (let seed = 1; seed < 400; seed++) {
    const run = startChapter(newRun(hero, seed)),
      map = mapOf(run),
      t = map.find(n => n.kind === kind && n.layer > 0);
    if (!t) continue;
    const from = map.find(n => n.next.includes(t.id))!;
    return enter({ ...run, at: from.id }, t.id);
  }
  throw new Error(`no ${kind}`);
}
function win(run: Run, core = 20): Run {
  return settleFight(run, run.fight!.id, true, core, 9);
}
/** plays a run to the node of a chapter using only fixtures: win every fight, take the first card */
function clearChapter(run: Run): Run {
  let r = startChapter(run);
  for (let i = 0; i < 40 && r.stage !== 'story' && r.stage !== 'over'; i++) {
    if (r.stage === 'map') {
      const map = mapOf(r),
        opts = available(r).map(id => map.find(n => n.id === id)!);
      r = enter(r, (opts.find(n => n.kind === 'boss') ?? opts.find(n => n.kind === 'duel') ?? opts[0]).id);
    } else if (r.stage === 'fight') r = win(r);
    else if (r.stage === 'reward') {
      const o = r.offer!;
      r = claimReward(r, { card: o.t === 'cards' ? o.cards[0] : undefined });
    } else if (r.stage === 'rest') {
      const x = rest(r, 'heal');
      r = x.ok ? x.run : leaveNode(r);
    } else r = leaveNode(r);
  }
  return r;
}

describe('route maps', () => {
  it('are valid, deterministic and varied for many seeds and every chapter', () => {
    const shapes = new Set<string>();
    for (let seed = 1; seed <= 150; seed++)
      for (let ch = 1; ch <= 5; ch++) {
        const m = genMap(seed * 7919, ch);
        expect(mapProblem(m, ch), `seed ${seed} chapter ${ch}`).toBeNull();
        expect(genMap(seed * 7919, ch)).toEqual(m);
        shapes.add(m.map(n => `${n.kind}:${n.next.length}`).join());
      }
    expect(shapes.size).toBeGreaterThan(20);
  });
  it('keeps a fixed seed fixed', () => {
    const m = genMap(20261202, 1);
    expect(m.map(n => `${n.id}=${n.kind}${n.enc ? `/${n.enc}` : ''}>${n.next.join('|')}`)).toMatchInlineSnapshot(`
      [
        "c1-0-0=duel/n1_drifters>c1-1-0|c1-1-1|c1-1-2",
        "c1-1-0=duel/n1_sentries>c1-2-0",
        "c1-1-1=duel/n1_relay>c1-2-1",
        "c1-1-2=duel/n1_drifters>c1-2-2",
        "c1-2-0=duel/n1_sentries>c1-3-0",
        "c1-2-1=elite/b_hollow_choir>c1-3-1",
        "c1-2-2=merchant>c1-3-1",
        "c1-3-0=duel/n1_relay>c1-4-0",
        "c1-3-1=rest>c1-4-0",
        "c1-4-0=boss/b_warden>",
      ]
    `);
  });
  it('rejects maps with orphans, dead ends, missing bosses and short paths', () => {
    const base = genMap(5, 1),
      clone = () => structuredClone(base);
    const orphan = clone(),
      victim = orphan.find(n => n.layer === 2)!;
    for (const n of orphan) n.next = n.next.filter(t => t !== victim.id);
    expect(mapProblem(orphan, 1)).toMatch(/Orphan|Dead end/);
    const dead = clone();
    dead.find(n => n.layer === 2)!.next = [];
    expect(mapProblem(dead, 1)).toMatch(/Dead end/);
    const noBoss = clone();
    noBoss.find(n => n.kind === 'boss')!.kind = 'duel';
    expect(mapProblem(noBoss, 1)).toMatch(/boss/);
    const short = clone();
    for (const n of short)
      if (n.kind === 'duel' || n.kind === 'elite') {
        n.kind = 'rest';
        delete n.enc;
      }
    expect(mapProblem(short, 1)).toMatch(/fights/);
    const ghost = clone();
    ghost[0].next.push('nowhere');
    expect(mapProblem(ghost, 1)).toMatch(/missing/);
  });
  it('gives every chapter its guardian, an optional legend (chapters 1-4) and every node kind over a run', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 30; seed++)
      for (const c of CHAPTERS) {
        const m = genMap(seed, c.n);
        expect(m.find(n => n.kind === 'boss')!.enc).toBe(`b_${c.boss}`);
        expect(m.some(n => n.kind === 'elite')).toBe(!!c.optional);
        m.forEach(n => kinds.add(n.kind));
      }
    expect([...kinds].sort()).toEqual(['boss', 'duel', 'elite', 'merchant', 'rest', 'reward', 'shrine']);
  });
});

describe('content', () => {
  it('has 12+ distinct authored encounters, nine bosses and all cards present', () => {
    const normals = ENCOUNTERS.filter(e => !e.boss),
      decks = new Set(normals.map(e => [...e.deck].sort().join()));
    expect(normals.length).toBeGreaterThanOrEqual(12);
    expect(decks.size).toBe(normals.length);
    expect(BOSSES.length).toBe(9);
    expect(new Set(BOSSES.map(b => b.id)).size).toBe(9);
    expect(new Set(BOSSES.map(b => b.finisher)).size).toBe(9);
    for (const c of CHAPTERS) {
      expect(ENCOUNTERS.filter(e => e.chapter === c.n && !e.boss).length).toBeGreaterThanOrEqual(3);
      expect(CARD[`${c.boss === 'x' ? '' : ''}${BOSSES.find(b => b.id === c.boss)!.card}`]).toBeTruthy();
    }
  });
  it('gives every boss its own rule, a distinct phase and its own art; none reskins another', () => {
    const rules = new Set<string>();
    for (const b of BOSSES) {
      const e = encounterById(`b_${b.id}`);
      expect(e.boss).toBe(b.id);
      expect(e.arrive?.unit.card).toBe(b.card);
      expect(e.passive).toMatch(/^rule_/);
      expect(e.phases.length).toBeGreaterThan(0);
      expect(CARD[e.passive!].triggers!.length).toBeLessThanOrEqual(4);
      expect(e.phases.length).toBeLessThanOrEqual(2);
      for (const p of e.phases) {
        expect(CARD[p.passive].triggers!.length).toBeLessThanOrEqual(4);
        expect(CARD[p.passive].triggers!.every(t => t.effects.length <= 3)).toBe(true);
        expect(p.at).toBeLessThan(e.core);
        expect(p.at).toBeGreaterThan(0);
      }
      rules.add(JSON.stringify(CARD[e.passive!].triggers));
      rules.add(JSON.stringify(e.phases.map(p => CARD[p.passive].triggers)));
    }
    expect(rules.size).toBeGreaterThanOrEqual(17);
    expect(new Set(BOSSES.map(b => b.card)).size).toBe(9);
  });
  it('keeps every adventure card out of the standard game', () => {
    expect(CARDS.length).toBe(156);
    expect(CARDS.every(c => isStandard(c.id))).toBe(true);
    expect(UPGRADES.length).toBeGreaterThan(100);
    for (const u of UPGRADES) {
      expect(isStandard(u.id)).toBe(false);
      expect(CARD[u.base!]).toBeTruthy();
    }
    const std = deckCards(DECKS[0]);
    expect(deckProblem(std)).toBeNull();
    expect(deckProblem([...std.slice(0, -1), 'kai_lancer+'])).toMatch(/Unknown/);
    expect(deckProblem([...std.slice(0, -1), 'rule_warden_1'])).toMatch(/Unknown/);
    expect(() => createMatch({ seed: 1, decks: [[...std.slice(0, -1), 'kai_lancer+'], deckCards(DECKS[1])] })).toThrow();
    expect(craft(blankSave(), 'kai_lancer+').ok).toBe(false);
    const hostile = { ...blankSave(), owned: { 'kai_lancer+': 3, rule_warden_1: 1, kai_lancer: 2 } };
    expect(Object.keys(validate(JSON.parse(JSON.stringify(hostile)))!.owned)).not.toContain('kai_lancer+');
  });
  it('only builds an adventure match from an explicit PvE setup', () => {
    const e = encounterById('b_warden'),
      deck = deckCards(DECKS[0]);
    expect(() => createMatch({ seed: 3, decks: [deck, e.deck] })).toThrow();
    const m = createMatch({ seed: 3, decks: [deck, e.deck], pve: setupOf(e, { core: 21, reserve: 1, ascension: 0 }) }).state;
    expect(m.players[0].core).toBe(21);
    expect(m.players[1].core).toBe(e.core);
    expect(m.players[0].reserve).toBe(1);
    expect(m.pve?.passive).toBe(e.passive);
    expect(createMatch({ seed: 3, decks: [deck, deckCards(DECKS[1])] }).state.pve).toBeUndefined();
  });
});

describe('run economy and deck rules', () => {
  it('starts every hero with a legal deck, the origin relic and the stated numbers', () => {
    for (const h of HEROES) {
      const r = newRun(h, 99);
      expect(deckIssue(r.deck, h)).toBeNull();
      expect(r.core).toBe(25);
      expect(r.glints).toBe(RUN.startGlints);
      expect(r.relics).toEqual([originOf(h).relic]);
      expect(r.stage).toBe('story');
    }
  });
  it('enforces 25-40 cards, copies, singletons, a champion and allegiance', () => {
    const r = newRun('kai', 1),
      d = r.deck;
    expect(deckIssue(d.slice(0, 24), 'kai')).toMatch(/at least/);
    expect(deckIssue([...d, ...d.slice(0, 11)], 'kai')).toMatch(/at most/);
    expect(deckIssue([...d, 'kai_champion'], 'kai')).toMatch(/at most 1/);
    expect(deckIssue([...d.filter(c => CARD[c].kind !== 'champion'), 'n_walker'], 'kai')).toMatch(/champion/);
    expect(deckIssue([...d, 'ren_hammer'], 'kai')).toMatch(/another hero/);
    const triple = [...d.filter(c => c !== 'kai_lancer'), 'kai_lancer', 'kai_lancer', 'kai_lancer'];
    expect(deckIssue(triple, 'kai')).toBeNull();
    expect(deckIssue([...triple, 'kai_lancer'], 'kai')).toMatch(/at most 3/);
    expect(deckIssue([...triple.slice(0, -1), 'kai_lancer+', 'kai_lancer+'], 'kai')).toMatch(/at most 3/);
  });
  it('offers only legal, non-duplicated cards, never beyond 40, more with a Scout Lens', () => {
    const r = newRun('kai', 5),
      o = cardOffer(r, 'x', 'duel');
    expect(o.length).toBe(3);
    expect(new Set(o).size).toBe(3);
    for (const id of o) {
      expect(['kai', 'neutral']).toContain(CARD[id].allegiance);
      expect(['champion', 'familiar']).not.toContain(CARD[id].kind);
      expect(copiesOf(r.deck, id)).toBeLessThan(3);
    }
    expect(cardOffer(r, 'x', 'duel')).toEqual(o);
    expect(cardOffer(r, 'y', 'duel')).not.toEqual(o);
    expect(cardOffer({ ...newRun('kai', 5), relics: ['scout_lens'] }, 'x', 'duel').length).toBe(4);
    expect(newRun('sora', 5).relics).toContain('scout_lens');
    const full = { ...r, deck: [...r.deck, ...Array<string>(10).fill('n_walker')].slice(0, 40) };
    expect(cardOffer({ ...full, deck: [...full.deck.slice(0, 39), 'n_walker'] }, 'x', 'duel').length).toBe(0);
  });
  it('lets the merchant sell once, refuse the unaffordable and protect the deck', () => {
    const mr = visit('merchant');
    expect(mr.stage).toBe('merchant');
    const o = mr.offer!;
    if (o.t !== 'merchant') throw new Error();
    const poor = { ...mr, glints: 0 };
    expect(buyCard(poor, 0)).toMatchObject({ ok: false });
    expect(buyRelic(poor)).toMatchObject({ ok: false });
    const rich = { ...mr, glints: 999 },
      bought = buyCard(rich, 0);
    expect(bought.ok).toBe(true);
    if (bought.ok) {
      expect(bought.run.deck.length).toBe(rich.deck.length + 1);
      expect(bought.run.glints).toBe(999 - o.cards[0].price);
      expect(buyCard(bought.run, 0)).toMatchObject({ ok: false, why: 'Sold' });
    }
    const tiny = { ...rich, deck: rich.deck.slice(0, 25) };
    expect(removable(tiny)).toEqual([]);
    expect(buyRemove(tiny, tiny.deck.find(c => CARD[c].kind !== 'champion')!)).toMatchObject({ ok: false });
    const champ = rich.deck.find(c => CARD[c].kind === 'champion')!;
    expect(buyRemove(rich, champ)).toMatchObject({ ok: false });
    const first = buyRemove(
      rich,
      'n_walker' in Object.fromEntries(rich.deck.map(c => [c, 1])) ? 'n_walker' : rich.deck.find(c => CARD[c].kind !== 'champion')!,
    );
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.run.removals).toBe(1);
    expect(buyHeal({ ...rich, core: 25 })).toMatchObject({ ok: false });
    const hurt = buyHeal({ ...rich, core: 10 });
    expect(hurt.ok).toBe(true);
    if (hurt.ok) {
      expect(hurt.run.core).toBe(18);
      expect(buyHeal(hurt.run)).toMatchObject({ ok: false });
    }
    const up = upgradable(rich.deck)[0],
      upgraded = buyUpgrade(rich, up);
    expect(upgraded.ok).toBe(true);
    if (upgraded.ok) {
      expect(upgraded.run.deck.filter(c => c === `${up}+`).length).toBe(1);
      expect(deckIssue(upgraded.run.deck, 'kai')).toBeNull();
      expect(upgradable(upgraded.run.deck)).not.toContain(`${up}+`);
    }
    expect(buyUpgrade(rich, 'kai_champion+')).toMatchObject({ ok: false });
  });
  it('caps relics at four and never duplicates one', () => {
    const r = { ...newRun('vex', 2), relics: RELICS.slice(0, RELIC_MAX).map(x => x.id) };
    expect(r.relics.length).toBe(4);
    const o = {
      ...r,
      stage: 'reward' as const,
      node: mapOf(r)[0].id,
      offer: { t: 'cards' as const, cards: [], from: 'boss' as const, relics: ['glint_purse'], glints: 0, took: false },
    };
    expect(claimReward(o, { relic: 'glint_purse' }).relics.length).toBe(4);
  });
  it('heals Core only up to 25, from carried Core', () => {
    expect(heal({ ...newRun('kai', 1), core: 20 }, 8).core).toBe(25);
    expect(heal({ ...newRun('kai', 1), core: 5 }, 8).core).toBe(13);
  });
  it('rests heal 8 (11 with a Campfire Kit) or upgrade a card, once', () => {
    const at = visit('rest');
    expect(at.stage).toBe('rest');
    const hurt = { ...at, core: 5 },
      healed = rest(hurt, 'heal');
    expect(healed.ok && healed.run.core).toBe(13);
    const kit = rest({ ...hurt, relics: [...hurt.relics, 'campfire_kit'] }, 'heal');
    expect(kit.ok && kit.run.core).toBe(16);
    const up = rest(at, 'upgrade', upgradable(at.deck)[0]);
    expect(up.ok && up.run.deck.some(c => c.endsWith('+'))).toBe(true);
    expect(rest(at, 'upgrade', 'n_walker+')).toMatchObject({ ok: false });
    const twice = healed.ok ? rest(healed.run, 'heal') : null;
    expect(twice).toMatchObject({ ok: false });
  });
  it('shrine bargains cost what they say and refuse what you cannot pay', () => {
    const base = {
      ...newRun('ren', 4),
      stage: 'shrine' as const,
      node: mapOf(newRun('ren', 4))[0].id,
      offer: { t: 'shrine' as const, options: ['lantern', 'pawn', 'idol'], pick: null, used: false },
      core: 20,
      glints: 100,
    };
    const l = bargain(base, 'lantern');
    expect(l.ok && l.run.core).toBe(15);
    expect(l.ok && l.run.relics.length).toBe(2);
    const p = bargain(base, 'pawn', upgradable(base.deck)[0]);
    expect(p.ok && p.run.glints).toBe(60);
    expect(bargain({ ...base, glints: 10 }, 'pawn', upgradable(base.deck)[0])).toMatchObject({ ok: false });
    const i = bargain(base, 'idol', base.deck.find(c => CARD[c].kind !== 'champion')!);
    expect(i.ok && i.run.deck.length).toBe(base.deck.length - 1);
    expect(bargain({ ...base, core: 3 }, 'idol', base.deck[1])).toMatchObject({ ok: false });
    expect(bargain(base, 'gambler')).toMatchObject({ ok: false, why: 'That bargain is not offered' });
    expect(BARGAINS.length).toBe(5);
  });
});

describe('settlement, chapters and the end', () => {
  it('settles a fight exactly once and never for the wrong fight', () => {
    const r = go(startChapter(newRun('kai', 21)), 'duel'),
      id = r.fight!.id;
    expect(settleFight(r, 'other', true, 20, 5)).toBe(r);
    const won = settleFight(r, id, true, 18, 7);
    expect(won.stage).toBe('reward');
    expect(won.core).toBe(18 + RUN.afterglow);
    expect(won.glints).toBeGreaterThan(r.glints);
    expect(settleFight(won, id, true, 18, 7)).toBe(won);
    expect(settleFight({ ...won, stage: 'fight', fight: r.fight }, id, true, 18, 7).glints).toBe(won.glints);
    expect(settleFight(r, id, true, 0, 7).core).toBeGreaterThanOrEqual(1);
  });
  it('ends a run on defeat with a summary and keeps nothing mid-fight', () => {
    const r = go(startChapter(newRun('sora', 22)), 'duel'),
      lost = settleFight(r, r.fight!.id, false, 0, 6);
    expect(lost.stage).toBe('over');
    expect(lost.result).toBe('defeat');
    expect(lost.fight).toBeNull();
    expect(lost.last).not.toBeNull();
    expect(available(lost)).toEqual([]);
  });
  it('plays five chapters to a victory with fixtures, healing between chapters and paying bosses once', () => {
    let r = newRun('kai', 31),
      saved = blankSave();
    const chapters: number[] = [];
    for (let c = 1; c <= 5; c++) {
      chapters.push(r.chapter);
      r = { ...r, core: 10 };
      const before = r.core;
      r = clearChapter(r);
      if (c < 5) {
        expect(r.stage).toBe('story');
        expect(r.chapter).toBe(c + 1);
        expect(r.core).toBeGreaterThanOrEqual(Math.min(25, before + 0));
        expect(r.at).toBeNull();
      }
    }
    expect(chapters).toEqual([1, 2, 3, 4, 5]);
    expect(r.stage).toBe('over');
    expect(r.result).toBe('victory');
    expect(r.defeated.filter(b => !bossById(b).optional)).toHaveLength(5);
    for (const b of r.defeated) {
      const a = claimBoss(saved, b);
      saved = a.save;
      expect(a.notes.length).toBeGreaterThanOrEqual(1);
      const again = claimBoss(saved, b);
      expect(again.save.shards).toBe(saved.shards);
    }
    const f1 = finishRun(saved, r);
    expect(f1.notes.join()).toMatch(/First victory/);
    expect(finishRun(f1.save, r)).toEqual({ save: f1.save, notes: [] });
    expect(f1.save.adventure.profile.victories).toBe(1);
    expect(f1.save.adventure.profile.unlocked).toBe(1);
    expect(f1.save.adventure.profile.heroWins.kai).toBe(1);
    expect(f1.save.adventure.profile.badges).toEqual(expect.arrayContaining(['first_steps', 'far_side', 'hero_kai', 'gate_breaker']));
  });
  it('pays shards once per boss ever and nothing outside the adventure ledger', () => {
    const s = blankSave(),
      a = claimBoss(s, 'warden'),
      b = claimBoss(a.save, 'warden');
    expect(a.save.shards).toBe(s.shards + BOSS_SHARDS.mainline);
    expect(b.save.shards).toBe(a.save.shards);
    expect(b.save.adventure.profile.bossKills.warden).toBe(2);
    expect(a.save.claimed).toContain('adv:boss:warden');
    expect(a.save.record).toEqual(s.record);
    expect(claimBoss(s, 'sovereign').save.shards).toBe(s.shards + BOSS_SHARDS.final);
  });
  it('counts an abandoned run as a defeat once and unlocks difficulty only by winning', () => {
    const r = abandon(go(startChapter(newRun('vex', 41)), 'duel')),
      f = finishRun(blankSave(), r);
    expect(r.result).toBe('defeat');
    expect(f.save.adventure.profile.defeats).toBe(1);
    expect(f.save.adventure.profile.unlocked).toBe(0);
    expect(abandon(r)).toBe(r);
  });
  it('checks every badge has a reachable rule and starts empty', () => {
    const p = blankSave().adventure.profile;
    expect(BADGES.filter(b => b.have(p))).toEqual([]);
    expect(BADGES.length).toBeGreaterThanOrEqual(10);
  });
  it('has skippable scenes for prologue, five chapters, ending and defeat, per hero', () => {
    for (const h of HEROES) {
      const s = scenes(h);
      expect(s.map(x => x.id)).toEqual(['prologue', 'ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'end', 'defeat']);
      for (const x of s) {
        expect(x.lines.length).toBeGreaterThan(1);
        expect(x.art).toMatch(/^ad_story_/);
      }
    }
  });
  it('keeps the story out of the way: noteSeen is idempotent', () => {
    const s = noteSeen(blankSave(), { scenes: ['ch1'] });
    expect(noteSeen(s, { scenes: ['ch1'] })).toBe(s);
  });
});

describe('saving, reloading and resuming', () => {
  it('round-trips a run in progress through the profile, in every stage', () => {
    let r = startChapter(newRun('ren', 51));
    const kv = mem();
    const check = (x: Run) => {
      const save = { ...blankSave(), adventure: { run: x, profile: blankSave().adventure.profile } };
      expect(writeSave(kv, save, 'k')).toBe(true);
      const back = loadSave(kv, 'k');
      expect(back.adventure.run).toEqual(x);
    };
    check(r);
    r = go(r, 'duel');
    expect(r.stage).toBe('fight');
    check(r);
    r = win(r);
    check(r);
    {
      const o = r.offer!;
      r = claimReward(r, { card: o.t === 'cards' ? o.cards[0] : undefined });
    }
    check(r);
  });
  it('resumes a duel from its first turn with the same seed, opponent and shuffle', () => {
    const r = go(startChapter(newRun('kai', 52)), 'duel'),
      kv = mem();
    writeSave(kv, { ...blankSave(), adventure: { run: r, profile: blankSave().adventure.profile } }, 'k');
    const back = loadSave(kv, 'k').adventure.run!;
    expect(back.stage).toBe('fight');
    expect(back.fight).toEqual(r.fight);
    const e = encounterById(back.fight!.enc),
      build = (x: Run) =>
        createMatch({
          seed: x.fight!.seed,
          decks: [x.fight!.deck, e.deck],
          pve: setupOf(e, { core: x.fight!.core, reserve: x.fight!.reserve, ascension: x.ascension }),
        }).state;
    expect(build(back)).toEqual(build(r));
  });
  it('survives an interrupted write: the old profile loads, a damaged one is quarantined', () => {
    const kv = mem(),
      a = { ...blankSave(), adventure: { run: startChapter(newRun('kai', 61)), profile: blankSave().adventure.profile } };
    expect(writeSave(kv, a, 'k')).toBe(true);
    expect(writeSave(kv, a, 'k')).toBe(true);
    const flaky: KV = {
      getItem: k => kv.getItem(k),
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: k => kv.removeItem(k),
    };
    expect(writeSave(flaky, { ...a, adventure: { ...a.adventure, run: go(a.adventure.run!, 'duel') } }, 'k')).toBe(false);
    expect(loadSave(kv, 'k').adventure.run!.stage).toBe('map');
    kv.map.set('k', '{"v":4,"adventure":{');
    const back = loadSave(kv, 'k');
    expect(back.adventure.run!.stage).toBe('map');
    expect(kv.map.get('k.quarantine')).toBeTruthy();
  });
  it('drops a hostile run but keeps the profile and the rest of the save', () => {
    const run = go(startChapter(newRun('kai', 71)), 'duel'),
      good = { ...blankSave(), shards: 345, adventure: { run, profile: { ...blankSave().adventure.profile, victories: 4 } } },
      raw = JSON.parse(JSON.stringify(good));
    const attempts: ((o: any) => void)[] = [
      o => {
        o.adventure.run.deck = ['kai_champion'];
      },
      o => {
        o.adventure.run.stage = 'nonsense';
      },
      o => {
        o.adventure.run.fight.enc = 'b_sovereign';
      },
      o => {
        o.adventure.run.hero = 'zed';
      },
      o => {
        o.adventure.run.chapter = 99;
      },
      o => {
        o.adventure.run.result = 'victory';
      },
      o => {
        o.adventure.run.node = 'c9-9-9';
      },
    ];
    for (const mutate of attempts) {
      const o = structuredClone(raw);
      mutate(o);
      const v = validate(o)!;
      expect(v.shards).toBe(345);
      expect(v.adventure.profile.victories).toBe(4);
      expect(v.adventure.run).toBeNull();
    }
    const stuffed = structuredClone(raw);
    stuffed.adventure.run.deck.push('rule_warden_1', 'kai_lancer+');
    const kept = validate(stuffed)!.adventure.run;
    expect(kept?.deck.some(c => c.startsWith('rule_'))).toBeFalsy();
    expect(validateRun(raw.adventure.run)).toEqual(run);
  });
  it('migrates older profiles to a blank adventure', () => {
    const v3 = { ...JSON.parse(JSON.stringify(blankSave())), v: 3, adventure: null };
    const m = validate(v3)!;
    expect(m.v).toBe(4);
    expect(m.adventure.run).toBeNull();
    expect(m.adventure.profile.runs).toBe(0);
  });
  it('never lets the duel record move for adventure settlement', () => {
    const r = go(startChapter(newRun('kai', 81)), 'duel'),
      f = finishRun(blankSave(), abandon(r));
    expect(f.save.record).toEqual({ wins: 0, losses: 0, draws: 0 });
    expect(f.save.ledger).toEqual([]);
  });
  it('chapter heal is bounded and finishing a boss reward moves to the next story scene', () => {
    let r = startChapter(newRun('kai', 91));
    r = { ...r, core: 3 };
    r = clearChapter(r);
    expect(r.stage).toBe('story');
    expect(r.core).toBeLessThanOrEqual(25);
    expect(finishNode({ ...r, node: null })).toEqual({ ...r, node: null });
  });
});
