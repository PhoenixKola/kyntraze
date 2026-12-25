import { expect, test, type Page } from '@playwright/test';
/** B67 Fracture Nemesis in the real Rush scene: Rival Hunt entry, intro, telegraphs, phases, nameplate. Screenshots land in test-results/b67 (gitignored). */
type Q = {
  sim: () => {
    time: number;
    phase: string;
    hero: string;
    enemies: { kind: string; x: number; y: number; hp: number; maxHp: number; mode: string; ex?: Record<string, number> }[];
    hazards: unknown[];
    nem?: { stages: number; clashes: number } | null;
    player: Record<string, number>;
  };
};
const q = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __KYNT_QA__: Q }).__KYNT_QA__.sim();
    const r = s.enemies.find(e => e.hp > 0 && ['vaelor', 'ilyra', 'draeven'].includes(e.kind));
    return {
      time: s.time,
      phase: s.phase,
      rival: r
        ? {
            kind: r.kind,
            hp: r.hp,
            maxHp: r.maxHp,
            mode: r.mode,
            stage: r.ex?.stage,
            mv: r.ex?.mv,
            cm: r.ex?.cm,
            fuse: r.ex?.fuse,
            x: r.x,
            y: r.y,
          }
        : null,
      hz: s.hazards.length,
      px: s.player.x,
      py: s.player.y,
    };
  });
const patch = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const near = (page: Page) =>
  patch(
    page,
    "const r = s.enemies.find(e => ['vaelor','ilyra','draeven'].includes(e.kind) && e.hp > 0); if (r) { r.x = s.player.x + 190; r.y = s.player.y - 30; }",
  );
const start = async (page: Page, rival: string, tier = 'standard') => {
  await page.goto('/?seed=67&qa=1&unlock=all');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId('mode-rival_hunt').click();
  await page.getByTestId(`rival-${rival}`).click();
  await page.getByTestId(`tier-${tier}`).click();
  await page.screenshot({ path: `test-results/b67/select-${rival}-${tier}.png` });
  await page.getByTestId('mode-confirm').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
};
for (const rival of ['vaelor', 'ilyra', 'draeven']) {
  test(`${rival}: warm-up, intro, duel, phases`, async ({ page }) => {
    test.setTimeout(150_000); // the phase sweep alone may watch the duel for 40 s
    const errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|404/i.test(m.text())) errs.push(m.text());
    });
    await start(page, rival);
    await page.waitForTimeout(1200);
    await patch(page, 's.player.hp = s.player.maxHp = 1e6;');
    await patch(page, 's.time = Math.max(s.time, 44.2);');
    await page.waitForFunction(
      () => {
        const s = (window as unknown as { __KYNT_QA__: Q }).__KYNT_QA__.sim();
        return s.enemies.some(e => ['vaelor', 'ilyra', 'draeven'].includes(e.kind) && e.hp > 0);
      },
      null,
      { timeout: 30000 },
    );
    await near(page);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `test-results/b67/${rival}-intro.png` });
    await near(page);
    await page.waitForTimeout(2600);
    await page.screenshot({ path: `test-results/b67/${rival}-duel1.png` });
    let seen = new Set<number>();
    const t0 = Date.now();
    while (Date.now() - t0 < 40000) {
      const r = (await q(page)).rival;
      if (!r) break;
      if (typeof r.mv === 'number' && r.mv >= 0 && !seen.has(r.mv)) {
        seen.add(r.mv);
        await near(page);
        await page.waitForTimeout(150);
        await page.screenshot({ path: `test-results/b67/${rival}-mv${r.mv}.png` });
      }
      await page.waitForTimeout(120);
    }
    expect(seen.size).toBeGreaterThan(1);
    await patch(
      page,
      "const r = s.enemies.find(e => ['vaelor','ilyra','draeven'].includes(e.kind) && e.hp > 0); if (r) r.hp = r.maxHp * 0.68;",
    );
    await page.waitForTimeout(700);
    await near(page);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/b67/${rival}-trans1.png` });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `test-results/b67/${rival}-form1.png` });
    await patch(
      page,
      "const r = s.enemies.find(e => ['vaelor','ilyra','draeven'].includes(e.kind) && e.hp > 0); if (r) r.hp = r.maxHp * 0.33;",
    );
    await page.waitForTimeout(700);
    await near(page);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/b67/${rival}-trans2.png` });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `test-results/b67/${rival}-form2.png` });
    const t1 = Date.now();
    let fused = false;
    while (Date.now() - t1 < 45000) {
      const r = (await q(page)).rival;
      if (r && r.fuse === 1) {
        fused = true;
        await page.screenshot({ path: `test-results/b67/${rival}-fusion.png` });
        break;
      }
      await page.waitForTimeout(250);
    }
    expect(errs).toEqual([]);
    void fused;
  });
}

test('Rival Hunt picker fits every viewport', async ({ page }) => {
  for (const v of [
    { w: 1920, h: 1080 },
    { w: 1280, h: 720 },
    { w: 960, h: 540 },
    { w: 640, h: 360 },
    { w: 2560, h: 1080 },
  ]) {
    await page.setViewportSize({ width: v.w, height: v.h });
    await page.goto('/?seed=67&qa=1&unlock=all');
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('mode-open').click();
    await page.getByTestId('mode-rival_hunt').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/b67/pick-${v.w}.png` });
    for (const id of ['rival-vaelor', 'rival-ilyra', 'rival-draeven', 'tier-standard', 'tier-veteran', 'rival-training', 'mode-confirm']) {
      const b = await page.getByTestId(id).boundingBox();
      expect(b, `${id} ${v.w}`).not.toBeNull();
      expect(b!.y + b!.height, `${id} inside viewport ${v.w}x${v.h}`).toBeLessThanOrEqual(v.h + 1);
      expect(b!.x + b!.width).toBeLessThanOrEqual(v.w + 1);
      const clipped = await page.getByTestId(id).evaluate(el => {
        const poster = el.closest('.ms-poster');
        if (!poster) return false;
        const a = el.getBoundingClientRect(),
          p = poster.getBoundingClientRect();
        return a.bottom > p.bottom + 1 || a.top < p.top - 1;
      });
      expect(clipped, `${id} clipped by the poster at ${v.w}x${v.h}`).toBe(false);
    }
  }
});
