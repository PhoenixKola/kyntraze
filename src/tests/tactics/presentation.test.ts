import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SFX } from '../../game/audio/b22Sfx';
import { ABILITIES, ENEMIES, HEROES, HERO_IDS } from '../../tactics/content';
import type { BattleEvent } from '../../tactics/core/types';
import { BattleController, DEFAULT_SETTINGS, type TacticsSettings } from '../../tactics/presentation/BattleController';
import { HAND_ANCHORS } from '../../tactics/presentation/anchors';
import '../../tactics/presentation/audio';
import { CHOREO, STAGE_FX, TX_FX, fxFiles, fxKeysFor } from '../../tactics/presentation/choreo';
import { windowAt } from '../../tactics/presentation/feedback';
import { CLIPS_USED, HERO_ART } from '../../tactics/presentation/heroArt';
import { FOE_SOUND, MOMENT, REVEAL_SOUND, allCues, voiceFor } from '../../tactics/presentation/sound';
import { ARTS, FINISHERS, isFinisher, timelineFor } from '../../tactics/presentation/timeline';
import { flat } from '../sourceText';
import { gradeAttack, gradeReaction } from '../../tactics/core/rules';

const hero = HERO_IDS.flatMap(h => HEROES[h].forms.flatMap(f => f.abilities.map(id => ({ h, form: f.id, ab: ABILITIES[id] })))).filter(x =>
  ['attack', 'technique', 'signature'].includes(x.ab.kind),
);
const source = (n: string) => readFileSync(`src/tactics/presentation/${n}.ts`, 'utf8');

describe('Tactics choreography coverage', () => {
  it('every hero command has a timeline, an act and an effect; every kit has a bespoke finisher', () => {
    for (const { ab } of hero) {
      const tl = timelineFor(ab);
      expect(CHOREO[ab.id], ab.id).toBeTruthy();
      expect(tl.act, ab.id).not.toBe('none');
      expect(
        tl.prepare.some(s => s.do === 'camera'),
        ab.id,
      ).toBe(true);
      expect(tl.settle.at(-1), ab.id).toMatchObject({ do: 'camera', at: 'home' });
      expect(tl.tier, ab.id).toBe(isFinisher(ab.id) || ab.kind === 'signature' ? 'finisher' : ab.kind === 'attack' ? 'basic' : 'technique');
    }
    for (const h of HERO_IDS)
      for (const f of HEROES[h].forms)
        expect(
          f.abilities.some(id => isFinisher(id)),
          `${h} ${f.name}`,
        ).toBe(true);
    const finishers =
      source('finishers') +
      source('signatures') +
      source('allies').replace(/const (link_|trio_)(\w+) = linked/g, 'const $1$2: Move = linked');
    for (const id of FINISHERS) {
      expect(ABILITIES[id], id).toBeTruthy();
      expect(finishers, id).toMatch(new RegExp(`const ${id}: Move`));
    }
  });
  it('every foe move has a staging and sound, and every transformation a bespoke reveal and its own sounds', () => {
    const foe = source('foeMoves'),
      reveals = source('reveals');
    for (const e of Object.values(ENEMIES))
      for (const id of e.abilities) {
        expect(FOE_SOUND[id], id).toBeTruthy();
        expect(foe, id).toContain(`${id}:`);
      }
    for (const h of HERO_IDS) {
      expect(REVEAL_SOUND[h]).toHaveLength(HEROES[h].forms.length);
      for (let i = 1; i < HEROES[h].forms.length; i++) expect(REVEAL_SOUND[h][i], `${h}${i}`).toBeTruthy();
    }
    expect((flat(reveals).match(/\{ dim: [\d.]+, ms: \d+/g) ?? []).length).toBe(11);
  });
  it('every sound cue is a real sample on disk or a registered synth recipe', () => {
    for (const cue of allCues()) {
      const [id] = cue.split('*');
      if (id.startsWith('syn:')) expect(SFX[id.slice(4)], cue).toBeTruthy();
      else expect(existsSync(`public/audio/${id}.wav`), cue).toBe(true);
    }
    for (const { h, form, ab } of hero)
      for (const c of Object.values(voiceFor(ab.id, h, form))) expect(allCues(), `${ab.id} ${c}`).toContain(c);
    expect(MOMENT.cue).toBeTruthy();
  });
  it('every effect texture drawn by the presentation is preloaded for its hero and exists', () => {
    const all = new Set(
      fxKeysFor(
        HERO_IDS as string[],
        hero.map(x => x.ab.id),
      ),
    );
    for (const k of all) for (const [, path] of fxFiles(k)) expect(existsSync(`public/${path}`), path).toBe(true);
    for (const k of [...TX_FX, ...Object.values(STAGE_FX).flat()]) expect(all.has(k), k).toBe(true);
    for (const n of ['finishers', 'signatures', 'allies', 'reveals', 'moves', 'foeMoves', 'feedback', 'stage', 'BattleScene'])
      for (const m of source(n).matchAll(/'((?:b14|b32|b33|b34|kk|ab|ren|sora|vex|fox|phx|vg|ko|tf)\/[a-z0-9_]+)'/gi))
        expect(all.has(m[1]), `${n}: ${m[1]}`).toBe(true);
    // what the foes and the shared feedback draw must load for any party at all
    const shared = new Set(fxKeysFor([], []));
    for (const n of ['foeMoves', 'feedback', 'stage'])
      for (const m of source(n).matchAll(/'((?:b14|b32|b33|b34|kk|ab|ren|sora|vex|fox|phx|vg|ko|tf)\/[a-z0-9_]+)'/gi))
        expect(shared.has(m[1]), `${n} (any party): ${m[1]}`).toBe(true);
    for (const h of ['finishers', 'reveals'] as const) {
      const src = h === 'finishers' ? source('finishers') + source('signatures') : source(h);
      for (const who of HERO_IDS) {
        const part = new Set(
          fxKeysFor(
            [who],
            HEROES[who].forms.flatMap(f => f.abilities),
          ),
        );
        const blocks =
          h === 'finishers'
            ? FINISHERS.filter(id => id.startsWith(who)).map(id =>
                src.slice(src.indexOf(`const ${id}: Move`), src.indexOf('\n};', src.indexOf(`const ${id}: Move`))),
              )
            : [src.slice(src.indexOf(`\n  ${who}: [null`), src.indexOf('} }],', src.indexOf(`\n  ${who}: [null`)))];
        for (const b of blocks)
          for (const m of b.matchAll(/'((?:b14|b32|b33|b34|kk|ab|ren|sora|vex|fox|phx|vg|ko|tf)\/[a-z0-9_]+)'/gi))
            expect(part.has(m[1]), `${who} ${h}: ${m[1]}`).toBe(true);
      }
    }
  });
  it('every hero form has the Tactics idle, guard, wind-up and recovery clips on disk', () => {
    for (const h of HERO_IDS)
      for (const folder of HERO_ART[h]) {
        const m = JSON.parse(readFileSync(`public/art/${folder}/east/manifest.json`, 'utf8')) as {
          animations: Record<string, { sheet: string; frames: number; events: Record<string, number> }>;
        };
        for (const clip of ['TxIdle', 'TxGuard', 'TxWindup', 'TxRecover']) {
          expect(CLIPS_USED).toContain(clip);
          expect(m.animations[clip]?.frames, `${folder} ${clip}`).toBeGreaterThan(0);
          expect(existsSync(`public/art/${folder}/east/${m.animations[clip].sheet}`), `${folder} ${clip}`).toBe(true);
        }
        expect(m.animations.TxWindup.events.hold).toBe(5);
        expect(m.animations.TxGuard.events.parry).toBe(3);
      }
  });
  it('every ultimate and team technique draws only textures its own participants load', () => {
    const src = source('allies');
    for (const id of ARTS) {
      const from = src.indexOf(`const ${id}`),
        body = src.slice(
          from,
          src.indexOf('\n};', from) > 0 && src.indexOf('\n});', from) < 0
            ? src.indexOf('\n};', from)
            : src.indexOf(id.startsWith('ult') ? '\n};' : '\n});', from),
        );
      const heroes = ABILITIES[id].heroes ?? [ABILITIES[id].owner],
        loaded = new Set(
          fxKeysFor(
            heroes,
            heroes.flatMap(h => HEROES[h].forms.flatMap(f => f.abilities)),
          ),
        );
      for (const m of body.matchAll(/'((?:b14|b32|b33|b34|kk|ab|ren|sora|vex|fox|phx|vg|ko|tf)\/[a-z0-9_]+)'/gi))
        expect(loaded.has(m[1]), `${id}: ${m[1]}`).toBe(true);
    }
  });
  it('hand anchors cover each non-Kai form’s beam and orb clips at plausible heights', () => {
    for (const h of ['ren', 'sora', 'vex']) {
      expect(HAND_ANCHORS[h]).toHaveLength(HEROES[h].forms.length);
      for (const set of HAND_ANCHORS[h])
        for (const c of ['Beam', 'Sphere']) {
          expect(set[c][0]).toBeGreaterThan(20);
          expect(set[c][1]).toBeLessThan(-50);
          expect(set[c][1]).toBeGreaterThan(-140);
        }
    }
  });
  it('the cue ring’s colours agree with the grades the rules give', () => {
    for (const scale of [1, 1.6])
      for (let ms = 0; ms <= 900; ms += 5) {
        const r = gradeReaction(ms, scale),
          seen = windowAt('reaction', ms, scale);
        if (ms <= 600 * scale) expect(seen === 'perfect' ? 'perfect' : seen === 'good' ? 'good' : 'miss', `${ms}@${scale}`).toBe(r);
        expect(windowAt('attack', ms, scale) === 'perfect', `attack ${ms}@${scale}`).toBe(gradeAttack(ms, scale) === 'perfect');
      }
  });
});

describe('Tactics presentation settings never change the battle', () => {
  const run = (over: Partial<TacticsSettings>, skip: boolean) => {
    const c = new BattleController(
      'warden',
      11,
      { ...DEFAULT_SETTINGS, timing: 'auto', ...over },
      { party: ['kai', 'vex'], training: true },
    );
    c.ready();
    const seen: BattleEvent[] = [];
    for (let i = 0; i < 400 && c.mode !== 'over'; i++) {
      if (c.mode === 'presenting') {
        if (skip) {
          c.setSkippable(true);
          c.requestSkip();
        }
        seen.push(...c.pull());
        c.cueStarted();
        c.presented();
        if (skip) c.setSkippable(false);
        continue;
      }
      const s = c.state,
        a = s.actors.find(x => x.id === s.active)!,
        foe = s.actors.find(x => x.side === 'enemy' && !x.ko)!;
      if (a.form === 0 && !c.choose({ ability: 'transform', form: 1 })) continue;
      c.choose({ ability: `${a.defId}_attack${a.form}`, target: foe.id });
    }
    return { json: c.json(), events: seen };
  };
  it('quick, reduced and skipped presentation produce identical state and the same ordered events', () => {
    const base = run({}, false);
    for (const [over, skip] of [
      [{ quick: true }, false],
      [{ reduced: true }, false],
      [{}, true],
      [{ quick: true, reduced: true }, true],
    ] as const) {
      const r = run(over, skip);
      expect(r.json).toBe(base.json);
      expect(r.events).toEqual(base.events);
    }
    const seq = base.events.map(e => e.seq);
    expect(seq).toEqual([...seq].sort((a, b) => a - b));
    expect(new Set(seq).size).toBe(seq.length);
  });
  it('a skip only applies to a skippable hero animation, and a cue always clears it', () => {
    const c = new BattleController('patrol', 5, { ...DEFAULT_SETTINGS });
    c.ready();
    c.requestSkip();
    expect(c.skipping).toBe(false);
    c.setSkippable(true);
    c.requestSkip();
    expect(c.skipping).toBe(true);
    c.cueStarted();
    expect(c.skipping).toBe(false);
    expect(c.skippable).toBe(false);
  });
  it('overlays replace each other and clear only themselves', () => {
    const c = new BattleController('patrol', 5, { ...DEFAULT_SETTINGS });
    const a = c.announce({ kind: 'stamp', title: 'A', ms: 1 }),
      b = c.announce({ kind: 'stamp', title: 'B', ms: 1 });
    c.clearAnnounce(a);
    expect(c.stamp?.title).toBe('B');
    c.clearAnnounce(b);
    expect(c.stamp).toBeNull();
  });
});
