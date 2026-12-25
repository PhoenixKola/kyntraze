import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
const open = async (page: Page) => {
  errors.length = 0;
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/?qa=1&unlock=all');
  await page.getByTestId('arena-sport-button').click({ timeout: 90_000 });
  await page.getByTestId('ar-quick').click();
  await page.getByTestId('ar-start').waitFor();
};
interface Hook {
  session: {
    match: {
      phase: string;
      score: number[];
      players: { x: number; y: number; energy: number; strikeCd: number }[];
      core: { x: number; y: number; vx: number; vy: number };
    };
    bots: Map<number, unknown>;
    help: boolean;
  };
}
const live = (page: Page) =>
  page.waitForFunction(() => (window as unknown as { __arena?: Hook }).__arena?.session.match.phase === 'live', undefined, {
    timeout: 60_000,
    polling: 'raf',
  });
const inside = async (page: Page, sel: string) =>
  page.locator(sel).evaluateAll(
    els =>
      els.filter(e => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1);
      }).length,
  );

test('Quick Play shows the chosen hero in full and fits every size', async ({ page }) => {
  for (const [width, height] of [
    [854, 480],
    [1024, 768],
    [1280, 720],
    [2560, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await open(page);
    await page.getByTestId('ar-hero-ren').click();
    await expect(page.locator('.am-squad .am-fig.lead')).toHaveAttribute('src', /star\/ren\.webp/);
    await page.waitForTimeout(500);
    expect(
      await inside(page, '[data-testid^=ar-hero-], [data-testid^=ar-hero-] b, [data-testid=ar-start], .am-plan'),
      `${width}x${height}`,
    ).toBe(0);
    expect(
      await page.locator('[data-testid^=ar-hero-]').evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1).length),
      `names cut at ${width}`,
    ).toBe(0);
  }
  expect(errors).toEqual([]);
});

test('a strike pressed during the recovery still moves the core, and aim help can be switched off', async ({ page }) => {
  await open(page);
  await page.getByTestId('ar-start').click();
  await live(page);
  expect(await page.evaluate(() => (window as unknown as { __arena: Hook }).__arena.session.help)).toBe(true);
  await page.mouse.move(1100, 360);
  await page.evaluate(() => {
    const s = (window as unknown as { __arena: Hook }).__arena.session,
      m = s.match;
    s.bots.clear();
    m.players.forEach((p, i) => {
      p.x = 200 + i * 60;
      p.y = 840;
    });
    Object.assign(m.players[0], { x: 740, y: 450, strikeCd: 0.12 });
    Object.assign(m.core, { x: 800, y: 450, vx: 0, vy: 0 });
  });
  await page.mouse.down();
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __arena: Hook }).__arena.session.match.core.x), { timeout: 4000 })
    .toBeGreaterThan(860);
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('tab', { name: /access/i }).click();
  await page.getByRole('switch', { name: /Light aim help/ }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __arena: Hook }).__arena.session.help)).toBe(false);
  expect(errors).toEqual([]);
});

test('two players on one screen each see their own keys', async ({ page }) => {
  await open(page);
  await page.getByRole('switch', { name: /Second player on this screen/ }).click();
  await page.getByTestId('ar-start').click();
  await live(page);
  const docks = page.getByTestId('ar-dock');
  await expect(docks).toHaveCount(2);
  await expect(docks.nth(0).locator('.arh-ab kbd')).toHaveText(['Q', 'E', 'R']);
  await expect(docks.nth(1).locator('.arh-ab kbd')).toHaveText(['K', 'L', ';']);
  expect(await inside(page, '[data-testid=ar-dock] *:not(kbd)')).toBe(0);
  expect(errors).toEqual([]);
});
