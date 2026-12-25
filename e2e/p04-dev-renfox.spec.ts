import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 owner fix review: Ren Form II (Ashen Eclipse) Overdrive fox in every facing. Real keys at 1x: transform to Form II, Overdrive (G), then walk and stand
   east, west, north and south, strike, and let it expire. Labelled QA (?qa=1): survival, Form II unlocked, Drive and Overdrive meters filled, no spawns. */
const qa = <T>(page: Page, body: string) => page.evaluate(`(() => { const w = window.__KYNT_QA__, s = w.sim(); ${body} })()`) as Promise<T>;
const hold = async (page: Page, k: string, ms: number) => {
  await page.keyboard.down(k);
  await page.waitForTimeout(ms);
  await page.keyboard.up(k);
};
test('ren form II overdrive fox in all facings', async ({ browser }) => {
  test.setTimeout(240_000);
  const dir = `${p04RunDir()}/renfox`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, recordVideo: { dir, size: { width: 960, height: 540 } } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', x => errors.push(String(x).slice(0, 300)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300));
  });
  await page.addInitScript(() => localStorage.setItem('kyntraze-mastery-v1-qa', JSON.stringify({ v: 1, invite: 'dismissed' })));
  await page.goto('/?seed=31&qa=1&hero=ren&ascend=1');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('hero-card-ren').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__), undefined, { timeout: 180_000 });
  await page.waitForTimeout(1500);
  await qa(
    page,
    's.player.maxHp = s.player.hp = 1e6; s.player.nextXp = 1e9; s.spawnTimer = 1e9; s.enemies.length = 0; s.renF2 = true; s.player.drive = 100;',
  );
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(250);
  await page.keyboard.press('Digit2');
  await page.waitForFunction(
    () => {
      const s = (window as unknown as { __KYNT_QA__: { sim: () => { cinema: unknown; player: { form: number } } } }).__KYNT_QA__.sim();
      return !s.cinema && s.player.form === 2;
    },
    undefined,
    { timeout: 20_000 },
  );
  await page.waitForTimeout(900);
  await qa(
    page,
    'for (let i = 0; i < 6; i++) w.spawn(["pursuer","bruiser","flanker"][i % 3], Math.cos(i * 1.05) * 230, Math.sin(i * 1.05) * 160); s.player.odMeter = 100; s.player.drive = 100;',
  );
  const marks: Record<string, number> = {};
  let i = 0,
    done = false;
  const loop = (async () => {
    while (!done)
      await page.screenshot({
        path: `${dir}/f-${String(i++).padStart(4, '0')}.jpg`,
        type: 'jpeg',
        quality: 80,
        clip: { x: 180, y: 40, width: 600, height: 460 },
      });
  })();
  await page.keyboard.press('KeyG');
  marks.od = i;
  await page.waitForTimeout(1200);
  for (const [k, name] of [
    ['KeyD', 'east'],
    ['KeyA', 'west'],
    ['KeyW', 'north'],
    ['KeyS', 'south'],
  ] as const) {
    marks[`${name}-move`] = i;
    await hold(page, k, 900);
    marks[`${name}-stand`] = i;
    await page.waitForTimeout(1100);
    await qa(page, 's.player.odT = Math.max(s.player.odT, 6);'); // labelled: keep Overdrive up through all four facings
  }
  marks.strike = i;
  for (let k = 0; k < 3; k++) {
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(450);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(450);
  }
  await qa(page, 's.player.odT = Math.min(s.player.odT, 0.5);');
  marks.expire = i;
  await page.waitForTimeout(1600);
  done = true;
  await loop;
  report('renfox.json', { frames: i, marks, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/renfox.webm`);
  await v?.delete();
  expect(errors).toEqual([]);
});
