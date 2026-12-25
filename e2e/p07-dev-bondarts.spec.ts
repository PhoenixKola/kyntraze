import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { report, shotDir } from './p07-run';
import { BOND_ARTS } from '../src/bonds/arts';
/** P07 M3: every Bond Art in the real Rush scene (P03 filmed one of ten). Each hero's companion takes its art through the dev QA hook (the run config's own field),
 *  meets three still foes and must strike them with that art; stills of the cycle per art. */
type Q = {
  sim: () => {
    run: { bondArt?: string; bond: { assist: number } };
    player: Record<string, number>;
    fam?: { mode: string; bw?: number };
    enemies: { hp: number; maxHp: number; speed: number; damage: number; attackCd: number }[];
  };
  spawn: (k: string, dx?: number, dy?: number) => void;
};
const HERO: Record<string, string> = { dragon: 'kai', fox: 'ren', phoenix: 'sora', guardian: 'vex', orvath: 'astra' };
const qa = <T>(page: Page, fn: (q: Q, arg: string) => T, arg = '') =>
  page.evaluate(([f, a]) => new Function('q', 'a', `return (${f})(q, a)`)((window as unknown as { __KYNT_QA__: Q }).__KYNT_QA__, a), [
    fn.toString(),
    arg,
  ] as const) as Promise<T>;

for (const art of BOND_ARTS)
  test(`bond art ${art.id}`, async ({ page }) => {
    test.setTimeout(120000);
    const hero = HERO[art.companion],
      dir = shotDir('bondarts', art.id),
      errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon/i.test(m.text())) errs.push(m.text());
    });
    await page.goto(`/?qa=1&unlock=all&seed=7&hero=${hero}`);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId(`hero-card-${hero}`).click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
    await page.waitForTimeout(1200);
    await qa(
      page,
      (q, id) => {
        const s = q.sim();
        s.player.hp = s.player.maxHp = 1e6;
        s.run.bondArt = id;
      },
      art.id,
    );
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__: Q }).__KYNT_QA__.sim().fam), null, { timeout: 15000 });
    const before = await qa(page, q => q.sim().run.bond.assist);
    await qa(page, q => {
      for (let k = 0; k < 3; k++) q.spawn('pursuer', 80 + k * 35, -35 + k * 35);
      for (const e of q.sim().enemies) {
        e.speed = 0;
        e.damage = 0;
        e.attackCd = 99;
        e.hp = e.maxHp = 1e5;
      }
    });
    for (let i = 0; i < 16; i++) {
      await page.waitForTimeout(160);
      await page.screenshot({ path: join(dir, `${String(i).padStart(2, '0')}.png`), clip: { x: 300, y: 150, width: 680, height: 420 } });
    }
    await page.waitForTimeout(art.cd * 1000 + 600);
    const after = await qa(page, q => {
      const s = q.sim();
      return {
        assist: s.run.bond.assist,
        art: s.run.bondArt ?? null,
        hurt: s.enemies.filter(e => e.hp < e.maxHp).length,
        mode: s.fam!.mode,
        ward: (s.fam!.bw ?? -1) > 0,
      };
    });
    report(`bondart-${art.id}.json`, { hero, before, ...after });
    expect(after.art).toBe(art.id);
    if (art.id === 'guardian_guard')
      expect(after.ward).toBe(true); // Rift Guard wards its owner instead of attacking
    else {
      expect(after.assist).toBeGreaterThan(before);
      expect(after.hurt).toBeGreaterThan(0);
    }
    expect(errs).toEqual([]);
  });
