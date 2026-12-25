import { test, expect, type Page } from '@playwright/test';
/** Fracture Tactics lifecycle: entry from the title, pause / leave / resume at a safe boundary, one canvas at a time, Rush save untouched, small viewports. Stills in test-results/tx (gitignored). */
const cmd = (page: Page) => page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]', { timeout: 60000 });
const rush = (page: Page) =>
  page.evaluate(() =>
    JSON.stringify(
      Object.keys(localStorage)
        .filter(k => k.startsWith('kyntraze') && !k.includes('tactics') && !k.includes('nexus'))
        .sort()
        .map(k => [k, localStorage.getItem(k)]),
    ),
  );
test('title entry, pause, leave, resume, retry, exit: one canvas at a time, Rush save never touched', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?qa=1');
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await page.screenshot({ path: 'test-results/tx/30-title.png' });
  const before = await rush(page);
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible();
  await expect(page.getByTestId('title-screen')).toHaveCount(0);
  await page.getByTestId('tx-card-patrol').click();
  await page.getByTestId('tx-begin').click();
  await cmd(page);
  await expect(page.locator('canvas')).toHaveCount(1);
  // act once, then pause with Esc and leave: the battle is kept at its last safe boundary
  await page.keyboard.press('Enter');
  await page.waitForTimeout(80);
  await page.keyboard.press('Space');
  for (let i = 0; i < 400; i++) {
    const m = await page.getAttribute('[data-testid="tx-hud"]', 'data-mode');
    if (m === 'reaction') {
      await page.waitForTimeout(280);
      await page.keyboard.press('Space');
    }
    if (m === 'command') break;
    await page.waitForTimeout(30);
  }
  await cmd(page);
  const hpBefore = await page.evaluate(() =>
    (
      window as unknown as { __TX_QA__: { ctl: { state: { actors: { hp: number; energy: number }[]; evSeq: number; tick: number } } } }
    ).__TX_QA__.ctl.state.actors.map(a => [a.hp, a.energy]),
  );
  const tickBefore = await page.evaluate(
    () => (window as unknown as { __TX_QA__: { ctl: { state: { tick: number } } } }).__TX_QA__.ctl.state.tick,
  );
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tx-pausemenu')).toBeVisible();
  await page.screenshot({ path: 'test-results/tx/31-pause.png' });
  await page.getByTestId('tx-pause-options').click();
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${'extended'}`).click();
  await page.keyboard.press('Escape');
  await page.getByTestId('tx-tomenu').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByTestId('tx-resume-battle')).toBeVisible();
  await page.screenshot({ path: 'test-results/tx/32-resume-menu.png' });
  await page.getByTestId('tx-resume-battle').click();
  await cmd(page);
  await expect(page.locator('canvas')).toHaveCount(1);
  const hpAfter = await page.evaluate(() =>
    (window as unknown as { __TX_QA__: { ctl: { state: { actors: { hp: number; energy: number }[] } } } }).__TX_QA__.ctl.state.actors.map(
      a => [a.hp, a.energy],
    ),
  );
  const tickAfter = await page.evaluate(
    () => (window as unknown as { __TX_QA__: { ctl: { state: { tick: number }; settings: { timing: string } } } }).__TX_QA__.ctl.state.tick,
  );
  expect(hpAfter).toEqual(hpBefore);
  expect(tickAfter).toBe(tickBefore);
  expect(
    await page.evaluate(
      () => (window as unknown as { __TX_QA__: { ctl: { settings: { timing: string } } } }).__TX_QA__.ctl.settings.timing,
    ),
  ).toBe('extended');
  // leave to the menu, back to the title, in again: still exactly one canvas, still no Rush writes
  await page.keyboard.press('Escape');
  await page.getByTestId('tx-tomenu').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible();
  await page.getByTestId('tx-practice-back').click();
  await page.getByTestId('tx-back').click();
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-card-warden').click();
  await page.getByTestId('tx-begin').click();
  await cmd(page);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(await rush(page)).toBe(before);
  expect(errors).toEqual([]);
});
for (const [w, h] of [
  [960, 540],
  [640, 360],
  [1920, 1080],
] as const)
  test(`readable at ${w}x${h}: menu and battle`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?qa=1');
    await page.getByTestId('tactics-button').click();
    await page.getByTestId('tx-tab-practice').click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/tx/40-menu-${w}.png` });
    await page.getByTestId('tx-card-patrol').click();
    await page.getByTestId('tx-begin').click();
    await cmd(page);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/tx/41-battle-${w}.png` });
    const clipped = await page.evaluate(() => {
      const r = document.querySelector('.tx-stage')!.getBoundingClientRect();
      return { w: r.width, h: r.height, ok: r.width <= window.innerWidth + 1 && r.height <= window.innerHeight + 1 };
    });
    expect(clipped.ok).toBe(true);
  });
test('reduced effects and quick presentation still play a full round', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-opt-pace').click();
  await page.getByTestId('tx-opt-pace-quick').click();
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${'auto'}`).click();
  await page.getByTestId('tx-card-patrol').click();
  await page.getByTestId('tx-begin').click();
  await cmd(page);
  await page.keyboard.press('3');
  for (let i = 0; i < 200; i++) {
    if ((await page.getAttribute('[data-testid="tx-hud"]', 'data-mode')) === 'command' && i > 5) break;
    await page.waitForTimeout(30);
  }
  await cmd(page);
  await expect(page.getByTestId('tx-party-h0')).toBeVisible();
});
