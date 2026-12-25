import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p03RunDir, report } from './p03-run';
/* P03 crowded local co-op at normal speed: P1 (keyboard + mouse) transforms and fights, P2 (the arrow-key set) moves and casts at the same time into a dense crowd,
   then P1's earned ultimate. Filmed every ~100 ms. Labelled QA (?qa=1): survival raised, Drive and ultimate charge filled, training foes spawned. P03_COOP=astra:kai */
const PAIRS = (process.env.P03_COOP ?? 'astra:kai')
  .split(',')
  .filter(Boolean)
  .map(x => x.split(':') as [string, string]);
const qa = <T>(page: Page, body: string) => page.evaluate(`(() => { const w = window.__KYNT_QA__, s = w.sim(); ${body} })()`) as Promise<T>;
test.use({ video: 'on', viewport: { width: 1280, height: 720 } });
for (const [p1, p2] of PAIRS)
  test(`co-op ${p1} + ${p2}: transform, both fight a crowd, ultimate, filmed`, async ({ page }) => {
    test.setTimeout(300_000);
    const dir = `${p03RunDir()}/coop-${p1}-${p2}`;
    mkdirSync(dir, { recursive: true });
    const errs: string[] = [];
    page.on('pageerror', x => errs.push(String(x).slice(0, 200)));
    await page.addInitScript(h => {
      localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: h, settings: {} }));
      localStorage.setItem('kyntraze-mastery-v1-qa', JSON.stringify({ v: 1, invite: 'dismissed' }));
    }, p1);
    await page.goto(`/?seed=9&qa=1&hero=${p1}&ascend=1`);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('mode-open').click();
    const invite = page.getByRole('button', { name: 'Not now' });
    if (await invite.isVisible().catch(() => false)) await invite.click();
    await page.getByTestId('coop-local').click();
    await page.getByTestId(`coop-${p2}`).click();
    await page.getByTestId('mode-confirm').click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__), undefined, {
      timeout: 180_000,
    });
    await page.waitForTimeout(1200);
    const party = await qa<boolean>(page, 'return !!s.party || !!s.b22.party;');
    expect(party).toBe(true);
    await qa(
      page,
      's.player.maxHp = s.player.hp = 1e6; s.spawnTimer = 1e9; s.player.nextXp = 1e9; s.earnedStage = Math.max(s.earnedStage ?? 0, 2); for (const sl of (s.party?.slots ?? [])) { if (sl.player) { sl.player.maxHp = sl.player.hp = 1e6; } }',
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
    await qa(
      page,
      "s.enemies.length = 0; for (let i = 0; i < 14; i++) { const a = i * 0.45, r = 150 + (i % 4) * 45; w.spawn(['bruiser', 'pursuer', 'flanker'][i % 3], Math.cos(a) * r, Math.sin(a) * r * 0.7); } for (const e of s.enemies) { e.maxHp = e.hp = 1e6; e.speed *= 0.3; }",
    );
    let i = 0,
      done = false;
    const loop = (async () => {
      while (!done) await page.screenshot({ path: `${dir}/c-${String(i++).padStart(3, '0')}.png` });
    })();
    await page.mouse.move(800, 360);
    for (const [k1, k2] of [
      ['KeyQ', 'Comma'],
      ['KeyE', 'Period'],
      ['KeyQ', 'Slash'],
      ['KeyE', 'Comma'],
    ] as const) {
      await page.keyboard.down('ArrowRight');
      await page.keyboard.press(k1);
      await page.keyboard.press(k2);
      await page.waitForTimeout(600);
      await page.keyboard.up('ArrowRight');
      await page.keyboard.down('ArrowLeft');
      await page.waitForTimeout(500);
      await page.keyboard.up('ArrowLeft');
      await page.waitForTimeout(400);
    }
    await qa(page, 's.b22.ult.unlocked = true; s.b22.ult.charge = 100; s.b22.ult.cd = 0;');
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(3200);
    done = true;
    await loop;
    const st = await qa<{ form: number; ult: boolean; foes: number }>(
      page,
      'return { form: s.player.form, ult: !!s.b22.ult.act || (s.b22.ev ?? []).some(e => e.kind === "ult_start"), foes: s.enemies.length };',
    );
    report(`coop-${p1}-${p2}.json`, { frames: i, ...st, errors: errs });
    expect(errs).toEqual([]);
  });
