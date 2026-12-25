import { expect, test, type Page } from '@playwright/test';
/** B63 Living Nexus: title, Quick Play, the walkable city, six physical portals and returns, save isolation, recovery. Runs on the ?qa=1 dev route (which exposes window.__nexus) except where a normal route is the point. */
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
const GAMES = ['rush', 'tactics', 'legends', 'convergence', 'beasts', 'arena'];
const city = (page: Page) => page.waitForSelector('[data-testid=nexus-city][data-ready="1"]', { timeout: 30000 });
const state = (page: Page) => page.evaluate(() => window.__nexus!.state());
const errors = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x)));
  page.on('console', m => {
    if (m.type() === 'error') e.push(m.text());
  });
  return e;
};
async function enter(page: Page, url = '/?qa=1') {
  await page.goto(url);
  await page.getByTestId('nexus-city-button').click();
  await city(page);
  await page.waitForTimeout(1300);
  if (await page.getByTestId('dialogue').count()) await page.keyboard.press('Escape');
  await expect(page.getByTestId('dialogue')).toHaveCount(0);
}
async function toPortal(page: Page, g: string) {
  await page.evaluate(a => window.__nexus!.goto(a, 'from_plaza'), g);
  await city(page);
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const r = window.__nexus!.rt;
    r.avatar.pos = [r.current.portal.spot[0], r.current.portal.spot[1] + 6];
  });
  await page.waitForTimeout(400);
}

test('title: Quick Play opens each game on its home screen and returns to the same tile', async ({ page }) => {
  const errs = errors(page);
  await page.goto('/');
  await expect(page.getByTestId('enter-nexus-button')).toBeVisible();
  for (const g of GAMES) {
    await page.getByTestId('quick-play-button').click();
    await expect(page.getByTestId('quick-play')).toBeVisible();
    await page.getByTestId(`quick-${g}`).click();
    await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 20000 });
    if (BACK[g]) await page.getByTestId(BACK[g]!).click();
    else await page.keyboard.press('Escape');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await expect(page.getByTestId('quick-play')).toBeVisible();
    await expect(page.getByTestId(`quick-${g}`)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-play')).toHaveCount(0);
  }
  expect(errs).toEqual([]);
});

test('city: walking, gate travel, all six portals and native returns', async ({ page }) => {
  // P04: measured, not padded: each portal launches its game and returns in 3.5-6.8 s (Beasts slowest, Arena 4.3 s), so the six-game tour plus the walk is ~31 s
  // even with a real GPU, against the 30 s default
  test.setTimeout(90_000);
  const errs = errors(page);
  await enter(page);
  const a = await state(page);
  await page.keyboard.down('d');
  await page.waitForTimeout(800);
  await page.keyboard.up('d');
  const b = await state(page);
  expect(b.pos[0] - a.pos[0]).toBeGreaterThan(60);
  expect(b.face).toBe('east');
  await page.evaluate(() => {
    window.__nexus!.rt.avatar.pos = [260, 690];
  });
  await page.keyboard.down('a');
  await page.waitForTimeout(1500);
  await page.keyboard.up('a');
  await city(page);
  await page.waitForTimeout(900);
  expect((await state(page)).space).toBe('rush');
  for (const g of GAMES) {
    await toPortal(page, g);
    await page.keyboard.press('e');
    await expect(page.getByTestId('launch-panel')).toBeVisible();
    await page.getByTestId('launch-primary').click();
    await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 20000 });
    if (BACK[g]) await page.getByTestId(BACK[g]!).click();
    else await page.keyboard.press('Escape');
    await city(page);
    await page.waitForTimeout(900);
    const s = await state(page);
    expect(s.space).toBe(g);
    expect(Math.hypot(s.pos[0] - (await page.evaluate(() => window.__nexus!.rt.current.portal.spot[0])), 0)).toBeLessThan(160);
  }
  expect(errs).toEqual([]);
});

test('city: Quick Play from the city returns to the quick menu and travel does not launch', async ({ page }) => {
  await enter(page);
  await page.keyboard.press('q');
  await expect(page.getByTestId('quick-play')).toBeVisible();
  await page.getByTestId('travel-beasts').click();
  await city(page);
  await page.waitForTimeout(900);
  expect((await state(page)).space).toBe('beasts');
  await expect(page.getByTestId('nexus-city')).toBeVisible();
  await page.keyboard.press('q');
  await page.getByTestId('quick-tactics').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible({ timeout: 20000 });
  await page.getByTestId('tx-back').click();
  await city(page);
  await expect(page.getByTestId('quick-play')).toBeVisible();
  await expect(page.getByTestId('quick-tactics')).toBeFocused();
  expect((await state(page)).space).toBe('beasts');
});

test('save isolation: title, walking, dialogue, travel, avatar and map leave every game save byte-identical', async ({ page }) => {
  await page.goto('/?qa=1');
  const seed = {
    'kyntraze-b00-v1-qa': '{"unlocks":{"ren":true}}',
    'kyntraze-tactics-v1-qa': '{"v":3}',
    'kyntraze-legends-v1-qa': '{"v":4}',
    'kyntraze-convergence-v1-qa': '{"v":2}',
    'kyntraze-beasts-v1-qa': 'not json',
    'kyntraze-arena-v1-qa': '{"v":1}',
  };
  await page.evaluate(s => {
    localStorage.clear();
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, seed);
  await page.reload();
  const snap = () => page.evaluate(k => Object.fromEntries(k.map(x => [x, localStorage.getItem(x)])), Object.keys(seed));
  const before = await snap();
  await page.getByTestId('nexus-city-button').click();
  await city(page);
  await page.waitForTimeout(1300);
  await page.keyboard.press('Escape');
  await page.keyboard.down('s');
  await page.waitForTimeout(500);
  await page.keyboard.up('s');
  await page.keyboard.press('m');
  await page.getByTestId('map-arena').click();
  await page.getByTestId('map-travel').click();
  await city(page);
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const r = window.__nexus!.rt;
    r.avatar.pos = [1210, 620];
  });
  await page.waitForTimeout(400);
  await page.keyboard.press('e');
  await expect(page.getByTestId('dialogue')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('c');
  await page.getByTestId('avatar-sora').click();
  await page.getByTestId('avatar-done').click();
  await page.waitForTimeout(900);
  expect(await snap()).toEqual(before);
  const nexus = await page.evaluate(() => JSON.parse(localStorage.getItem('kyntraze-nexus-v1-qa') ?? 'null'));
  expect(nexus.avatar).toBe('sora');
  expect(nexus.v).toBe(1);
});

test('avatars: all five heroes and familiars load without errors and persist', async ({ page }) => {
  const errs = errors(page);
  await enter(page);
  for (const h of ['ren', 'sora', 'vex', 'astra', 'kai']) {
    await page.keyboard.press('c');
    await page.getByTestId(`avatar-${h}`).click();
    await page.getByTestId('avatar-done').click();
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('hud-avatar')).toContainText(h, { ignoreCase: true });
  }
  await page.keyboard.press('c');
  await page.getByTestId('hide-familiar').check();
  await page.getByTestId('avatar-done').click();
  await page.reload();
  await page.getByTestId('nexus-city-button').click();
  await city(page);
  await page.waitForTimeout(900);
  const p = await page.evaluate(() => JSON.parse(localStorage.getItem('kyntraze-nexus-v1-qa')!));
  expect(p.avatar).toBe('kai');
  expect(p.prefs.hideFamiliar).toBe(true);
  expect(errs).toEqual([]);
});

test('recovery: a failed game import offers retry / reload and leaves the city usable; double activation launches once', async ({
  page,
}) => {
  await enter(page);
  await page.route(/ConvergenceRoot/, r => r.abort());
  await toPortal(page, 'convergence');
  await page.keyboard.press('e');
  await page.getByTestId('launch-primary').click();
  await expect(page.getByRole('alert')).toContainText('Could not open');
  await expect(page.getByTestId('nexus-city')).toBeVisible();
  await expect(page.getByTestId('launch-reload')).toBeVisible();
  await page.getByRole('button', { name: 'Back to the city' }).click();
  await expect(page.getByTestId('launch-panel')).toHaveCount(0);
  const a = await state(page);
  await page.keyboard.down('a');
  await page.waitForTimeout(400);
  await page.keyboard.up('a');
  expect((await state(page)).pos[0]).toBeLessThan(a.pos[0]);
  await page.unroute(/ConvergenceRoot/);
  await page.reload();
  await page.getByTestId('quick-play-button').click();
  await page.getByTestId('quick-convergence').click();
  await expect(page.getByTestId('cv-menu')).toBeVisible({ timeout: 20000 });
  await page.getByTestId('cv-back').click();
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await enter(page);
  await toPortal(page, 'arena');
  await page.keyboard.press('e');
  await page.getByTestId('launch-primary').dblclick();
  await expect(page.getByTestId('ar-home')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('ar-home')).toHaveCount(1);
});

test('reduced motion: the city loads and plays without errors', async ({ page }) => {
  const errs = errors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page);
  await page.keyboard.down('d');
  await page.waitForTimeout(500);
  await page.keyboard.up('d');
  await page.evaluate(() => window.__nexus!.goto('legends', 'from_plaza'));
  await city(page);
  await page.waitForTimeout(500);
  expect((await state(page)).space).toBe('legends');
  expect(errs).toEqual([]);
});

for (const [w, h] of [
  [1920, 1080],
  [960, 540],
  [640, 360],
  [2560, 1080],
] as const) {
  test(`city overlays fit the viewport at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await enter(page);
    for (const [key, id] of [
      ['q', 'quick-play'],
      ['m', 'world-map'],
      ['c', 'avatar-picker'],
    ] as const) {
      await page.keyboard.press(key);
      const el = page.getByTestId(id);
      await expect(el).toBeVisible();
      await page.waitForTimeout(350);
      const b = (await el.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(-0.5);
      expect(b.y).toBeGreaterThanOrEqual(-0.5);
      expect(b.x + b.width).toBeLessThanOrEqual(w + 0.5);
      expect(b.y + b.height).toBeLessThanOrEqual(h + 0.5);
      await page.keyboard.press('Escape');
      await expect(el).toHaveCount(0);
    }
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('hub-pause')).toBeVisible();
    const pb = (await page.getByTestId('hub-pause').boundingBox())!;
    expect(pb.y + pb.height).toBeLessThanOrEqual(h + 0.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
}
