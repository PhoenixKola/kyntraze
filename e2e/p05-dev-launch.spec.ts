import { expect, test, type Page, type Route } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 D12: one cancellable launch transaction for title and city Quick Play, plus the neutral fault screen around each game root. */
const city = (page: Page) => page.waitForSelector('[data-testid=nexus-city][data-ready="1"]', { timeout: 30000 });
const hold = (ms: number) => async (r: Route) => {
  await new Promise(res => setTimeout(res, ms));
  await r.continue().catch(() => {});
};
async function enterCity(page: Page) {
  await page.goto('/?qa=1');
  await page.getByTestId('nexus-city-button').click();
  await city(page);
  await page.waitForTimeout(1300);
  if (await page.getByTestId('dialogue').count()) await page.keyboard.press('Escape');
  await expect(page.getByTestId('dialogue')).toHaveCount(0);
}
async function openTitleQuick(page: Page) {
  await page.goto('/');
  await page.getByTestId('quick-play-button').click();
  await expect(page.getByTestId('quick-play')).toBeVisible();
}

test('title Quick Play: a failed download shows a plain inline error, keeps the tiles usable, and "Try again" reloads and opens the same game', async ({
  page,
}) => {
  await page.route(/tactics\/ui\/TacticsRoot/, r => r.abort());
  await openTitleQuick(page);
  await page.getByTestId('quick-tactics').click();
  const alert = page.getByTestId('quick-play').getByRole('alert');
  await expect(alert).toContainText('Could not open Fracture Tactics');
  await expect(alert).toContainText('files could not be downloaded');
  await expect(alert).not.toContainText('dynamically imported');
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await expect(page.getByTestId('quick-arena')).not.toHaveAttribute('aria-disabled', 'true');
  await page.screenshot({ path: `${shotDir('launch')}/title-quick-failed.png` });
  await page.unroute(/tactics\/ui\/TacticsRoot/);
  await page.getByTestId('quick-retry').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible({ timeout: 20000 });
});

test("title QA shortcut: a failed download is not silent; it opens that game's Quick Play tile with the same error and Retry (P07 M1)", async ({
  page,
}) => {
  await page.route(/legends\/ui\/LegendsRoot/, r => r.abort());
  await page.goto('/?qa=1');
  await page.getByTestId('legends-button').click();
  const alert = page.getByTestId('quick-play').getByRole('alert');
  await expect(alert).toContainText('Could not open Fracture Legends');
  await expect(alert).toContainText('files could not be downloaded');
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await page.unroute(/legends\/ui\/LegendsRoot/);
  await page.getByTestId('quick-retry').click();
  await expect(page).toHaveURL(/qa=1/);
  await expect(page.locator('[data-testid^="lg-"]').first()).toBeVisible({ timeout: 30000 });
});

test('title Quick Play: while one game opens the tile says so, the others refuse, and only that game launches', async ({ page }) => {
  await page.route(/arena\/ui\/ArenaRoot/, hold(1500));
  await openTitleQuick(page);
  await page.getByTestId('quick-arena').click();
  await expect(page.getByTestId('quick-arena')).toContainText('Opening');
  await expect(page.getByTestId('quick-tactics')).toHaveAttribute('aria-disabled', 'true');
  await page.screenshot({ path: `${shotDir('launch')}/title-quick-opening.png` });
  await page.getByTestId('quick-tactics').click({ force: true });
  await page.getByTestId('quick-arena').click({ force: true });
  await expect(page.getByTestId('ar-home')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('ar-home')).toHaveCount(1);
  await expect(page.getByTestId('tx-menu')).toHaveCount(0);
});

test('title Quick Play: closing the dialog while a game loads cancels the launch', async ({ page }) => {
  await page.route(/convergence\/ui\/ConvergenceRoot/, hold(1800));
  await openTitleQuick(page);
  await page.getByTestId('quick-convergence').click();
  await expect(page.getByTestId('quick-convergence')).toContainText('Opening');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('quick-play')).toHaveCount(0);
  await page.waitForTimeout(3000);
  await expect(page.getByTestId('cv-menu')).toHaveCount(0);
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await page.getByTestId('quick-play-button').click();
  await page.getByTestId('quick-arena').click();
  await expect(page.getByTestId('ar-home')).toBeVisible({ timeout: 20000 });
});

test('city Quick Play: failure keeps the city, retry relaunches the attempted game, a double click launches once', async ({ page }) => {
  await enterCity(page);
  await page.route(/beasts\/ui\/BeastsRoot/, r => r.abort());
  await page.keyboard.press('q');
  await expect(page.getByTestId('quick-play')).toBeVisible();
  await page.getByTestId('quick-beasts').click();
  const alert = page.getByTestId('quick-play').getByRole('alert');
  await expect(alert).toContainText('Could not open Fracture Beasts');
  await expect(page.getByTestId('nexus-city')).toBeVisible();
  await page.screenshot({ path: `${shotDir('launch')}/city-quick-failed.png` });
  await page.unroute(/beasts\/ui\/BeastsRoot/);
  await page.getByTestId('quick-retry').click();
  await expect(page.getByTestId('bs-home')).toBeVisible({ timeout: 20000 });
  await page.getByTestId('bs-exit').click();
  await city(page);
  await expect(page.getByTestId('quick-play')).toBeVisible();
  await expect(page.getByTestId('quick-beasts')).toBeFocused();
  await page.getByTestId('quick-arena').dblclick();
  await expect(page.getByTestId('ar-home')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('ar-home')).toHaveCount(1);
});

test('a game that crashes while rendering shows the neutral fault screen and returns to where the player came from', async ({ page }) => {
  page.on('pageerror', () => {});
  await page.route(/convergence\/ui\/ConvergenceRoot\.tsx/, r =>
    r.fulfill({
      contentType: 'application/javascript',
      body: "export default function ConvergenceRoot() { throw new Error('p05 simulated render fault'); }",
    }),
  );
  await openTitleQuick(page);
  await page.getByTestId('quick-convergence').click();
  const fault = page.getByTestId('mode-fault');
  await expect(fault).toBeVisible({ timeout: 20000 });
  await expect(fault).toContainText('Fracture Convergence');
  await expect(page.getByTestId('mode-fault-back')).toBeFocused();
  await page.screenshot({ path: `${shotDir('launch')}/mode-fault.png` });
  await expect(page.getByTestId('mode-fault-back')).toHaveText(/Back to the title/);
  await page.getByTestId('mode-fault-back').click();
  await expect(page.getByTestId('title-screen')).toBeVisible();
});
