import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './te-run';

/* Pass E co-op evidence: Kai as P1 stands still while each Pass E hero, as P2 in Form II, casts every move and the earned ultimate with P2's own keys
   (Comma / Period / Slash / Quote). Fixture (labelled): a still crowd, both players unhurt, cooldowns cleared between casts. The partner slot draws its
   own effects and no ability presenter of it may shake the camera; every shake request is recorded with its caller, plus the P2 events. */
const TAG = process.env.TE_TAG ?? 'wip';
const HEROES = (process.env.TE_HEROES ?? 'ren,sora,vex,astra').split(',');
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
type Cam = { shakeEffect: { isRunning: boolean } };
const shaking = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __KYNT_QA__: { scene: () => { cameras: { main: Cam } } } }).__KYNT_QA__.scene().cameras.main.shakeEffect
        .isRunning,
  );

for (const hero of HEROES)
  test(`co-op: Kai P1 + ${hero} P2 casts every move on its own slot; no partner ability shakes the camera`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() =>
      localStorage.setItem(
        'kyntraze-b00-v1-qa',
        JSON.stringify({ version: 1, hero: 'kai', settings: {}, b22: { v: 1, renF2: true, soraF2: true } }),
      ),
    );
    await page.goto('/?seed=22&qa=1&unlock=all&arena=gloam&hero=kai');
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('mode-open').click();
    await page.getByTestId('coop-local').click();
    await page.getByTestId(`coop-${hero}`).click();
    await page.getByTestId('mode-confirm').click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
    await page.waitForTimeout(2200);
    const dir = shotDir(TAG, 'coop', `kai-p1-${hero}-p2`);
    await sim(
      page,
      `s.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const P = s.party;
    for (let i = 0; i < 2; i++) { const p = P.cur === i ? s.player : P.slots[i].bag.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; p.x = i ? 900 : 760; p.y = i ? 760 : 820; }
    const b = P.slots[1].bag; b.player.form = 2; b.player.drive = 100; b.b22.ult.unlocked = true;`,
    );
    await page.evaluate(() => {
      const Q = (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__;
      for (let k = 0; k < 8; k++) Q.spawn('pursuer', 260 + (k % 3) * 46, -120 + Math.floor(k / 3) * 60);
    });
    await sim(page, 'for (const e of s.enemies) { e.hp = e.maxHp = 1e6; e.speed = 0; e.attackCd = 1e9; e.damage = 0; }');
    const ready = (ult: boolean) =>
      sim(
        page,
        `const b = s.party.slots[1].bag, p = b.player; p.qCooldown = p.beamCooldown = p.sphereCooldown = p.sigCd = 0; p.drive = 100; b.b22.ult.charge = ${ult ? 100 : 0}; b.b22.ult.cd = 0;`,
      );
    const kinds = () =>
      sim(page, 'return [...s.abilityEvents.map(e => e.kind), ...s.party.slots[1].bag.b22.ev.map(e => e.kind)].slice(-60);');
    await page.evaluate(() => {
      const w = window as unknown as {
        __sh: string[];
        __KYNT_QA__: { scene: () => { cameras: { main: { shake: (...a: unknown[]) => unknown } } } };
      };
      w.__sh = [];
      const cam = w.__KYNT_QA__.scene().cameras.main,
        o = cam.shake.bind(cam);
      cam.shake = (...a: unknown[]) => {
        w.__sh.push(
          String(new Error().stack)
            .split('\n')
            .slice(2, 4)
            .map(l => l.trim().replace(/\?[^:)]*/g, ''))
            .join(' < '),
        );
        return o(...a);
      };
    }); // records who asks for a shake
    const log: Record<string, unknown> = {};
    let shakes = 0;
    for (const [name, key, hold, ult] of [
      ['q', 'Comma', 60, false],
      ['e', 'Period', hero === 'sora' ? 500 : 60, false],
      ['r', 'Slash', 60, false],
      ['v', 'Quote', 600, false],
      ['ult', 'Slash', 60, true],
    ] as const) {
      await ready(ult);
      await page.waitForTimeout(150);
      await page.keyboard.down(key);
      await page.waitForTimeout(hold);
      await page.keyboard.up(key);
      for (let i = 0; i < 24; i++) {
        if (await shaking(page)) shakes++;
        if (i === 6) await page.screenshot({ path: join(dir, `${name}.png`) });
        await page.waitForTimeout(50);
      }
      log[name] = [...new Set((await kinds()) as string[])];
    }
    log.shakeCallers = [...new Set(await page.evaluate(() => (window as unknown as { __sh: string[] }).__sh))];
    log.shakes = shakes;
    log.errors = errors;
    report(`coop-${hero}-${TAG}.json`, log);
    // the one allowed caller is the run-wide enemy-hit kick (EffectsRenderer: heavy or killing hits by either fighter, softened in co-op); no ability presenter of the partner shakes
    expect((log.shakeCallers as string[]).filter(c => !/EffectsRenderer/.test(c))).toEqual([]);
    expect(errors).toEqual([]);
  });
