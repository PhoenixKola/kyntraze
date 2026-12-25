import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
/** Perfection P01: computed style of every element on shell, Tactics and Legends screens, saved per label so a cascade-order change (eager to lazy CSS) can be diffed. */
const DIR = `test-results/p01/${process.env.P01_LABEL ?? 'run'}/mode-styles`;
const quick = async (page: Page, g: string) => {
  if (!(await page.getByTestId(`quick-${g}`).count())) await page.getByTestId('quick-play-button').click();
  await page.getByTestId(`quick-${g}`).click();
};
const styles = (page: Page) =>
  page.evaluate(() =>
    [...document.body.querySelectorAll('*')]
      .filter(el => !el.closest('canvas'))
      .map(el => {
        const c = getComputedStyle(el),
          r = el.getBoundingClientRect();
        return `${el.tagName}.${typeof el.className === 'string' ? el.className : ''}|${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}|${c.display}|${c.position}|${c.fontSize}|${c.fontWeight}|${c.color}|${c.backgroundColor}|${c.opacity}|${c.borderTopWidth} ${c.borderTopStyle} ${c.borderTopColor}|${c.padding}|${c.margin}|${c.gridTemplateColumns}|${c.textTransform}|${c.letterSpacing}`;
      }),
  );

test('capture shell, Tactics and Legends computed styles', async ({ page }) => {
  test.setTimeout(300000);
  mkdirSync(DIR, { recursive: true });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 720 });
  const out: Record<string, string[]> = {};
  const snap = async (name: string) => {
    await page.waitForTimeout(900);
    out[name] = await styles(page);
    await page.screenshot({ path: `${DIR}/${name}.png` });
  };
  await page.goto('/');
  await expect(page.getByTestId('enter-nexus-button')).toBeVisible({ timeout: 60000 });
  await snap('title');
  await quick(page, 'tactics');
  await expect(page.getByTestId('tx-menu')).toBeVisible({ timeout: 60000 });
  await snap('tactics-home');
  await page.getByTestId('tx-title-options').click();
  await expect(page.getByTestId('tx-options-done')).toBeVisible();
  await snap('tactics-options');
  await page.getByTestId('tx-options-done').click();
  await page.getByTestId('tx-tab-practice').click();
  await snap('tactics-practice');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  if (!(await page.getByTestId('tx-menu').isVisible()))
    await page
      .getByTestId('tx-back')
      .first()
      .click()
      .catch(() => undefined);
  await page.getByTestId('tx-back').first().click();
  await expect(page.getByTestId('title-screen')).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(300);
  await quick(page, 'legends');
  await expect(page.getByTestId('lg-title')).toBeVisible({ timeout: 60000 });
  await snap('legends-home');
  await page.getByTestId('lg-options-open').click();
  await snap('legends-options');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('title-screen')).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(300);
  await quick(page, 'rush');
  await expect(page.getByTestId('nexus-hub')).toBeVisible({ timeout: 60000 });
  await snap('rush-hub');
  writeFileSync(`${DIR}/styles.json`, JSON.stringify(out));
  for (const [k, v] of Object.entries(out)) expect(v.length, k).toBeGreaterThan(5);
});
