import { test, expect, type Page } from '@playwright/test';
import { shotDir } from './p07-run';
/* P07 Tactics: an ally-target skill (Kai's Silver Echo) picks heroes on the heroes themselves, and the party card shows every status in full.
   Regression for two owner reports: the hero pickers were drawn about 330 stage px to the right (an old list-panel offset applied to the
   on-stage picker), and a long form name plus a status chip ran off the card. */
type C = {
  mode: string;
  prompt: { live: boolean; elapsed: number } | null;
  state: { active: string | null; actors: { id: string; defId: string; form: number; energy: number }[] };
  spots: Record<string, { x: number; y: number }>;
};
const st = (page: Page) =>
  page.evaluate(() => {
    const c = (window as unknown as { __TX_QA__: { ctl: C } }).__TX_QA__.ctl;
    return { mode: c.mode, el: c.prompt?.elapsed ?? 0, live: !!c.prompt?.live, active: c.state.active };
  });

test('Silver Echo: hero pickers sit on the heroes, and the party card keeps each status readable', async ({ page }) => {
  test.setTimeout(400_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/?qa=1&unlock=all');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-card-patrol').click();
  await expect(page.getByTestId('tx-partyselect')).toBeVisible({ timeout: 20000 });
  for (const h of ['kai', 'ren', 'vex'])
    if ((await page.getByTestId(`tx-hero-${h}`).getAttribute('aria-pressed')) !== 'true') await page.getByTestId(`tx-hero-${h}`).click();
  await page.getByTestId('tx-begin').click();
  await page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]', { timeout: 60000 });
  for (let i = 0; i < 4000; i++) {
    // play the others' turns with basic attacks until Kai acts
    const s = await st(page);
    if (s.mode === 'reaction' && s.live && s.el >= 275) {
      await page.keyboard.press('Space');
      continue;
    }
    if (s.mode === 'timing' && s.el >= 495) {
      await page.keyboard.press('Space');
      continue;
    }
    if (s.mode === 'command') {
      if (s.active === 'h0') break;
      await page.keyboard.press('1');
      await page.waitForTimeout(80);
      if ((await st(page)).mode === 'command') await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(30);
  }
  await page.evaluate(() => {
    const c = (window as unknown as { __TX_QA__: { ctl: C & { touch?: () => void } } }).__TX_QA__.ctl;
    for (const a of c.state.actors)
      if (a.defId === 'kai') {
        a.form = 3;
        a.energy = 100;
      }
    c.touch?.();
  }); // QA: the Form III tech on Kai's turn
  await page.getByTestId('tx-cmd-techs').click();
  await page.getByTestId('tx-tech-kai_q3').click();
  await expect(page.getByTestId('tx-targets')).toBeVisible();
  await page.waitForTimeout(600);
  const dir = shotDir('tactics');
  await page.screenshot({ path: `${dir}/echo-pickers.png` });
  const spots = await page.evaluate(() => (window as unknown as { __TX_QA__: { ctl: C } }).__TX_QA__.ctl.spots);
  const cv = (await page.locator('[data-testid="tx-battle"] canvas').first().boundingBox())!;
  for (const id of ['h0', 'h1', 'h2']) {
    const b = (await page.getByTestId(`tx-target-${id}`).boundingBox())!,
      want = cv.x + spots[id].x * (cv.width / 1280);
    expect(Math.abs(b.x + b.width / 2 - want), `${id} picker centre vs fighter`).toBeLessThan(8);
  }
  await page.getByTestId('tx-target-h0').click();
  await page.waitForTimeout(4000);
  const card = page.getByTestId('tx-party-h0');
  await card.screenshot({ path: `${dir}/echo-card.png` });
  await page.screenshot({ path: `${dir}/echo-after.png` });
  const boxes = (
    await page
      .locator('.tb-party .tb-plate')
      .evaluateAll(els => els.map(e => e.getBoundingClientRect()).map(r => ({ left: r.left, right: r.right })))
  ).sort((a, b) => a.left - b.left);
  expect(boxes).toHaveLength(3);
  for (let i = 1; i < boxes.length; i++)
    expect(boxes[i].left, 'party plates do not overlap').toBeGreaterThanOrEqual(boxes[i - 1].right - 1);
  const chips = await card.locator('.tb-marks > span').evaluateAll(els =>
    els.map(e => {
      const r = document.createRange();
      r.selectNodeContents(e);
      const text = r.getBoundingClientRect(),
        box = e.getBoundingClientRect(),
        head = e.parentElement!.getBoundingClientRect();
      return {
        t: e.textContent,
        cut: text.right > box.right + 0.5 || text.left < box.left - 0.5,
        out: box.right > head.right + 1 || box.bottom > head.bottom + 1,
      };
    }),
  );
  expect(chips.length).toBeGreaterThan(0);
  for (const c of chips) expect(c, c.t ?? '').toMatchObject({ cut: false, out: false });
  expect(errors).toEqual([]);
});
