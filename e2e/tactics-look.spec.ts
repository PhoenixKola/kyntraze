import { test, expect, type Page } from '@playwright/test';
/** Fracture Tactics first look: menu, battle stage, command rail, technique picker, timing ring. Stills in test-results/tx (gitignored). */
const mode = (page: Page, m: string) => page.waitForSelector(`[data-testid="tx-hud"][data-mode="${m}"]`, { timeout: 60000 });
test('tactics look', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: 'test-results/tx/01-menu.png' });
  await page.getByTestId('tx-card-patrol').click();
  await page.getByTestId('tx-begin').click();
  await mode(page, 'command');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/tx/02-battle.png' });
  await page.getByTestId('tx-cmd-techs').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/tx/03-techs.png' });
  await page.getByTestId('tx-tech-kai_e0').hover();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/tx/04-target.png' });
  await page.getByTestId('tx-tech-kai_e0').click();
  await mode(page, 'timing');
  await page.waitForTimeout(120);
  const probe = await page.evaluate(() => {
    const q = (window as unknown as { __TX_QA__?: { ctl: { mode: string; prompt: unknown } } }).__TX_QA__;
    return { mode: q?.ctl.mode, prompt: q?.ctl.prompt, dom: !!document.querySelector('[data-testid="tx-timing"]') };
  });
  console.log('PROBE', JSON.stringify(probe));
  await page.screenshot({ path: 'test-results/tx/05-timing.png' });
  expect(errors).toEqual([]);
});
