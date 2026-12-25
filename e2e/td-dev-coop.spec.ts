import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './td-run';

/* Pass D6 co-op evidence: Ren P1 + Kai P2 in local co-op (Gloam, seed 22). Kai's slot is put in Stillfire with a charged ultimate, Overdrive meter and both feats
   (labelled fixture: earning is covered by td-dev-trans and the unit tests); P2's own Backslash key fuses and then transcends. The log records whose state moved. */
const TAG = process.env.TD_TAG ?? 'wip';
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);

test('Kai as P2 transcends on his own slot; P1 Ren keeps its ultimate', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: 'ren', settings: {} })));
  await page.goto('/?seed=22&qa=1&unlock=all&arena=gloam&hero=ren');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId('coop-local').click();
  await page.getByTestId('coop-kai').click();
  await page.getByTestId('mode-confirm').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2000);
  const dir = shotDir(TAG, 'coop', 'ren-p1-kai-p2');
  await sim(
    page,
    `s.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; const P = s.party;
    for (let i = 0; i < 2; i++) { const p = P.cur === i ? s.player : P.slots[i].bag.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; p.x = 900; p.y = i ? 760 : 900; }
    const b = P.slots[1].bag; b.player.form = 3; b.player.drive = 100; b.player.odMeter = 100; const u = b.b22.ult; u.unlocked = true; u.charge = 100; u.cd = 0; u.tx.evade = true; u.tx.contact = true;`,
  );
  await page.evaluate(() => {
    const Q = (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__;
    for (const [k, x, y] of [
      ['bruiser', 170, -140],
      ['pursuer', 230, -100],
      ['pursuer', 120, -200],
    ] as const)
      Q.spawn(k, x, y);
  });
  await sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.hp = e.maxHp = 1e6; }');
  const read = () =>
    sim(
      page,
      'const b = s.party.slots[1].bag, u = b.b22.ult; return { p1Ult: { act: s.b22.ult.act && s.b22.ult.act.id, charge: s.b22.ult.charge }, kai: { form: b.player.form, odT: +b.player.odT.toFixed(2), act: u.act && u.act.variant, spent: u.tx.spent, charge: u.charge } };',
    );
  const log: Record<string, unknown> = { before: await read() };
  await page.keyboard.press('Backslash');
  await page.waitForTimeout(1100);
  log.fused = await read();
  await page.keyboard.press('Backslash');
  const t0 = Date.now();
  for (const at of [150, 600, 1150, 1750, 2300, 2900]) {
    const w = at - (Date.now() - t0);
    if (w > 0) await page.waitForTimeout(w);
    await page.screenshot({ path: join(dir, `t${String(at).padStart(4, '0')}.png`) });
    if (at === 150) log.active = await read();
  }
  log.after = await read();
  log.errors = errors;
  report(`coop-${TAG}.json`, log);
  const a = log.active as { kai: { act: string }; p1Ult: { act: unknown } },
    z = log.after as { kai: { spent: boolean; odT: number } };
  expect(a.kai.act).toBe('transcendence');
  expect(a.p1Ult.act).toBeNull();
  expect(z.kai.spent).toBe(true);
  expect(z.kai.odT).toBe(0);
  expect(errors).toEqual([]);
});
