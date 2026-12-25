import { test, expect } from '@playwright/test';
/** B56 visual gate: one real-time round at 1x, recorded to test-results/convergence/b56/. */
test.use({ video: { mode: 'on', size: { width: 1280, height: 720 } }, viewport: { width: 1280, height: 720 } });
test('one real-time round at 1x is recorded', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-play').click();
  await page.getByTestId('cv-start').click();
  await page.getByTestId('cv-trial').waitFor();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 15000 });
  await page.getByTestId('cv-offer-0').click();
  await page.getByTestId('cv-offer-1').click();
  await page.waitForTimeout(500);
  for (const c of [45, 38]) {
    const b = page.getByTestId('cv-bench-0').locator('button');
    if (await b.count()) {
      await b.click();
      await page.getByTestId(`cv-cell-${c}`).click();
    }
  }
  await page.getByTestId('cv-ready').click();
  await expect(page.getByTestId('cv-result')).toBeVisible({ timeout: 90000 });
  await page.waitForTimeout(1500);
  const v = page.video();
  await page.close();
  if (v) await v.saveAs('test-results/convergence/b56/clip-1280x720-1x.webm');
});
