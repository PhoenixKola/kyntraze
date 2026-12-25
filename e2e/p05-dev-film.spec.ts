import { expect, test, type Browser, type Page } from '@playwright/test';
import { renameSync } from 'node:fs';
import { join } from 'node:path';
import { shotDir } from './p05-run';
/** P05 normal-speed journeys, recorded as video (1280x720 unless P05_VP). P05_TAG names the set (before / after); P05_FILM picks journeys (comma list). Fresh isolated profile per clip. */
const TAG = process.env.P05_TAG ?? 'before';
const [W, H] = (process.env.P05_VP ?? '1280x720').split('x').map(Number);
const PICK = process.env.P05_FILM?.split(',');
const want = (id: string) => !PICK || PICK.includes(id);

async function film(browser: Browser, id: string, fn: (page: Page) => Promise<void>) {
  const dir = shotDir('film', TAG);
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir, size: { width: W, height: H } } });
  const page = await ctx.newPage();
  try {
    await fn(page);
  } finally {
    const v = page.video();
    await ctx.close();
    if (v) renameSync(await v.path(), join(dir, `${id}-${W}x${H}.webm`));
  }
}
const city = (page: Page) => page.waitForSelector('[data-testid=nexus-city][data-ready="1"]', { timeout: 30000 });

test('title, Quick Play, launch and return', async ({ browser }) => {
  test.skip(!want('title'));
  test.setTimeout(180_000);
  await film(browser, 'title-quick', async page => {
    await page.goto('/');
    await expect(page.getByTestId('enter-nexus-button')).toBeVisible();
    await page.waitForTimeout(3500);
    await page.mouse.move(900, 300, { steps: 25 });
    await page.waitForTimeout(600);
    await page.mouse.move(300, 500, { steps: 25 });
    await page.waitForTimeout(600);
    await page.getByTestId('quick-play-button').hover();
    await page.waitForTimeout(400);
    await page.getByTestId('quick-play-button').click();
    await page.waitForTimeout(1200);
    for (const g of ['tactics', 'legends', 'convergence']) {
      await page.getByTestId(`quick-${g}`).hover();
      await page.waitForTimeout(500);
    }
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(400);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(400);
    await page.getByTestId('quick-legends').click();
    await expect(page.getByTestId('lg-title')).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(2500);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-play')).toBeVisible();
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    await page.getByTestId('settings-button').click();
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    await page.getByTestId('credits-button').click();
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
  });
});

test('city: enter, walk, districts, overlays, portal and return', async ({ browser }) => {
  test.skip(!want('city'));
  test.setTimeout(240_000);
  await film(browser, 'city-walk', async page => {
    await page.goto('/?qa=1');
    await page.getByTestId('nexus-city-button').click();
    await city(page);
    await page.waitForTimeout(1500);
    if (await page.getByTestId('dialogue').count()) {
      await page.waitForTimeout(1500);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(800);
      await page.keyboard.press('Escape');
    }
    for (const [k, ms] of [
      ['w', 900],
      ['d', 1100],
      ['s', 700],
      ['a', 1500],
    ] as const) {
      await page.keyboard.down(k);
      await page.waitForTimeout(ms);
      await page.keyboard.up(k);
      await page.waitForTimeout(250);
    }
    await page.keyboard.down('Shift');
    await page.keyboard.down('d');
    await page.waitForTimeout(900);
    await page.keyboard.up('d');
    await page.keyboard.up('Shift');
    await page.waitForTimeout(500);
    await page.mouse.click(640, 330);
    await page.waitForTimeout(2200);
    await page.keyboard.press('e');
    await page.waitForTimeout(2200);
    await page.keyboard.press('c');
    await page.waitForTimeout(1200);
    await page.getByTestId('avatar-astra').click();
    await page.waitForTimeout(1200);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1000);
    await page.keyboard.press('m');
    await page.waitForTimeout(1200);
    await page.getByTestId('map-beasts').click();
    await page.waitForTimeout(600);
    await page.getByTestId('map-travel').click();
    await city(page);
    await page.waitForTimeout(2000);
    for (const [k, ms] of [
      ['w', 1200],
      ['a', 800],
    ] as const) {
      await page.keyboard.down(k);
      await page.waitForTimeout(ms);
      await page.keyboard.up(k);
    }
    await page.keyboard.press('f');
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.__nexus!.goto('arena', 'from_plaza'));
    await city(page);
    await page.waitForTimeout(1600);
    await page.evaluate(() => {
      const r = window.__nexus!.rt;
      r.avatar.pos = [r.current.portal.spot[0], r.current.portal.spot[1] + 90];
    });
    await page.waitForTimeout(500);
    await page.keyboard.down('w');
    await page.waitForTimeout(700);
    await page.keyboard.up('w');
    await page.waitForTimeout(600);
    await page.keyboard.press('e');
    await page.waitForTimeout(1500);
    await page.getByTestId('launch-primary').click();
    await expect(page.getByTestId('ar-home')).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(2000);
    await page.getByTestId('ar-back').click();
    await city(page);
    await page.waitForTimeout(2500);
  });
});

test('games: every home, one deep screen each, and the way back', async ({ browser }) => {
  test.skip(!want('games'));
  test.setTimeout(300_000);
  const HOME: Record<string, string> = {
    rush: 'nexus-hub',
    tactics: 'tx-menu',
    legends: 'lg-title',
    convergence: 'cv-menu',
    beasts: 'bs-home',
    arena: 'ar-home',
  };
  const DEEP: Record<string, string> = {
    rush: 'nexus-archives',
    tactics: 'tx-tab-practice',
    legends: 'lg-champions-open',
    convergence: 'cv-compendium-btn',
    beasts: 'bs-atlas-home',
    arena: 'ar-tile-heroes',
  };
  await film(browser, 'games-tour', async page => {
    await page.goto('/');
    await expect(page.getByTestId('quick-play-button')).toBeVisible();
    await page.waitForTimeout(1500);
    for (const g of Object.keys(HOME)) {
      await page.getByTestId('quick-play-button').click();
      await page.waitForTimeout(700);
      await page.getByTestId(`quick-${g}`).hover();
      await page.waitForTimeout(400);
      await page.getByTestId(`quick-${g}`).click();
      await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 60000 });
      await page.waitForTimeout(2200);
      await page.getByTestId(DEEP[g]).click();
      await page.waitForTimeout(2600);
      const atTitle = async () =>
        (await page.getByTestId('quick-play').isVisible()) || (await page.getByTestId('title-screen').isVisible());
      for (let k = 0; k < 4 && !(await atTitle()); k++) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(1300);
      }
      if (await page.getByTestId('quick-play').isVisible()) {
        await page.waitForTimeout(500);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(600);
      }
      await expect(page.getByTestId('quick-play-button'), `back from ${g}`).toBeVisible({ timeout: 30000 });
    }
  });
});
