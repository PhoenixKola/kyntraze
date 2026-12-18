import { test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './tc-run';

/* Pass C4/C5 evidence: the minimap in every arena and status, the Drive gauge at the brief's fill levels, and the HUD at small viewports.
   TC_TAG names the folder; TC_PART=map|drive|fit limits the run. */
const TAG = process.env.TC_TAG ?? 'wip', PART = process.env.TC_PART ?? '';
const sim = (page: Page, f: string) => page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const spawn = (page: Page, list: [string, number, number][]) => page.evaluate(f => { const Q = (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__; for (const [k, x, y] of f) Q.spawn(k, x, y); }, list);
async function boot(page: Page, arena: string, hero = 'kai') {
  await page.goto(`/?qa=1&unlock=all&seed=22&arena=${arena}`); await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click(); await page.getByTestId(`hero-card-${hero}`).click(); await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__)); await page.waitForTimeout(2200);
}
const calm = (page: Page) => sim(page, 's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; const p = s.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; s.arenaHazard.nextAt = 1e9;');
const ring = (kind: string, n: number, r: number): [string, number, number][] => Array.from({ length: n }, (_, i) => [kind, Math.cos(i * 2.4) * (r + (i % 3) * 40), Math.sin(i * 2.4) * (r + (i % 3) * 40)]);

test('minimap: every arena', async ({ page }) => {
  test.skip(PART !== '' && PART !== 'map'); test.setTimeout(600_000);
  const dir = shotDir(TAG, 'map'), log: Record<string, unknown> = {};
  for (const arena of ['gloam', 'ashen', 'aetherfall', 'paradox', 'seam', 'archive']) {
    // classic mode only boots Gloam / Ashen; the realm and Odyssey arenas are drawn by pointing the run's arena id (what the minimap snapshot reads) at them
    if (arena === 'gloam' || arena === 'ashen') await boot(page, arena); else await sim(page, `s.arenaId = '${arena}';`);
    await calm(page); await spawn(page, [...ring('pursuer', 5, 200), ...ring('pursuer', 6, 600), ['aegis', 260, -120]]);
    await page.waitForTimeout(500);
    await page.getByTestId('minimap').screenshot({ path: join(dir, `arena-${arena}.png`) });
    log[arena] = await page.evaluate(() => { const m = document.querySelector('[data-testid="minimap"]')!; return { arena: m.getAttribute('data-arena'), label: m.getAttribute('aria-label'), box: m.getBoundingClientRect().toJSON() }; });
  }
  await boot(page, 'gloam');
  const states: [string, string, [string, number, number][]][] = [['clear', '', []], ['contact', '', ring('pursuer', 3, 150)], ['elite', '', [['aegis', 160, 40], ...ring('pursuer', 2, 140)]],
    ['swarm', '', ring('pursuer', 9, 180)], ['overrun', '', ring('pursuer', 18, 200)], ['caster', '', [...ring('halo_scribe', 4, 220), ...ring('pursuer', 4, 260)]]];
  for (const [id, , foes] of states) { await calm(page); await spawn(page, foes); await page.waitForTimeout(450); await page.getByTestId('minimap').screenshot({ path: join(dir, `status-${id}.png`) }); log[id] = await page.getByTestId('minimap').getAttribute('aria-label'); }
  await calm(page); await sim(page, 's.arenaHazard.nextAt = s.time;'); await page.waitForTimeout(700);
  await page.getByTestId('minimap').screenshot({ path: join(dir, 'status-hazard-warn.png') }); log.hazardWarn = await page.getByTestId('minimap').getAttribute('aria-label');
  await page.waitForTimeout(1500); await page.getByTestId('minimap').screenshot({ path: join(dir, 'status-hazard-live.png') });
  await calm(page); await spawn(page, [['warden', 260, 0]]); await page.waitForTimeout(1500); await sim(page, 's.player.invulnerable = 1e9;');
  await page.getByTestId('minimap').screenshot({ path: join(dir, 'status-boss.png') }); log.boss = await page.getByTestId('minimap').getAttribute('aria-label');
  await page.screenshot({ path: join(dir, 'boss-hud-1280.png') });
  for (const [w, h] of [[640, 360], [960, 540], [1920, 1080]] as const) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400); await page.screenshot({ path: join(dir, `boss-hud-${w}.png`) }); }
  report(`map-${TAG}.json`, log);
});

test('drive gauge: fills, forms, widths', async ({ page }) => {
  test.skip(PART !== '' && PART !== 'drive'); test.setTimeout(300_000);
  const dir = shotDir(TAG, 'drive'), log: Record<string, unknown> = {};
  await boot(page, 'gloam'); await calm(page);
  for (const [w, h] of [[1280, 720], [640, 360], [1920, 1080]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const [id, js] of [['d0', 'p.drive = 0;'], ['d64', 'p.drive = 64;'], ['d65', 'p.drive = 65;'], ['d98', 'p.drive = 98;'], ['d99', 'p.drive = 99;'], ['d100', 'p.drive = 100;'], ['d100-locked', 'p.drive = 100; s.cometUnlocked = false; s.apexUnlocked = false;'],
      ['f1-60', 'p.form = 1; p.drive = 60;'], ['f2-100', 'p.form = 2; p.drive = 100;'], ['f3-100', 'p.form = 3; p.drive = 100;'], ['f3-40', 'p.form = 3; p.drive = 40;']] as const) {
      await sim(page, `const p = s.player; p.form = 0; p.formCooldown = 0; s.cometUnlocked = true; s.apexUnlocked = true; s.apexGate = 0; ${js}`); await page.waitForTimeout(260);
      const bar = page.locator('.bar-form').first(); await bar.screenshot({ path: join(dir, `${w}-${id}.png`) });
      if (w === 1280) log[id] = await bar.evaluate(el => ({ ticks: el.querySelectorAll('u').length, cap: el.querySelector('.cap')?.className ?? null, text: el.textContent }));
    }
  }
  report(`drive-${TAG}.json`, log);
});
