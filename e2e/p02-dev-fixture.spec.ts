import { test, expect, type Page } from '@playwright/test';
import { p02RunDir, report } from './p02-run';
/* P02 E: the synthetic TEST-ONLY hero through the real production app, composed by the dev-only harness (harness/fixture.html: the shipped five plus
   the fixture, installed through the public extension points). Real scenes, real input at normal speed. Labelled QA use: ?qa=1&ascend=1 opens the
   transformations; window.__KYNT_QA__ is only READ except where a line says "labelled". */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 1280, height: 720 } });
type QA = { sim: () => any };
const H = 'fixture-hero';
const errs = (page: Page) => { const e: string[] = []; page.on('pageerror', x => e.push(String(x))); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) e.push(m.text()); }); return e; };
const missing = (page: Page) => { const m: string[] = []; page.on('console', x => { if (/__MISSING|texture .* not found|Failed to process file/i.test(x.text())) m.push(x.text()); }); page.on('response', r => { const ty = r.request().resourceType(), ct = r.headers()['content-type'] ?? ''; if (r.status() >= 400 || (ty === 'image' && !ct.startsWith('image/'))) m.push(`${r.status()} ${ct} ${r.url()}`); }); page.on('requestfailed', r => m.push(`failed ${r.url()}`)); return m; };   /* a dev server answers an unknown file with its HTML page: an image request that gets HTML is missing art */
const shot = (page: Page, name: string) => page.screenshot({ path: `${p02RunDir()}/fixture-${name}.png` });
const read = <T,>(page: Page, body: string) => page.evaluate(`(() => { const s = window.__KYNT_QA__.sim(); ${body} })()`) as Promise<T>;
async function offers(page: Page) { for (let i = 0; i < 8; i++) { if (!(await page.getByTestId('level-up').isVisible().catch(() => false))) return; await page.locator('[data-testid^="upgrade-"]').first().click({ timeout: 5000 }).catch(() => undefined); await page.waitForTimeout(400); } }

test('Rush: the fixture hero is picked in the real hero select, plays its own kit, transforms through both forms, its companion assists, fuses and returns', async ({ page }) => {
  const e = errs(page), miss = missing(page);
  await page.goto(`/harness/fixture.html?seed=41&qa=1&hero=fixture-hero&ascend=1`); await page.getByTestId('play-button').click(); await page.getByTestId('nexus-heroes').click();
  await page.getByRole('button', { name: 'Next page' }).click(); await expect(page.getByTestId(`hero-card-${H}`)).toBeVisible(); await page.getByTestId(`hero-card-${H}`).click(); await shot(page, 'rush-select');
  await page.getByTestId('start-run').click(); await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: QA }).__KYNT_QA__)); await page.waitForTimeout(1500);
  expect(await read<string>(page, 'return s.hero;')).toBe(H);
  await page.evaluate(() => { const s = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim(); s.player.maxHp = s.player.hp = 1e5; });   // labelled: survival for the clip
  const t0 = await read<number>(page, 'return s.kills;');
  for (let i = 0; i < 10; i++) { await offers(page); await page.keyboard.down(['KeyW', 'KeyD', 'KeyS', 'KeyA'][i % 4]); await page.keyboard.press('KeyQ'); await page.waitForTimeout(300); await page.keyboard.press('KeyE'); await page.waitForTimeout(300); await page.keyboard.press('KeyR'); await page.waitForTimeout(500); await page.keyboard.up(['KeyW', 'KeyD', 'KeyS', 'KeyA'][i % 4]); }
  await shot(page, 'rush-combat'); if (e.length) console.log('PAGE ERRORS', e.slice(0, 5)); const k1 = await read<number>(page, 'return s.kills;'); expect(k1).toBeGreaterThan(t0);
  const famStrikes = await read<number>(page, 'return s.fam ? 1 : 0;'); expect(famStrikes).toBe(1);
  const forms: number[] = [];
  for (const f of [1, 2]) {
    if (f === 2) {   // a form can only be chosen from the base form, after its cooldown: end form 1 (labelled: Drive nearly drained) and wait the cooldown out in real time
      await page.evaluate(() => { (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player.drive = 0.01; });
      await page.waitForFunction(() => { const p = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player; return p.form === 0 && p.formCooldown <= 0; }, undefined, { timeout: 40_000, polling: 250 });
    }
    await page.evaluate(() => { (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player.drive = 100; });   // labelled: Drive filled instead of earned
    for (let a = 0; a < 3; a++) { await offers(page); await page.keyboard.press('KeyF'); await page.waitForTimeout(400); await page.keyboard.press(`Digit${f}`); await page.waitForTimeout(3500); if ((await read<number>(page, 'return s.player.form;')) === f) break; }
    forms.push(await read<number>(page, 'return s.player.form;')); await shot(page, `rush-form${f}`);
  }
  expect(forms).toEqual([1, 2]);
  // fusion: the Overdrive meter is labelled-filled, G starts it on the real input path; the companion merges, is gone while fused, and reforms after
  await page.evaluate(() => { (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player.odMeter = 100; });
  await offers(page); await page.keyboard.press('KeyG'); await page.waitForTimeout(700);
  const fused = await read<{ odT: number; fam: string }>(page, 'return { odT: s.player.odT, fam: s.fam ? s.fam.mode : "none" };'); await shot(page, 'rush-fusion');
  expect(fused.odT).toBeGreaterThan(0); expect(['merge', 'gone']).toContain(fused.fam);
  let reformed = false; for (let i = 0; i < 80 && !reformed; i++) { await offers(page); reformed = await read<boolean>(page, 'return s.player.odT <= 0 && !!s.fam && !["merge", "gone"].includes(s.fam.mode);'); if (!reformed) await page.waitForTimeout(250); }
  expect(reformed).toBe(true);
  const back = await read<string>(page, 'return s.fam.mode;'); await page.waitForTimeout(800); await shot(page, 'rush-reform');
  report(`fixture-rush.json`, { hero: H, kills: k1, forms, fused, back, errors: e, missing: miss });
  expect(e).toEqual([]); expect(miss).toEqual([]);
});
