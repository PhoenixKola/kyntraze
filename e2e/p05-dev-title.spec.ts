import { expect, test } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 M3 title: franchise branding on the splash and tab, Quick Play usable quickly, and the franchise Archives sheet (one row per game, Rush's vault named as Rush's). */

test('branding: the boot splash and the page title name KYNTRAZE, not one game', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('KYNTRAZE');
  expect(await page.evaluate(() => document.querySelector('meta[name=description]')?.getAttribute('content') ?? '')).toContain(
    'six original games',
  );
  const html = await (await page.request.get('/')).text();
  expect(html).toContain('<p>Six games. One living world.</p>');
  expect(html).not.toMatch(/Fracture Rush<\/p>/);
});

test('reveal: Quick Play and the utilities are opaque and usable within 1.6 s of the title appearing', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('title-screen')).toBeVisible();
  const t0 = Date.now();
  const opaque = (id: string) =>
    page.getByTestId(id).evaluate(el => {
      let o = 1;
      for (let n: Element | null = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
      return o;
    });
  await expect
    .poll(async () => Math.min(await opaque('quick-play-button'), await opaque('settings-button'), await opaque('archives-button')), {
      timeout: 1600,
      intervals: [100],
    })
    .toBeGreaterThan(0.95);
  expect(Date.now() - t0).toBeLessThan(1600);
  await page.getByTestId('quick-play-button').click();
  await expect(page.getByTestId('quick-play')).toBeVisible();
});

for (const [w, h] of [
  [1280, 720],
  [640, 360],
] as const)
  test(`archives at ${w}x${h}: one row per game, Open goes home and returns to the same row, Rush vault is labelled`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await page.getByTestId('archives-button').click();
    const sheet = page.getByTestId('archives');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('listitem')).toHaveCount(6);
    await expect(page.getByTestId('archives-open-rush')).toBeFocused();
    await expect(page.getByTestId('archives-rush-vault')).toHaveText('Rush Relic Vault');
    const box = (await sheet.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(h);
    expect(box.x + box.width).toBeLessThanOrEqual(w);
    await page.waitForTimeout(1800);
    await page.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll<HTMLImageElement>('[data-testid=archives] img')].map(i => i.decode().catch(() => undefined)),
      ),
    );
    await page.screenshot({ path: `${shotDir('title')}/archives_${w}x${h}.png` });
    await page.getByTestId('archives-open-tactics').click();
    await expect(page.getByTestId('tx-menu')).toBeVisible({ timeout: 20000 });
    await page.getByTestId('tx-back').click();
    await expect(sheet).toBeVisible();
    await expect(page.getByTestId('archives-open-tactics')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(page.getByTestId('archives-button')).toBeFocused();
    await page.getByTestId('archives-button').click();
    await page.getByTestId('archives-rush-vault').click();
    await expect(page.getByTestId('progression')).toBeVisible();
  });

for (const [w, h] of [
  [1280, 720],
  [640, 360],
] as const)
  test(`settings at ${w}x${h}: franchise skin from the title, every option names the games it reaches, nothing hides under the button`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await page.getByTestId('settings-button').click();
    const menu = page.getByTestId('settings-menu');
    await expect(menu).toHaveAttribute('data-context', 'global');
    await expect(menu).toContainText('KYNTRAZE · SHARED SETTINGS');
    await expect(page.getByTestId('settings-scope-note')).toContainText('Title · Nexus · Rush · Tactics · Legends');
    await expect(page.getByTestId('settings-scope-note')).toContainText('Convergence, Beasts and Arena');
    // the last option is reachable: focusing it scrolls the pane so it sits above the button
    const last = menu.getByRole('slider', { name: 'Interface volume' });
    await last.focus();
    const btn = (await menu.getByRole('button', { name: /save/i }).boundingBox())!,
      row = (await last.boundingBox())!;
    expect(row.y + row.height).toBeLessThanOrEqual(btn.y);
    await page.getByTestId('settings-tab-play').click();
    for (const [name, where] of [
      ['Reduced visual effects', 'Living Nexus · Rush'],
      ['Pause on focus loss', 'Fracture Rush'],
      ['Co-op split screen', 'Fracture Rush'],
    ])
      await expect(menu.locator('label', { hasText: name })).toContainText(where);
    await page.screenshot({ path: `${shotDir('title')}/settings-play_${w}x${h}.png` });
    await page.keyboard.press('Escape');
    await page.getByTestId('quick-play-button').click();
    await page.getByTestId('quick-rush').click();
    await page.getByTestId('nexus-settings').click();
    await expect(page.getByTestId('settings-menu')).toHaveAttribute('data-context', 'rush');
    await expect(page.getByTestId('settings-scope-note')).toBeVisible();
  });

for (const [w, h] of [
  [1280, 720],
  [640, 360],
] as const)
  test(`credits at ${w}x${h} say only what LICENSE-NOTICES.md records: generated art, synthesised sound, real licences, the bundled fonts`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await page.getByTestId('credits-button').click();
    const c = page.getByTestId('credits');
    await expect(c).toBeVisible();
    await expect(c).toContainText('generated with ImageGen from original prompts');
    await expect(c).toContainText('no samples or third-party recordings');
    await expect(c).toContainText('TypeScript (Apache 2.0)');
    await expect(c).toContainText('SIL Open Font License 1.1');
    await expect(c).toContainText('not cleared for commercial release');
    await expect(c).not.toContainText('finished by hand');
    await expect(c).not.toContainText('TypeScript (MIT)');
    const box = (await c.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(h);
    await c.locator('footer').scrollIntoViewIfNeeded();
    await expect(c.locator('footer code')).toBeInViewport();
    expect(await c.locator('footer code').evaluate(el => el.getClientRects().length)).toBe(1);
    await page.screenshot({ path: `${shotDir('title')}/credits_${w}x${h}.png` });
    await page.keyboard.press('Escape');
    await expect(c).toHaveCount(0);
    await expect(page.getByTestId('credits-button')).toBeFocused();
  });

test('returning to the title skips the cinematic: no curtain or bars, Quick Play usable within 0.5 s', async ({ page }) => {
  await page.goto('/');
  const title = page.getByTestId('title-screen');
  await expect(title).not.toHaveClass(/nxt-return/);
  await page.getByTestId('quick-play-button').click();
  await page.getByTestId('quick-tactics').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible({ timeout: 20000 });
  await page.getByTestId('tx-back').click();
  await expect(title).toBeVisible();
  const t0 = Date.now();
  await expect(title).toHaveClass(/nxt-return/);
  for (const sel of ['.nxt-curtain', '.nxt-bars'])
    expect(await page.locator(sel).evaluate(el => getComputedStyle(el).display)).toBe('none');
  const opaque = (id: string) =>
    page.getByTestId(id).evaluate(el => {
      let o = 1;
      for (let n: Element | null = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
      return o;
    });
  await expect
    .poll(async () => Math.min(await opaque('quick-play-button'), await opaque('enter-nexus-button'), await opaque('credits-button')), {
      timeout: 500,
      intervals: [50],
    })
    .toBeGreaterThan(0.95);
  expect(Date.now() - t0).toBeLessThan(800);
});
