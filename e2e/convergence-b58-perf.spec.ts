import { test, expect, type Page } from '@playwright/test';
/** B58 performance: 8v8 layout fixture, frame-time percentiles with and without the awakening/fusion fixture. Video is off so recording does not distort the numbers. */
const dir = 'test-results/convergence/b58';
test.use({ viewport: { width: 1600, height: 900 }, video: 'off' });
const qa = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __CV_QA__?: { scene: { stats(): Record<string, number | boolean> } } }).__CV_QA__?.scene.stats() ?? null,
  );
async function measure(page: Page, form: 'Base' | 'III', low: boolean) {
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  if (low) {
    await page.getByTestId('cv-pause').click();
    await page.getByRole('tab', { name: 'GRAPHICS' }).click();
    await page.getByTestId('cv-opt-fx').click();
    await page.getByTestId('cv-options-back').click();
  }
  await page.getByTestId('cv-pr-stress').click();
  await page.getByRole('radio', { name: form, exact: true }).click();
  if (form !== 'Base') await page.getByTestId('cv-pr-bond').check();
  await page.getByTestId('cv-pr-run').click();
  await page.locator('[data-mode=run]').waitFor();
  await page.waitForTimeout(600);
  const frames = await page.evaluate(
    () =>
      new Promise<number[]>(res => {
        const d: number[] = [];
        let last = performance.now(),
          n = 0;
        const f = (t: number) => {
          d.push(t - last);
          last = t;
          if (++n < 300) requestAnimationFrame(f);
          else res(d);
        };
        requestAnimationFrame(f);
      }),
  );
  const s = [...frames].sort((x, y) => x - y),
    pc = (p: number) => Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] * 10) / 10;
  const st = await qa(page);
  return {
    form,
    lowEffects: low,
    frames: frames.length,
    p50: pc(0.5),
    p95: pc(0.95),
    p99: pc(0.99),
    max: Math.round(s[s.length - 1]),
    actors: st?.actors,
    fx: st?.fx,
  };
}
test('8v8 fixture frame times: base vs final form with full Bond, and reduced effects', async ({ page }) => {
  test.setTimeout(240000);
  const rows: Awaited<ReturnType<typeof measure>>[] = [];
  for (const [f, l] of [
    ['Base', false],
    ['III', false],
    ['III', true],
  ] as const)
    rows.push(await measure(page, f, l));
  const ua = await page.evaluate(() => navigator.userAgent),
    gl = await page.evaluate(() => {
      const c = document.createElement('canvas').getContext('webgl');
      const e = c?.getExtension('WEBGL_debug_renderer_info');
      return e ? c!.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });
  console.log('PERF', JSON.stringify({ rows, ua, gl }));
  await import('node:fs').then(fs => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${dir}/perf.json`, JSON.stringify({ rows, ua, gl }, null, 1));
  });
  expect(rows[1].p95).toBeLessThan(rows[0].p95 * 1.35 + 5);
});
