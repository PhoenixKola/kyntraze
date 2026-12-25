import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p03RunDir, report } from './p03-run';
/* P03 transformation review: each transformation entered with real keys (F, then the stage digit) from the base form at normal speed, filmed every ~100 ms
   cropped around the fighter through the whole reveal, with the sim's cinema / form timeline per frame. Labelled QA (?qa=1): survival, no level-ups,
   Ren/Sora Form II unlocked, Drive filled. P03_REVEAL=kai:1,kai:2,... */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 960, height: 540 } });
const LIST = (process.env.P03_REVEAL ?? 'kai:2')
  .split(',')
  .filter(Boolean)
  .map(x => {
    const [h, f] = x.split(':');
    return { hero: h, form: Number(f) };
  });
const qa = <T>(page: Page, body: string) => page.evaluate(`(() => { const w = window.__KYNT_QA__, s = w.sim(); ${body} })()`) as Promise<T>;
async function film(page: Page, dir: string, tag: string, act: () => Promise<void>) {
  let i = 0,
    done = false;
  const loop = (async () => {
    while (!done)
      await page.screenshot({
        path: `${dir}/${tag}-${String(i++).padStart(3, '0')}.png`,
        clip: { x: 300, y: 90, width: 360, height: 360 },
      });
  })();
  await act();
  done = true;
  await loop;
  return i;
}
for (const { hero, form } of LIST)
  test(`${hero} form ${form}: transformation and revert, filmed`, async ({ page }) => {
    test.setTimeout(240_000);
    const dir = `${p03RunDir()}/reveal-${hero}${form}`;
    mkdirSync(dir, { recursive: true });
    await page.addInitScript(() => localStorage.setItem('kyntraze-mastery-v1-qa', JSON.stringify({ v: 1, invite: 'dismissed' })));
    await page.goto(`/?seed=31&qa=1&hero=${hero}${hero === 'kai' ? '&form3=1' : '&ascend=1'}`);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId(`hero-card-${hero}`).click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__), undefined, {
      timeout: 180_000,
    });
    await page.waitForTimeout(1500);
    await qa(
      page,
      's.player.maxHp = s.player.hp = 1e6; s.player.nextXp = 1e9; s.spawnTimer = 1e9; s.enemies.length = 0; s.renF2 = true; s.soraF2 = true; s.player.drive = 100; if (s.hero === "astra") s.earnedStage = Math.max(s.earnedStage || 0, 2);',
    );
    const timeline: { frame: number; cinema: boolean; form: number }[] = [];
    let f = 0;
    const n = await film(page, dir, 'r', async () => {
      await page.waitForTimeout(300);
      await page.keyboard.press('KeyF');
      await page.waitForTimeout(250);
      await page.keyboard.press(`Digit${form}`);
      const t0 = Date.now();
      while (Date.now() - t0 < 5200) {
        const st = await qa<{ c: boolean; f: number }>(page, 'return { c: !!s.cinema, f: s.player.form };');
        timeline.push({ frame: f++, cinema: st.c, form: st.f });
        await page.waitForTimeout(100);
      }
    });
    report(`reveal-${hero}${form}.json`, { frames: n, timeline, reached: timeline.length ? timeline[timeline.length - 1].form : -1 });
  });
