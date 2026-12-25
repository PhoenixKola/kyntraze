import { expect, test, type Page } from '@playwright/test';
/** B64.1: the real Nexus avatar picker against 5, 8 and 12 identities (shipped four + synthetic ones from an isolated harness registry). */
const SIZES = [
  { w: 1920, h: 1080 },
  { w: 1280, h: 720 },
  { w: 960, h: 540 },
  { w: 640, h: 360 },
];
const open = async (page: Page, n: number, pick?: string) => {
  await page.goto(`/harness/roster.html?n=${n}${pick ? `&pick=${pick}` : ''}`);
  await expect(page.getByTestId('avatar-picker')).toBeVisible();
  await page.waitForTimeout(500);
};
for (const n of [5, 8, 12])
  for (const v of SIZES) {
    test(`avatar picker with ${n} identities fits at ${v.w}x${v.h}`, async ({ page }) => {
      await page.setViewportSize({ width: v.w, height: v.h });
      await open(page, n);
      await page.screenshot({ path: `test-results/b64-roster/avatar-${n}-${v.w}x${v.h}.png` });
      const box = await page.getByTestId('avatar-picker').boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(-1);
      expect(box!.y).toBeGreaterThanOrEqual(-1);
      expect(box!.x + box!.width).toBeLessThanOrEqual(v.w + 1);
      expect(box!.y + box!.height).toBeLessThanOrEqual(v.h + 1);
      const m = await page.evaluate(() => {
        const d = document.querySelector<HTMLElement>('[data-testid="avatar-picker"]')!,
          done = document.querySelector<HTMLElement>('[data-testid="avatar-done"]')!.getBoundingClientRect();
        const cards = [...document.querySelectorAll<HTMLElement>('.nxa-card')];
        const dr = d.getBoundingClientRect();
        return {
          overflowX: d.scrollWidth - d.clientWidth,
          overflowY: d.scrollHeight - d.clientHeight,
          doneIn: done.bottom <= innerHeight + 1 && done.top >= 0,
          cards: cards.length,
          clipped: cards.filter(c => {
            const r = c.getBoundingClientRect();
            return r.left < dr.left - 1 || r.right > dr.right + 1;
          }).length,
          textClipped: cards.filter(c =>
            [...c.querySelectorAll('b,em')].some(
              t => (t as HTMLElement).scrollWidth > (t as HTMLElement).clientWidth + 1 && getComputedStyle(t).textOverflow !== 'ellipsis',
            ),
          ).length,
          pager: !!document.querySelector('[data-testid="avatar-page"]'),
        };
      });
      expect(m.overflowX).toBeLessThanOrEqual(1);
      expect(m.clipped).toBe(0);
      expect(m.textClipped).toBe(0);
      expect(m.doneIn).toBe(true);
      expect(m.cards).toBe(Math.min(n, 8));
      expect(m.pager).toBe(n > 8);
      if (v.h > 420) expect(m.overflowY).toBeLessThanOrEqual(1); // below that the dialog scrolls, with its Done button pinned
    });
  }
test('12 identities: paging, keyboard reach, selection persists across pages, focus lands on the new page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 12);
  await expect(page.getByTestId('avatar-page')).toHaveText('Page 1 of 2');
  await expect(page.getByTestId('avatar-prev')).toBeDisabled();
  await page.getByTestId('avatar-next').click();
  await expect(page.getByTestId('avatar-page')).toHaveText('Page 2 of 2');
  await expect(page.getByTestId('avatar-next')).toBeDisabled();
  const pick = page.locator('.nxa-card').first();
  const id = (await pick.getAttribute('data-testid'))!;
  await pick.click();
  await expect(pick).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('avatar-prev').click();
  await expect(page.getByTestId('avatar-kai')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('avatar-next').click();
  await expect(page.getByTestId(id)).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('avatar-prev').click();
  await page.getByTestId('avatar-kai').focus();
  await page.keyboard.press('End');
  await expect(page.getByTestId('avatar-page')).toHaveText('Page 2 of 2');
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toMatch(/^avatar-crowd-6$/);
  await page.keyboard.press('Home');
  await expect(page.getByTestId('avatar-page')).toHaveText('Page 1 of 2');
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('avatar-kai');
  await page.screenshot({ path: 'test-results/b64-roster/avatar-12-keyboard.png' });
});
test('5 identities at 640x360 (baseline)', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await open(page, 5);
  await page.screenshot({ path: 'test-results/b64-roster/avatar-5-640x360.png' });
});
test('the shipped five fit one page without a pager', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, 5);
  expect(await page.locator('.nxa-card').count()).toBe(5);
  expect(await page.getByTestId('avatar-page').count()).toBe(0); // five fit one page (the compact two-row layout above four is by design)
  await page.screenshot({ path: 'test-results/b64-roster/avatar-4-1280x720.png' });
});
