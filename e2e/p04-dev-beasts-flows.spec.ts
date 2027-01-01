import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 closeout M6 flows on the real UI: a fresh journey (wild battle, a cancelled binding, binding until a seal holds, the creature's destination,
   evolution declined then committed with a reload in the middle of the ceremony, save reload) and a mature save (a mid-game journal written through
   the real save module) that continues into an echo trial and keeps its echo once across a reload. Evidence in test-results/p04-closeout/<run>/bs-flows/. */
type J = {
  team: { uid: string; species: string; evoReady: boolean; deferred: boolean }[];
  storage: { species: string }[];
  items: Record<string, number>;
  records: { binds: number; evolutions: number; playMs: number };
  beaten: string[];
  owned: Record<string, number>;
};
type QA = {
  journal: () => J;
  wild: (s: string, l: number) => void;
  opponent: (id: string) => void;
  give: (k: string, n: number) => void;
  lead: (s: string, l: number, m?: string[]) => Promise<void>;
  evolveLead: () => void;
};
const qa = <T>(page: Page, f: (q: QA) => T) => page.evaluate(`(${f.toString()})(window.__BS_QA__)`) as Promise<T>;
const journal = (page: Page) =>
  page.evaluate(() => JSON.parse(JSON.stringify((window as unknown as { __BS_QA__: QA }).__BS_QA__.journal())) as J);
const talk = async (page: Page) => {
  for (
    let i = 0;
    i < 40 &&
    (await page
      .getByTestId('bs-dialogue')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await page.getByTestId('bs-dialogue').click();
    await page.waitForTimeout(160);
  }
};
const calm = (page: Page) =>
  page
    .getByTestId('bs-worldscreen')
    .isVisible()
    .then(async v => v && (await page.locator('.bs-layer, .bs-evo').count()) === 0 && !(await page.getByTestId('bs-dialogue').isVisible()))
    .catch(() => false);
const settle = async (page: Page) => {
  for (let k = 0; k < 60 && !(await calm(page)); k++) {
    await talk(page);
    await page
      .getByTestId('result-continue')
      .click({ timeout: 300 })
      .catch(() => undefined);
    await page.waitForTimeout(250);
  }
};
const watch = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x)));
  page.on('console', m => {
    if (m.type() === 'error') e.push(m.text());
  });
  return e;
};
const enter = async (page: Page) => {
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-home').waitFor({ timeout: 60000 });
};

test('fresh journey: binding, destination, evolution and save reload', async ({ page }) => {
  test.setTimeout(600_000);
  const dir = `${p04RunDir()}/bs-flows`;
  mkdirSync(dir, { recursive: true });
  const shot = (n: string) => page.screenshot({ path: `${dir}/fresh-${n}.png` });
  const errors = watch(page);
  await page.goto('/?qa=1');
  await page.evaluate(() => localStorage.removeItem('kyntraze-beasts-v1-qa'));
  await enter(page);
  await page.getByTestId('bs-new').click();
  await page.getByTestId('bs-name').fill('Tester');
  await page.getByTestId('bs-next').click();
  await page.getByTestId('starter-cinderling').click();
  await expect(page.getByTestId('bs-start')).toBeEnabled();
  // journey seed 2: the first seal breaks and the second holds; with a random seed 1 fight in 12 is lost before any seal holds
  await page.evaluate(() => {
    const { now } = Date,
      { random } = Math;
    Date.now = () => 2;
    Math.random = () => 0;
    document.querySelector<HTMLButtonElement>('[data-testid="bs-start"]')!.click();
    Date.now = now;
    Math.random = random;
  });
  await settle(page);
  await shot('world');
  await qa(page, q => q.lead('cinderling', 10, ['quick']));
  await qa(page, q => q.give('seal_great', 8));
  const j0 = await journal(page);
  // a wild battle: open Resonance Binding and cancel it; nothing is spent and the turn is still ours
  await qa(page, q => q.wild('mossprig', 5));
  await expect(page.getByTestId('bs-battle')).toBeVisible();
  await expect(page.getByTestId('act-bind')).toBeEnabled({ timeout: 20000 });
  const turn = () => page.locator('.bs-turn b').innerText();
  const t0 = await turn();
  await page.getByTestId('act-bind').click();
  await expect(page.getByRole('dialog', { name: 'Resonance Binding' })).toBeVisible();
  await page.waitForTimeout(700);
  await shot('bind-menu');
  await page.getByRole('dialog', { name: 'Resonance Binding' }).getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog', { name: 'Resonance Binding' })).toBeHidden();
  expect(await turn()).toBe(t0);
  await expect(page.getByTestId('act-brace')).toBeEnabled();
  // wear the creature down with the lightest strike until it is under half health, as a player would before binding
  const foeHp = async () => {
    const b = page.getByTestId('foe-plate').getByRole('progressbar').first();
    return Number(await b.getAttribute('aria-valuenow')) / Number(await b.getAttribute('aria-valuemax'));
  };
  for (let k = 0; k < 8 && (await foeHp()) > 0.5; k++) {
    await page.getByTestId('move-0').click();
    await expect(page.getByTestId('act-bind')).toBeEnabled({ timeout: 30000 });
    await page.waitForTimeout(600);
  }
  expect(await foeHp()).toBeGreaterThan(0);
  // throw greater seals until one holds; a break-free leaves the creature fighting and the command line open again
  let throws = 0,
    broke = 0;
  for (; throws < 8; throws++) {
    await expect(page.getByTestId('act-bind')).toBeEnabled({ timeout: 30000 });
    await page.getByTestId('act-bind').click();
    await page.getByTestId('seal-seal_great').click();
    await expect(page.locator('[data-testid="stage-foe"][data-bind="held"]')).toBeAttached({ timeout: 8000 });
    if (throws === 0) {
      await page.waitForTimeout(400);
      await shot('bind-held');
    }
    const end = await Promise.race([
      page
        .locator('[data-testid="stage-foe"][data-bind="taken"]')
        .waitFor({ state: 'attached', timeout: 20000 })
        .then(
          () => 'taken',
          () => 'none',
        ),
      expect(page.getByTestId('act-bind'))
        .toBeEnabled({ timeout: 20000 })
        .then(
          () => 'free',
          () => 'none',
        ),
    ]);
    expect(end).not.toBe('none');
    if (end === 'taken') break;
    broke++;
    await expect(page.getByTestId('foe-plate')).toBeVisible();
    await expect(page.getByTestId('stage-foe')).not.toHaveAttribute('data-bind', /.+/);
    await shot(`bind-free-${broke}`);
  }
  expect(broke).toBe(1);
  await expect(page.getByTestId('bs-line')).toContainText(/joins your team|sent to your storage/, { timeout: 10000 });
  await shot('bind-taken');
  await settle(page);
  const j1 = await journal(page);
  expect(j1.team.length + j1.storage.length).toBe(j0.team.length + j0.storage.length + 1);
  expect(j1.team.some(c => c.species === 'mossprig')).toBe(true);
  expect(j1.items.seal_great ?? 0).toBe((j0.items.seal_great ?? 0) - (throws + 1));
  expect(j1.records.binds).toBe(1);
  // evolution: decline, then commit from the Party screen and reload during the ceremony; it is applied exactly once
  await qa(page, q => q.lead('cinderling', 20));
  await qa(page, q => q.evolveLead());
  await expect(page.getByTestId('bs-evo')).toBeVisible({ timeout: 10000 });
  await shot('evo-ask');
  await page.getByTestId('evo-wait').click();
  await expect(page.getByTestId('bs-evo')).toBeHidden();
  await settle(page);
  const j2 = await journal(page);
  expect(j2.team[0].species).toBe('cinderling');
  expect(j2.team[0].deferred).toBe(true);
  expect(j2.records.evolutions).toBe(0);
  await page.keyboard.press('p');
  await expect(page.getByTestId('bs-party')).toBeVisible();
  await page.getByTestId('evolve').click();
  await expect(page.getByTestId('evo-go')).toBeVisible({ timeout: 10000 });
  await page.getByTestId('evo-go').click();
  for (const ms of [100, 300, 700]) {
    await page.waitForTimeout(ms === 100 ? 100 : ms === 300 ? 200 : 400);
    console.log(
      'EVO',
      ms,
      await page
        .locator('[data-testid=bs-evo]')
        .getAttribute('data-stage')
        .catch(() => 'none'),
      await page.getByTestId('bs-party').isVisible(),
    );
  }
  await shot('evo-charge');
  await page.reload();
  await enter(page);
  await page.getByTestId('bs-continue').click();
  await settle(page);
  await expect(page.getByTestId('bs-evo')).toHaveCount(0);
  const j3 = await journal(page);
  expect(j3.team[0].species).not.toBe('cinderling');
  expect(j3.team[0].uid).toBe(j2.team[0].uid);
  expect(j3.records.evolutions).toBe(1);
  expect(j3.team[0].evoReady).toBe(false);
  // a plain reload restores the same journal
  await page.reload();
  await enter(page);
  await page.getByTestId('bs-continue').click();
  await settle(page);
  const j4 = await journal(page);
  expect({ ...j4, records: { ...j4.records, playMs: 0 } }).toEqual({ ...j3, records: { ...j3.records, playMs: 0 } });
  await shot('after-reload');
  report('bs-flows-fresh.json', {
    throws: throws + 1,
    broke,
    seals: [j0.items.seal_great, j1.items.seal_great],
    evolved: j3.team[0].species,
    errors,
  });
  expect(errors).toEqual([]);
});

test('mature save: continue into an echo trial, the echo joins once and survives a reload', async ({ page }) => {
  test.setTimeout(600_000);
  const dir = `${p04RunDir()}/bs-flows`;
  mkdirSync(dir, { recursive: true });
  const shot = (n: string) => page.screenshot({ path: `${dir}/mature-${n}.png` });
  const errors = watch(page);
  await page.goto('/?qa=1');
  await page.evaluate(async () => {
    const imp = (p: string) => import(/* @vite-ignore */ p);
    const { fixtureJournal } = await imp('/src/beasts/core/session.ts'),
      { writeJournal, browserKV, QA_KEY } = await imp('/src/beasts/save/save.ts');
    const j = fixtureJournal();
    j.fixture = false;
    j.beaten = j.beaten.filter((id: string) => !id.startsWith('trial_'));
    const echo = (s: string) => /_echo$/.test(s);
    j.team = j.team.filter((c: { species: string }) => !echo(c.species));
    j.storage = j.storage.filter((c: { species: string }) => !echo(c.species));
    for (const k of Object.keys(j.owned)) if (echo(k)) delete j.owned[k];
    if (!writeJournal(browserKV(), j, QA_KEY)) throw new Error('mature save did not write');
  });
  await page.reload();
  await enter(page);
  await shot('home');
  await page.getByTestId('bs-continue').click();
  await settle(page);
  await shot('world');
  const before = await journal(page);
  expect(before.beaten.some(id => id.startsWith('trial_'))).toBe(false);
  await qa(page, q => q.lead('solcrest', 140));
  await qa(page, q => q.opponent('trial_solar'));
  await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('bs-echo-reveal')).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(1500);
  await shot('trial-reveal');
  for (
    let t = 0;
    t < 1200 &&
    (await page
      .getByTestId('bs-battle')
      .isVisible()
      .catch(() => false));
    t++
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
        .isEnabled()
        .catch(() => false)
    ) {
      const mv = page.locator('[data-testid^="move-"]:not([disabled])');
      if (await mv.count())
        await mv
          .nth(t % (await mv.count()))
          .click({ timeout: 2000 })
          .catch(() => undefined);
      else
        await page
          .getByTestId('act-brace')
          .click()
          .catch(() => undefined);
      await page.waitForTimeout(300);
      continue;
    }
    await page
      .locator('[data-testid^="pick-"]:not([disabled])')
      .first()
      .click({ timeout: 200 })
      .catch(() => undefined);
    await page.waitForTimeout(250);
  }
  await expect(page.getByTestId('result-continue')).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(800);
  await shot('trial-result');
  await settle(page);
  const after = await journal(page);
  const count = (j: J) => [...j.team, ...j.storage].filter(c => c.species === 'solar_wyrmling_echo').length;
  expect(after.beaten).toContain('trial_solar');
  expect(count(after)).toBe(1);
  expect(after.owned.solar_wyrmling_echo).toBe(1);
  await page.reload();
  await enter(page);
  await page.getByTestId('bs-continue').click();
  await settle(page);
  const again = await journal(page);
  expect(count(again)).toBe(1);
  expect(again.beaten.filter(id => id === 'trial_solar')).toHaveLength(1);
  await shot('after-reload');
  report('bs-flows-mature.json', { echoes: count(again), beaten: again.beaten.length, errors });
  expect(errors).toEqual([]);
});

for (const v of [
  { w: 854, h: 480, rm: false },
  { w: 640, h: 360, rm: true },
])
  test(`binding and evolution at ${v.w}x${v.h}${v.rm ? ' with reduced motion' : ''}`, async ({ page }) => {
    test.setTimeout(600_000);
    const dir = `${p04RunDir()}/bs-flows`;
    mkdirSync(dir, { recursive: true });
    const tag = `${v.w}${v.rm ? '-rm' : ''}`;
    const shot = (n: string) => page.screenshot({ path: `${dir}/small-${tag}-${n}.png` });
    await page.setViewportSize({ width: v.w, height: v.h });
    const errors = watch(page);
    await page.goto('/?qa=1');
    await page.evaluate(async rm => {
      const imp = (p: string) => import(/* @vite-ignore */ p);
      const { fixtureJournal } = await imp('/src/beasts/core/session.ts'),
        { writeJournal, browserKV, QA_KEY } = await imp('/src/beasts/save/save.ts');
      const j = fixtureJournal();
      j.fixture = false;
      j.options.reducedMotion = rm;
      if (!writeJournal(browserKV(), j, QA_KEY)) throw new Error('save did not write');
    }, v.rm);
    await page.reload();
    await enter(page);
    await page.getByTestId('bs-continue').click();
    await settle(page);
    await expect(page.getByTestId('beasts-root')).toHaveClass(v.rm ? /\brm\b/ : /^(?!.*\brm\b)/);
    await qa(page, q => q.lead('cinderling', 10, ['quick']));
    await qa(page, q => q.give('seal_great', 8));
    const j0 = await journal(page);
    await qa(page, q => q.wild('mossprig', 5));
    await expect(page.getByTestId('act-bind')).toBeEnabled({ timeout: 20000 });
    await shot('battle');
    const foeHp = async () => {
      const b = page.getByTestId('foe-plate').getByRole('progressbar').first();
      return Number(await b.getAttribute('aria-valuenow')) / Number(await b.getAttribute('aria-valuemax'));
    };
    for (let k = 0; k < 8 && (await foeHp()) > 0.5; k++) {
      await page.getByTestId('move-0').click();
      await expect(page.getByTestId('act-bind')).toBeEnabled({ timeout: 30000 });
      await page.waitForTimeout(400);
    }
    await page.getByTestId('act-bind').click();
    await expect(page.getByRole('dialog', { name: 'Resonance Binding' })).toBeVisible();
    await page.waitForTimeout(700);
    await shot('bind-menu');
    const box = await page.getByRole('dialog', { name: 'Resonance Binding' }).boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(v.h + 1);
    let taken = false;
    for (let t = 0; t < 8 && !taken; t++) {
      if (t) {
        await expect(page.getByTestId('act-bind')).toBeEnabled({ timeout: 30000 });
        await page.getByTestId('act-bind').click();
      }
      await page.getByTestId('seal-seal_great').click();
      if (!v.rm) {
        await expect(page.locator('[data-testid="stage-foe"][data-bind="held"]')).toBeAttached({ timeout: 8000 });
        if (!t) {
          await page.waitForTimeout(500);
          await shot('bind-held');
        }
      }
      const end = await Promise.race([
        page
          .locator('[data-testid="stage-foe"][data-bind="taken"]')
          .waitFor({ state: 'attached', timeout: 20000 })
          .then(
            () => 'taken',
            () => 'none',
          ),
        page
          .getByTestId('result-continue')
          .waitFor({ timeout: 20000 })
          .then(
            () => 'taken',
            () => 'none',
          ),
        expect(page.getByTestId('act-bind'))
          .toBeEnabled({ timeout: 20000 })
          .then(
            () => 'free',
            () => 'none',
          ),
      ]);
      expect(end).not.toBe('none');
      taken = end === 'taken';
    }
    expect(taken).toBe(true);
    await expect(page.getByTestId('bs-line')).toContainText(/joins your team|sent to your storage/, { timeout: 10000 });
    await shot('bind-taken');
    await settle(page);
    const j1 = await journal(page);
    expect(j1.team.length + j1.storage.length).toBe(j0.team.length + j0.storage.length + 1);
    await qa(page, q => q.lead('cinderling', 20));
    await qa(page, q => q.evolveLead());
    await expect(page.getByTestId('evo-go')).toBeVisible({ timeout: 10000 });
    await shot('evo-ask');
    const ask = await page.getByTestId('bs-evo').locator('.bs-evo-box').boundingBox();
    expect(ask!.y + ask!.height).toBeLessThanOrEqual(v.h + 1);
    await page.getByTestId('evo-go').click();
    await page.waitForTimeout(v.rm ? 300 : 1800);
    await shot('evo-mid');
    await expect(page.getByTestId('bs-evo')).toHaveAttribute('data-stage', 'done', { timeout: 8000 });
    await page.waitForTimeout(200);
    await shot('evo-done');
    await expect(page.getByTestId('bs-evo')).toHaveCount(0, { timeout: 8000 });
    await settle(page);
    const j2 = await journal(page);
    expect(j2.team[0].species).toBe('hearthmaw');
    report(`bs-flows-small-${tag}.json`, { errors });
    expect(errors).toEqual([]);
  });

test('exploration: arrival, walking, sanctuary, journal, party and storage, a wild encounter and travel to the next area', async ({
  page,
}) => {
  test.setTimeout(600_000);
  const dir = `${p04RunDir()}/bs-flows`;
  mkdirSync(dir, { recursive: true });
  const shot = (n: string) => page.screenshot({ path: `${dir}/explore-${n}.png` });
  const errors = watch(page);
  await page.goto('/?qa=1');
  type P = { x: number; y: number };
  type A = {
    spawn: P;
    grass: P[][];
    exits: { at: P; to: string; label: string }[];
    spots: { id: string; kind: string; label: string; at: P }[];
  };
  const area = await page.evaluate(async () => {
    const imp = (p: string) => import(/* @vite-ignore */ p);
    const { fixtureJournal } = await imp('/src/beasts/core/session.ts'),
      { writeJournal, browserKV, QA_KEY } = await imp('/src/beasts/save/save.ts'),
      { areaOf } = await imp('/src/beasts/world/areaData.ts');
    const j = fixtureJournal();
    j.fixture = false;
    j.zone = 'haven';
    j.at = { x: 0, y: 0 };
    j.team[0].hp = Math.max(1, Math.floor(j.team[0].hp / 4));
    if (!writeJournal(browserKV(), j, QA_KEY)) throw new Error('save did not write');
    const a = areaOf('haven');
    return JSON.parse(JSON.stringify({ spawn: a.spawn, grass: a.grass, exits: a.exits, spots: a.spots })) as A;
  });
  await page.reload();
  await enter(page);
  await page.getByTestId('bs-continue').click();
  await expect(page.getByTestId('bs-arrive')).toBeVisible({ timeout: 5000 });
  await expect(page.getByTestId('bs-arrive')).toContainText(/Haven/);
  await page.waitForTimeout(900);
  await shot('arrive');
  await expect(page.getByTestId('bs-arrive')).toHaveCount(0, { timeout: 6000 });
  await settle(page);
  await shot('world');
  // the map is larger than the screen and travels with the keeper: a far place is reached by clicking its edge of the screen, then again
  const view = page.viewportSize()!,
    inside = (v: number, hi: number) => Math.max(8, Math.min(hi - 8, v));
  const mapAt = async (p: P) => {
    const b = (await page.locator('.bs-map').boundingBox())!;
    return { x: inside(b.x + (p.x / 1536) * b.width, view.width), y: inside(b.y + (p.y / 1024) * b.height, view.height) };
  };
  const keeper = async () => ({
    x: Number(await page.getByTestId('bs-keeper').getAttribute('data-x')),
    y: Number(await page.getByTestId('bs-keeper').getAttribute('data-y')),
  });
  const flee = async () => {
    for (
      let k = 0;
      k < 20 &&
      (await page
        .getByTestId('bs-battle')
        .isVisible()
        .catch(() => false));
      k++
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
          .getByTestId('act-flee')
          .isEnabled()
          .catch(() => false)
      )
        await page
          .getByTestId('act-flee')
          .click()
          .catch(() => undefined);
      else
        await page
          .locator('[data-testid^="pick-"]:not([disabled])')
          .first()
          .click({ timeout: 200 })
          .catch(() => undefined);
      await page.waitForTimeout(900);
    }
    await settle(page);
  };
  let wildShots = 0;
  const wildCheck = async () => {
    if (
      !(await page
        .getByTestId('bs-battle')
        .isVisible()
        .catch(() => false))
    )
      return false;
    if (!wildShots++) {
      await page.waitForTimeout(900);
      await shot('wild');
    }
    await flee();
    return true;
  };
  // keyboard walking moves the keeper along the traced paths (the Haven spawn sits in grass, so a wild encounter may answer first)
  const k0 = await keeper();
  await page.keyboard.down('d');
  await page.waitForTimeout(500);
  await page.keyboard.up('d');
  if (!(await wildCheck())) await shot('walk');
  let k1 = await keeper();
  if (k1.x === k0.x) {
    await page.keyboard.down('a');
    await page.waitForTimeout(500);
    await page.keyboard.up('a');
    await wildCheck();
    k1 = await keeper();
  }
  expect(k1).not.toEqual(k0);
  // click-walk to the sanctuary, see the roster's health and rest
  const sanct = area.spots.find(s => s.kind === 'sanctuary')!;
  expect(sanct).toBeTruthy();
  let wilds = 0;
  for (let k = 0; k < 15; k++) {
    const pt = await mapAt(sanct.at);
    await page.mouse.click(pt.x, pt.y);
    await Promise.race([
      page
        .getByTestId('bs-prompt')
        .filter({ hasText: sanct.label.split(':')[0] })
        .waitFor({ timeout: 20000 }),
      page.getByTestId('bs-battle').waitFor({ timeout: 20000 }),
    ]).catch(() => undefined);
    if (!(await wildCheck())) break;
    wilds++;
  }
  await expect(page.getByTestId('bs-prompt')).toContainText(sanct.label.split(':')[0], { timeout: 20000 });
  await shot('prompt');
  await page.keyboard.press('e');
  await expect(page.getByRole('dialog', { name: 'Haven Sanctuary' })).toBeVisible();
  await page.waitForTimeout(700);
  await shot('sanctuary');
  await page.getByTestId('sanct-rest').click();
  await expect(page.getByTestId('sanct-done')).toBeVisible();
  await page.waitForTimeout(600);
  await shot('rested');
  for (const t of await page.locator('.bm-beds small').allInnerTexts()) {
    const [a, b] = t.split('/');
    expect(a).toBe(b);
  }
  await page.getByTestId('sanct-close').click();
  await settle(page);
  // the journal atlas
  await page.keyboard.press('j');
  await expect(page.getByTestId('bs-journal')).toBeVisible();
  await page.getByTestId('tab-atlas').click();
  await page.waitForTimeout(500);
  await shot('atlas');
  await page.getByTestId('journal-close').click();
  await settle(page);
  // party and storage: send the last team member to storage and bring it back; the save follows
  const jA = await journal(page);
  const last = jA.team[jA.team.length - 1] as J['team'][number];
  await page.keyboard.press('p');
  await expect(page.getByTestId('bs-party')).toBeVisible();
  await page.getByTestId(`slot-${last.uid}`).click();
  await page.getByTestId('to-storage').click();
  await expect.poll(async () => (await journal(page)).team.some(c => c.uid === last.uid)).toBe(false);
  await page.waitForTimeout(300);
  await shot('party-stored');
  await page.getByTestId(`slot-${last.uid}`).click();
  await page.getByTestId('to-team').click();
  await expect.poll(async () => (await journal(page)).team.some(c => c.uid === last.uid)).toBe(true);
  await shot('party-back');
  const jB = await journal(page);
  expect(jB.team.length).toBe(jA.team.length);
  expect(jB.storage.length).toBe(jA.storage.length);
  await page.getByTestId('party-close').click();
  await settle(page);
  // a real encounter on the map: the battle opens through an iris; flee back to the same place without an arrival card
  await page.evaluate(() => {
    const w = window as unknown as { __iris?: number };
    w.__iris = 0;
    new MutationObserver(() => {
      if (document.querySelector('[data-testid=bs-battle]'))
        w.__iris = Math.max(w.__iris ?? 0, document.getAnimations().filter(a => (a as CSSAnimation).animationName === 'bs-iris').length);
    }).observe(document.body, { childList: true, subtree: true });
  });
  // the creatures of the Haven are laid to sleep, so that the walk to the first of them ends in a battle and not in a chase
  type Roam = { store: { current: { list: { at: P; mode: string; t: number }[] } } };
  const prey = await page.evaluate(() => {
    const list = (window as unknown as { __BS_ROAM__: Roam }).__BS_ROAM__.store.current.list;
    for (const r of list) Object.assign(r, { mode: 'sleep', t: 999 });
    return list.map(r => ({ x: r.at.x, y: r.at.y }))[0];
  });
  expect(prey).toBeTruthy();
  const battle = () =>
    page
      .getByTestId('bs-battle')
      .isVisible()
      .catch(() => false);
  for (let k = 0; k < 12 && !(await battle()); k++) {
    const gp = await mapAt(prey);
    await page.mouse.click(gp.x, gp.y);
    for (let n = 0; n < 12 && !(await battle()); n++) await page.waitForTimeout(250);
  }
  await expect(page.getByTestId('bs-battle')).toBeVisible();
  await page.waitForTimeout(180);
  await shot('wild-iris');
  await page.waitForTimeout(900);
  await shot('wild-2');
  expect(await page.evaluate(() => (window as unknown as { __iris?: number }).__iris)).toBeGreaterThan(0);
  await flee();
  await expect(page.getByTestId('bs-world')).toHaveAttribute('data-zone', 'haven');
  await expect(page.getByTestId('bs-arrive')).toHaveCount(0);
  // travel: walk through the first exit into the next area, which announces itself
  const ex = area.exits[0];
  const watchYield = () =>
    page.evaluate(() => {
      const w = window as unknown as { __yield?: boolean };
      w.__yield = w.__yield ?? false;
      const s = document.querySelector('[data-testid=bs-team-strip]');
      // the strip either sits on the side away from the exit, or fades while the keeper walks beneath it
      if (s?.classList.contains('right')) w.__yield = true;
      if (s)
        new MutationObserver(() => {
          if (s.classList.contains('yield')) w.__yield = true;
        }).observe(s, { attributes: true });
    });
  for (let k = 0; k < 15 && (await page.getByTestId('bs-world').getAttribute('data-zone')) !== ex.to; k++) {
    await watchYield();
    const ep = await mapAt(ex.at);
    await page.mouse.click(ep.x, ep.y);
    await Promise.race([
      page.locator(`[data-testid="bs-world"][data-zone="${ex.to}"]`).waitFor({ timeout: 8000 }),
      page.getByTestId('bs-battle').waitFor({ timeout: 8000 }),
    ]).catch(() => undefined);
    await wildCheck();
  }
  await expect(page.getByTestId('bs-world')).toHaveAttribute('data-zone', ex.to, { timeout: 30000 });
  await expect(page.getByTestId('bs-arrive')).toBeVisible();
  await page.waitForTimeout(250);
  await shot('travel-veil');
  await page.waitForTimeout(700);
  await shot('travel-arrive');
  await expect(page.getByTestId('bs-arrive')).toHaveCount(0, { timeout: 6000 });
  await shot('next-area');
  expect(((await journal(page)) as unknown as { zone: string }).zone).toBe(ex.to);
  const yielded = await page.evaluate(() => (window as unknown as { __yield?: boolean }).__yield);
  expect(yielded).toBe(true);
  report('bs-flows-explore.json', { exit: ex.to, wildsOnTheWay: wilds, rosterYielded: yielded, errors });
  expect(errors).toEqual([]);
});
