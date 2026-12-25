import { test, expect, type Page } from '@playwright/test';
import { p02RunDir, report } from './p02-run';
/* P02 D in real browsers at normal speed: every hero's own Mastery chain from real key presses in base and transformed form, Overdrive fusion mid-run with
   Mastery and Bond Arts together, Mastery Rival Hunt (no lift on the rival), and Odyssey with Bond Arts + Mastery across a stage transfer.
   Labelled QA (?qa=1): two training bruisers are spawned in front of the hero, survival is raised, Drive and the Overdrive meter are filled instead of earned. */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 1280, height: 720 } });
const HEROES = ['kai', 'ren', 'sora', 'vex', 'astra'] as const;
const qa = <T>(page: Page, body: string) => page.evaluate(`(() => { const w = window.__KYNT_QA__, s = w.sim(); ${body} })()`) as Promise<T>;
const shot = (page: Page, n: string) => page.screenshot({ path: `${p02RunDir()}/mastery-${n}.png` });
const errs = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x).slice(0, 300)));
  page.on('console', m => {
    if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) e.push(m.text().slice(0, 300));
  });
  return e;
};
async function offers(page: Page) {
  for (let i = 0; i < 8; i++) {
    if (
      !(await page
        .getByTestId('level-up')
        .isVisible()
        .catch(() => false))
    )
      return;
    await page
      .locator('[data-testid^="upgrade-"]')
      .first()
      .click({ timeout: 5000 })
      .catch(() => undefined);
    await page.waitForTimeout(250);
  }
}
async function run(page: Page, hero: string, mode: string, toggles: string[], query = '') {
  await page.goto(`/?seed=11&qa=1&hero=${hero}${query}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId(`mode-${mode}`).click();
  const invite = page.getByRole('button', { name: 'Not now' });
  if (await invite.isVisible().catch(() => false)) await invite.click();
  for (const t of toggles) {
    const el = page.getByTestId(t);
    if ((await el.getAttribute('aria-pressed')) !== 'true' && !(await el.isChecked().catch(() => false))) await el.click();
  }
  await page.getByTestId('mode-confirm').click();
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(1500);
  await qa(page, 's.player.maxHp = s.player.hp = 1e5;');
}
/** a player's rhythm: Q, E, R cycled at a normal cadence at two spawned training bruisers until a chain completes (cooldowns return naturally); returns the finishers */
async function chain(page: Page, tag: string, before = 0) {
  const t0 = Date.now();
  let n = before;
  while (Date.now() - t0 < 120_000 && n <= before) {
    await offers(page);
    await qa(
      page,
      "if (!s.enemies.some(e => e.stepId === 'qa' && e.hp > 0)) { s.spawnTimer = 9; w.spawn('bruiser', 110, 0); w.spawn('bruiser', 150, 30); } for (const e of s.enemies) if (e.stepId === 'qa') e.hp = 1e5; s.player.nextXp = 1e9; s.player.invulnerable = 3; if (s.player.form) s.player.drive = 100;",
    );
    const vp = page.viewportSize()!;
    await page.mouse.move(vp.width / 2 + 130, vp.height / 2 + 12);
    await page
      .waitForFunction(
        () => {
          const p = (window as unknown as { __KYNT_QA__: { sim: () => { player: Record<string, number> } } }).__KYNT_QA__.sim().player;
          return p.qCooldown <= 0 && p.beamCooldown <= 0 && p.sphereCooldown <= 0;
        },
        undefined,
        { timeout: 25000, polling: 50 },
      )
      .catch(() => undefined); // a player waits for all three moves (Astra's R recharges for 22 s)
    for (const k of ['KeyQ', 'KeyE', 'KeyR']) {
      await page.mouse.move(vp.width / 2 + 110, vp.height / 2 + 30);
      await page.mouse.move(vp.width / 2 + 130, vp.height / 2 + 12, { steps: 4 });
      await page.keyboard.down(k);
      await page.waitForTimeout(k === 'KeyE' ? 420 : 90);
      await page.keyboard.up(k);
      await page
        .waitForFunction(
          () => {
            const s = (window as unknown as { __KYNT_QA__: { sim: () => { cast: unknown; hx: { act: unknown } } } }).__KYNT_QA__.sim();
            return !s.cast && !s.hx.act;
          },
          undefined,
          { timeout: 4000, polling: 30 },
        )
        .catch(() => undefined);
    }
    n = await qa<number>(page, 'return s.mastery.stats.finishers;');
  }
  if (n > before) await shot(page, tag);
  return n;
}
async function transform(page: Page) {
  await qa(page, 's.player.drive = 100;');
  for (let a = 0; a < 3 && (await qa<number>(page, 'return s.player.form;')) === 0; a++) {
    await offers(page);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(400);
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(3000);
  }
  return qa<number>(page, 'return s.player.form;');
}

for (const hero of HEROES)
  test(`${hero}: real key presses finish a Mastery chain, and its transformation's moves land as chain steps`, async ({ page }) => {
    test.setTimeout(300_000);
    const e = errs(page);
    await run(page, hero, 'classic', ['mastery-toggle'], '&ascend=1');
    expect(await qa<boolean>(page, 'return !!s.plan.mastery && !!s.mastery && s.plan.ranked === false;')).toBe(true);
    const base = await chain(page, `${hero}-base`);
    const form = await transform(page);
    const before = await qa<number>(page, 'return s.mastery.stats.finishers;');
    const c0 = await qa<Record<string, number>>(page, 'return { ...s.mastery.counted };');
    const formed = (await chain(page, `${hero}-form${form}`, before)) - before;
    const c1 = await qa<Record<string, number>>(page, 'return { ...s.mastery.counted };'),
      formSlots = (['q', 'e', 'r'] as const).filter(k => (c1[k] ?? 0) > (c0[k] ?? 0));
    const stats = await qa<Record<string, number>>(page, 'return s.mastery.stats;');
    report(`mastery-${hero}.json`, { base, form, formed, formSlots, stats, errors: e });
    /* the full 16-state x 3-slot chain matrix is proven in the sim (src/tests/p02/mastery-matrix.test.ts); here real key presses must finish a chain and, in the transformation, land at least two different moves as chain steps */
    expect(stats.finishers).toBeGreaterThan(0);
    expect(form).toBeGreaterThanOrEqual(1);
    expect(formSlots.length).toBeGreaterThanOrEqual(2);
    expect(e).toEqual([]);
  });

test('Mastery + Bond Arts + Overdrive fusion in Classic: fused moves still land as chain steps, the companion reforms, the run stays unranked', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const e = errs(page);
  await run(page, 'sora', 'classic', ['mastery-toggle', 'bond-toggle'], '&ascend=1');
  const plan = await qa<{ ma: boolean; ba: boolean; ranked: boolean }>(
    page,
    'return { ma: !!s.plan.mastery, ba: !!s.plan.bondArts, ranked: !!s.plan.ranked };',
  );
  await chain(page, 'ba-ma-before');
  await transform(page);
  await qa(page, 's.player.odMeter = 100;');
  let od = 0;
  for (let a = 0; a < 3 && od <= 0; a++) {
    await offers(page);
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(700);
    od = await qa<number>(page, 'return s.player.odT;');
  }
  const c0 = await qa<Record<string, number>>(page, 'return { ...s.mastery.counted };'),
    f0 = await qa<number>(page, 'return s.mastery.stats.finishers;');
  await chain(page, 'ba-ma-fused', f0);
  const c1 = await qa<Record<string, number>>(page, 'return { ...s.mastery.counted };'),
    during = (['q', 'e', 'r'] as const).filter(k => (c1[k] ?? 0) > (c0[k] ?? 0)).length;
  await shot(page, 'ba-ma-overdrive');
  let reformed = false;
  for (let i = 0; i < 120 && !reformed; i++) {
    await offers(page);
    reformed = await qa<boolean>(page, 'return s.player.odT <= 0 && !!s.fam && !["merge", "gone"].includes(s.fam.mode);');
    if (!reformed) await page.waitForTimeout(250);
  }
  const after = await qa<{ step: number; cast: boolean }>(page, 'return { step: s.mastery.chain.step, cast: !!s.cast };');
  await shot(page, 'ba-ma-reform');
  report('mastery-ba-fusion.json', { plan, od, during, reformed, after, errors: e });
  expect(plan).toEqual({ ma: true, ba: true, ranked: false });
  expect(od).toBeGreaterThan(0);
  expect(during).toBeGreaterThan(0);
  expect(reformed).toBe(true);
  expect(after.step).toBeLessThanOrEqual(3);
  expect(e).toEqual([]);
});

test('Mastery Rival Hunt with Astra: a real Q at the rival never lifts it; the hunt is unranked', async ({ page }) => {
  test.setTimeout(300_000);
  const e = errs(page);
  await run(page, 'astra', 'rival_hunt', ['mastery-toggle']);
  const plan = await qa<{ mode: string; ma: boolean; ranked: boolean }>(
    page,
    'return { mode: s.plan.mode, ma: !!s.plan.mastery, ranked: !!s.plan.ranked };',
  );
  await qa(page, 's.time = Math.max(s.time, 44.9);'); // labelled: skip the warm-up crowd so the rival arrives now
  await page.waitForFunction(
    () =>
      (
        window as unknown as { __KYNT_QA__: { sim: () => { nem?: { rival: string }; enemies: { kind: string; hp: number }[] } } }
      ).__KYNT_QA__
        .sim()
        .enemies.some(x => ['vaelor', 'draeven', 'ilyra'].includes(x.kind) && x.hp > 0),
    undefined,
    { timeout: 60000 },
  );
  let lifted = false;
  for (let i = 0; i < 8; i++) {
    await qa(
      page,
      'const r = s.enemies.find(x => ["vaelor","draeven","ilyra"].includes(x.kind) && x.hp > 0); if (r) { s.player.x = r.x - 120; s.player.y = r.y; s.player.aimX = 1; s.player.aimY = 0; }',
    );
    const vp = page.viewportSize()!;
    await page.mouse.move(vp.width / 2 + 120, vp.height / 2);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(700);
    lifted ||= await qa<boolean>(page, 'return s.enemies.some(x => ["vaelor","draeven","ilyra"].includes(x.kind) && !!x.lift);');
  }
  await shot(page, 'rival-astra');
  report('mastery-rival.json', { plan, lifted, errors: e });
  expect(plan).toEqual({ mode: 'rival_hunt', ma: true, ranked: false });
  expect(lifted).toBe(false);
  expect(e).toEqual([]);
});
