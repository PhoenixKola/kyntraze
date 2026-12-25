import { test, expect, type Page } from '@playwright/test';
import { report } from './p01c-run';
/* P01-14 inventory scenarios: short normal-speed browser runs for open B65/B67/B68/B69 items, on video in the run folder.
   Labelled QA setup (never normal progression): the separate QA bond store at Stage III, forms opened, Drive/Overdrive filled, the rival warm-up skipped, rival health set to reach its phases. */
test.use({ video: 'on', screenshot: 'only-on-failure', actionTimeout: 30_000, viewport: { width: 1280, height: 720 } });
const RIVALS = ['vaelor', 'ilyra', 'draeven'];
const read = <T>(page: Page, body: string) => page.evaluate(`(() => { const s = window.__KYNT_QA__.sim(); ${body} })()`) as Promise<T>;
const patch = (page: Page, body: string) => page.evaluate(`(() => { const s = window.__KYNT_QA__.sim(); ${body} })()`);
const errs = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x)));
  return e;
};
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
    await page.waitForTimeout(400);
  }
}
async function play(page: Page, ms: number) {
  const keys = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < ms) {
    await offers(page);
    const k = keys[i++ % 4];
    await page.keyboard.down(k);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);
    if (i % 3 === 0) await page.keyboard.press('Space');
    if (i % 4 === 0) await page.keyboard.press('KeyR');
    await page.waitForTimeout(600);
    await page.keyboard.up(k);
  }
}
async function run(page: Page, hero: string, o: { coop?: string; mastery?: boolean; rival?: string; extra?: string } = {}) {
  await page.goto(`/?seed=43&qa=1&hero=${hero}&ascend=1${o.extra ?? ''}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  if (o.coop || o.mastery || o.rival) {
    await page.getByTestId('mode-open').click();
    if (o.rival) {
      await page.getByTestId('mode-rival_hunt').click();
      await page.getByTestId(`rival-${o.rival}`).click();
    }
    if (o.mastery) await page.getByTestId('mastery-toggle').click();
    if (o.coop) {
      await page.getByTestId('coop-local').click();
      await page.getByTestId(`coop-${o.coop}`).click();
    }
    await page.getByTestId('mode-confirm').click();
  }
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(1500);
  await patch(
    page,
    's.player.maxHp = s.player.hp = 1e5; if (s.party) for (const sl of s.party.slots) if (sl.bag.player) sl.bag.player.maxHp = sl.bag.player.hp = 1e5;',
  ); // labelled: both fighters kept alive for the clip
}
async function transform(page: Page, form: number) {
  await patch(page, 's.player.form = 0; s.player.formCooldown = 0; s.cinema = null; s.player.drive = 100;');
  await page.waitForTimeout(300); // labelled
  for (let a = 0; a < 3; a++) {
    await offers(page);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(400);
    await page.keyboard.press(`Digit${form}`);
    await page.waitForTimeout(3500);
    const f = await read<number>(page, 'return s.player.form;');
    if (f === form) return f;
  }
  return read<number>(page, 'return s.player.form;');
}

test('B68 CB05: a Stage III companion body through transform, Overdrive merge and reform in local co-op (Kai + Sora)', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'kyntraze-bonds-v1-qa',
      JSON.stringify({ v: 1, c: { dragon: { stage: 3, look: 3 }, phoenix: { stage: 3, look: 3 } } }),
    );
  }); // labelled: the separate QA bond store, never the player's
  const e = errs(page);
  await run(page, 'kai', { coop: 'sora', extra: '&texlog=1' });
  await play(page, 12_000);
  const form = await transform(page, 1);
  await patch(page, 's.player.odMeter = 100;'); // labelled
  const modes: string[] = [];
  await page.keyboard.press('KeyG');
  for (let i = 0; i < 160 && !modes.includes('follow'); i++) {
    const m = await read<string>(page, 'return s.fam ? s.fam.mode : "none";');
    if (modes[modes.length - 1] !== m) modes.push(m);
    await page.waitForTimeout(250);
  }
  await play(page, 6000);
  const tex = await page.evaluate(() => {
    const w = window as unknown as { __KYNT_TEX__: Set<string>; __KYNT_TEXMISS__: Set<string> };
    return { used: [...w.__KYNT_TEX__].filter(k => k.startsWith('fam-body-')), miss: [...w.__KYNT_TEXMISS__] };
  });
  report('scope-cb05-stage3.json', { form, modes, ...tex, errors: e });
  expect(e).toEqual([]);
  expect(form).toBe(1);
  expect(modes.slice(0, 3)).toEqual(['merge', 'gone', 'reform']);
  expect(modes).toContain('follow');
  expect(tex.used.some(k => k.startsWith('fam-body-dragon-s3-'))).toBe(true);
  expect(tex.used.some(k => k.startsWith('fam-body-phoenix-s3-'))).toBe(true);
  expect(tex.miss).toEqual([]);
});

test('B69 M09: Mastery Rules in local couch co-op (Kai + Vex)', async ({ page }) => {
  const e = errs(page);
  await run(page, 'kai', { coop: 'vex', mastery: true });
  await play(page, 30_000);
  const t = await read<{ a: boolean; b: boolean; ev: number; slots: number; kills: number; phase: string }>(
    page,
    'const other = s.party.slots[1 - s.party.cur].bag; return { a: !!s.mastery, b: !!other.mastery, ev: (s.mastery ? s.mastery.ev.length : 0) + (other.mastery ? other.mastery.ev.length : 0), slots: s.party.slots.length, kills: s.kills, phase: s.phase };',
  );
  report('scope-m09-coop-mastery.json', { ...t, errors: e });
  expect(e).toEqual([]);
  expect(t.slots).toBe(2);
  expect(t.a).toBe(true);
  expect(t.b).toBe(true);
  expect(t.kills).toBeGreaterThan(0);
  expect(t.phase).toBe('running');
});

for (const hero of ['sora', 'vex', 'astra'] as const)
  test(`B69 M08: Mastery with the evolved form at normal speed (${hero})`, async ({ page }) => {
    const e = errs(page);
    await run(page, hero, { mastery: true });
    await patch(page, "s.renF2 = s.hero === 'ren'; s.soraF2 = s.hero === 'sora'; if (s.hero === 'astra') s.earnedStage = 2;"); // labelled: Form II opened
    await play(page, 6000);
    const form = await transform(page, 2);
    await play(page, 20_000);
    const t = await read<{ on: boolean; ev: number; form: number; kills: number; phase: string }>(
      page,
      'return { on: !!s.mastery, ev: s.mastery ? s.mastery.ev.length : 0, form: s.player.form, kills: s.kills, phase: s.phase };',
    );
    report(`scope-m08-${hero}.json`, { transformed: form, ...t, errors: e });
    expect(e).toEqual([]);
    expect(form).toBe(2);
    expect(t.on).toBe(true);
    expect(t.kills).toBeGreaterThan(0);
  });

test('B67 N05/N03/N04: Rival Hunt in local co-op (Kai + Ren) against Vaelor', async ({ page }) => {
  const e = errs(page);
  await run(page, 'kai', { coop: 'ren', rival: 'vaelor' });
  await patch(page, 's.time = Math.max(s.time, 44.2);'); // labelled: the warm-up skipped
  await page.waitForFunction(
    names => {
      const s = (window as unknown as { __KYNT_QA__: { sim: () => { enemies: { kind: string; hp: number }[] } } }).__KYNT_QA__.sim();
      return s.enemies.some(x => names.includes(x.kind) && x.hp > 0);
    },
    RIVALS,
    { timeout: 30_000 },
  );
  const rv = `s.enemies.find(x => ${JSON.stringify(RIVALS)}.includes(x.kind) && x.hp > 0)`;
  const seen = { stages: new Set<number>(), fuse: false, mv: new Set<number>(), clashes: 0 };
  const sample = async () => {
    const r = await read<{ stage?: number; fuse?: number; mv?: number; clashes: number } | null>(
      page,
      `const r = ${rv}; return r ? { stage: r.ex && r.ex.stage, fuse: r.ex && r.ex.fuse, mv: r.ex && r.ex.mv, clashes: s.nem ? s.nem.clashes : 0 } : null;`,
    );
    if (!r) return false;
    if (typeof r.stage === 'number') seen.stages.add(r.stage);
    if (r.fuse === 1) seen.fuse = true;
    if (typeof r.mv === 'number' && r.mv >= 0) seen.mv.add(r.mv);
    seen.clashes = Math.max(seen.clashes, r.clashes);
    return true;
  };
  const fight = async (ms: number) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      await patch(page, `const r = ${rv}; if (r) { r.x = s.player.x + 190; r.y = s.player.y - 30; }`);
      await play(page, 1500);
      if (!(await sample())) return;
    }
  };
  await fight(15_000);
  await patch(page, `const r = ${rv}; if (r) r.hp = r.maxHp * 0.68;`);
  await fight(10_000); // labelled: phase 2
  await patch(page, `const r = ${rv}; if (r) r.hp = r.maxHp * 0.33;`);
  await fight(25_000); // labelled: phase 3
  const t = await read<{ slots: number; heroes: string[]; phase: string; nem: boolean }>(
    page,
    'return { slots: s.party ? s.party.slots.length : 1, heroes: s.party ? s.party.slots.map((_, i) => i === s.party.cur ? s.hero : s.party.slots[i].bag.hero) : [s.hero], phase: s.phase, nem: !!s.nem };',
  );
  report('scope-n05-rival-coop.json', {
    ...t,
    stages: [...seen.stages],
    moves: [...seen.mv],
    fusionSeen: seen.fuse,
    clashes: seen.clashes,
    errors: e,
  });
  expect(e).toEqual([]);
  expect(t.slots).toBe(2);
  expect(t.heroes).toEqual(['kai', 'ren']);
  expect(t.nem).toBe(true);
  expect(seen.mv.size).toBeGreaterThan(1);
});
