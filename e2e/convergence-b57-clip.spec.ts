import { test, expect } from '@playwright/test';
/** B57 visual gate: one real-time loop at 1x (decisions, a merge, a neutral fight, a reward choice, equip, a rival fight), recorded to test-results/convergence/b57/. */
test.use({ video: { mode: 'on', size: { width: 1280, height: 720 } }, viewport: { width: 1280, height: 720 } });
test('shop, combine, fight, reward, equip and a second fight at 1x', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-play').click();
  await page.getByTestId('cv-start').click();
  await page.getByTestId('cv-trial').waitFor();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 15000 });
  await page.waitForTimeout(1800);
  await page.evaluate(async () => {
    const h = (window as unknown as { __CV_MATCH__: { match: { seats: { aether: number; shop: string[] }[] }; refresh: () => void } })
      .__CV_MATCH__;
    h.match.seats[0].aether = 14;
    h.match.seats[0].shop = ['lancer', 'lancer', 'lancer', 'cantor', 'aegis'];
    h.refresh();
  });
  await page.waitForTimeout(900);
  for (const i of [0, 1, 2]) {
    await page.getByTestId(`cv-offer-${i}`).click();
    await page.waitForTimeout(550);
  }
  await page.waitForTimeout(700);
  await page.getByTestId('cv-offer-4').click();
  await page.waitForTimeout(500);
  await page.getByTestId('cv-bench-0').locator('button').click();
  await page.getByTestId('cv-cell-45').click();
  await page.waitForTimeout(500);
  await page.getByTestId('cv-bench-0').locator('button').click();
  await page.getByTestId('cv-cell-39').click();
  await page.waitForTimeout(900);
  await page.getByTestId('cv-ready').click();
  await expect(page.getByTestId('cv-result')).toBeVisible({ timeout: 90000 });
  await page.waitForTimeout(1800);
  await page.getByTestId('cv-next').click();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 15000 });
  if (await page.getByTestId('cv-choice').count()) {
    await page.waitForTimeout(1500);
    await page.getByTestId('cv-choice-0').click();
    await page.waitForTimeout(700);
  }
  if (await page.getByTestId('cv-inv-0').count()) {
    await page.getByTestId('cv-inv-0').click();
    await page.waitForTimeout(500);
    await page.getByTestId('cv-cell-45').click();
    await page.waitForTimeout(900);
  }
  await page.getByTestId('cv-ready').click();
  await expect(page.getByTestId('cv-result')).toBeVisible({ timeout: 90000 });
  await page.waitForTimeout(1500);
  const v = page.video();
  await page.close();
  if (v) await v.saveAs('test-results/convergence/b57/clip-1280x720-1x.webm');
});
