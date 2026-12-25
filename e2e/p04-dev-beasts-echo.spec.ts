import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 closeout M6 film: the legendary echo reveal (pillar of light, silhouette into colour, named banner) for all five echoes, then a real trial opening.
   Evidence in test-results/p04-closeout/<run>/bs-echo/. */
type QA = { wild: (s: string, l: number) => Promise<void>; opponent: (id: string) => void };
const ECHO = (process.env.P04_ECHO ?? 'solar_wyrmling_echo,ember_kit_echo,dawn_fledgling_echo,abyssal_warden_echo,orvath_echo').split(',');
const [VW, VH] = (process.env.P04_VP ?? '1280x720').split('x').map(Number);
const talk = async (page: Page) => {
  for (
    let i = 0;
    i < 30 &&
    (await page
      .getByTestId('bs-dialogue')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await page.getByTestId('bs-dialogue').click();
    await page.waitForTimeout(200);
  }
};
const calm = (page: Page) =>
  page
    .getByTestId('bs-worldscreen')
    .isVisible()
    .then(async v => v && (await page.locator('.bs-layer').count()) === 0 && !(await page.getByTestId('bs-dialogue').isVisible()))
    .catch(() => false);

test('beasts legendary echo reveals', async ({ browser }) => {
  test.setTimeout(600_000);
  const dir = `${p04RunDir()}/bs-echo`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, recordVideo: { dir, size: { width: VW, height: VH } } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?qa=1');
  await page.evaluate(() => localStorage.removeItem('kyntraze-beasts-v1-qa'));
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-home').waitFor({ timeout: 60000 });
  await page.getByTestId('bs-new').click();
  await page.getByTestId('bs-name').fill('Tester');
  await page.getByTestId('bs-next').click();
  await page.getByTestId('starter-cinderling').click();
  await page.getByTestId('bs-start').click();
  for (let i = 0; i < 40 && !(await calm(page)); i++) {
    await talk(page);
    await page.waitForTimeout(300);
  }
  let i = 0,
    done = false;
  const marks: Record<string, number> = {},
    seen: Record<string, { banner: string; blocked: boolean; after: boolean }> = {};
  const loop = (async () => {
    while (!done) await page.screenshot({ path: `${dir}/f-${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 74 });
  })();
  for (const s of ECHO) {
    marks[s] = i;
    await page.evaluate(x => (window as unknown as { __BS_QA__: QA }).__BS_QA__.wild(x, 5), s);
    await expect(page.getByTestId('bs-echo-reveal')).toBeVisible({ timeout: 10000 });
    const banner = await page.getByTestId('bs-echo-reveal').innerText();
    const blocked = await page.getByTestId('move-0').isDisabled();
    await expect(page.getByTestId('bs-echo-reveal')).toBeHidden({ timeout: 8000 });
    const after = await page.getByTestId('move-0').isEnabled();
    seen[s] = { banner, blocked, after };
    await page.waitForTimeout(600);
    for (
      let k = 0;
      k < 20 &&
      (await page
        .getByTestId('bs-battle')
        .isVisible()
        .catch(() => false));
      k++
    ) {
      if (
        await page
          .getByTestId('act-flee')
          .isEnabled({ timeout: 400 })
          .catch(() => false)
      ) {
        await page.getByTestId('act-flee').click();
        await page.waitForTimeout(500);
        continue;
      }
      if (
        await page
          .getByTestId('result-continue')
          .isVisible()
          .catch(() => false)
      )
        break;
      if (
        await page
          .locator('.bs-switch, [data-testid^="swap-"]')
          .first()
          .isVisible()
          .catch(() => false)
      )
        break;
      await page
        .getByTestId('bs-dialogue')
        .click({ timeout: 500 })
        .catch(() => undefined);
      await page.waitForTimeout(200);
    }
    for (let k = 0; k < 30 && !(await calm(page)); k++) {
      await talk(page);
      await page
        .getByTestId('result-continue')
        .or(page.locator('.bs-layer button').last())
        .first()
        .click({ timeout: 300 })
        .catch(() => undefined);
      await page.waitForTimeout(300);
    }
  }
  marks.trial = i;
  await page.evaluate(() => (window as unknown as { __BS_QA__: QA }).__BS_QA__.opponent('trial_solar'));
  await expect(page.getByTestId('bs-echo-reveal')).toBeVisible({ timeout: 10000 });
  const trialBanner = await page.getByTestId('bs-echo-reveal').innerText();
  await page.waitForTimeout(4200);
  done = true;
  await loop;
  report('bs-echo.json', { frames: i, marks, seen, trialBanner, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/bs-echo.webm`);
  await v?.delete();
  for (const r of Object.values(seen)) {
    expect(r.blocked).toBe(true);
    expect(r.after).toBe(true);
    expect(r.banner).toMatch(/Legendary Echo/i);
  }
  expect(trialBanner).toMatch(/Solar Trial/);
  expect(errors).toEqual([]);
});
