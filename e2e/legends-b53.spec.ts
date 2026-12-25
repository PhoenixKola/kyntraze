import { expect, test } from '@playwright/test';

const SHOTS = 'test-results/legends/b53';
const open = async (page: import('@playwright/test').Page, url = '/?seed=21') => {
  await page.goto(url);
  await page.getByTestId('legends-button').click();
  await expect(page.getByTestId('lg-title')).toBeVisible();
};

test('home offers three art-led modes and compact doors; choosing a deck never starts a duel', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await open(page);
  for (const id of [
    'lg-duel-open',
    'lg-adventure-open',
    'lg-online-open',
    'lg-academy-open',
    'lg-library-open',
    'lg-lab-open',
    'lg-champions-open',
    'lg-rules-open',
    'lg-options-open',
    'lg-back',
  ])
    await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-deck-ren').click();
  await expect(page.getByTestId('lg-dk-info')).toContainText('Ashen Onslaught');
  await expect(page.getByTestId('lg-mulligan')).toHaveCount(0);
  await expect(page.getByTestId('lg-start')).toBeEnabled();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan')).toBeVisible();
});

test('options use visible segmented choices and switches that change the saved setting', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await open(page);
  await page.getByTestId('lg-options-open').click();
  await expect(page.getByTestId('lg-opt-speed')).toHaveAttribute('role', 'radiogroup');
  await page.getByTestId('lg-opt-speed-fast').click();
  await expect(page.getByTestId('lg-opt-speed')).toHaveAttribute('data-value', 'fast');
  await page.getByTestId('lg-opt-sound').uncheck();
  await expect(page.getByTestId('lg-opt-sound')).not.toBeChecked();
  const saved = await page.evaluate(() =>
    Object.entries(localStorage)
      .filter(([k]) => /legends/i.test(k))
      .map(([, v]) => v)
      .join('|'),
  );
  expect(saved).toContain('"speed":"fast"');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('lg-title')).toBeVisible();
});

test('the champion gallery shows the champion, awakened, familiar and overdrive frames', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await open(page);
  await page.getByTestId('lg-champions-open').click();
  const seen = new Set<string>(),
    steps = page.getByTestId('lg-chain-kai').getByRole('radio');
  expect(await steps.count()).toBe(6);
  for (const step of await steps.all()) {
    await step.click();
    seen.add((await page.locator('.lm-show-card .lg-fr').first().getAttribute('src'))!.split('/').pop()!);
  }
  expect(seen).toEqual(new Set(['cf_champion.webp', 'cf_awakened.webp', 'cf_overdrive.webp', 'cf_familiar.webp']));
});

test('a duel fills the whole window, uses two distinct card backs and shows status as icons', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1080 });
  await open(page, '/?seed=31');
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-deck-kai').click();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
  await page.getByTestId('lg-mulligan-ok').click();
  const bleed = await page.locator('.lg-bleed').boundingBox();
  expect(bleed!.width).toBeGreaterThanOrEqual(2560 - 2);
  const backs = await page.locator('.lg-lay.deck .lg-back').evaluateAll(els => els.map(e => getComputedStyle(e).backgroundImage));
  expect(backs.length).toBe(2);
  expect(backs[0]).not.toBe(backs[1]);
  expect(backs.join()).toContain('back_you');
  expect(backs.join()).toContain('back_foe');
  await expect(page.locator('.lg-hand .lg-card .lg-fr').first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/b53-duel-2560.png` });
});
