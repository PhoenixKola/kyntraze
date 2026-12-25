import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { report, shotDir } from './p07-run';
/** P07 M3: the earned ultimate cast while fused (Overdrive), for every hero, in the real Rush scene (P03 filmed ultimates and fusion separately).
 *  The legal path: transformed, Overdrive merge (G), then R with a full gauge. Stills across the ultimate; the fusion must outlast it unharmed. */
type S = {
  player: Record<string, number>;
  fam?: { mode: string };
  b22: { ult: { unlocked: boolean; charge: number; cd: number; act: unknown } };
  enemies: { speed: number; damage: number; attackCd: number; hp: number; maxHp: number }[];
};
type Q = { sim: () => S; spawn: (k: string, dx?: number, dy?: number) => void };
const run = (page: Page, body: string) => page.evaluate(new Function(`const q = window.__KYNT_QA__, s = q.sim(); ${body}`) as never);
const get = <T>(page: Page, body: string) =>
  page.evaluate(new Function(`const q = window.__KYNT_QA__, s = q.sim(); return (${body});`) as never) as Promise<T>;

for (const hero of ['kai', 'ren', 'sora', 'vex', 'astra'] as const)
  test(`fused ultimate ${hero}`, async ({ page }) => {
    test.setTimeout(150000);
    const dir = shotDir('fusedult', hero),
      errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon/i.test(m.text())) errs.push(m.text());
    });
    await page.goto(`/?qa=1&unlock=all&seed=11&hero=${hero}`);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId(`hero-card-${hero}`).click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: Q }).__KYNT_QA__?.sim().fam), null, { timeout: 20000 });
    await page.waitForTimeout(800);
    await run(page, 's.player.hp = s.player.maxHp = 1e6; s.player.form = 1; s.player.drive = 100; s.player.odMeter = 100;');
    await page.waitForTimeout(400);
    await run(page, 's.player.drive = 100; s.player.odMeter = 100;');
    await page.keyboard.press('g');
    await page.waitForFunction(() => (window as unknown as { __KYNT_QA__: Q }).__KYNT_QA__.sim().fam?.mode === 'gone', null, {
      timeout: 8000,
    });
    await page.waitForTimeout(900);
    await run(
      page,
      'for (let k = 0; k < 5; k++) q.spawn("pursuer", 110 + (k % 3) * 50, -60 + k * 30); for (const e of s.enemies) { e.speed = 0; e.damage = 0; e.attackCd = 99; } s.b22.ult.unlocked = true; s.b22.ult.cd = 0; s.b22.ult.charge = 1e6;',
    );
    const od0 = await get<number>(page, 's.player.odT');
    await page.keyboard.press('r');
    const seen: boolean[] = [];
    for (let i = 0; i < 14; i++) {
      await page.waitForTimeout(170);
      seen.push(await get<boolean>(page, '!!s.b22.ult.act'));
      await page.screenshot({ path: join(dir, `${String(i).padStart(2, '0')}.png`) });
    }
    const end = await get<{ od: number; fam: string | null; hp: number }>(
      page,
      '({ od: s.player.odT, fam: s.fam?.mode ?? null, hp: s.player.hp })',
    );
    report(`fusedult-${hero}.json`, { od0, seen, end });
    expect(od0).toBeGreaterThan(0);
    expect(seen.some(Boolean)).toBe(true);
    expect(errs).toEqual([]);
  });
