import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir } from './ta-run';
/** Pass A before/after captures of every surface the pass touches, same viewport and data each time (TA_TAG=before|after). */
const TAG = process.env.TA_TAG ?? 'after';
const shot = (page: Page, name: string, w = 1280) => page.screenshot({ path: join(shotDir(TAG, `${w}`), `${name}.png`) });
const patch = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);

for (const [w, h] of [
  [1920, 1080],
  [1280, 720],
  [960, 540],
  [640, 360],
] as const)
  test(`title and global utilities ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await expect(page.getByTestId('enter-nexus-button')).toBeVisible();
    await page.waitForTimeout(2600);
    await shot(page, 'title', w);
    await page.getByTestId('quick-play-button').click();
    await expect(page.getByTestId('quick-play')).toBeVisible();
    await page.waitForTimeout(700);
    await shot(page, 'quickplay', w);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-play')).toHaveCount(0);
    await page.getByTestId('settings-button').click();
    await page.waitForTimeout(700);
    await shot(page, 'settings', w);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.getByTestId('archives-button').click();
    await page.waitForTimeout(700);
    await shot(page, 'archives', w);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.getByTestId('credits-button').click();
    await expect(page.getByTestId('credits')).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, 'credits', w);
    await page.keyboard.press('Escape');
  });

test('Rush hub, menus, pause and HUD 1280x720', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/?qa=1&unlock=all&seed=22');
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('nexus-hub')).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, 'rush-hub');
  await page.getByTestId('nexus-heroes').click();
  await page.waitForTimeout(800);
  await shot(page, 'rush-heroes');
  await page.getByTestId('hero-card-kai').click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  if (await page.getByTestId('nexus-hub').isVisible()) {
    await page.getByTestId('nexus-modes').click();
    await page.waitForTimeout(800);
    await shot(page, 'rush-modes');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
  if (await page.getByTestId('nexus-hub').isVisible()) {
    await page.getByTestId('nexus-online').click();
    await page.waitForTimeout(800);
    await shot(page, 'rush-online');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('hero-card-kai').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2500);
  await patch(page, 's.player.hp = Math.round(s.player.maxHp * 0.62);');
  await page.waitForTimeout(600);
  await shot(page, 'hud-base');
  await patch(page, 's.player.drive = 100; s.player.formCooldown = 0;');
  await page.keyboard.press('f');
  await page.waitForTimeout(400);
  if (await page.getByTestId('form-selector').isVisible()) {
    await page.keyboard.down('1');
    await page.waitForTimeout(120);
    await page.keyboard.up('1');
  }
  await page.waitForFunction(
    () => !(window as unknown as { __KYNT_QA__: { sim: () => { cinema: unknown } } }).__KYNT_QA__.sim().cinema,
    null,
    { timeout: 20000 },
  );
  await page.waitForTimeout(1200);
  await shot(page, 'hud-form');
  await page.getByRole('button', { name: 'Pause game' }).click();
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, 'pause');
  await page
    .locator('[data-testid="pause-menu"] button', { hasText: /settings/i })
    .first()
    .click();
  await expect(page.getByTestId('settings-menu')).toHaveAttribute('data-context', 'rush');
  await page.waitForTimeout(400);
  await shot(page, 'pause-settings');
});

for (const [w, h] of [
  [1920, 1080],
  [960, 540],
  [640, 360],
] as const)
  test(`Rush hub, HUD and pause ${w}x${h}`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?qa=1&unlock=all&seed=22');
    await page.getByTestId('play-button').click();
    await expect(page.getByTestId('nexus-hub')).toBeVisible();
    await page.waitForTimeout(1500);
    await shot(page, 'rush-hub', w);
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('hero-card-kai').click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
    await page.waitForTimeout(2500);
    await patch(page, 's.player.hp = Math.round(s.player.maxHp * 0.62);');
    await page.waitForTimeout(600);
    await shot(page, 'hud-base', w);
    await page.evaluate(() => {
      const Q = (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__;
      const kinds = ['pursuer', 'flanker', 'bruiser', 'ranged'];
      for (let i = 0; i < 60; i++) {
        const a = i * 2.4,
          r = 140 + (i % 6) * 70;
        Q.spawn(kinds[i % 4], Math.cos(a) * r * 1.6, Math.sin(a) * r * 0.9);
      }
    });
    await page.keyboard.press('q');
    await page.waitForTimeout(1400);
    await shot(page, 'hud-combat', w);
    await page.getByRole('button', { name: 'Pause game' }).click();
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, 'pause', w);
  });
