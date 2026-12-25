import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './td-run';

/* Owner UI fixes after Pass D: the Nexus gate hover in and out, the selected-runner panel, the destination caption, every mode in the mode
   screen at three sizes (with a scroll-overflow probe), and the Archives tabs, Records and milestone counter. Fixture (labelled): four run
   records are written into the preview profile so Records has rows to show. TD_TAG names the folder. */
const TAG = process.env.TD_TAG ?? 'wip';
const MODES = [
  'classic',
  'endless',
  'fracture_expedition',
  'odyssey',
  'rival_hunt',
  'boss_rush',
  'daily_challenge',
  'weekly_challenge',
  'vex_trial',
];
async function seed(page: Page) {
  await page.goto('/?qa=1&unlock=all&seed=22');
  await page.evaluate(() => {
    for (const k of ['kyntraze-b00-v1-qa', 'kyntraze-b00-v1-unlockall']) {
      try {
        const s = JSON.parse(localStorage.getItem(k) ?? '{"version":1}');
        s.b22 ??= { records: {} };
        s.b22.records = {
          ...s.b22.records,
          'rival_hunt|ren|gloam|1': { runs: 1, wins: 1, bestSeconds: 117, bestScore: 5615, bestKills: 0, bestCycle: 0, bestLevel: 1 },
          'classic|kai|ashen|1': { runs: 3, wins: 2, bestSeconds: 912, bestScore: 18240, bestKills: 640, bestCycle: 0, bestLevel: 22 },
          'endless|sora|gloam|1': { runs: 2, wins: 0, bestSeconds: 1340, bestScore: 22410, bestKills: 980, bestCycle: 4, bestLevel: 30 },
          'boss_rush|vex|gloam|2': { runs: 1, wins: 1, bestSeconds: 420, bestScore: 9120, bestKills: 12, bestCycle: 0, bestLevel: 8 },
        };
        localStorage.setItem(k, JSON.stringify(s));
      } catch {
        /* not a save */
      }
    }
  });
  await page.reload();
}
const overflow = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-testid="mode-select"] *')]
      .filter(e => {
        const cs = getComputedStyle(e);
        return /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 2;
      })
      .map(e => `${e.className}: ${e.scrollHeight}>${e.clientHeight}`)
      .concat(
        [...document.querySelectorAll<HTMLElement>('.ms-opts, .ms-party, .ms-poster')].flatMap(box => {
          const bb = box.getBoundingClientRect();
          return [...box.querySelectorAll<HTMLElement>('*')]
            .filter(e => {
              const r = e.getBoundingClientRect();
              return r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && (r.bottom > bb.bottom + 1 || r.right > bb.right + 1);
            })
            .map(
              e =>
                `clipped in ${box.className}: ${e.tagName}.${e.className} +${Math.round(e.getBoundingClientRect().bottom - bb.bottom)}px ${(e.textContent ?? '').slice(0, 30)}`,
            );
        }),
      ),
  );

test('Nexus: gate hover in and out, runner panel, destination caption', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await seed(page);
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('nexus-hub')).toBeVisible();
  await page.waitForTimeout(1500);
  const dir = shotDir(TAG, 'ui', 'nexus'),
    gate = page.getByTestId('nexus-deploy'),
    box = (await gate.boundingBox())!;
  const clip = { x: box.x - 40, y: box.y - 30, width: box.width + 80, height: box.height + 60 };
  await page.mouse.move(40, 700);
  await page.waitForTimeout(500);
  for (const ms of [0, 150, 400, 900]) {
    if (ms === 0) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    else await page.waitForTimeout(ms === 150 ? 150 : ms === 400 ? 250 : 500);
    await page.screenshot({ path: join(dir, `gate-in-${ms}.png`), clip });
  }
  for (const ms of [0, 60, 150, 300, 600, 1000]) {
    if (ms === 0) await page.mouse.move(40, 700);
    else await page.waitForTimeout(ms - [0, 0, 60, 150, 300, 600][[0, 60, 150, 300, 600, 1000].indexOf(ms)]);
    await page.screenshot({ path: join(dir, `gate-out-${ms}.png`), clip });
  }
  await page.screenshot({ path: join(dir, 'hub.png') });
  await page.getByTestId('nexus-heroes').hover();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(dir, 'hover-heroes.png') });
  await page.getByTestId('nexus-records').hover();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(dir, 'hover-records.png') });
});

for (const [w, h] of [
  [1280, 720],
  [960, 540],
  [640, 360],
] as const)
  test(`Mode select, every mode at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: w, height: h });
    await seed(page);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-modes').click();
    await expect(page.getByTestId('mode-select')).toBeVisible();
    await page.waitForTimeout(600);
    const dir = shotDir(TAG, 'ui', `modes-${w}`),
      log: Record<string, string[]> = {};
    for (const m of MODES) {
      await page.getByTestId(`mode-${m}`).click();
      await page.waitForTimeout(350);
      await page.screenshot({ path: join(dir, `${m}.png`) });
      log[m] = await overflow(page);
    }
    await page.getByTestId('mode-classic').click();
    await page.getByTestId('coop-local').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(dir, 'classic-local.png') });
    log['classic-local'] = await overflow(page);
    report(`ui-modes-${TAG}-${w}.json`, log);
  });

for (const [w, h] of [
  [1280, 720],
  [640, 360],
] as const)
  test(`Archives at ${w}x${h}: tabs, milestones counter, records`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: w, height: h });
    await seed(page);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-archives').click();
    await expect(page.getByTestId('archives')).toBeVisible();
    await page.waitForTimeout(500);
    const dir = shotDir(TAG, 'ui', `archives-${w}`);
    await page.screenshot({ path: join(dir, 'mastery.png') });
    await page.getByTestId('arc-records').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(dir, 'records.png') });
    await page.getByTestId('arc-chronicles').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(dir, 'chronicles.png') });
  });
