import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 Convergence review films. Labelled Practice fixtures (?qa=1) place units and pick the starting form / full Bond; the fight itself is the real core battle
   played back by the real scene at 1x. P04_CV=kai,ren,sora,vex,astra,dense. Each hero set films a BASE fight (awakening during play) and a III + Bond fight (fusion). */
const PAIRS: Record<string, string> = { kai: 'wyrmling', ren: 'kit', sora: 'fledgling', vex: 'guardian', astra: 'leviathan' };
const SETS = (process.env.P04_CV ?? 'kai').split(',').filter(Boolean);
const place = async (page: Page, def: string, cell: number) => {
  await page.getByTestId(`cv-pal-${def}`).click();
  await page.getByTestId(`cv-cell-${cell}`).click();
};
async function open(page: Page) {
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
}
async function fight(page: Page, marks: Record<string, number>, name: string, frame: () => number) {
  await page.getByTestId('cv-pr-run').click();
  marks[name] = frame();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'done', { timeout: 120000 });
  await page.waitForTimeout(1500);
}
async function film(page: Page, dir: string, run: (frame: () => number) => Promise<void>) {
  let i = 0,
    done = false;
  const loop = (async () => {
    while (!done) await page.screenshot({ path: `${dir}/f-${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 72 });
  })();
  await run(() => i);
  done = true;
  await loop;
  return i;
}
for (const set of SETS)
  test(`convergence film: ${set}`, async ({ browser }) => {
    test.setTimeout(900_000);
    const dir = `${p04RunDir()}/cv-${set}`;
    mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({
      viewport: { width: 1600, height: 900 },
      recordVideo: { dir, size: { width: 1600, height: 900 } },
    });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const marks: Record<string, number> = {};
    await open(page);
    const n = await film(page, dir, async frame => {
      if (PAIRS[set]) {
        for (const [fixture, bond] of [
          ['BASE', false],
          ['III', true],
        ] as const) {
          await page.getByTestId('cv-pr-clear').click();
          await place(page, set, 38);
          await place(page, PAIRS[set], 45);
          await place(page, 'aegis', 31);
          await place(page, 'aegis', 10);
          await place(page, 'lancer', 5);
          await place(page, 'scribe', 2);
          await place(page, 'lancer', 12);
          await page.getByRole('radio', { name: fixture === 'BASE' ? 'Base' : fixture, exact: true }).click();
          if (bond) await page.getByTestId('cv-pr-bond').check();
          await fight(page, marks, `${set}-${fixture}`, frame);
          await page.getByTestId('cv-pr-reset').click();
          await page.waitForTimeout(600);
        }
      } else if (set === 'dense') {
        await page.getByTestId('cv-pr-sample').click();
        await fight(page, marks, 'sample', frame);
      }
    });
    report(`cv-${set}.json`, { frames: n, marks, errors });
    const v = page.video();
    await ctx.close();
    await v?.saveAs(`${dir}/${set}.webm`);
    await v?.delete();
    expect(errors).toEqual([]);
  });
