import { test, expect, type Page, type Browser } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { report } from './p01c-run';
/* P01-12 real play at normal speed (60 Hz sim, real keyboard input, no time scaling), recorded on video into the run folder.
   Labelled QA use: ?qa=1&ascend=1(&form2=1) opens the transformations, and window.__KYNT_QA__ is only READ, except where a line says "labelled". */
test.use({ video: 'on', screenshot: 'only-on-failure', actionTimeout: 30_000, viewport: { width: 1280, height: 720 } });
type QA = { sim: () => any };
const read = <T>(page: Page, body: string) => page.evaluate(`(() => { const s = window.__KYNT_QA__.sim(); ${body} })()`) as Promise<T>;
const errs = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x)));
  return e;
};
async function offers(page: Page) {
  for (let i = 0; i < 8; i++) {
    const lv = page.getByTestId('level-up');
    if (!(await lv.isVisible().catch(() => false))) return;
    await page
      .locator('[data-testid^="upgrade-"]')
      .first()
      .click({ timeout: 5000 })
      .catch(() => undefined);
    await page.waitForTimeout(400);
  }
} // a level-up offer pauses the run: take the first card, as a player would
async function play(page: Page, ms: number, attack = true) {
  const keys = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < ms) {
    await offers(page);
    const k = keys[i++ % 4];
    await page.keyboard.down(k);
    if (attack) {
      await page.keyboard.press('KeyQ');
      await page.waitForTimeout(250);
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(250);
      if (i % 3 === 0) await page.keyboard.press('Space');
      if (i % 4 === 0) await page.keyboard.press('KeyR');
    }
    await page.waitForTimeout(600);
    await page.keyboard.up(k);
  }
}
async function run(page: Page, hero: string, opts: { coop?: string; mastery?: boolean } = {}) {
  await page.goto(`/?seed=41&qa=1&hero=${hero}&ascend=1${hero === 'kai' ? '&form3=1' : ''}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  if (opts.coop || opts.mastery) {
    await page.getByTestId('mode-open').click();
    if (opts.mastery) await page.getByTestId('mastery-toggle').click();
    if (opts.coop) {
      await page.getByTestId('coop-local').click();
      await page.getByTestId(`coop-${opts.coop}`).click();
    }
    await page.getByTestId('mode-confirm').click();
  }
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: QA }).__KYNT_QA__));
  await page.waitForTimeout(1500);
}
const survive = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim();
    s.player.maxHp = s.player.hp = 1e5;
  }); // labelled: keeps the fighter alive for the whole clip
const attempts: number[] = [];
async function transform(page: Page, form: number) {
  await page.evaluate(() => {
    (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player.drive = 100;
  }); // labelled: Drive filled instead of earned
  for (let a = 1; a <= 3; a++) {
    // a level-up offer that opens between F and the digit swallows the pick: take the card and press again, counting the attempts
    await offers(page);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(400);
    await page.keyboard.press(`Digit${form}`);
    await page.waitForTimeout(3500);
    const f = await read<number>(page, 'return s.player.form;');
    if (
      f === form ||
      !(await page
        .getByTestId('level-up')
        .isVisible()
        .catch(() => false))
    ) {
      attempts.push(a);
      return f;
    }
  }
  attempts.push(-1);
  return read<number>(page, 'return s.player.form;');
}

for (const [hero, forms] of [
  ['kai', 3],
  ['ren', 2],
  ['sora', 2],
  ['vex', 2],
  ['astra', 2],
] as const)
  test(`transformations at normal speed: ${hero}`, async ({ page }) => {
    const e = errs(page);
    await run(page, hero);
    await survive(page);
    await page.evaluate(() => {
      const s = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim();
      s.renF2 = s.hero === 'ren';
      s.soraF2 = s.hero === 'sora';
      if (s.hero === 'astra') s.earnedStage = 2;
    }); // labelled: every form of this hero opened (the URL route opens Form I only)
    await play(page, 6000);
    const got: number[] = [];
    for (let f = 1; f <= forms; f++) {
      await page.evaluate(() => {
        const s = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim();
        s.player.form = 0;
        s.player.formCooldown = 0;
        s.cinema = null;
      });
      await page.waitForTimeout(300);
      got.push(await transform(page, f));
      await play(page, 5000);
    } // labelled: back to base between forms
    await offers(page);
    const t = await read<{ level: number; kills: number; phase: string }>(
      page,
      'return { level: s.player.level, kills: s.kills, phase: s.phase };',
    );
    report(`play-forms-${hero}.json`, { hero, forms: got, attempts: attempts.splice(0), ...t, errors: e });
    expect(e).toEqual([]);
    expect(t.phase).toBe('running');
    expect(t.kills).toBeGreaterThan(0);
    expect(got).toEqual(Array.from({ length: forms }, (_, i) => i + 1));
  });

test('local co-op at normal speed (Kai + Sora), then the familiar merge and reform through Overdrive', async ({ page }) => {
  const e = errs(page);
  await run(page, 'kai', { coop: 'sora' });
  await expect(page.getByTestId('hud-partner')).toBeVisible();
  await survive(page);
  await play(page, 20_000);
  await offers(page);
  const f1 = await transform(page, 1);
  await page.evaluate(() => {
    const s = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim();
    s.player.odMeter = 100;
  }); // labelled: Overdrive meter filled
  const modes: string[] = [];
  await page.keyboard.press('KeyG');
  for (let i = 0; i < 160 && !modes.includes('follow'); i++) {
    const m = await read<string>(page, 'return s.fam ? s.fam.mode : "none";');
    if (modes[modes.length - 1] !== m) modes.push(m);
    await page.waitForTimeout(250);
  }
  const t = await read<{ slots: number; kills: number; phase: string; heroes: string[] }>(
    page,
    'return { slots: s.party ? s.party.slots.length : 1, kills: s.kills, phase: s.phase, heroes: s.party ? s.party.slots.map((_, i) => i === s.party.cur ? s.hero : s.party.slots[i].bag.hero) : [s.hero] };',
  );
  report('play-coop-merge.json', { form: f1, modes, ...t, errors: e });
  expect(e).toEqual([]);
  expect(t.slots).toBe(2);
  expect(t.heroes).toEqual(['kai', 'sora']);
  expect(t.kills).toBeGreaterThan(0);
  expect(modes.slice(0, 3)).toEqual(['merge', 'gone', 'reform']);
  expect(modes).toContain('follow');
});

test('Mastery run at normal speed (Ren)', async ({ page }) => {
  const e = errs(page);
  await run(page, 'ren', { mastery: true });
  await survive(page);
  await play(page, 30_000);
  const t = await read<{ on: boolean; ev: number; phase: string; kills: number }>(
    page,
    'return { on: !!s.mastery, ev: s.mastery ? s.mastery.ev.length : 0, phase: s.phase, kills: s.kills };',
  );
  report('play-mastery.json', { ...t, errors: e });
  expect(e).toEqual([]);
  expect(t.on).toBe(true);
  expect(t.kills).toBeGreaterThan(0);
});

test.describe('online two-client Rush through the Rush endpoint', () => {
  let srv: ChildProcess;
  test.beforeAll(async () => {
    srv = spawn('npx', ['vite-node', 'src/server/main.ts'], { shell: true, env: { ...process.env, PORT: '2598' } });
    await new Promise<void>(res => {
      srv.stdout?.on('data', d => {
        if (String(d).includes('listening')) res();
      });
      setTimeout(res, 25_000);
    });
  });
  test.afterAll(() => {
    spawn('taskkill', ['/pid', String(srv.pid), '/T', '/F'], { shell: true });
  });
  async function client(browser: Browser, hero: string) {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: `${process.cwd()}/test-results/p01-closeout/${process.env.P01C_RUN ?? 'play'}/online-video` },
    });
    const page = await ctx.newPage();
    const e = errs(page);
    await page.goto(`/?seed=9&qa=1&hero=${hero}`);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('mode-open').click();
    await page.getByTestId('coop-online').click();
    await expect(page.getByTestId('online-lobby')).toBeVisible();
    await page.getByText('Advanced: server').click();
    await page.getByRole('button', { name: 'Use a custom server' }).click();
    await page.getByTestId('server-url').fill('ws://127.0.0.1:2598');
    await page.getByTestId('connect').click();
    return { ctx, page, e };
  }
  test('host and guest share one run; the guest dropping ends cleanly for the host', async ({ browser }) => {
    test.setTimeout(300_000);
    const a = await client(browser, 'kai'),
      b = await client(browser, 'astra');
    await a.page.getByTestId('create-room').click();
    await expect(a.page.getByTestId('room-view')).toBeVisible();
    const code = (await a.page.locator('.lb-roomcode b').innerText()).trim();
    await b.page.getByTestId('room-code').fill(code);
    await b.page.getByTestId('join-room').click();
    await expect(b.page.getByTestId('room-view')).toBeVisible();
    await a.page.getByTestId('ready').click();
    await b.page.getByTestId('ready').click();
    await expect(a.page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
    await expect(b.page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
    await expect(a.page.getByTestId('hud-partner')).toBeVisible({ timeout: 20_000 });
    await expect(b.page.getByTestId('hud-partner')).toBeVisible({ timeout: 20_000 });
    await Promise.all([play(a.page, 25_000), play(b.page, 25_000)]);
    const hudA = await a.page.getByTestId('hud').isVisible(),
      hudB = await b.page.getByTestId('hud').isVisible();
    await b.ctx.close();
    await a.page.waitForTimeout(8000);
    const after = await a.page.evaluate(() => document.body.innerText.slice(0, 2000));
    report('play-online.json', {
      code,
      hudA,
      hudB,
      hostErrors: a.e,
      guestErrors: b.e,
      hostAfterDrop: after.replace(/\s+/g, ' ').slice(0, 400),
    });
    await a.ctx.close();
    expect(a.e).toEqual([]);
    expect(b.e).toEqual([]);
    expect(hudA && hudB).toBe(true);
  });
});
