import { expect, test, type Page } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 M6: the main inner screens of the five other games at desktop and compact size: captured for review, with no sideways overflow. */
const HOME: Record<string, string> = {
  tactics: 'tx-menu',
  legends: 'lg-title',
  convergence: 'cv-menu',
  beasts: 'bs-home',
  arena: 'ar-home',
};
const SCREENS: [string, string, string][] = [
  ['tactics', 'tx-title-options', 'options'],
  ['tactics', 'tx-tab-practice', 'practice'],
  ['legends', 'lg-library-open', 'collection'],
  ['legends', 'lg-duel-open', 'duel'],
  ['legends', 'lg-champions-open', 'champions'],
  ['convergence', 'cv-play', 'setup'],
  ['convergence', 'cv-records-btn', 'records'],
  ['convergence', 'cv-compendium-btn', 'compendium'],
  ['beasts', 'bs-atlas-home', 'atlas'],
  ['beasts', 'bs-records', 'records'],
  ['beasts', 'bs-duel', 'duel'],
  ['arena', 'ar-tile-heroes', 'heroes'],
  ['arena', 'ar-tile-records', 'records'],
  ['arena', 'ar-quick', 'quick'],
];
async function open(page: Page, g: string, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(g === 'beasts' ? '/?unlock=all' : '/'); /* Beasts opens its Atlas and Records with the first journey */
  await page.getByTestId('quick-play-button').click();
  await page.getByTestId(`quick-${g}`).click();
  await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(1200);
}
for (const [w, h] of [
  [1280, 720],
  [640, 360],
] as const)
  for (const [g, btn, name] of SCREENS)
    test(`${g} ${name} at ${w}x${h}`, async ({ page }) => {
      await open(page, g, w, h);
      await page.getByTestId(btn).click();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${shotDir('screens')}/${g}-${name}_${w}x${h}.png` });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
for (const [w, h] of [
  [1280, 720],
  [854, 480],
  [640, 360],
] as const)
  test(`convergence compendium keeps names, header and details whole at ${w}x${h}`, async ({ page }) => {
    await open(page, 'convergence', w, h);
    await page.getByTestId('cv-compendium-btn').click();
    await expect(page.getByTestId('cv-compendium')).toBeVisible();
    await page.waitForTimeout(700);
    const m = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect(),
        cell = document.querySelector('[data-testid="cv-unit-kai"]')!,
        unit = document.querySelector('.cm-unit')!,
        nm = unit.querySelector('h2')!;
      const comp = document.querySelector('[data-testid="cv-compendium"]')!.getBoundingClientRect();
      const wall = document.querySelector('.cm-wall')!.getBoundingClientRect(),
        faces = [...document.querySelectorAll('.cm-wall .tiers button')].map(b => b.getBoundingClientRect().right - wall.right);
      return {
        cellH: cell.getBoundingClientRect().height,
        nmBottom: nm.getBoundingClientRect().bottom - unit.getBoundingClientRect().bottom,
        search: r('[data-testid="cv-comp-search"]').right - comp.right,
        count: r('[data-testid="cv-comp-count"]').right - comp.right,
        side: r('[data-testid="cv-comp-detail"]').height,
        faces: faces.length ? Math.max(...faces) : -1,
      };
    });
    expect(m.cellH).toBeGreaterThanOrEqual(24);
    expect(m.nmBottom).toBeLessThanOrEqual(0);
    expect(m.search).toBeLessThanOrEqual(0);
    expect(m.count).toBeLessThanOrEqual(0);
    expect(m.side).toBeGreaterThanOrEqual(150);
    expect(m.faces).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${shotDir('screens')}/convergence-compendium-check_${w}x${h}.png` });
  });
for (const [w, h] of [
  [1280, 720],
  [640, 360],
] as const)
  test(`arena records club card is not covered at ${w}x${h}`, async ({ page }) => {
    await open(page, 'arena', w, h);
    await page.getByTestId('ar-tile-records').click();
    await expect(page.getByTestId('ar-records')).toBeVisible();
    const o = await page.evaluate(() => {
      const a = document.querySelector('.am-club')!.getBoundingClientRect(),
        b = document.querySelector('.am-hist')!.getBoundingClientRect();
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left),
        oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return { overlap: ox > 0 && oy > 0, heroH: a.height };
    });
    expect(o.overlap).toBe(false);
    expect(o.heroH).toBeGreaterThanOrEqual(60);
  });
