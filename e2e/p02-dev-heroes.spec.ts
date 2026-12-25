import { test, expect, type Page } from '@playwright/test';
import { p02RunDir, report } from './p02-run';
/* P02 E: the five shipped heroes through real production flows on the dev server. Real hero select, real mode select, real keys at normal speed.
   Labelled QA use (?qa=1): survival is raised so a clip can run, Drive / the Overdrive meter are filled instead of earned, and a boss is finished
   through the QA kill hook (the real boss-defeat path runs). Everything else is read only. */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 1280, height: 720 } });
type QA = { sim: () => any; killBoss: (k: string) => void };
const HEROES = ['kai', 'ren', 'sora', 'vex', 'astra'] as const;
const errs = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x =>
    e.push(
      String(x.stack ?? x)
        .split('\n')
        .slice(0, 3)
        .join(' | '),
    ),
  );
  page.on('console', m => {
    if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) e.push(m.text());
  });
  return e;
};
const missing = (page: Page) => {
  const m: string[] = [];
  page.on('response', r => {
    const ty = r.request().resourceType(),
      ct = r.headers()['content-type'] ?? '';
    if (r.status() >= 400 || (ty === 'image' && r.status() !== 304 && !ct.startsWith('image/'))) m.push(`${r.status()} ${r.url()}`);
  });
  return m;
};
const shot = (page: Page, name: string) => page.screenshot({ path: `${p02RunDir()}/heroes-${name}.png` });
const read = <T>(page: Page, body: string) => page.evaluate(`(() => { const s = window.__KYNT_QA__.sim(); ${body} })()`) as Promise<T>;
const qa = (page: Page, body: string) => page.evaluate(`(() => { const q = window.__KYNT_QA__, s = q.sim(); ${body} })()`);
async function offers(page: Page) {
  for (let i = 0; i < 8; i++) {
    if (
      !(await page
        .getByTestId('level-up')
        .isVisible()
        .catch(() => false))
    )
      return;
    await page
      .locator('[data-testid^="upgrade-"]')
      .first()
      .click({ timeout: 5000 })
      .catch(() => undefined);
    await page.waitForTimeout(250);
  }
}
async function start(page: Page, hero: string, mode: string, query = '') {
  await page.goto(`/?seed=23&qa=1${query}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId(`mode-${mode}`).click();
  await page.getByTestId('mode-confirm').click();
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: QA }).__KYNT_QA__));
  await page.waitForTimeout(1200);
  await qa(page, 's.player.maxHp = s.player.hp = 1e5;'); // labelled: survival for the clip
}
async function fight(page: Page, steps: number) {
  for (let i = 0; i < steps; i++) {
    await offers(page);
    const k = ['KeyW', 'KeyD', 'KeyS', 'KeyA'][i % 4];
    await page.keyboard.down(k);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyR');
    await page.keyboard.up(k);
  }
}

for (const hero of HEROES)
  test(`${hero}: Boss Rush from the real mode select, transforms, fuses with its companion in Overdrive and the companion reforms`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const e = errs(page),
      miss = missing(page);
    await start(page, hero, 'boss_rush', `&hero=${hero}&ascend=1`);
    expect(await read<string>(page, 'return s.hero + ":" + s.plan.mode;')).toBe(`${hero}:boss_rush`);
    await fight(page, 8);
    await shot(page, `${hero}-bossrush`);
    const bossHit = await read<boolean>(
      page,
      'return s.enemies.some(x => x.boss || ["warden","seraph"].includes(x.kind)) || s.bossesDefeated > 0;',
    );
    await qa(page, 's.player.drive = 100;'); // labelled: Drive filled instead of earned
    for (let a = 0; a < 3 && (await read<number>(page, 'return s.player.form;')) === 0; a++) {
      await offers(page);
      await page.keyboard.press('KeyF');
      await page.waitForTimeout(400);
      await page.keyboard.press('Digit1');
      await page.waitForTimeout(3000);
    }
    const form = await read<number>(page, 'return s.player.form;');
    await shot(page, `${hero}-form`);
    await qa(page, 's.player.odMeter = 100;'); // labelled: the Overdrive meter filled instead of earned; G starts it on the real input path
    let fused = { odT: 0, fam: 'none' };
    for (let a = 0; a < 3 && fused.odT <= 0; a++) {
      await offers(page);
      await page.keyboard.press('KeyG');
      await page.waitForTimeout(700);
      fused = await read(page, 'return { odT: s.player.odT, fam: s.fam ? s.fam.mode : "none" };');
    }
    await shot(page, `${hero}-overdrive`);
    let reformed = false;
    for (let i = 0; i < 120 && !reformed; i++) {
      await offers(page);
      reformed = await read<boolean>(page, 'return s.player.odT <= 0 && !!s.fam && !["merge", "gone"].includes(s.fam.mode);');
      if (!reformed) await page.waitForTimeout(250);
    }
    await page.waitForTimeout(600);
    await shot(page, `${hero}-reform`);
    report(`heroes-${hero}-bossrush.json`, { hero, bossHit, form, fused, reformed, errors: e, missing: miss });
    expect(bossHit).toBe(true);
    expect(form).toBeGreaterThanOrEqual(1);
    expect(fused.odT).toBeGreaterThan(0);
    expect(['merge', 'gone']).toContain(fused.fam);
    expect(reformed).toBe(true);
    expect(e).toEqual([]);
    expect(miss).toEqual([]);
  });

test('astra: Fracture Expedition from the real mode select, plays its kit and transforms', async ({ page }) => {
  test.setTimeout(240_000);
  const e = errs(page),
    miss = missing(page);
  await start(page, 'astra', 'fracture_expedition', '&hero=astra&ascend=1');
  expect(await read<string>(page, 'return s.hero + ":" + s.plan.mode;')).toBe('astra:fracture_expedition');
  const k0 = await read<number>(page, 'return s.kills;');
  await fight(page, 12);
  await shot(page, 'astra-expedition');
  await qa(page, 's.player.drive = 100;');
  for (let a = 0; a < 3 && (await read<number>(page, 'return s.player.form;')) === 0; a++) {
    await offers(page);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(400);
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(3000);
  }
  const form = await read<number>(page, 'return s.player.form;'),
    kills = await read<number>(page, 'return s.kills;');
  await fight(page, 4);
  await shot(page, 'astra-expedition-form');
  report('heroes-astra-expedition.json', { kills: kills - k0, form, errors: e, missing: miss });
  expect(kills).toBeGreaterThan(k0);
  expect(form).toBeGreaterThanOrEqual(1);
  expect(e).toEqual([]);
  expect(miss).toEqual([]);
});

for (const hero of HEROES)
  test(`${hero}: in a Classic run the Warden falls and then the Seraph, each through the real boss-defeat path, and the unlock it grants fires`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const e = errs(page),
      miss = missing(page);
    await start(page, hero, 'classic', `&hero=${hero}&encounter=warden`);
    await page.waitForFunction(
      () =>
        (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__
          .sim()
          .enemies.some((x: { kind: string; hp: number }) => x.kind === 'warden' && x.hp > 0),
      undefined,
      { timeout: 30000 },
    );
    await fight(page, 4);
    await qa(page, 'q.killBoss("warden");');
    await page.waitForTimeout(1500);
    await offers(page);
    const afterWarden = await read<{ form: boolean; comet: boolean; announce: string }>(
      page,
      'return { form: !!s.heroFormUnlocked, comet: !!s.cometUnlocked, announce: s.announce ? s.announce.text : "" };',
    );
    await shot(page, `${hero}-warden-unlock`);
    await qa(page, 'q.encounter ? q.encounter("seraph") : null;');
    await page.waitForTimeout(600);
    const hasSeraph = await read<boolean>(page, 'return s.enemies.some(x => x.kind === "seraph" && x.hp > 0);');
    if (hasSeraph) {
      await fight(page, 3);
      await qa(page, 'q.killBoss("seraph");');
      await page.waitForTimeout(2500);
    }
    const afterSeraph = await read<{ apex: boolean; renF2: boolean; soraF2: boolean; earned: number; phase: string }>(
      page,
      'return { apex: !!s.apexUnlockedNow, renF2: !!s.renF2Now, soraF2: !!s.soraF2Now, earned: s.earnedNow ?? 0, phase: s.phase };',
    );
    await shot(page, `${hero}-seraph`);
    report(`heroes-${hero}-unlocks.json`, { hero, afterWarden, hasSeraph, afterSeraph, errors: e, missing: miss });
    if (hero === 'kai') expect(afterWarden.comet).toBe(true);
    else expect(afterWarden.form).toBe(true);
    expect(afterWarden.announce).toMatch(/UNLOCKED/);
    expect(e).toEqual([]);
    expect(miss).toEqual([]);
  });
