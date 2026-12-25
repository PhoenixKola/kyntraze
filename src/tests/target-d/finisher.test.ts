import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import type { InputState } from '../../sim/GameState';
import { damageEnemy } from '../../sim/CombatSystem';
import { spawnBoss } from '../../sim/BossAiSystem';
import { finishName, finishOf } from '../../sim/kaiFinish';
import { ULTIMATE_RULES } from '../../b22/mastery';

const DT = 1 / 60;
const idle = (o: Partial<InputState> = {}): InputState => ({
  x: 0,
  y: 0,
  dash: false,
  q: false,
  f: false,
  beam: false,
  sphere: false,
  ...o,
});
function setup(kind: 'warden' | 'seraph', form = 3, hero: 'kai' | 'ren' = 'kai') {
  const sim = new Simulation(5, 'gloam', true, true),
    s = sim.state;
  s.spawnTimer = 1e9;
  s.nextFlanker = 1e9;
  s.hero = hero;
  const p = s.player;
  p.hp = p.maxHp = 1e6;
  p.form = form;
  p.drive = 100;
  p.attackClock = 1e9;
  const b = spawnBoss(s, kind)!;
  if (b.ai) {
    b.ai.invuln = false;
    b.ai.phase = 2;
  }
  b.mode = 'move';
  b.modeT = 0;
  b.attackCd = 1e9;
  s.enemies = s.enemies.filter(e => e === b || e.part?.of === b.id);
  p.x = b.x - 60;
  p.y = b.y;
  return { sim, s, b };
}
const finishes = (s: Simulation['state']) => s.abilityEvents.filter(e => e.kind === 'kai_finish');

describe('Pass D4 boss-kill provenance', () => {
  it('a real auto-attack kill on the final boss raises exactly one ordinary finish; kills, phase and score count once', () => {
    const { sim, s, b } = setup('seraph', 1);
    b.hp = 1;
    const k0 = s.kills,
      d0 = s.bossesDefeated;
    s.player.attackClock = 0;
    for (let i = 0; i < 120 && b.hp > 0; i++) sim.step(DT, idle());
    expect(b.hp).toBe(0);
    const f = finishes(s);
    expect(f.length).toBe(1);
    const o = finishOf(f[0]);
    expect(o.src).toBe('auto');
    expect(o.form).toBe(1);
    expect(o.final).toBe(s.phase === 'victory');
    expect(o.major).toBe(false);
    expect(s.kills).toBe(k0 + 1);
    expect(s.bossesDefeated).toBe(d0 + 1);
    damageEnemy(s, b, 1e9, { kill: 'sig' });
    expect(finishes(s).length).toBe(1);
    expect(s.bossesDefeated).toBe(d0 + 1); // a dead boss is never killed twice
  });
  it('the killing source and the form at the hit pick the finish; only a signature / ultimate / Transcendence blow that ends the run is major', () => {
    for (const [src, form, name] of [
      ['sig', 2, 'thunderbreak'],
      ['ult', 1, 'solar_severance'],
      ['trans_final', 3, 'final_silence'],
      ['auto', 0, 'last_comet'],
      ['trans', 3, 'silent_verdict'],
    ] as const) {
      const { s, b } = setup('seraph', form);
      damageEnemy(s, b, 1e9, { kill: src });
      const o = finishOf(finishes(s)[0]);
      expect(o.src).toBe(src);
      expect(o.form).toBe(form);
      expect(finishName(o.form, o.src)).toBe(name);
      expect(o.major).toBe(o.final && src !== 'auto');
    }
  });
  it('an intermediate boss gets the short accent (not final, not major) and the run goes on', () => {
    const { s, b } = setup('warden', 2);
    damageEnemy(s, b, 1e9, { kill: 'sig' });
    const o = finishOf(finishes(s)[0]);
    expect(o.final).toBe(false);
    expect(o.major).toBe(false);
    expect(s.phase).toBe('running');
  });
  it('an unknown source (a companion, a hazard, a cast without provenance) stays an ordinary hit; another hero keeps the old events', () => {
    const a = setup('seraph', 3);
    damageEnemy(a.s, a.b, 1e9);
    expect(finishOf(finishes(a.s)[0]).src).toBe('hit');
    expect(finishOf(finishes(a.s)[0]).major).toBe(false);
    const r = setup('seraph', 0, 'ren');
    damageEnemy(r.s, r.b, 1e9);
    expect(finishes(r.s).length).toBe(0);
  });
  it('the earned ultimate carries its own provenance through its real hits', () => {
    const { sim, s, b } = setup('warden', 2);
    b.hp = 1;
    s.fam = undefined;
    s.b22.ult.unlocked = true;
    s.b22.ult.charge = ULTIMATE_RULES.max;
    sim.step(DT, idle({ sphere: true }));
    expect(s.b22.ult.act).not.toBeNull();
    for (let i = 0; i < 200 && b.hp > 0; i++) sim.step(DT, idle());
    expect(b.hp).toBe(0);
    expect(finishOf(finishes(s)[0]).src).toBe('ult');
  });
});
