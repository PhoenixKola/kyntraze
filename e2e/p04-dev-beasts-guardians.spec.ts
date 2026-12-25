import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 closeout M6 film: every guardian battle played for real with a strong lead: each guardian team creature is checked to render as a skinned rig
   (canvas), signature effects are recorded, and the fight is played to the result. Evidence in test-results/p04-closeout/<run>/bs-guardians/. */
type QA = { lead: (s: string, l: number) => Promise<void>; opponent: (id: string) => void };
const GUARDS = (
  process.env.P04_GUARDS ??
  'academy_moss,guardian_canopy,guardian_ashen,guardian_basin,guardian_spire,guardian_quarry,guardian_rift,heart_avatar,heart_seraph'
).split(',');
const talk = async (page: Page) => {
  for (
    let i = 0;
    i < 40 &&
    (await page
      .getByTestId('bs-dialogue')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await page.getByTestId('bs-dialogue').click();
    await page.waitForTimeout(180);
  }
};
const calm = (page: Page) =>
  page
    .getByTestId('bs-worldscreen')
    .isVisible()
    .then(async v => v && (await page.locator('.bs-layer, .bs-evo').count()) === 0 && !(await page.getByTestId('bs-dialogue').isVisible()))
    .catch(() => false);

test('beasts guardian battles', async ({ browser }) => {
  test.setTimeout(1_800_000);
  const dir = `${p04RunDir()}/bs-guardians`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir, size: { width: 1280, height: 720 } },
  });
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
    foes: Record<string, string[]> = {},
    sigs: Record<string, string[]> = {},
    results: Record<string, string> = {};
  const loop = (async () => {
    while (!done) await page.screenshot({ path: `${dir}/f-${String(i++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 70 });
  })();
  for (const g of GUARDS) {
    await page.evaluate(() => (window as unknown as { __BS_QA__: QA }).__BS_QA__.lead('solcrest', 80));
    await page.evaluate(x => (window as unknown as { __BS_QA__: QA }).__BS_QA__.opponent(x), g);
    await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
    marks[g] = i;
    foes[g] = [];
    sigs[g] = [];
    for (
      let t = 0;
      t < 80 &&
      (await page
        .getByTestId('bs-battle')
        .isVisible()
        .catch(() => false));
      t++
    ) {
      const seen = await page.evaluate(() => {
        const f = document.querySelector('[data-testid="stage-foe"] .bs-fighter') as HTMLElement | null;
        const s = [...document.querySelectorAll('.fx-sig')].map(e => [...e.classList].find(c => c.startsWith('sig-')) ?? '');
        return { f: f ? `${f.getAttribute('aria-label') ?? (f as HTMLImageElement).alt}:${f.tagName}` : '', s };
      });
      if (seen.f && !foes[g].includes(seen.f)) foes[g].push(seen.f);
      for (const s of seen.s) if (s && !sigs[g].includes(s)) sigs[g].push(s);
      if (
        await page
          .getByTestId('result-continue')
          .isVisible()
          .catch(() => false)
      )
        break;
      if (
        await page
          .getByTestId('act-brace')
          .isEnabled()
          .catch(() => false)
      ) {
        const mv = page.locator('[data-testid^="move-"]:not([disabled])');
        if (await mv.count())
          await mv
            .last()
            .click({ timeout: 2000 })
            .catch(() => undefined);
        else
          await page
            .getByTestId('act-brace')
            .click({ timeout: 2000 })
            .catch(() => undefined);
        await page.waitForTimeout(300);
        continue;
      }
      await page
        .locator('.bs-layer button')
        .first()
        .click({ timeout: 200 })
        .catch(() => undefined);
      await page.waitForTimeout(250);
    }
    results[g] = await page
      .locator('.bs-layer h2')
      .first()
      .innerText({ timeout: 8000 })
      .catch(() => '?');
    for (let k = 0; k < 60 && !(await calm(page)); k++) {
      await talk(page);
      await page
        .getByTestId('result-continue')
        .or(page.getByTestId('evo-wait'))
        .or(page.locator('.bs-layer button').last())
        .first()
        .click({ timeout: 300 })
        .catch(() => undefined);
      await page.waitForTimeout(250);
    }
  }
  done = true;
  await loop;
  report('bs-guardians.json', { frames: i, marks, foes, sigs, results, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/bs-guardians.webm`);
  await v?.delete();
  for (const [g, list] of Object.entries(foes)) {
    expect(list.length, g).toBeGreaterThan(0);
    for (const f of list) expect(f, `${g} ${f}`).toMatch(/:CANVAS$/);
  }
  expect(errors).toEqual([]);
});
