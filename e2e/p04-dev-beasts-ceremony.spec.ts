import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 closeout M6 film: the Resonance Binding ceremony (throw, hold, struggle beats, taken or shattered) in a real wild battle, then the evolution ceremony
   (charge, flicker, burst, rigged reveal). Evidence in test-results/p04-closeout/<run>/bs-ceremony/. */
type QA = { wild: (s: string, l: number) => Promise<void>; give: (k: string, n: number) => void; evolveLead: () => void };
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

test('beasts binding and evolution ceremonies', async ({ browser }) => {
  test.setTimeout(600_000);
  const dir = `${p04RunDir()}/bs-ceremony`;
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
  for (
    let i = 0;
    i < 40 &&
    (!(await page
      .getByTestId('bs-worldscreen')
      .isVisible()
      .catch(() => false)) ||
      (await page
        .getByTestId('bs-dialogue')
        .isVisible()
        .catch(() => false)));
    i++
  ) {
    await talk(page);
    await page.waitForTimeout(300);
  }
  await page.evaluate(() => (window as unknown as { __BS_QA__: QA }).__BS_QA__.give('seal', 12));
  await page.evaluate(() => (window as unknown as { __BS_QA__: QA }).__BS_QA__.give('seal_great', 12));
  let i = 0,
    done = false;
  const marks: Record<string, number> = {};
  const binds: { at: number; bind: string }[] = [];
  const loop = (async () => {
    while (!done) await page.screenshot({ path: `${dir}/f-${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 74 });
  })();
  marks.battle = i;
  await page.evaluate(() => (window as unknown as { __BS_QA__: QA }).__BS_QA__.wild('reedling', 7));
  await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(1500);
  const watch = setInterval(() => {
    void page
      .evaluate(() => (document.querySelector('[data-testid="stage-foe"]') as HTMLElement | null)?.dataset.bind ?? 'none')
      .then(b => {
        if (binds[binds.length - 1]?.bind !== b) binds.push({ at: i, bind: b });
      })
      .catch(() => undefined);
  }, 120);
  for (
    let turn = 0;
    turn < 60 &&
    (await page
      .getByTestId('bs-battle')
      .isVisible()
      .catch(() => false));
    turn++
  ) {
    if (
      await page
        .getByTestId('result-continue')
        .isVisible()
        .catch(() => false)
    )
      break;
    const hp = await page
      .getByTestId('foe-plate')
      .innerText({ timeout: 300 })
      .then(t => {
        const m = /(\d+)\s*\/\s*(\d+)/.exec(t);
        return m ? +m[1] / +m[2] : 1;
      })
      .catch(() => 1);
    if (
      hp > 0.55 &&
      (await page
        .getByTestId('act-brace')
        .isEnabled({ timeout: 400 })
        .catch(() => false))
    ) {
      await page.locator('[data-testid^="move-"]:not([disabled])').first().click();
      continue;
    }
    if (
      await page
        .getByTestId('act-bind')
        .isEnabled({ timeout: 400 })
        .catch(() => false)
    ) {
      await page.getByTestId('act-bind').click();
      await page.getByTestId('seal-seal_great').click();
      await page.waitForTimeout(400);
      continue;
    }
    if (
      await page
        .getByTestId('bs-flee')
        .isVisible()
        .catch(() => false)
    )
      break;
    await page
      .getByTestId('bs-dialogue')
      .click({ timeout: 600 })
      .catch(() => undefined);
    await page.waitForTimeout(150);
  }
  clearInterval(watch);
  for (
    let k = 0;
    k < 40 &&
    (!(await page
      .getByTestId('bs-worldscreen')
      .isVisible()
      .catch(() => false)) ||
      (await page.locator('.bs-layer').count()) > 0 ||
      (await page
        .getByTestId('bs-dialogue')
        .isVisible()
        .catch(() => false)));
    k++
  ) {
    await talk(page);
    await page
      .getByTestId('result-continue')
      .or(page.locator('.bs-layer button').last())
      .first()
      .click({ timeout: 300 })
      .catch(() => undefined);
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(800);
  marks.evo = i;
  await page.evaluate(() => (window as unknown as { __BS_QA__: QA }).__BS_QA__.evolveLead());
  await expect(page.getByTestId('bs-evo')).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(600);
  await page.getByTestId('evo-go').click();
  const stages: string[] = [];
  for (let k = 0; k < 60; k++) {
    const s = await page
      .getByTestId('bs-evo')
      .getAttribute('data-stage', { timeout: 500 })
      .catch(() => null);
    if (!s) break;
    if (stages[stages.length - 1] !== s) stages.push(s);
    await page.waitForTimeout(100);
  }
  marks.evoEnd = i;
  const species = await page.evaluate(() =>
    (window as unknown as { __BS_QA__: { journal: () => { team: { species: string }[] } } }).__BS_QA__.journal().team.map(c => c.species),
  );
  await page.waitForTimeout(1000);
  done = true;
  await loop;
  report('bs-ceremony.json', { frames: i, marks, binds, stages, species, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/bs-ceremony.webm`);
  await v?.delete();
  expect(binds.some(b => b.bind === 'held')).toBe(true);
  expect(stages).toEqual(expect.arrayContaining(['charge', 'morph', 'burst', 'done']));
  expect(species[0]).toBe('hearthmaw');
  expect(errors).toEqual([]);
});
