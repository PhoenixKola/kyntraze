import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
/** Perfection P01: a game's lazily loaded stylesheet must never restyle another mode. Rush's Archives (shell) is captured before and after visiting each lazy game, by computed style of every element and by screenshot. */
const DIR = `test-results/p01/${process.env.P01_LABEL ?? 'run'}/css-leak`;
const HOMES: [string, string, string, string | null][] = [
  ['arena', 'arena-sport-button', 'ar-home', 'ar-back'],
  ['convergence', 'convergence-button', 'cv-menu', 'cv-back'],
  ['beasts', 'beasts-button', 'bs-home', 'bs-exit'],
  ['tactics', 'tactics-button', 'tx-menu', 'tx-back'],
  ['legends', 'legends-button', 'lg-title', null],
];
const TABS = ['mastery', 'records', 'chronicles', 'codex'];
const quick = async (page: Page, g: string) => {
  if (!(await page.getByTestId(`quick-${g}`).count())) await page.getByTestId('quick-play-button').click();
  await page.getByTestId(`quick-${g}`).click();
};
async function styles(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const root = document.querySelector('.screen') ?? document.body;
    for (const el of root.querySelectorAll('*')) {
      const c = getComputedStyle(el),
        r = el.getBoundingClientRect();
      out.push(
        `${el.tagName}.${el.className && typeof el.className === 'string' ? el.className : ''}|${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}|${c.display}|${c.position}|${c.fontSize}|${c.color}|${c.borderTopStyle}|${c.gridTemplateColumns}`,
      );
    }
    return out;
  });
}
async function archives(page: Page, tag: string) {
  const out: Record<string, string[]> = {};
  await quick(page, 'rush');
  await expect(page.getByTestId('nexus-hub')).toBeVisible({ timeout: 60000 });
  await page.getByTestId('nexus-archives').click();
  await page.waitForTimeout(600);
  for (const t of TABS) {
    await page.getByTestId(`arc-${t}`).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/${tag}-${t}.png` });
    out[t] = await styles(page);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('nexus-hub')).toBeVisible({ timeout: 10000 });
  await page.getByTestId('nexus-back').click();
  await expect(page.getByTestId('title-screen')).toBeVisible({ timeout: 30000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  return out;
}
test('no lazily loaded game stylesheet restyles the Rush Archives', async ({ page }) => {
  test.setTimeout(240000);
  mkdirSync(DIR, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({
    reducedMotion: 'reduce',
  }); /* the Archives backdrop breathes (scale), which moves its box by 1-2 px between samples */
  await page.goto('/');
  await expect(page.getByTestId('enter-nexus-button')).toBeVisible({ timeout: 60000 });
  const before = await archives(page, 'before');
  let prev = before;
  const report: Record<string, number> = {},
    step: Record<string, number> = {};
  const same = (x?: string, y?: string) => {
    if (x === y) return true;
    if (!x || !y) return false;
    const p = x.split('|'),
      q = y.split('|');
    if (p.length !== q.length || p.some((v, k) => k !== 1 && v !== q[k])) return false;
    const g = p[1].split(',').map(Number),
      h = q[1].split(',').map(Number);
    return g.every((v, k) => Math.abs(v - h[k]) <= 1);
  };
  const compare = (x: Record<string, string[]>, y: Record<string, string[]>, lines: string[]) => {
    let n = 0;
    for (const t of TABS) {
      const a = x[t],
        b = y[t];
      for (let i = 0; i < Math.max(a.length, b.length); i++)
        if (!same(a[i], b[i])) {
          n++;
          lines.push(`${t}: ${a[i]}\n    -> ${b[i]}`);
        }
    }
    return n;
  };
  for (const [g, open, home, back] of HOMES) {
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await quick(page, g);
    await expect(page.getByTestId(home)).toBeVisible({ timeout: 60000 });
    await page.waitForTimeout(500);
    void open;
    if (back) await page.getByTestId(back).first().click();
    else await page.keyboard.press('Escape');
    await expect(page.getByTestId('title-screen')).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(300);
    const after = await archives(page, `after-${g}`);
    const all: string[] = [],
      inc: string[] = [];
    report[g] = compare(before, after, all);
    step[g] = compare(prev, after, inc);
    prev = after;
    writeFileSync(`${DIR}/diff-${g}.txt`, `cumulative ${report[g]}, added by ${g} ${step[g]}\n\n${inc.join('\n')}`);
  }
  writeFileSync(`${DIR}/step.json`, JSON.stringify(step, null, 1));
  writeFileSync(`${DIR}/report.json`, JSON.stringify(report, null, 1));
  expect(report).toEqual(Object.fromEntries(HOMES.map(([g]) => [g, 0])));
});
