import { test, expect, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { connect } from 'node:net';
import { join } from 'node:path';
import { p02RunDir, report } from './p02-run';
/* P02 lobby layout: the room view with the new rules line, the per-seat companion look / Bond Art picker and the Rival Hunt pickers must fit and stay
   reachable at 1280x720, 960x540 and 640x360 (no element wider than its panel, every control scrollable into view). Local server only. */
const PORT = 2594;
test.use({ actionTimeout: 30_000 });
async function overflow(page: Page, root: string) {
  return page.evaluate(sel => {
    const r = document.querySelector(sel);
    if (!r) return ['missing ' + sel];
    const box = r.getBoundingClientRect(),
      bad: string[] = [];
    for (const el of Array.from(r.querySelectorAll<HTMLElement>('button, p, [role="radiogroup"], .lb-bond, .lb-heroes'))) {
      const b = el.getBoundingClientRect();
      if (b.width && (b.right > box.right + 1 || b.left < box.left - 1))
        bad.push(
          `${el.tagName}.${el.className}: ${Math.round(b.left)}-${Math.round(b.right)} outside ${Math.round(box.left)}-${Math.round(box.right)}`,
        );
      if (el.scrollWidth > el.clientWidth + 2 && el.tagName === 'P') bad.push(`text overflows: ${el.textContent?.slice(0, 40)}`);
    }
    return bad;
  }, root);
}
test.describe('P02 lobby layout', () => {
  let srv: ChildProcess;
  test.beforeAll(async () => {
    const busy = await new Promise<boolean>(res => {
      const t = connect(PORT, '127.0.0.1');
      t.once('connect', () => {
        t.destroy();
        res(true);
      });
      t.once('error', () => res(false));
    });
    if (busy) throw new Error(`port ${PORT} is already in use`);
    srv = spawn(process.execPath, ['node_modules/vite-node/dist/cli.mjs', 'src/server/main.ts'], {
      env: { ...process.env, PORT: String(PORT) },
    });
    await new Promise<void>(res => {
      srv.stdout?.on('data', d => {
        if (String(d).includes('listening')) res();
      });
      setTimeout(res, 25_000);
    });
  });
  test.afterAll(() => {
    srv?.kill();
  });
  for (const [w, h] of [
    [1280, 720],
    [960, 540],
    [640, 360],
  ] as const)
    test(`room view fits at ${w}x${h} (Bond Arts room, then a Rival Hunt room)`, async ({ browser }) => {
      test.setTimeout(180_000);
      const ctx = await browser.newContext({ viewport: { width: w, height: h } }),
        page = await ctx.newPage(),
        errs: string[] = [];
      page.on('pageerror', e => errs.push(String(e)));
      await page.goto('/?seed=9&qa=1&hero=kai');
      await page.getByTestId('play-button').click();
      await page.getByTestId('nexus-heroes').click();
      await page.getByTestId('mode-open').click();
      await page.getByTestId('coop-online').click();
      await expect(page.getByTestId('online-lobby')).toBeVisible();
      await page.getByText('Advanced: server').click();
      await page.getByRole('button', { name: 'Use a custom server' }).click();
      await page.getByTestId('server-url').fill(`ws://127.0.0.1:${PORT}`);
      await page.getByTestId('connect').click();
      await page.getByTestId('lobby-mode-rival_hunt').click();
      await page.getByTestId('lobby-rival-draeven').scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(p02RunDir(), `lobby-rival-pick-${w}.png`) });
      const pickBad = await overflow(page, '[data-testid="online-lobby"]');
      await page.getByTestId('lobby-mode-classic').click();
      await page.getByTestId('lobby-bond').click();
      await page.getByTestId('create-room').click();
      await expect(page.getByTestId('room-view')).toBeVisible();
      await page.getByTestId('room-look-3').scrollIntoViewIfNeeded();
      await page.getByTestId('room-look-3').click();
      await page.locator('[data-testid^="room-art-"]').last().click();
      await page.screenshot({ path: join(p02RunDir(), `lobby-room-${w}.png`) });
      await page.getByTestId('ready').scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(p02RunDir(), `lobby-room-ready-${w}.png`) });
      const roomBad = await overflow(page, '[data-testid="room-view"]');
      report(`lobby-${w}.json`, { pickBad, roomBad, errs });
      await ctx.close();
      expect(pickBad).toEqual([]);
      expect(roomBad).toEqual([]);
      expect(errs).toEqual([]);
    });
});
