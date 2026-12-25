import { expect, test } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 M5: Rush in-run screens (HUD, level-up, pause, results) captured from a real run at normal speed. The defeat is forced through the labelled QA hook only to reach the results screen. */
type W = { __KYNT_QA__?: { sim: () => { spawnTimer: number; player: Record<string, number>; enemies: unknown[]; nextId: number } } };
test.setTimeout(180_000);

for (const [w, h] of [
  [1280, 720],
  [640, 360],
] as const)
  test(`rush run screens at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?seed=7&qa=1');
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('start-run').click();
    await expect(page.getByTestId('hud')).toBeVisible({ timeout: 60000 });
    await page.waitForFunction(() => Boolean((window as unknown as W).__KYNT_QA__));
    const dir = shotDir('rushrun');
    let lv = false;
    for (let i = 0; i < 40 && !lv; i++) {
      await page.keyboard.down(['KeyD', 'KeyS', 'KeyA', 'KeyW'][i % 4]);
      await page.waitForTimeout(700);
      await page.keyboard.up(['KeyD', 'KeyS', 'KeyA', 'KeyW'][i % 4]);
      if (i === 6) await page.screenshot({ path: `${dir}/hud_${w}x${h}.png` });
      lv = await page.getByTestId('level-up').isVisible();
    }
    if (lv) {
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${dir}/levelup_${w}x${h}.png` });
      await page.locator('[data-testid^="upgrade-"]').first().click();
    }
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${dir}/pause_${w}x${h}.png` });
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toHaveCount(0);
    await page.evaluate(() => {
      const s = (window as unknown as W).__KYNT_QA__!.sim();
      s.player.hp = 1;
      s.player.invulnerable = 0;
      s.enemies.push({
        id: s.nextId++,
        kind: 'pursuer',
        x: s.player.x,
        y: s.player.y,
        hp: 9999,
        maxHp: 9999,
        radius: 16,
        damage: 30,
        speed: 0,
        touchCooldown: 0,
        attackCd: 99,
        aimX: 1,
        aimY: 0,
        mode: 'move',
        modeT: 1,
        stagger: 0,
      });
    }); // labelled: reach results
    await expect(page.getByTestId('results-screen')).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(1500);
    const sc = page.getByTestId('results-scroll');
    if (await sc.evaluate(el => el.scrollHeight > el.clientHeight + 4)) await expect(sc).toHaveAttribute('data-more', '1');
    await page.screenshot({ path: `${dir}/results_${w}x${h}.png` });
    await expect(page.getByTestId('results-retry')).toBeVisible();
    // leaving goes to Rush's hub, as the button says
    await page.getByRole('button', { name: /Return to hub/i }).click();
    await expect(page.getByTestId('nexus-hub')).toBeVisible({ timeout: 15000 });
  });
