import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p03RunDir, report } from './p03-run';
/* P03-07 companion fusion review: transform with real keys, then Overdrive (G) with the companion in a chosen growth look, fight, fly, and let the fusion expire
   and reform, filmed every ~100 ms around the fighter with the authoritative companion / Overdrive state per frame. Labelled QA (?qa=1): survival, no level-ups,
   Ren/Sora Form II and Astra's second ascension unlocked, Drive and Overdrive meter filled, expiry shortened. P03_FUSION=kai:2:1,kai:3:3,... (hero:form:look) */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 960, height: 540 } });
const LIST = (process.env.P03_FUSION ?? 'kai:2:1')
  .split(',')
  .filter(Boolean)
  .map(x => {
    const [h, f, l] = x.split(':');
    return { hero: h, form: Number(f), look: Number(l ?? 1) };
  });
const qa = <T>(page: Page, body: string) => page.evaluate(`(() => { const w = window.__KYNT_QA__, s = w.sim(); ${body} })()`) as Promise<T>;
const hold = async (page: Page, keys: string[], ms: number) => {
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForTimeout(ms);
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
};
for (const { hero, form, look } of LIST)
  test(`${hero} form ${form} look ${look}: fusion merge, fight, flight, expiry, reform`, async ({ page }) => {
    test.setTimeout(240_000);
    const dir = `${p03RunDir()}/fuse-${hero}${form}-${look}`;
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
      `s.player.maxHp = s.player.hp = 1e6; s.player.nextXp = 1e9; s.spawnTimer = 1e9; s.enemies.length = 0; s.renF2 = true; s.soraF2 = true; s.player.drive = 100; if (s.hero === "astra") s.earnedStage = Math.max(s.earnedStage || 0, 2); s.run.config = { ...s.run.config, bondLook: ${look} };`,
    );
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
    await page.waitForTimeout(900);
    await qa(
      page,
      'for (let i = 0; i < 7; i++) w.spawn(["pursuer","bruiser","flanker","ranged"][i % 4], Math.cos(i * 0.9) * (190 + i * 8), Math.sin(i * 0.9) * (130 + i * 6)); s.player.odMeter = 100; s.player.drive = 100;',
    );
    const timeline: { frame: number; odT: number; fam: string | null; form: number; fly: boolean }[] = [];
    let i = 0,
      done = false,
      f = 0;
    const loop = (async () => {
      while (!done)
        await page.screenshot({ path: `${dir}/f-${String(i++).padStart(3, '0')}.png`, clip: { x: 230, y: 60, width: 500, height: 420 } });
    })();
    const sample = async () => {
      const st = await qa<{ od: number; fam: string | null; form: number; fly: boolean }>(
        page,
        'const fm = s.fam; return { od: s.player.odT, fam: fm ? String(fm.state ?? fm.mode ?? fm.phase ?? "on") : null, form: s.player.form, fly: !!s.player.flying };',
      );
      timeline.push({ frame: f++, odT: st.od, fam: st.fam, form: st.form, fly: st.fly });
    };
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyG');
    for (let k = 0; k < 18; k++) {
      await sample();
      await page.waitForTimeout(100);
    } // merge
    for (let k = 0; k < 4; k++) {
      await page.keyboard.press('KeyQ');
      await sample();
      await hold(page, ['KeyD'], 250);
      await page.keyboard.press('KeyE');
      await sample();
      await hold(page, ['KeyA'], 250);
    } // active combat
    for (const k of ['KeyW', 'KeyW', 'KeyS', 'KeyA']) {
      await hold(page, [k], 400);
      await sample();
    } // facings: north, south, west
    await qa(page, 's.player.flyCd = 0; s.player.drive = 100;');
    await page.keyboard.press('AltLeft');
    for (let k = 0; k < 6; k++) {
      await sample();
      await hold(page, [k < 3 ? 'KeyD' : 'KeyW'], 150);
    }
    await page.keyboard.press('AltLeft'); // fused flight
    for (let k = 0; k < 6; k++) {
      await sample();
      await page.waitForTimeout(100);
    }
    await qa(page, 's.player.odT = Math.min(s.player.odT, 0.4);'); // labelled: expiry shortened
    for (let k = 0; k < 30; k++) {
      await sample();
      await page.waitForTimeout(100);
    } // expiry and reform
    done = true;
    await loop;
    report(`fuse-${hero}${form}-${look}.json`, { frames: i, timeline, errors, fused: timeline.some(x => x.odT > 0) });
  });
