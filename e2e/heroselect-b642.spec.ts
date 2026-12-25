import { expect, test, type Page } from '@playwright/test';
/** B64.2: the real Rush HeroSelect with 4, 5, 8 and 12 eligible heroes (the shipped five + synthetic clones; n is the total) at the four layouts. */
const SIZES = [
  { w: 1920, h: 1080 },
  { w: 1280, h: 720 },
  { w: 960, h: 540 },
  { w: 640, h: 360 },
];
const open = async (page: Page, n: number, pick?: string) => {
  await page.goto(`/harness/heroselect.html?n=${n}${pick ? `&pick=${pick}` : ''}`);
  await expect(page.getByTestId('hero-select')).toBeVisible();
  await page.waitForTimeout(600);
};
const metrics = (page: Page) =>
  page.evaluate(() => {
    const vw = innerWidth,
      vh = innerHeight,
      vis = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
    const cards = vis('[data-testid^="hero-card-"]'),
      box = (e: Element) => e.getBoundingClientRect();
    const out = (e: Element) => {
      const r = box(e);
      return r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1;
    };
    const deploy = document.querySelector('[data-testid="start-run"]'),
      back = document.querySelector(
        '[data-testid="hero-select"] button[aria-label*="Back" i], [data-testid="hero-select"] .b29-back, [data-testid="back"]',
      );
    const overlap = cards.some((a, i) =>
      cards.some(
        (b, j) =>
          i < j &&
          (() => {
            const x = box(a),
              y = box(b);
            return x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1;
          })(),
      ),
    );
    return {
      cards: cards.length,
      outside: cards.filter(out).length,
      overlap,
      deployIn: !!deploy && !out(deploy),
      pager: !!document.querySelector('[data-testid="hero-page"]'),
      docOverflowX: document.documentElement.scrollWidth - vw,
      backIn: back ? !out(back) : null,
      clippedText: cards.filter(c =>
        [...c.querySelectorAll('b,small')].some(
          t => (t as HTMLElement).scrollWidth > (t as HTMLElement).clientWidth + 1 && getComputedStyle(t).textOverflow !== 'ellipsis',
        ),
      ).length,
    };
  });
for (const n of [5, 6, 8, 12])
  for (const v of SIZES) {
    test(`hero select with ${n} heroes at ${v.w}x${v.h}`, async ({ page }) => {
      await page.setViewportSize({ width: v.w, height: v.h });
      await open(page, n);
      await page.screenshot({ path: `test-results/b64-roster/rush-${n}-${v.w}x${v.h}.png` });
      const m = await metrics(page);
      expect(m.cards).toBe(Math.min(n, 5));
      expect(m.outside).toBe(0);
      expect(m.overlap).toBe(false);
      expect(m.deployIn).toBe(true);
      expect(m.docOverflowX).toBeLessThanOrEqual(1);
      expect(m.clippedText).toBe(0);
      expect(m.pager).toBe(n > 5);
    });
  }
test('12 heroes: selection, preview, form tabs, paging, keyboard reach, focus landing and confirm', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 12);
  await expect(page.getByTestId('hero-page')).toHaveText('1 / 3');
  await expect(page.getByTestId('hero-prev')).toBeDisabled();
  await page.getByTestId('hero-next').click();
  await page.getByTestId('hero-next').click();
  await expect(page.getByTestId('hero-page')).toHaveText('3 / 3');
  await expect(page.getByTestId('hero-next')).toBeDisabled();
  const last = page.locator('[data-testid^="hero-card-"]').last();
  const id = (await last.getAttribute('data-testid'))!.replace('hero-card-', '');
  await last.click();
  await expect(last).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.hs-name h3')).not.toHaveText('KAI');
  await expect(page.getByTestId('form-f1')).toBeVisible();
  await page.getByTestId('form-f2').click();
  await expect(page.getByTestId('form-f2')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('hero-prev').click();
  await expect(page.getByTestId('hero-card-kai')).toHaveCount(0);
  await page.getByTestId('hero-prev').click();
  await expect(page.getByTestId('hero-card-kai')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('hero-next').click();
  await page.getByTestId('hero-next').click();
  await expect(page.getByTestId(`hero-card-${id}`)).toHaveAttribute('aria-pressed', 'true'); // selection persists across pages
  await page.getByTestId('hero-card-kai').count();
  await page.getByTestId('hero-prev').click();
  await page.getByTestId('hero-prev').click();
  await page.getByTestId('hero-card-kai').focus();
  await page.keyboard.press('End');
  await expect(page.getByTestId('hero-page')).toHaveText('3 / 3');
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe(`hero-card-${id}`);
  await page.keyboard.press('Home');
  await expect(page.getByTestId('hero-page')).toHaveText('1 / 3');
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('hero-card-kai');
  await page.getByTestId('hero-card-kai').click();
  await page.getByTestId('start-run').click();
  expect(await page.evaluate(() => (window as unknown as { __started?: string }).__started)).toBe('kai');
  await page.screenshot({ path: 'test-results/b64-roster/rush-12-flow.png' });
});
test('the shipped four keep the approved column (no pager)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 4);
  expect(await page.getByTestId('hero-page').count()).toBe(0);
  expect(await page.locator('.hs-roster.paged').count()).toBe(0);
});
