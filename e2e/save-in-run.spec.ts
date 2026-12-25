import { expect, test, type Page } from '@playwright/test';
/** Changing a setting during a run must never put back an older save: what earlier runs earned stays. */
interface Sim {
  spawnTimer: number;
  time: number;
  kills: number;
  nextId: number;
  phase: string;
  player: { x: number; y: number; hp: number; invulnerable: number };
  enemies: object[];
}
type Qa = { __KYNT_QA__?: { sim(): Sim } };
const KEY = 'kyntraze-b00-v1-qa';
const saved = (page: Page) =>
  page.evaluate(k => {
    const s = JSON.parse(localStorage.getItem(k) ?? '{}');
    return { marks: s.meta?.marks as number, runs: s.meta?.counters?.runs as number, settings: JSON.stringify(s.settings) };
  }, KEY);
test('a volume change in the second run keeps the marks of the first', async ({ page }) => {
  await page.goto('/?seed=71&qa=1');
  await page.evaluate(k => localStorage.removeItem(k), KEY);
  await page.goto('/?seed=71&qa=1');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as Qa).__KYNT_QA__), null, { timeout: 60_000 });
  await page.evaluate(() => {
    const s = (window as unknown as Required<Qa>).__KYNT_QA__.sim();
    s.spawnTimer = 1e9;
    s.time = 200;
    s.kills = 130;
    s.player.hp = 1;
    s.player.invulnerable = 0;
    s.enemies.push({
      id: s.nextId++,
      kind: 'pursuer',
      x: s.player.x,
      y: s.player.y,
      hp: 9999,
      maxHp: 9999,
      radius: 16,
      damage: 30,
      speed: 0,
      touchCooldown: 0,
      attackCd: 99,
      aimX: 1,
      aimY: 0,
      mode: 'move',
      modeT: 1,
      stagger: 0,
    });
  });
  await expect(page.getByTestId('results-screen')).toBeVisible({ timeout: 30_000 });
  const first = await saved(page);
  expect(first.marks).toBeGreaterThan(0);
  expect(first.runs).toBe(1);
  await page.getByTestId('results-retry').click();
  await expect(page.getByTestId('results-screen')).toHaveCount(0);
  await page.waitForFunction(() => (window as unknown as Qa).__KYNT_QA__?.sim().phase === 'running', null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await page.getByTestId('pause-menu').waitFor();
  await page.getByTestId('pause-settings').click();
  await page.getByTestId('settings-menu').waitFor();
  await page.locator('.ks input[type=range]').first().fill('40');
  await page.waitForTimeout(300);
  const now = await saved(page);
  expect(now.settings).not.toBe(first.settings);
  expect(now.marks).toBe(first.marks);
  expect(now.runs).toBe(first.runs);
});
