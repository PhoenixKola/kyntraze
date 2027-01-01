import { test, expect, type Page } from '@playwright/test';
import { report } from './p06-run';
/* P06 M7: Beasts rig ownership across same-document cycles. Each cycle enters Beasts, fights a rigged wild battle, saves and
   leaves to the Nexus; after leaving, the shared WebGL rig must hold no lease, no context, no built meshes and no decoded
   pictures, and the counts must not creep from cycle to cycle. */
type Rig = { leases: number; context: boolean; built: number; images: number; decoded: number; pending?: number; queued?: number };
const rig = (page: Page) => page.evaluate(() => (window as unknown as { __KYNT_RIG__?: () => Rig }).__KYNT_RIG__?.() ?? null);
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
    if (
      !(await page
        .getByTestId('bs-dialogue')
        .click({ timeout: 600 })
        .then(
          () => true,
          () => false,
        ))
    )
      return;
    await page.waitForTimeout(150);
  }
};

test('beasts rig releases everything on exit, cycle after cycle', async ({ page }) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?qa=1');
  await page.evaluate(() => localStorage.removeItem('kyntraze-beasts-v1-qa'));
  const log: { cycle: number; inBattle: Rig | null; afterExit: Rig | null; heapMB: number }[] = [];
  for (let c = 0; c < 4; c++) {
    await page.getByTestId('beasts-button').click();
    await page.getByTestId('bs-home').waitFor({ timeout: 60_000 });
    if (c === 0) {
      await page.getByTestId('bs-new').click();
      await page.getByTestId('bs-name').fill('Tester');
      await page.getByTestId('bs-next').click();
      await page.getByTestId('starter-cinderling').click();
      await page.getByTestId('bs-start').click();
    } else await page.getByTestId('bs-continue').click();
    for (
      let i = 0;
      i < 40 &&
      !(await page
        .getByTestId('bs-worldscreen')
        .isVisible()
        .catch(() => false));
      i++
    ) {
      await talk(page);
      await page.waitForTimeout(250);
    }
    await page.evaluate(
      s => (window as unknown as { __BS_QA__: { wild: (s: string, l: number) => Promise<void> } }).__BS_QA__.wild(s, 4),
      ['pyreclaw', 'stormsail', 'coilwing', 'briarhart'][c],
    );
    await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(2500);
    const inBattle = await rig(page);
    for (
      let turn = 0;
      turn < 40 &&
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
      ) {
        await page.waitForTimeout(500);
        await page.getByTestId('result-continue').click();
        break;
      }
      if (
        await page
          .getByTestId('act-brace')
          .isEnabled({ timeout: 400 })
          .catch(() => false)
      ) {
        await page.locator('[data-testid^="move-"]:not([disabled])').first().click();
        continue;
      }
      await page
        .getByTestId('bs-dialogue')
        .click({ timeout: 600 })
        .catch(() => undefined);
      await page.waitForTimeout(150);
    }
    for (let k = 0; k < 40; k++) {
      // victory summary, partner choice, conversations: clear every overlay until the world is free
      if (
        (await page
          .getByTestId('bs-worldscreen')
          .isVisible()
          .catch(() => false)) &&
        !(await page.locator('[role="dialog"]').count())
      )
        break;
      // a lost battle offers "Try again" first
      await page
        .getByTestId('result-continue')
        .click({ timeout: 300 })
        .catch(() => undefined);
      await page
        .getByRole('button', { name: 'Continue' })
        .first()
        .click({ timeout: 300 })
        .catch(() => undefined);
      await talk(page);
      await page
        .locator('.bs-layer button')
        .first()
        .click({ timeout: 300 })
        .catch(() => undefined);
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(600);
    await page.getByTestId('hud-menu').click();
    await page.getByTestId('menu-home').click();
    await page.getByTestId('bs-exit').click();
    await expect(page.getByTestId('beasts-button')).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(800);
    const afterExit = await rig(page);
    const heapMB = await page.evaluate(
      () => Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e5) / 10,
    );
    log.push({ cycle: c, inBattle, afterExit, heapMB });
  }
  report('lifecycle-beasts.json', { log, errors });
  for (const l of log) {
    expect(l.inBattle?.leases ?? 0).toBeGreaterThan(0);
    expect(l.inBattle?.built ?? 0).toBeGreaterThan(0);
    expect(l.afterExit).toMatchObject({ leases: 0, context: false, built: 0, images: 0, decoded: 0, pending: 0, queued: 0 });
  }
  expect(errors).toEqual([]);
});

/* P07 M1: creature pictures that arrive after the host left. Creature art is held back by the network; Beasts is opened (its home
   screen prewarms the team), left, re-entered and left again before the pictures arrive. Once every held response has been
   delivered and settled the rig must still be empty: a late picture never refills a released cache. */
test('beasts rig ignores creature pictures that arrive after exit and re-entry', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const held: (() => Promise<void>)[] = [];
  await page.route(/\/beasts\/(sp|gd)\/[^/]+\.webp$/, route => {
    held.push(() => route.continue().catch(() => undefined));
  });
  await page.goto('/?qa=1');
  await page.evaluate(() => localStorage.removeItem('kyntraze-beasts-v1-qa'));
  const enterLeave = async () => {
    await page.getByTestId('beasts-button').click();
    await page.getByTestId('bs-home').waitFor({ timeout: 60_000 });
    await expect.poll(async () => (await rig(page))?.leases ?? 0).toBe(1);
    await page.getByTestId('bs-exit').click();
    await expect(page.getByTestId('beasts-button')).toBeVisible({ timeout: 30_000 });
  };
  await enterLeave();
  await enterLeave();
  expect(held.length).toBeGreaterThan(0);
  const before = await rig(page);
  await page.unroute(/\/beasts\/(sp|gd)\/[^/]+\.webp$/);
  for (const go of held.splice(0)) await go();
  await page.waitForTimeout(2500);
  const after = await rig(page);
  report('lifecycle-beasts-late.json', { before, after, errors });
  expect(before).toMatchObject({ leases: 0, context: false, built: 0, images: 0, decoded: 0, pending: 0, queued: 0 });
  expect(after).toMatchObject({ leases: 0, context: false, built: 0, images: 0, decoded: 0, pending: 0, queued: 0 });
  expect(errors).toEqual([]);
});
