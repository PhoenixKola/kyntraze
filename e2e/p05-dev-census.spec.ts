import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { report, shotDir } from './p05-run';
/** P05 screen census: one still per reachable top-level screen and overlay, at each target viewport. P05_TAG names the set (before / after); P05_VP limits the viewports (e.g. "1280x720,640x360"). Fresh isolated browser profile: no owner save is read or written. */
const TAG = process.env.P05_TAG ?? 'before';
const ALL: [number, number][] = [
  [1920, 1080],
  [1280, 720],
  [960, 540],
  [854, 480],
  [640, 360],
];
const VPS = process.env.P05_VP ? process.env.P05_VP.split(',').map(s => s.split('x').map(Number) as [number, number]) : ALL;
const HOME: Record<string, string> = {
  rush: 'nexus-hub',
  tactics: 'tx-menu',
  legends: 'lg-title',
  convergence: 'cv-menu',
  beasts: 'bs-home',
  arena: 'ar-home',
};
const BACK: Record<string, string | null> = {
  rush: 'nexus-back',
  tactics: 'tx-back',
  legends: null,
  convergence: 'cv-back',
  beasts: 'bs-exit',
  arena: 'ar-back',
};

for (const [w, h] of VPS)
  test(`census ${w}x${h}`, async ({ page }) => {
    test.setTimeout(600_000);
    await page.setViewportSize({ width: w, height: h });
    const dir = shotDir('census', TAG, `${w}x${h}`),
      done: string[] = [],
      failed: Record<string, string> = {};
    const errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e)));
    const snap = async (id: string, settle = 500) => {
      await page.waitForTimeout(settle);
      await page.screenshot({ path: join(dir, `${id}.png`) });
      done.push(id);
    };
    const step = async (id: string, fn: () => Promise<void>) => {
      try {
        await fn();
      } catch (e) {
        failed[id] = String(e).split('\n')[0].slice(0, 200);
      }
    };
    const title = async (url = '/') => {
      await page.goto(url);
      await expect(page.getByTestId('enter-nexus-button')).toBeVisible({ timeout: 30000 });
    };
    const esc = async () => {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
    };

    await step('NX-title', async () => {
      await title();
      await snap('NX-title', 2200);
    });
    await step('NX-quick-title', async () => {
      await page.getByTestId('quick-play-button').click();
      await expect(page.getByTestId('quick-play')).toBeVisible();
      await snap('NX-quick-title', 700);
      await esc();
    });
    await step('SH-settings-title', async () => {
      await page.getByTestId('settings-button').click();
      await snap('SH-settings-title', 600);
      await esc();
    });
    await step('NX-credits', async () => {
      await page.getByTestId('credits-button').click();
      await expect(page.getByTestId('credits')).toBeVisible();
      await snap('NX-credits', 500);
      await esc();
    });
    await step('SH-archives-title', async () => {
      await title();
      await page.getByTestId('archives-button').click();
      await snap('SH-archives-title', 800);
    });

    // the city (QA route exposes travel for staging only; walking itself is filmed separately)
    await step('NX-city', async () => {
      await title('/?qa=1');
      await page.getByTestId('nexus-city-button').click();
      await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]', { timeout: 30000 });
      await page.waitForTimeout(1400);
      if (await page.getByTestId('dialogue').count()) await snap('NX-welcome', 300);
      if (await page.getByTestId('dialogue').count()) await esc();
      await snap('NX-plaza', 600);
      for (const s of ['rush', 'tactics', 'legends', 'convergence', 'beasts', 'arena']) {
        await page.evaluate(a => window.__nexus!.goto(a, 'from_plaza'), s);
        await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]');
        await snap(`NX-${s}`, 1400);
      }
      await page.evaluate(() => window.__nexus!.goto('plaza', 'start'));
      await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]');
      await page.waitForTimeout(900);
      await page.keyboard.press('m');
      await expect(page.getByTestId('world-map')).toBeVisible();
      await snap('NX-map', 600);
      await esc();
      await page.keyboard.press('c');
      await expect(page.getByTestId('avatar-picker')).toBeVisible();
      await snap('NX-avatar', 900);
      await esc();
      await page.keyboard.press('q');
      await expect(page.getByTestId('quick-play')).toBeVisible();
      await snap('NX-quick-city', 600);
      await esc();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('hub-pause')).toBeVisible();
      await snap('NX-pause', 500);
      await esc();
      await page.evaluate(() => window.__nexus!.openBonds());
      await page.waitForTimeout(900);
      await snap('NX-bonds', 600);
      await esc();
      await page.evaluate(() => window.__nexus!.goto('legends', 'from_plaza'));
      await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]');
      await page.waitForTimeout(800);
      await page.keyboard.press('m');
      await page.getByTestId('map-play').click();
      await expect(page.getByTestId('launch-panel')).toBeVisible();
      await snap('NX-launch', 600);
      await esc();
    });

    // each game's home, via title Quick Play
    for (const g of Object.keys(HOME))
      await step(`${g}-home`, async () => {
        await title();
        await page.getByTestId('quick-play-button').click();
        await page.getByTestId(`quick-${g}`).click();
        await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 30000 });
        await snap(`${g.slice(0, 2).toUpperCase()}-home`, 1800);
        if (g === 'rush')
          for (const [n, shot] of [
            ['heroes', 'RU-heroselect'],
            ['modes', 'RU-modes'],
            ['online', 'RU-online'],
            ['archives', 'RU-archives'],
            ['armory', 'RU-armory'],
            ['chronicles', 'RU-chronicles'],
          ] as const) {
            await step(shot, async () => {
              await page.getByTestId(`nexus-${n}`).click();
              await page.waitForTimeout(900);
              await snap(shot, 600);
              if (shot === 'RU-heroselect') {
                await page.getByTestId('arena-open').click();
                await page.waitForTimeout(700);
                await snap('RU-arenaselect', 500);
                await esc();
              }
              await esc();
              if (!(await page.getByTestId('nexus-hub').count())) await page.goBack().catch(() => undefined);
              await expect(page.getByTestId('nexus-hub')).toBeVisible({ timeout: 8000 });
            });
          }
        if (BACK[g])
          await page
            .getByTestId(BACK[g]!)
            .first()
            .click()
            .catch(() => undefined);
      });
    report(`census-${TAG}-${w}x${h}.json`, { done, failed, errors: errs.slice(0, 20) });
  });
