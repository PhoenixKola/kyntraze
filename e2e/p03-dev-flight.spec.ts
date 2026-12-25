import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p03RunDir, report } from './p03-run';
/* P03 flight review: one complete real flight per form at normal speed (Left Alt toggle, lift, cruise right, turn up-left, hover, land), stills every ~100 ms
   cropped around the fighter, plus a slam flight. Labelled QA (?qa=1): survival, Drive and the flight cooldown are set; nothing else is touched. */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 960, height: 540 } });
const FORMS = (process.env.P03_FORMS ?? (process.env.P03_GROUND ? '' : 'kai:2,astra:2'))
  .split(',')
  .filter(Boolean)
  .map(x => {
    const [h, f] = x.split(':');
    return { hero: h, form: Number(f) };
  });
const qa = <T>(page: Page, body: string) => page.evaluate(`(() => { const w = window.__KYNT_QA__, s = w.sim(); ${body} })()`) as Promise<T>;
async function start(page: Page, hero: string, form: number) {
  await page.addInitScript(() => localStorage.setItem('kyntraze-mastery-v1-qa', JSON.stringify({ v: 1, invite: 'dismissed' })));
  await page.goto(`/?seed=31&qa=1&hero=${hero}${hero === 'kai' ? '&form3=1' : '&ascend=1'}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__), undefined, { timeout: 180_000 });
  await page.waitForTimeout(1200);
  await qa(
    page,
    's.player.maxHp = s.player.hp = 1e6; s.player.nextXp = 1e9; s.spawnTimer = 1e9; s.enemies.length = 0; s.renF2 = true; s.soraF2 = true; s.b22.vex.forms = [true, true];',
  );
  for (let a = 0; a < 3 && (await qa<number>(page, 'return s.player.form;')) !== form; a++) {
    await qa(page, 's.player.drive = 100;');
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(350);
    await page.keyboard.press(`Digit${form}`);
    await page.waitForTimeout(3500);
  }
  await page.waitForFunction(
    () => !(window as unknown as { __KYNT_QA__: { sim(): { cinema: unknown } } }).__KYNT_QA__.sim().cinema,
    undefined,
    { timeout: 20_000 },
  );
}
async function film(page: Page, dir: string, tag: string, ms: number, act: () => Promise<void>) {
  const shots: Promise<unknown>[] = [];
  let i = 0,
    done = false;
  const t0 = Date.now();
  const loop = (async () => {
    while (!done && Date.now() - t0 < ms) {
      const n = String(i++).padStart(3, '0');
      const pos = await qa<{ x: number; y: number }>(
        page,
        'const c = window.__KYNT_QA__.heroPose ? window.__KYNT_QA__.heroPose() : null; return { x: 480, y: 300 };',
      );
      void pos;
      await page.screenshot({ path: `${dir}/${tag}-${n}.png`, clip: { x: 300, y: 90, width: 360, height: 360 } });
    }
  })();
  await act();
  done = true;
  await loop;
  await Promise.all(shots);
  return i;
}
for (const { hero, form } of FORMS)
  test(`${hero} form ${form}: a full real flight and a slam, filmed`, async ({ page }) => {
    test.setTimeout(240_000);
    const dir = `${p03RunDir()}/flight-${hero}${form}`;
    mkdirSync(dir, { recursive: true });
    await start(page, hero, form);
    await qa(page, 's.player.drive = 100; s.player.flyCd = 0;');
    const n = await film(page, dir, 'a', 7000, async () => {
      await page.keyboard.press('AltLeft');
      await page.waitForTimeout(700);
      await page.keyboard.down('KeyD');
      await page.waitForTimeout(1000);
      await page.keyboard.up('KeyD');
      await page.keyboard.down('KeyA');
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(700);
      await page.keyboard.up('KeyW');
      await page.keyboard.up('KeyA');
      await page.waitForTimeout(900);
      await page.keyboard.press('AltLeft');
      await page.waitForTimeout(1200);
    });
    await qa(page, 's.player.drive = 100; s.player.flyCd = 0;');
    const m = await film(page, dir, 'b', 2500, async () => {
      await page.keyboard.press('AltLeft');
      await page.waitForTimeout(300);
      await page.keyboard.down('KeyS');
      await page.waitForTimeout(500);
      await page.keyboard.up('KeyS');
      await page.keyboard.press('AltLeft');
      await page.waitForTimeout(1200);
    });
    report(`flight-${hero}${form}.json`, { frames: n, short: m });
  });

const GROUND = (process.env.P03_GROUND ?? '')
  .split(',')
  .filter(Boolean)
  .map(x => {
    const [h, f] = x.split(':');
    return { hero: h, form: Number(f) };
  });
for (const { hero, form } of GROUND)
  test(`${hero} form ${form}: ground motion (run, stop, reverse, four dashes), filmed`, async ({ page }) => {
    test.setTimeout(240_000);
    const dir = `${p03RunDir()}/ground-${hero}${form}`;
    mkdirSync(dir, { recursive: true });
    await start(page, hero, form);
    const n = await film(page, dir, 'g', 7500, async () => {
      await page.keyboard.down('KeyD');
      await page.waitForTimeout(700);
      await page.keyboard.up('KeyD');
      await page.waitForTimeout(250);
      await page.keyboard.down('KeyA');
      await page.waitForTimeout(500);
      await page.keyboard.up('KeyA');
      await page.waitForTimeout(200);
      for (const k of ['KeyD', 'KeyS', 'KeyA', 'KeyW']) {
        await qa(page, 's.player.dashCooldown = 0; s.player.dashUsed = 0;');
        await page.keyboard.down(k);
        await page.waitForTimeout(80);
        await page.keyboard.press('Space');
        await page.waitForTimeout(420);
        await page.keyboard.up(k);
        await page.waitForTimeout(250);
      }
      await page.keyboard.down('KeyS');
      await page.keyboard.down('KeyD');
      await page.waitForTimeout(600);
      await page.keyboard.up('KeyS');
      await page.keyboard.up('KeyD');
      await page.waitForTimeout(400);
    });
    report(`ground-${hero}${form}.json`, { frames: n });
  });
