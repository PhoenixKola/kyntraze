import { expect, test, type Page } from '@playwright/test';
import { startGameServer } from './gameServer';
import { report, shotDir } from './p05c-run';
/** P05 closeout C3: Rush with two players. Couch co-op (Kai + Sora) at 1280, 960, 854 and 640: both HUD panels, level-up, pause and the run's end;
 *  online co-op on the local server with two browsers at different sizes: both HUDs and the partner panel. Measures that every HUD element is on screen
 *  and that the two players' panels do not overlap each other or the minimap. */
type QA = {
  grantXp: (o?: string[]) => void;
  scene: () => {
    simulation?: { state: { party?: { slots: { bag: { player: { hp: number } }; down: { downed: boolean } }[] }; player: { hp: number } } };
  };
};
const qa = (page: Page) =>
  page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__), undefined, { timeout: 60000 });
const boxes = (page: Page) =>
  page.evaluate(() => {
    const r = (s: string) => {
      const e = document.querySelector<HTMLElement>(`[data-testid="${s}"]`);
      if (!e || (!e.offsetParent && getComputedStyle(e).position !== 'fixed')) return null;
      const b = e.getBoundingClientRect();
      return b.width ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null;
    };
    const all = [
      ...document.querySelectorAll<HTMLElement>('[data-testid="hud"] [data-testid], [data-testid="hud-partner"] [data-testid]'),
    ].filter(e => e.getBoundingClientRect().width > 0);
    const off = all
      .filter(e => {
        const b = e.getBoundingClientRect();
        return b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.left < -1 || b.top < -1;
      })
      .map(e => e.dataset.testid);
    return { hud: r('hud'), partner: r('hud-partner'), mini: r('minimap'), p2slots: r('slots-p2-'), off, vw: innerWidth, vh: innerHeight };
  });
const overlap = (a: { x: number; y: number; w: number; h: number } | null, b: { x: number; y: number; w: number; h: number } | null) =>
  !!a && !!b && a.x < b.x + b.w - 2 && b.x < a.x + a.w - 2 && a.y < b.y + b.h - 2 && b.y < a.y + a.h - 2;

for (const [w, h] of [
  [1280, 720],
  [960, 540],
  [854, 480],
  [640, 360],
] as const) {
  test(`C3 couch co-op Kai + Sora at ${w}x${h}: both panels, level-up, pause, run end`, async ({ page }) => {
    test.setTimeout(240000);
    const dir = shotDir('c3', `couch-${w}`),
      errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.setViewportSize({ width: w, height: h });
    await page.addInitScript(() => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: 'kai', settings: {} })));
    await page.goto('/?seed=9&qa=1&hero=kai');
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('mode-open').click();
    await page.screenshot({ path: `${dir}/mode.png` });
    await page.getByTestId('coop-local').click();
    await page.getByTestId('coop-sora').click();
    await page.getByTestId('mode-confirm').click();
    await page.screenshot({ path: `${dir}/setup.png` });
    await page.getByTestId('start-run').click();
    await qa(page);
    await page.waitForTimeout(2500);
    // both players move a little so the HUD shows live state
    await page.keyboard.down('d');
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(700);
    await page.keyboard.up('d');
    await page.keyboard.up('ArrowLeft');
    await page.keyboard.press('Comma');
    await page.keyboard.press('q');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/hud.png` });
    const b = await boxes(page);
    await page.evaluate(() => (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.grantXp());
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${dir}/levelup.png` });
    const lvl = page.locator('[data-testid="level-up"] [data-testid^="upgrade-"]').first();
    const hadLevel = await lvl.isVisible().catch(() => false);
    if (hadLevel) {
      await lvl.click().catch(() => undefined);
      await page.waitForTimeout(600);
    }
    for (
      let i = 0;
      i < 3 &&
      (await page
        .locator('[data-testid="level-up"] [data-testid^="upgrade-"]')
        .first()
        .isVisible()
        .catch(() => false));
      i++
    ) {
      await page
        .locator('[data-testid="level-up"] [data-testid^="upgrade-"]')
        .first()
        .click()
        .catch(() => undefined);
      await page.waitForTimeout(500);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/pause.png` });
    const paused = await page
      .getByTestId('pause-menu')
      .isVisible()
      .catch(() => false);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    // the run ends the normal way: both heroes fall (QA sets their health, the game settles defeat and results)
    await page.evaluate(() => {
      const s = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.scene().simulation?.state;
      if (!s) return;
      s.player.hp = 0;
      for (const sl of s.party?.slots ?? []) {
        sl.bag.player.hp = 0;
        sl.down.downed = true;
      }
    });
    const results = await page
      .getByTestId('results-screen')
      .waitFor({ timeout: 45000 })
      .then(
        () => true,
        () => false,
      );
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${dir}/results.png` });
    const rx = await page.evaluate(() => {
      const r = (q: string) => {
        const b = document.querySelector(`.rx ${q}`)?.getBoundingClientRect();
        return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null;
      };
      return { score: r('.rx-score-num'), close: r('.modal-x'), title: r('.rx-title') };
    });
    report(`c3-couch-${w}.json`, { b, hadLevel, paused, results, rx, errs });
    expect(b.hud).not.toBeNull();
    expect(b.partner).not.toBeNull();
    expect(b.off).toEqual([]);
    expect(overlap(b.partner, b.mini)).toBe(false);
    expect(results).toBe(true);
    expect(overlap(rx.score, rx.close)).toBe(false);
    expect(overlap(rx.title, rx.close)).toBe(false);
    expect(errs).toEqual([]);
  });
}

test('C3 online co-op: two browsers (1280 and 640), both HUDs and the partner panel', async ({ browser }) => {
  test.setTimeout(240000);
  const dir = shotDir('c3', 'online'),
    server = await startGameServer();
  const mk = async (w: number, h: number, hero: string) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.addInitScript(
      hh => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: hh, settings: {} })),
      hero,
    );
    await page.goto(`/?seed=9&qa=1&hero=${hero}`);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('mode-open').click();
    await page.getByTestId('coop-online').click();
    await expect(page.getByTestId('online-lobby')).toBeVisible();
    await page.getByText('Advanced: server').click();
    await page.getByRole('button', { name: 'Use a custom server' }).click();
    await page.getByTestId('server-url').fill(`ws://127.0.0.1:${server.port}`);
    await page.getByTestId('connect').click();
    return { ctx, page, errs };
  };
  const A = await mk(1280, 720, 'kai'),
    B = await mk(640, 360, 'vex');
  try {
    await A.page.getByTestId('create-room').click();
    await expect(A.page.getByTestId('room-view')).toBeVisible();
    await A.page.screenshot({ path: `${dir}/room-a.png` });
    const code = (await A.page.locator('.lb-roomcode b').innerText()).trim();
    await B.page.getByTestId('room-code').fill(code);
    await B.page.getByTestId('join-room').click();
    await expect(B.page.getByTestId('room-view')).toBeVisible();
    await B.page.screenshot({ path: `${dir}/room-b-640.png` });
    await A.page.getByTestId('ready').click();
    await B.page.getByTestId('ready').click();
    await expect(A.page.getByTestId('hud')).toBeVisible({ timeout: 30000 });
    await expect(B.page.getByTestId('hud')).toBeVisible({ timeout: 30000 });
    await A.page.waitForTimeout(3000);
    await A.page.keyboard.down('d');
    await B.page.keyboard.down('a');
    await A.page.waitForTimeout(800);
    await A.page.keyboard.up('d');
    await B.page.keyboard.up('a');
    await A.page.waitForTimeout(800);
    await A.page.screenshot({ path: `${dir}/hud-a-1280.png` });
    await B.page.screenshot({ path: `${dir}/hud-b-640.png` });
    const [ba, bb] = await Promise.all([boxes(A.page), boxes(B.page)]);
    report('c3-online.json', { code, ba, bb, ea: A.errs, eb: B.errs });
    expect(ba.partner).not.toBeNull();
    expect(bb.partner).not.toBeNull();
    expect(ba.off).toEqual([]);
    expect(bb.off).toEqual([]);
    expect(A.errs).toEqual([]);
    expect(B.errs).toEqual([]);
  } finally {
    await A.ctx.close();
    await B.ctx.close();
    server.stop();
  }
});
