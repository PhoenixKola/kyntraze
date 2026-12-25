import { test, expect } from '@playwright/test';
/* P01 closeout: with Astra as the saved runner, reloading the page rendered NexusHub before Astra's Rush registration had run, read FAMILIARS.astra.name of undefined and left a blank screen. */
test('the Nexus opens after a reload with Astra as the saved runner', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/?seed=22&unlock=all');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('hero-card-astra').click();
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
  await page.goto('/?seed=22&unlock=all');
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('nexus-heroes')).toBeVisible();
  await expect(page.locator('.nx-f-facts')).toContainText('Familiar');
  expect(errors).toEqual([]);
});
