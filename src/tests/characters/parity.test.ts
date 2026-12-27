import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG } from '../../sim/RunConfig';
import { activateForm, formChoices } from '../../sim/FormSystem';
import type { InputState } from '../../sim/GameState';

/** Same-seed, same-input Rush runs for every shipped hero. The digest was captured on the clean pre-B64 build (git 3beee31) and is compared exactly here
 * (set PARITY_OUT to re-capture on another build). Rush digests re-captured once at Target Pass A6, whose terrain routing intentionally changes ordinary
 * foes' paths around props; with that routing switched off the previous digests matched exactly (every other engine is unchanged). Re-captured again at
 * the feel pass (Classic Rush run rhythm, new Kai basics and perfect dodge): with the rhythm off only Kai differed. Sora and Vex re-captured when
 * every hero got the perfect dodge: with it limited to Kai all four matched exactly. All re-captured when transformations
 * were made to last longer (lower Drive drain). Sora re-captured when a knockout
 * streak began to call crystals in: with countKill switched off all four matched. Normalised only by rounding to 3
 * decimals. */
const FILE = new URL('./legacy/pre-b64-rush-parity.json', import.meta.url);
const r3 = (n: number) => Math.round(n * 1000) / 1000;
function runHero(hero: string) {
  const sim = new Simulation(11, 'gloam', true, true, {
      ...NO_CONFIG,
      hero: hero as never,
      heroForm: true,
      renF2: true,
      soraF2: true,
      vexForms: [true, true],
    } as never),
    s = sim.state,
    out: unknown[] = [];
  s.player.nextXp = 1e9;
  for (let t = 0; t < 3600; t++) {
    const k = t / 60,
      input: InputState = {
        x: Math.cos(k * 0.9),
        y: Math.sin(k * 0.7),
        dash: t % 420 === 100,
        q: t % 150 === 30,
        f: false,
        beam: t % 210 === 60,
        sphere: t % 330 === 90,
        aimX: 1,
        aimY: 0,
      } as InputState;
    if (t % 600 === 280) {
      s.player.drive = 100;
      s.player.formCooldown = 0;
      s.player.form = 0;
    }
    if (t % 600 === 300) {
      const c = formChoices(s);
      if (c.length) activateForm(s, c[Math.floor(t / 600) % c.length]);
    } // the real activation path, cycling through every offered form
    sim.step(1 / 60, input);
    if (s.phase === 'upgrade') {
      if (s.upgradeOffers.length) sim.chooseUpgrade(s.upgradeOffers[0]);
      else if (s.b22.relicOffer) sim.chooseRelic(s.b22.relicOffer[0]);
      else if (s.b22.branchOffer) sim.chooseBranch(s.b22.branchOffer.a);
    }
    if (t % 150 === 149) {
      const p = s.player;
      out.push([
        t + 1,
        r3(p.x),
        r3(p.y),
        r3(p.hp),
        p.form,
        r3(p.drive),
        r3(p.formCooldown),
        r3(p.qCooldown),
        r3(p.beamCooldown),
        r3(p.sphereCooldown),
        s.kills,
        s.enemies.length,
        s.abilityEvents.length,
        s.cinema ? 1 : 0,
        s.fam ? s.fam.mode : '-',
        p.level,
        s.bossesDefeated,
        s.pickups?.length ?? 0,
        r3(p.odMeter),
        r3(p.odT),
      ]);
    }
  }
  return out;
}
describe('B64.1 same-seed parity with the pre-B64 build', () => {
  it('a 60 s scripted run (movement, abilities, forced transformations) gives identical state for Kai, Ren, Sora and Vex', () => {
    const now = Object.fromEntries(['kai', 'ren', 'sora', 'vex'].map(h => [h, runHero(h)]));
    if (process.env.PARITY_OUT) {
      writeFileSync(process.env.PARITY_OUT, JSON.stringify(now));
      return;
    }
    expect(existsSync(FILE)).toBe(true);
    const base = JSON.parse(readFileSync(FILE, 'utf8'));
    for (const h of Object.keys(now)) expect(now[h], h).toEqual(base[h]);
  }, 60000);
});
