import { test, expect, type Page } from '@playwright/test';
/** The built game, as a player gets it: every hero starts a run and every game opens, with no failed request, no console error and no test hook. Runs on GitHub for every push:
 *  npm run build, then PW_PROD=1 npx playwright test --project=prod prod-smoke */
const HOME: Record<string, string> = {
  rush: 'nexus-hub',
  tactics: 'tx-menu',
  legends: 'lg-title',
  convergence: 'cv-menu',
  beasts: 'bs-home',
  arena: 'ar-home',
};
function watch(page: Page): string[] {
  const bad: string[] = [];
  page.on('pageerror', e => bad.push(`pageerror ${e}`));
  page.on('console', m => {
    if (m.type() === 'error') bad.push(`console ${m.text().slice(0, 160)}`);
  });
  page.on('response', r => {
    if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`);
  });
  page.on('requestfailed', r => {
    if (r.failure()?.errorText !== 'net::ERR_ABORTED') bad.push(`failed ${r.url()}`);
  });
  return bad;
}
for (const hero of ['kai', 'ren', 'sora', 'vex', 'astra'])
  test(`${hero} starts a run, moves and attacks`, async ({ page }) => {
    const bad = watch(page);
    await page.setViewportSize({ width: 960, height: 540 });
    await page.goto('/?qa=1&seed=3&debug=hit');
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId(`hero-card-${hero}`).click();
    await page.getByTestId('start-run').click();
    await expect(page.getByTestId('hud')).toBeVisible({ timeout: 60_000 });
    await page.keyboard.down('d');
    await page.waitForTimeout(3000);
    await page.keyboard.up('d');
    await page.keyboard.press('q');
    await page.keyboard.press('e');
    await page.waitForTimeout(3000);
    await expect(page.getByTestId('run-track')).toBeVisible();
    expect(await page.evaluate(() => '__KYNT_QA__' in window)).toBe(false);
    expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith('-qa')))).toEqual([]);
    expect(bad).toEqual([]);
  });
for (const [game, home] of Object.entries(HOME))
  test(`${game} opens from Quick Play`, async ({ page }) => {
    const bad = watch(page);
    await page.goto('/');
    await page.getByTestId('quick-play-button').click();
    await page.getByTestId(`quick-${game}`).click();
    await expect(page.getByTestId(home)).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(1000);
    expect(bad).toEqual([]);
  });
