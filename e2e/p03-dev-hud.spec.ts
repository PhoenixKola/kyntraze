import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p03RunDir, report } from './p03-run';
/* P03 combat HUD at the four target sizes: a transformed hero mid-fight with a foe line, stills per size and a page-overflow check (no scroll, no element past the viewport). P03_HUD=kai,astra */
const HEROES = (process.env.P03_HUD ?? 'kai,astra').split(',').filter(Boolean);
const SIZES = [
  [1920, 1080],
  [1280, 720],
  [960, 540],
  [640, 360],
] as const;
const qa = <T>(page: Page, body: string) => page.evaluate(`(() => { const w = window.__KYNT_QA__, s = w.sim(); ${body} })()`) as Promise<T>;
for (const hero of HEROES)
  test(`${hero}: combat HUD at 1920, 1280, 960 and 640`, async ({ page }) => {
    test.setTimeout(240_000);
    const dir = `${p03RunDir()}/hud-${hero}`;
    mkdirSync(dir, { recursive: true });
    const errs: string[] = [];
    page.on('pageerror', x => errs.push(String(x).slice(0, 200)));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(() => localStorage.setItem('kyntraze-mastery-v1-qa', JSON.stringify({ v: 1, invite: 'dismissed' })));
    await page.goto(`/?seed=31&qa=1&hero=${hero}${hero === 'kai' ? '&form3=1' : '&ascend=1'}`);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId(`hero-card-${hero}`).click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__), undefined, {
      timeout: 180_000,
    });
    await page.waitForTimeout(1200);
    await qa(
      page,
      's.player.maxHp = s.player.hp = 1e6; s.player.nextXp = 1e9; s.spawnTimer = 1e9; s.earnedStage = Math.max(s.earnedStage ?? 0, 2);',
    );
    for (let a = 0; a < 3 && (await qa<number>(page, 'return s.player.form;')) === 0; a++) {
      await qa(page, 's.player.drive = 100;');
      await page.keyboard.press('KeyF');
      await page.waitForTimeout(350);
      await page.keyboard.press('Digit1');
      await page.waitForTimeout(3500);
    }
    await page.waitForFunction(
      () => !(window as unknown as { __KYNT_QA__: { sim(): { cinema: unknown } } }).__KYNT_QA__.sim().cinema,
      undefined,
      { timeout: 20_000 },
    );
    const out: Record<string, unknown> = {};
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(500);
      await qa(
        page,
        "s.enemies.length = 0; for (const [dx, dy] of [[160, 0], [220, -60], [220, 60]]) w.spawn('bruiser', dx, dy); for (const e of s.enemies) { e.maxHp = e.hp = 1e6; e.speed = 0; } s.player.qCooldown = 0;",
      );
      await page.mouse.move(w / 2 + 150, h / 2);
      await page.keyboard.press('KeyQ');
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${dir}/hud-${w}.png` });
      const m = await page.evaluate(() => {
        const vw = innerWidth,
          vh = innerHeight,
          bad: string[] = [];
        for (const el of document.querySelectorAll('[data-testid="hud"] *')) {
          const r = el.getBoundingClientRect(),
            cs = getComputedStyle(el);
          if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
          if (r.right > vw + 1 || r.bottom > vh + 1 || r.left < -1 || r.top < -1)
            bad.push(
              `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`,
            );
        }
        return {
          scrollW: document.documentElement.scrollWidth,
          scrollH: document.documentElement.scrollHeight,
          vw,
          vh,
          outside: bad.slice(0, 12),
        };
      });
      out[`${w}`] = m;
      expect(m.scrollW, `${w} page scroll`).toBeLessThanOrEqual(m.vw);
      expect(m.scrollH, `${h} page scroll`).toBeLessThanOrEqual(m.vh);
    }
    report(`hud-${hero}.json`, { form: await qa<number>(page, 'return s.player.form;'), sizes: out, errors: errs });
    expect(errs).toEqual([]);
  });
