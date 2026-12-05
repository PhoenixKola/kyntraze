import { expect, test, type Page } from '@playwright/test';
/** B65: Astra in the REAL Rush scene (hero select, Phaser run, real keyboard input). */
type S = { hero: string; time: number; phase: string; cinema: unknown; hx: { act: { act: string } | null; ax?: { shards: unknown[]; orbit?: unknown; wells: unknown[] } }; player: Record<string, number>; enemies: { id: number; x: number; y: number; hp: number }[]; heroFormUnlocked: boolean; earnedStage: number };
const qa = (page: Page) => page.evaluate(() => { const s = (window as unknown as { __KYNT_QA__: { sim: () => S } }).__KYNT_QA__.sim(); return { hero: s.hero, phase: s.phase, act: s.hx.act?.act ?? null, shards: s.hx.ax?.shards.length ?? 0, orbit: !!s.hx.ax?.orbit, wells: s.hx.ax?.wells.length ?? 0, form: s.player.form, drive: s.player.drive, cinema: !!s.cinema, q: s.player.qCooldown, e: s.player.beamCooldown, r: s.player.sphereCooldown, hp: s.player.hp, x: s.player.x, y: s.player.y, od: s.player.odT, kills: (s as unknown as { kills: number }).kills }; });
async function start(page: Page, hero = 'astra') {
  await page.goto('/?seed=21&qa=1&unlock=all'); await page.getByTestId('play-button').click(); await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click(); await expect(page.getByTestId(`hero-card-${hero}`)).toHaveAttribute('aria-pressed', 'true'); await page.screenshot({ path: 'test-results/b65/heroselect.png' });
  await page.getByTestId('start-run').click(); await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__)); await page.waitForTimeout(800);
}
test('Astra is drawn and playable in the real Rush scene: movement, auto, Q, E, R, form reveal', async ({ page }) => {
  const errs: string[] = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/favicon/i.test(m.text())) errs.push(m.text()); });
  test.setTimeout(120000);
  await start(page); expect((await qa(page)).hero).toBe('astra'); await page.screenshot({ path: 'test-results/b65/run-start.png' });
  for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) { await page.keyboard.down(k); await page.waitForTimeout(450); await page.keyboard.up(k); await page.screenshot({ path: `test-results/b65/move-${k}.png` }); }
  await page.waitForTimeout(3500); await page.screenshot({ path: 'test-results/b65/auto.png' });
  await page.keyboard.press('q'); await page.waitForTimeout(250); expect((await qa(page)).act).toBe('astra:crush'); await page.screenshot({ path: 'test-results/b65/q.png' }); await page.waitForTimeout(1300);
  await page.keyboard.press('e'); await page.waitForTimeout(500); expect((await qa(page)).orbit).toBe(true); await page.screenshot({ path: 'test-results/b65/e.png' }); await page.waitForTimeout(1500);
  await page.keyboard.press('r'); await page.waitForTimeout(700); expect((await qa(page)).wells).toBeGreaterThan(0); await page.screenshot({ path: 'test-results/b65/r.png' }); await page.waitForTimeout(3000);
  await page.evaluate(() => { const s = (window as unknown as { __KYNT_QA__: { sim: () => S } }).__KYNT_QA__.sim(); s.player.drive = 100; s.player.formCooldown = 0; });
  await page.keyboard.press('f'); await page.waitForTimeout(300); const sel = await qa(page); await page.screenshot({ path: 'test-results/b65/form-select.png' });
  if (!sel.cinema) { await page.keyboard.press('1'); await page.waitForTimeout(300); }
  await page.waitForTimeout(1200); await page.screenshot({ path: 'test-results/b65/form-reveal.png' }); await page.waitForFunction(() => !(window as unknown as { __KYNT_QA__: { sim: () => S } }).__KYNT_QA__.sim().cinema, null, { timeout: 12000 });
  expect((await qa(page)).form).toBeGreaterThan(0); await page.screenshot({ path: 'test-results/b65/form1.png' });
  expect(errs).toEqual([]);
});
