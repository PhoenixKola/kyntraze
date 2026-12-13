import { expect, test, type Page } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 M6: the main inner screens of the five other games at desktop and compact size: captured for review, with no sideways overflow. */
const HOME: Record<string, string> = { tactics: 'tx-menu', legends: 'lg-title', convergence: 'cv-menu', beasts: 'bs-home', arena: 'ar-home' };
const SCREENS: [string, string, string][] = [
  ['tactics', 'tx-title-options', 'options'], ['tactics', 'tx-tab-practice', 'practice'],
  ['legends', 'lg-library-open', 'collection'], ['legends', 'lg-duel-open', 'duel'], ['legends', 'lg-champions-open', 'champions'],
  ['convergence', 'cv-play', 'setup'], ['convergence', 'cv-records-btn', 'records'], ['convergence', 'cv-compendium-btn', 'compendium'],
  ['beasts', 'bs-atlas-home', 'atlas'], ['beasts', 'bs-records', 'records'], ['beasts', 'bs-duel', 'duel'],
  ['arena', 'ar-tile-heroes', 'heroes'], ['arena', 'ar-tile-records', 'records'], ['arena', 'ar-quick', 'quick'],
];
async function open(page: Page, g: string, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h }); await page.goto('/'); await page.getByTestId('quick-play-button').click(); await page.getByTestId(`quick-${g}`).click();
  await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 30000 }); await page.waitForTimeout(1200);
}
for (const [w, h] of [[1280, 720], [640, 360]] as const) for (const [g, btn, name] of SCREENS) test(`${g} ${name} at ${w}x${h}`, async ({ page }) => {
  await open(page, g, w, h); await page.getByTestId(btn).click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${shotDir('screens')}/${g}-${name}_${w}x${h}.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
