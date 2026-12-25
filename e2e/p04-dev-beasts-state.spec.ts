import { test, expect, type Page } from '@playwright/test';
import { report } from './p04-run';
/* P04 closeout: Beasts stage animation state contract in a real browser. A real wild battle is opened through the dev-only __BS_QA__ hook; the stage's computed
   animation is read for every motion family x action on both sides, under normal, the game's reduced-motion option and the OS setting; real turns are then played
   and the stage state is sampled so a fainted creature is seen to stay down. */
const FAMILIES = ['prowl', 'heavy', 'hover', 'serpent', 'skitter', 'graceful'];
const ACTIONS = ['idle', 'attack', 'cast', 'hurt', 'down'];
const talk = async (page: Page) => {
  for (
    let i = 0;
    i < 30 &&
    (await page
      .getByTestId('bs-dialogue')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await page.getByTestId('bs-dialogue').click();
    await page.waitForTimeout(200);
  }
};

async function openBattle(page: Page, species: string, level: number) {
  await page.goto('/?qa=1');
  await page.evaluate(() => localStorage.removeItem('kyntraze-beasts-v1-qa'));
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-home').waitFor({ timeout: 60000 });
  await page.getByTestId('bs-new').click();
  await page.getByTestId('bs-name').fill('Tester');
  await page.getByTestId('bs-next').click();
  await page.getByTestId('starter-cinderling').click();
  await page.getByTestId('bs-start').click();
  for (
    let i = 0;
    i < 40 &&
    !(await page
      .getByTestId('bs-worldscreen')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await talk(page);
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(600);
  await page.evaluate(
    ([s, l]) =>
      (window as unknown as { __BS_QA__: { wild: (s: string, l: number) => Promise<void> } }).__BS_QA__.wild(s as string, l as number),
    [species, level] as const,
  );
  await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
}

/** computed animation of each side's fighter for every family x action, driven by setting the stage attributes directly */
const matrix = (page: Page) =>
  page.evaluate(
    ([fams, acts]) => {
      const out: Record<string, { name: string; fill: string; transform: string }> = {};
      for (const who of ['me', 'foe']) {
        const stage = document.querySelector(`[data-testid="stage-${who}"]`) as HTMLElement,
          img = stage.querySelector('.bs-fighter') as HTMLElement;
        const keep = [stage.dataset.motion, stage.dataset.action];
        for (const f of fams)
          for (const a of acts) {
            stage.dataset.motion = f;
            stage.dataset.action = a;
            const cs = getComputedStyle(img);
            out[`${who}:${f}:${a}`] = { name: cs.animationName, fill: cs.animationFillMode, transform: cs.transform };
          }
        stage.dataset.motion = keep[0];
        stage.dataset.action = keep[1];
      }
      return out;
    },
    [FAMILIES, ACTIONS] as const,
  );

test('beasts stage state contract', async ({ browser }) => {
  test.setTimeout(300_000);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await openBattle(page, 'riftmite', 3);

  const normal = await matrix(page);
  for (const [k, v] of Object.entries(normal)) {
    const [who, , a] = k.split(':');
    expect(v.name, k).not.toBe('none');
    if (a === 'down') expect(v.fill, k).toBe('forwards');
    if (a !== 'idle') expect(v.name, k).not.toMatch(/^bs-(idle|m-)/);
    expect(v.transform.startsWith('matrix(-1') ? 'mirrored' : 'plain', k).toBe(who === 'foe' ? 'mirrored' : 'plain');
  }
  // each family strikes and falls in its own way
  const distinct = (a: string) => new Set(FAMILIES.map(f => normal[`me:${f}:${a}`].name)).size;
  expect(distinct('attack')).toBe(FAMILIES.length);
  expect(distinct('down')).toBe(FAMILIES.length);

  await page.evaluate(() => document.querySelector('.bs-root')!.classList.add('rm'));
  const rm = await matrix(page);
  await page.evaluate(() => document.querySelector('.bs-root')!.classList.remove('rm'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const os = await matrix(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const want: Record<string, string> = { idle: 'none', attack: 'bs-r-act', cast: 'bs-r-cast', hurt: 'bs-r-hurt', down: 'bs-r-down' };
  for (const set of [rm, os])
    for (const [k, v] of Object.entries(set)) {
      const a = k.split(':')[2];
      expect(v.name, k).toBe(want[a]);
      if (a === 'down') expect(v.fill, k).toBe('forwards');
    }

  // real turns: sample the stage state every 50 ms until the wild foe faints
  const seen = await page.evaluate(() => {
    const w = window as unknown as { __stageLog: string[] };
    w.__stageLog = [];
    const t = setInterval(() => {
      const m = document.querySelector('[data-testid="stage-me"]') as HTMLElement | null,
        f = document.querySelector('[data-testid="stage-foe"]') as HTMLElement | null;
      if (m && f) w.__stageLog.push(`${m.dataset.action}|${f.dataset.action}`);
    }, 50);
    (w as unknown as { __stageT: number }).__stageT = t as unknown as number;
    return true;
  });
  expect(seen).toBe(true);
  for (
    let turn = 0;
    turn < 30 &&
    (await page
      .getByTestId('bs-battle')
      .isVisible()
      .catch(() => false));
    turn++
  ) {
    if (
      await page
        .getByTestId('act-brace')
        .isEnabled({ timeout: 600 })
        .catch(() => false)
    ) {
      await page.locator('[data-testid^="move-"]:not([disabled])').first().click();
      await page.waitForTimeout(300);
      continue;
    }
    if (
      await page
        .getByTestId('result-continue')
        .isVisible()
        .catch(() => false)
    )
      break;
    await page
      .getByTestId('bs-dialogue')
      .click({ timeout: 1000 })
      .catch(() => undefined);
    await page.waitForTimeout(200);
  }
  const log = await page.evaluate(() => (window as unknown as { __stageLog: string[] }).__stageLog);
  const meActs = new Set(log.map(l => l.split('|')[0])),
    foeActs = new Set(log.map(l => l.split('|')[1]));
  expect(meActs.has('attack')).toBe(true);
  expect(foeActs.has('hurt')).toBe(true);
  expect(foeActs.has('down')).toBe(true);
  // once the foe is down it never leaves down while its battle is on screen
  const firstDown = log.findIndex(l => l.endsWith('|down'));
  expect(log.slice(firstDown).every(l => l.endsWith('|down'))).toBe(true);
  report('bs-state.json', { normal, rm, os, samples: log.length, meActs: [...meActs], foeActs: [...foeActs], errors });
  await ctx.close();
  expect(errors).toEqual([]);
});

test("beasts replacement at fast pacing: a new foe never inherits the fainted one's down state", async ({ browser }) => {
  test.setTimeout(300_000);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await openBattle(page, 'riftmite', 2);
  for (
    let i = 0;
    i < 40 &&
    (await page
      .getByTestId('bs-battle')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    if (
      await page
        .getByTestId('result-continue')
        .isVisible()
        .catch(() => false)
    )
      break;
    if (
      await page
        .getByTestId('act-brace')
        .isEnabled({ timeout: 500 })
        .catch(() => false)
    )
      await page.locator('[data-testid^="move-"]:not([disabled])').first().click();
    else await page.waitForTimeout(200);
  }
  // a strong lead and the game's own reduced-motion option (its fastest pacing), saved through the real journal, then a two-creature trainer battle
  await page.evaluate(async () => {
    const { makeCreature } = await import('/src/beasts/core/progress.ts');
    const { maxHp } = await import('/src/beasts/core/stats.ts');
    const key = 'kyntraze-beasts-v1-qa',
      j = JSON.parse(localStorage.getItem(key)!);
    const c = makeCreature(j, 'pyreclaw', 40, 'gift', 60);
    c.hp = maxHp(c);
    j.team = [c];
    j.options.reducedMotion = true;
    localStorage.setItem(key, JSON.stringify(j));
  });
  await page.reload();
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-continue').click();
  await expect(page.getByTestId('bs-worldscreen')).toBeVisible({ timeout: 30000 });
  await talk(page);
  await page.evaluate(() => (window as unknown as { __BS_QA__: { opponent: (id: string) => void } }).__BS_QA__.opponent('haven_tamsin'));
  await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
  await page.evaluate(() => {
    const w = window as unknown as { __stageLog: string[] };
    w.__stageLog = [];
    setInterval(() => {
      const f = document.querySelector('[data-testid="stage-foe"]') as HTMLElement | null,
        img = f?.querySelector('.bs-fighter') as HTMLImageElement | null;
      if (f && img) w.__stageLog.push(`${img.src.split('/').pop()}|${f.dataset.action}|${getComputedStyle(img).opacity}`);
    }, 30);
  });
  for (
    let turn = 0;
    turn < 40 &&
    (await page
      .getByTestId('bs-battle')
      .isVisible()
      .catch(() => false));
    turn++
  ) {
    if (
      await page
        .getByTestId('result-continue')
        .isVisible()
        .catch(() => false)
    )
      break;
    if (
      await page
        .getByTestId('act-brace')
        .isEnabled({ timeout: 400 })
        .catch(() => false)
    ) {
      await page.locator('[data-testid^="move-"]:not([disabled])').first().click();
      continue;
    }
    await page
      .getByTestId('bs-dialogue')
      .click({ timeout: 600 })
      .catch(() => undefined);
    await page.waitForTimeout(100);
  }
  const log = await page.evaluate(() => (window as unknown as { __stageLog: string[] }).__stageLog);
  const species = [...new Set(log.map(l => l.split('|')[0]))];
  expect(species.length).toBe(2);
  // the second foe's first samples: idle and fully visible, never down
  const second = log.filter(l => l.startsWith(species[1]));
  expect(second.slice(0, 5).every(l => l.split('|')[1] !== 'down')).toBe(true);
  // reduced motion: a fainted foe is greyed and dimmed, not invisible and not revived
  const downs = log.filter(l => l.split('|')[1] === 'down').map(l => Number(l.split('|')[2]));
  expect(downs.length).toBeGreaterThan(0);
  expect(Math.min(...downs)).toBeGreaterThan(0.2);
  report('bs-replace.json', { species, samples: log.length, firstOfSecond: second.slice(0, 6), errors });
  await ctx.close();
  expect(errors).toEqual([]);
});
