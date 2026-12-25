import { test, expect } from '@playwright/test';
import { report, shotDir } from './p05c-run';
/** P05 closeout C6: Convergence records empty states (fresh profile): the unlit trophy dais on Overview and the empty log on History, at three sizes. */
for (const [w, h] of [
  [1280, 720],
  [854, 480],
  [640, 360],
] as const) {
  test(`C6 records empty states at ${w}x${h}`, async ({ page }) => {
    const dir = shotDir('c6', `records-${w}`),
      errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?qa=1&seed=77');
    await page.getByTestId('convergence-button').click();
    await page.getByTestId('cv-menu').waitFor();
    await page.getByTestId('cv-records-btn').click();
    await page.getByTestId('cv-records').waitFor();
    await expect(page.getByTestId('cv-rec-empty')).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/overview.png` });
    const over = await page.evaluate(() => {
      const b = document.querySelector('.cm-body')!,
        r = b.getBoundingClientRect();
      return {
        spill: [...b.querySelectorAll('.cm-dais > *, .cm-dais li')].filter(e => {
          const q = e.getBoundingClientRect();
          return q.left < r.left - 1 || q.right > r.right + 1;
        }).length,
        scroll: b.scrollWidth > b.clientWidth + 1,
      };
    });
    await page.getByRole('tab', { name: /History/ }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${dir}/history.png` });
    report(`c6-records-${w}.json`, { over, errs });
    expect(over.spill).toBe(0);
    expect(over.scroll).toBe(false);
    expect(errs).toEqual([]);
  });
}
