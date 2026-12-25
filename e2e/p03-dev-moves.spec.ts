import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p03RunDir, report } from './p03-run';
/* P03 ability review: every core slot of one hero form, fired with real keys at normal speed against a line of training foes, filmed every ~100 ms.
   Labelled QA (?qa=1): survival, no level-ups, Drive filled for the transformation, training foes spawned to the right with large health, cooldowns reset between
   slots so each move is seen once. P03_MOVES=kai:0,kai:2,... */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 960, height: 540 } });
const LIST = (process.env.P03_MOVES ?? 'kai:2')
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
    's.player.maxHp = s.player.hp = 1e6; s.player.nextXp = 1e9; s.spawnTimer = 1e9; s.enemies.length = 0; s.renF2 = true; s.soraF2 = true;',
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
const foes = (page: Page) =>
  qa(
    page,
    "s.enemies.length = 0; for (const [dx, dy] of [[130, 0], [170, -50], [170, 50], [230, -20], [240, 40], [300, 0]]) w.spawn(['bruiser', 'pursuer', 'pursuer', 'bruiser', 'flanker', 'bruiser'][Math.abs(dx + dy) % 6], dx, dy); for (const e of s.enemies) { e.maxHp = e.hp = 1e6; e.speed = 0; } s.player.aimX = 1; s.player.aimY = 0;",
  );
const reset = (page: Page) =>
  qa(
    page,
    's.player.qCooldown = 0; s.player.beamCooldown = 0; s.player.sphereCooldown = 0; s.player.sigCd = 0; s.player.drive = 100; for (const k of Object.keys(s.hx.cd ?? {})) s.hx.cd[k] = 0;',
  );
async function film(page: Page, dir: string, tag: string, act: () => Promise<void>) {
  let i = 0,
    done = false;
  const loop = (async () => {
    while (!done)
      await page.screenshot({
        path: `${dir}/${tag}-${String(i++).padStart(3, '0')}.png`,
        clip: process.env.P03_WIDE ? { x: 120, y: 40, width: 800, height: 460 } : { x: 260, y: 70, width: 480, height: 400 },
      });
  })();
  await act();
  done = true;
  await loop;
  return i;
}
for (const { hero, form } of LIST)
  test(`${hero} form ${form}: auto, Q, E, R, V with real keys, filmed`, async ({ page }) => {
    test.setTimeout(300_000);
    const dir = `${p03RunDir()}/moves-${hero}${form}`;
    mkdirSync(dir, { recursive: true });
    await start(page, hero, form);
    await foes(page);
    await page.mouse.move(700, 270);
    await page.waitForTimeout(400);
    const marks: Record<string, number> = {};
    let frame = 0;
    const n = await film(page, dir, 'm', async () => {
      const mark = async (k: string) => {
        marks[k] = frame;
      };
      const tick = setInterval(() => {
        frame++;
      }, 100);
      await mark('auto');
      await page.waitForTimeout(1600);
      for (const [k, hold, wait] of [
        ['KeyQ', 90, 1700],
        ['KeyE', 600, 1900],
        ['KeyR', 90, 2300],
        ['KeyV', 900, 2000],
      ] as const) {
        await reset(page);
        await foes(page);
        await page.mouse.move(700, 270);
        await mark(k);
        await page.keyboard.down(k);
        await page.waitForTimeout(hold);
        await page.keyboard.up(k);
        await page.waitForTimeout(wait);
      }
      clearInterval(tick);
    });
    report(`moves-${hero}${form}.json`, { frames: n, marks });
  });
