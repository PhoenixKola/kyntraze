import type { Page } from '@playwright/test';

/** Every state the companion goes through from now until it is back at its hero's side after an Overdrive merge, read each frame inside the page so that short states are not missed. */
export async function famModesThroughMerge(page: Page, start: () => Promise<void>): Promise<string[]> {
  await page.evaluate(() => {
    const w = window as unknown as { __KYNT_QA__: { sim: () => { fam?: { mode: string } } }; __FAM_MODES__: string[] };
    const seen: string[] = (w.__FAM_MODES__ = []);
    const look = () => {
      const mode = w.__KYNT_QA__.sim().fam?.mode ?? 'none';
      if ((seen.length || mode === 'merge') && seen[seen.length - 1] !== mode) seen.push(mode);
      document.querySelector<HTMLElement>('[data-testid="level-up"] [data-testid^="upgrade-"]')?.click(); // an offer holds the run still
      if (!seen.includes('follow')) requestAnimationFrame(look);
    };
    look();
  });
  await start();
  const seen = () => page.evaluate(() => (window as unknown as { __FAM_MODES__: string[] }).__FAM_MODES__);
  await page
    .waitForFunction(() => (window as unknown as { __FAM_MODES__: string[] }).__FAM_MODES__.includes('follow'), undefined, {
      timeout: 60_000,
    })
    .catch(() => undefined);
  return seen();
}
