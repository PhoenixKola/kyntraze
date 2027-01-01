import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './td-run';

/* Pass D6 HUD: Kai's Transcendence badge (feat pips, ready, spent with a refusal) and the flight tooltips at 640x360, 960x540 and 1920x1080.
   Fixture (labelled): Stillfire form, feats and the spent flag are set on the live run so each badge state is shown; the refusal comes from a real G press. Each badge
   must sit inside the viewport, keep its text unclipped and overlap no other HUD panel; frames are also inspected by eye (the tiles' status tags carry no test id). */
const TAG = process.env.TD_TAG ?? 'wip';
const sim = (page: Page, f: string) =>
  page.evaluate(new Function(`return (function(){ const s = window.__KYNT_QA__.sim(); ${f} })()`) as never);
async function check(page: Page) {
  return page.evaluate(() => {
    const b = document.querySelector('[data-testid="hud-trans"]');
    if (!b) return ['badge missing'];
    const r = b.getBoundingClientRect(),
      bad: string[] = [],
      W = innerWidth,
      H = innerHeight;
    if (r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5)
      bad.push(
        `badge outside viewport ${Math.round(r.left)},${Math.round(r.top)}-${Math.round(r.right)},${Math.round(r.bottom)} of ${W}x${H}`,
      );
    for (const el of Array.from(b.querySelectorAll<HTMLElement>('b, span, small, em')))
      if (el.scrollWidth > el.clientWidth + 1) bad.push(`clipped text: ${el.textContent}`);
    const hud = document.querySelector('[data-testid="hud"]');
    if (!hud) return [...bad, 'hud missing'];
    for (const el of Array.from(hud.querySelectorAll<HTMLElement>('[data-testid]'))) {
      if (el === b || b.contains(el) || el.contains(b)) continue;
      // the ultimate strip's box is as tall as its 28 px icon at the far left; its drawn text and meter line are what the badge must clear
      const q =
        el.dataset.testid === 'hud-ult'
          ? (() => {
              const r2 = [...el.children].filter(c => c.tagName !== 'IMG').map(c => c.getBoundingClientRect());
              return new DOMRect(
                Math.min(...r2.map(x => x.left)),
                Math.min(...r2.map(x => x.top)),
                Math.max(...r2.map(x => x.right)) - Math.min(...r2.map(x => x.left)),
                Math.max(...r2.map(x => x.bottom)) - Math.min(...r2.map(x => x.top)),
              );
            })()
          : el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (
        !q.width ||
        !q.height ||
        el.getAttribute('aria-hidden') === 'true' ||
        cs.visibility === 'hidden' ||
        +cs.opacity === 0 ||
        cs.display === 'none'
      )
        continue;
      const ox = Math.min(r.right, q.right) - Math.max(r.left, q.left),
        oy = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
      if (ox > 2 && oy > 2) bad.push(`overlaps ${el.dataset.testid} by ${Math.round(ox)}x${Math.round(oy)}`);
    }
    return bad;
  });
}

for (const [w, h] of [
  [640, 360],
  [960, 540],
  [1920, 1080],
] as const)
  test(`Transcendence badge at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?qa=1&unlock=all&seed=22&arena=gloam');
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('hero-card-kai').click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
    await page.waitForTimeout(2200);
    await page.mouse.move(w / 2, h / 3); // off the buttons, or a tooltip opens over the badge
    const dir = shotDir(TAG, 'hud', `${w}x${h}`),
      log: Record<string, unknown> = {};
    await sim(
      page,
      's.spawnTimer = 1e9; s.nextFlanker = 1e9; s.enemies.length = 0; const p = s.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.form = 3; p.drive = 100; s.apexUnlocked = true; const u = s.b22.ult; u.unlocked = true; u.charge = 100; u.tx.evade = true;',
    );
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(dir, 'feats.png') });
    log.feats = await check(page);
    await sim(page, 's.b22.ult.tx.contact = true; s.player.odMeter = 100;');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(dir, 'ready.png') });
    log.ready = await check(page);
    await sim(page, 's.player.odT = 0.05; s.b22.ult.tx.spent = true;');
    await page.waitForTimeout(1500);
    await sim(page, 's.player.odMeter = 100;');
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(600);
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(dir, 'spent-deny.png') });
    log.spent = await check(page);
    log.deny = await page.getByTestId('trans-deny').count();
    log.errors = errors;
    report(`hud-${TAG}-${w}.json`, log);
    expect(log.feats).toEqual([]);
    expect(log.ready).toEqual([]);
    expect(log.spent).toEqual([]);
    expect(errors).toEqual([]);
  });
