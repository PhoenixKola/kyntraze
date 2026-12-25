import { expect, test, type Page } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 M4: the real Nexus avatar picker against 5, 8 and 12 identities (harness/roster.html: shipped five + synthetic TEST-ONLY ones in an isolated registry; nothing published). */
const open = async (page: Page, n: number) => {
  await page.goto(`/harness/roster.html?n=${n}`);
  await expect(page.getByTestId('avatar-picker')).toBeVisible();
  await page.waitForTimeout(700);
};

for (const n of [5, 8, 12])
  for (const [w, h] of [
    [1280, 720],
    [640, 360],
  ] as const)
    test(`avatar picker, ${n} identities at ${w}x${h}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page, n);
      const pick = page.getByTestId('avatar-picker'),
        b = (await pick.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(-1);
      expect(b.y).toBeGreaterThanOrEqual(-1);
      expect(b.x + b.width).toBeLessThanOrEqual(w + 1);
      expect(b.y + b.height).toBeLessThanOrEqual(h + 1);
      await page.screenshot({ path: `${shotDir('roster')}/avatar-${n}_${w}x${h}.png` });
      // every card on the visible page has a readable name that is not cut off
      const cards = pick.locator('.nxa-card');
      const c = await cards.count();
      expect(c).toBe(Math.min(n, 8));
      const cut: string[] = [];
      for (let i = 0; i < c; i++) {
        const nm = cards.nth(i).locator('b');
        if (await nm.evaluate(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1))
          cut.push(await nm.innerText());
      }
      expect(cut).toEqual([]);
      if (n > 8) {
        await page.getByTestId('avatar-next').click();
        await expect(page.getByTestId('avatar-page')).toHaveText('Page 2 of 2');
        await expect(cards).toHaveCount(n - 8);
        await page.screenshot({ path: `${shotDir('roster')}/avatar-${n}-p2_${w}x${h}.png` });
      }
    });
