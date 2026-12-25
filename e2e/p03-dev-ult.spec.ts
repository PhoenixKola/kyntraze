import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p03RunDir, report } from './p03-run';
/* P03-05 earned ultimate review: each hero's ultimate cast with the real R key into a training crowd at normal speed, filmed every ~100 ms around the
   fighter, with the sim's ultimate timeline (t, step, hits) per frame. Labelled QA (?qa=1): survival, no level-ups, ultimate unlocked and charged instead of earned.
   P03_ULT=kai:0,kai:2,... (hero:form; form > 0 is entered first with F + digit) */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 960, height: 540 } });
const LIST = (process.env.P03_ULT ?? 'kai:0')
  .split(',')
  .filter(Boolean)
  .map(x => {
    const [h, f] = x.split(':');
    return { hero: h, form: Number(f ?? 0) };
  });
const qa = <T>(page: Page, body: string) => page.evaluate(`(() => { const w = window.__KYNT_QA__, s = w.sim(); ${body} })()`) as Promise<T>;
async function film(page: Page, dir: string, tag: string, act: () => Promise<void>) {
  let i = 0,
    done = false;
  const loop = (async () => {
    while (!done)
      await page.screenshot({
        path: `${dir}/${tag}-${String(i++).padStart(3, '0')}.png`,
        clip: { x: 180, y: 30, width: 600, height: 480 },
      });
  })();
  await act();
  done = true;
  await loop;
  return i;
}
for (const { hero, form } of LIST)
  test(`${hero} form ${form}: earned ultimate into a crowd, filmed`, async ({ page }) => {
    test.setTimeout(240_000);
    const dir = `${p03RunDir()}/ult-${hero}${form}`;
    mkdirSync(dir, { recursive: true });
    const errors: string[] = [];
    page.on('pageerror', x => errors.push(String(x).slice(0, 300)));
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
    if (form > 0) {
      await page.keyboard.press('KeyF');
      await page.waitForTimeout(250);
      await page.keyboard.press(`Digit${form}`);
      await page.waitForFunction(
        want => {
          const s = (window as unknown as { __KYNT_QA__: { sim: () => { cinema: unknown; player: { form: number } } } }).__KYNT_QA__.sim();
          return !s.cinema && s.player.form === want;
        },
        form,
        { timeout: 20_000 },
      );
      await page.waitForTimeout(800);
    }
    await qa(
      page,
      'for (let i = 0; i < 9; i++) w.spawn(["pursuer","bruiser","flanker","ranged"][i % 4], Math.cos(i * 0.7) * (150 + i * 6), Math.sin(i * 0.7) * (110 + i * 5)); s.b22.ult.unlocked = true; s.b22.ult.charge = 100; s.b22.ult.cd = 0;',
    );
    await page.waitForTimeout(400);
    const timeline: { frame: number; act: string | null; t: number; step: number; hits: number; foes: number }[] = [];
    let f = 0;
    const n = await film(page, dir, 'u', async () => {
      await page.waitForTimeout(200);
      await page.keyboard.press('KeyR');
      const t0 = Date.now();
      while (Date.now() - t0 < 4200) {
        const st = await qa<{ a: string | null; t: number; step: number; hits: number; foes: number }>(
          page,
          'const a = s.b22.ult.act; return { a: a ? a.id : null, t: a ? a.t : -1, step: a ? a.step : -1, hits: a ? a.hits.length : 0, foes: s.enemies.filter(e => e.hp > 0).length };',
        );
        timeline.push({ frame: f++, act: st.a, t: st.t, step: st.step, hits: st.hits, foes: st.foes });
        await page.waitForTimeout(100);
      }
    });
    report(`ult-${hero}${form}.json`, { frames: n, fired: timeline.some(x => x.act), timeline, errors });
  });
