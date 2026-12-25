import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { shotDir } from './te-run';

/** Rush crash screen, save file export / import, and deaths in the view the enemy was fighting in. */
const KEY = 'kyntraze-b00-v1-qa';
const tag = () => process.env.TE_TAG ?? 'fixes';
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const spawn = (page: Page, k: string, dx: number, dy: number) =>
  page.evaluate(
    ([k, dx, dy]) =>
      (window as unknown as { __KYNT_QA__: { spawn: (k: string, x: number, y: number) => void } }).__KYNT_QA__.spawn(k, dx, dy),
    [k, dx, dy] as const,
  );

test('a crashing Rush screen shows the way back instead of a blank page', async ({ page }) => {
  await page.route('**/src/app/ui/HeroSelect.tsx*', r =>
    r.fulfill({ contentType: 'application/javascript', body: 'export function HeroSelect() { throw new Error("forced crash"); }' }),
  );
  await page.goto('/?qa=1');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  const fault = page.getByTestId('mode-fault');
  await expect(fault).toBeVisible();
  await expect(fault).toContainText('Fracture Rush stopped unexpectedly');
  await page.screenshot({ path: join(shotDir(tag(), 'crash'), 'fault.png') });
  await page.getByTestId('mode-fault-back').click();
  await expect(page.getByTestId('nexus-heroes')).toBeVisible();
});

for (const [w, h] of [
  [1280, 720],
  [640, 360],
] as const)
  test(`save data at ${w}x${h}: export, refuse a wrong file, import`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.addInitScript(k => {
      if (!localStorage.getItem(k))
        localStorage.setItem(
          k,
          JSON.stringify({
            version: 1,
            hero: 'kai',
            settings: {},
            best: { score: 4200, survivalSeconds: 300, kills: 90, level: 9, seed: 1 },
          }),
        );
    }, KEY);
    await page.goto('/?qa=1');
    await page.getByTestId('settings-button').click();
    await page.getByTestId('settings-tab-data').click();
    const dir = shotDir(tag(), 'save');
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(dir, `data_${w}.png`) });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('save-export').click()]);
    const file = JSON.parse(readFileSync((await dl.path())!, 'utf8'));
    expect(file.save.best.score).toBe(4200);
    expect(dl.suggestedFilename()).toMatch(/^kyntraze-save-.*\.json$/);
    const give = (o: unknown) =>
      page.getByTestId('save-file').setInputFiles({ name: 's.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) });
    await give({ hello: 1 });
    await expect(page.getByTestId('save-note')).toContainText('not a Fracture Rush save');
    file.save.best.score = 9999;
    await give(file);
    await expect(page.getByTestId('save-replace')).toBeVisible();
    await page.getByTestId('save-replace').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(dir, `confirm_${w}.png`) });
    await Promise.all([page.waitForEvent('load'), page.getByTestId('save-replace').click()]);
    expect(
      await page.evaluate(
        k => [JSON.parse(localStorage.getItem(k)!).best.score, JSON.parse(localStorage.getItem(`${k}.bak`)!).best.score],
        KEY,
      ),
    ).toEqual([9999, 4200]);
  });

test('enemies die in the view they were fighting in', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(k => localStorage.setItem(k, JSON.stringify({ version: 1, hero: 'kai', settings: {} })), KEY);
  await page.goto('/?qa=1&seed=31');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2500);
  await sim(
    page,
    's.enemies.length = 0; s.spawnTimer = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 1e6; p.nextXp = 1e9; p.attackClock = 1e9;',
  );
  await page.evaluate(() => {
    Math.random = () => 0.99;
  }); // always the authored death, never the dissolve variant
  const dir = shotDir(tag(), 'deaths'),
    seen = new Set<number>();
  for (const [name, dx, dy] of [
    ['south', 0, -230],
    ['north', 0, 230],
    ['east', -330, 0],
  ] as const) {
    const kinds = ['pursuer', 'flanker', 'bruiser', 'ranged', 'aegis', 'cantor'];
    for (let i = 0; i < 6; i++) await spawn(page, kinds[i], dx + (dy ? (i - 2.5) * 130 : 0), dy + (dx ? (i - 2.5) * 95 : 0));
    await sim(page, `s.enemies.forEach(e => { e.speed = 60; e.attackCd = 99; e.radius = 4; e.ox = e.x; });`);
    for (let i = 0; i < 12; i++) {
      await sim(page, `const p = s.player; s.enemies.forEach(e => { ${dy ? `e.x = e.ox; e.y += ${dy < 0 ? 4 : -4};` : 'e.x += 4;'} });`);
      await page.waitForTimeout(40);
    }
    await sim(
      page,
      `s.enemies.forEach(e => { e.hp = 0; s.enemyEvents.push({ id: s.nextId++, kind: 'enemy_death', enemy: e.kind, enemyId: e.id, x: e.x, y: e.y, dirX: 0, dirY: 0 }); }); s.enemies.length = 0;`,
    );
    for (const t of [0, 1, 2, 3]) {
      await page.waitForTimeout(90);
      await page.screenshot({ path: join(dir, `${name}-${t}.png`) });
      const rows = await page.evaluate(() =>
        (
          window as unknown as {
            __KYNT_QA__: {
              scene: () => { children: { list: { texture?: { key: string }; visible: boolean; frame: { name: string } }[] } };
            };
          }
        ).__KYNT_QA__
          .scene()
          .children.list.filter(o => o.visible && /^enemy-death-/.test(o.texture?.key ?? ''))
          .map(o => Math.floor(Number(o.frame.name) / 8)),
      );
      rows.forEach(r => seen.add(r));
    }
    await page.waitForTimeout(700);
  }
  expect([...seen].sort()).toEqual([0, 1, 2]);
  expect(errors).toEqual([]);
});
