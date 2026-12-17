import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir } from './p07-run';
/** P07 owner reports on Astra in the real Rush scene: the V signature (Gravity Verdict) shows a build-up through its windup and pull, and the Idle keeps her feet planted. */
type S = { phase: string; cinema: unknown; hx: { act: { act: string; t: number } | null }; player: Record<string, number> };
const patch = (page: Page, f: string) => page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const act = (page: Page) => page.evaluate(() => { const s = (window as unknown as { __KYNT_QA__: { sim: () => S } }).__KYNT_QA__.sim(); return { act: s.hx.act?.act ?? null, t: s.hx.act?.t ?? 0, form: s.player.form }; });

test('Astra Verdict build-up is visible before the snap', async ({ page }) => {
  test.setTimeout(180000); const dir = shotDir('astra'); const errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) errs.push(m.text()); });
  await page.goto('/?seed=31&qa=1&unlock=all'); await page.getByTestId('play-button').click(); await page.getByTestId('nexus-heroes').click(); await page.getByTestId('hero-card-astra').click(); await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__)); await page.waitForTimeout(900);
  await patch(page, 's.player.hp = s.player.maxHp = 1e6; s.player.drive = 100; s.player.formCooldown = 0;');
  await page.screenshot({ path: join(dir, 'idle.png') });
  await page.keyboard.press('f'); await page.waitForTimeout(300); await page.keyboard.press('1');
  await page.waitForFunction(() => !(window as unknown as { __KYNT_QA__: { sim: () => S } }).__KYNT_QA__.sim().cinema, null, { timeout: 20000 }); await page.waitForTimeout(600);
  expect((await act(page)).form).toBe(1);
  await patch(page, 's.player.sigCd = 0;'); await page.keyboard.press('v');
  const seen: { act: string | null; t: number }[] = [];
  for (const ms of [120, 200, 200, 180]) { await page.waitForTimeout(ms); const a = await act(page); seen.push(a); await page.screenshot({ path: join(dir, `verdict-${seen.length}-${a.t.toFixed(2)}.png`) }); }
  expect(seen[0].act).toBe('astra:verdict');
  await page.waitForTimeout(1500);
  expect(errs).toEqual([]);
});
