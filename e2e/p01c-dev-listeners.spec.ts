import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { report } from './p01c-run';
/* A23: JS event listeners, DOM nodes, documents and heap across repeated real Rush sessions (play, return home, retry from the results screen, local co-op).
   Labelled QA use: hp set to 0 once per retry pass to reach the results screen without waiting for a real defeat. */
type QA = { sim: () => any };
async function metrics(cdp: CDPSession) {
  await cdp.send('HeapProfiler.collectGarbage');
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  return { listeners: m.JSEventListeners, nodes: m.Nodes, documents: m.Documents, heapMB: Math.round(m.JSHeapUsedSize / 1e5) / 10 };
}
async function start(page: Page, coop?: string) {
  await page.getByTestId('nexus-heroes').click();
  if (coop) {
    await page.getByTestId('mode-open').click();
    await page.getByTestId('coop-local').click();
    await page.getByTestId(`coop-${coop}`).click();
    await page.getByTestId('mode-confirm').click();
  }
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: QA }).__KYNT_QA__));
}
async function offers(page: Page) {
  for (let i = 0; i < 8; i++) {
    const lv = page.getByTestId('level-up');
    if (!(await lv.isVisible().catch(() => false))) return;
    await page
      .locator('[data-testid^="upgrade-"]')
      .first()
      .click({ timeout: 5000 })
      .catch(() => undefined);
    await page.waitForTimeout(400);
  }
} // a level-up offer pauses the run: take the first card, as a player would
async function play(page: Page, ms: number) {
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < ms) {
    await offers(page);
    const k = ['KeyW', 'KeyD', 'KeyS', 'KeyA'][i++ % 4];
    await page.keyboard.down(k);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(500);
    await page.keyboard.up(k);
  }
}
async function home(page: Page) {
  await offers(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  await page.getByRole('button', { name: /Abandon run/i }).click();
  await page.getByTestId('abandon-yes').click();
  await expect(page.getByTestId('nexus-heroes')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
}
test('Rush listeners stay bounded across repeated sessions', async ({ page }) => {
  test.setTimeout(900_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/?seed=7&qa=1&hero=kai');
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('nexus-heroes')).toBeVisible();
  await page.waitForTimeout(1500);
  const rows: Record<string, unknown>[] = [{ at: 'menu', ...(await metrics(cdp)) }];
  for (let pass = 1; pass <= 3; pass++) {
    await start(page);
    rows.push({ at: `run${pass}+0s`, ...(await metrics(cdp)) });
    await play(page, 20_000);
    rows.push({ at: `run${pass}+20s`, ...(await metrics(cdp)) });
    await play(page, 20_000);
    rows.push({ at: `run${pass}+40s`, ...(await metrics(cdp)) });
    await home(page);
    rows.push({ at: `home${pass}`, ...(await metrics(cdp)) });
  }
  for (let pass = 1; pass <= 2; pass++) {
    // retry from the results screen (scene teardown and a new game)
    if (pass === 1) await start(page);
    else {
      await page.getByTestId('results-retry').click();
      await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
    }
    await play(page, 10_000);
    await page.evaluate(() => {
      const s = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim();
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
    }); // labelled: a real hit ends the run
    await expect(page.getByTestId('results-screen')).toBeVisible({ timeout: 30_000 });
    rows.push({ at: `results${pass}`, ...(await metrics(cdp)) });
  }
  await page.getByTestId('results-retry').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
  await home(page);
  rows.push({ at: 'home-after-retries', ...(await metrics(cdp)) });
  await start(page, 'sora');
  await play(page, 20_000);
  rows.push({ at: 'coop+20s', ...(await metrics(cdp)) });
  await home(page);
  rows.push({ at: 'home-after-coop', ...(await metrics(cdp)) });
  const docs = await page.evaluate(() => ({ frames: window.frames.length, iframes: document.querySelectorAll('iframe').length }));
  report('listeners.json', { rows, docs, errors });
  expect(errors).toEqual([]);
  const homes = rows.filter(r => String(r.at).startsWith('home')).map(r => r.listeners as number);
  expect(Math.max(...homes) - Math.min(...homes)).toBeLessThan(200);
  const inRun = rows.filter(r => /^run\d\+40s$/.test(String(r.at))).map(r => r.listeners as number);
  expect(Math.max(...inRun) - Math.min(...inRun)).toBeLessThan(400);
});
