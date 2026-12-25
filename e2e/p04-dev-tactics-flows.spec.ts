import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 closeout M3 flows on the real Tactics UI. Fresh story: prologue, the first fight played with real commands and keyboard timing (a perfect press,
   an early press, no press; a dodge, a parry, no answer), its reward, the camp (rest, buy and sell against the shard purse, equipment), a reload that
   restores the same save, then a lost fight: Try again restarts the same encounter without moving the story, Wake returns to the last rest point.
   Mature save: a story fast-forwarded (foes left at 1 HP) to the moment Astra joins is written to a file, loaded by a fresh browser context, and its
   next two fights are played with real commands. Evidence in test-results/p04-closeout/<run>/tx-flows/. */
type Actor = {
  id: string;
  defId: string;
  side: string;
  hp: number;
  maxHp: number;
  ko: boolean;
  brk: { cur: number; max: number } | null;
  form?: number;
};
type Ev = { seq: number; t: string; kind?: string; grade?: string };
type Ctl = {
  mode: string;
  prompt: { live: boolean; kind: string } | null;
  choose: (c: { ability: string; target?: string }) => string | null;
  abilities: () => { id: string }[];
  state: { active: string | null; encounter: string; outcome: string | null; actors: Actor[]; events: Ev[]; stats: { perfects: number } };
};
type W = { ctl: { ready: boolean; request: string | null; pos: [number, number]; view: { area: string; goal: string | null } } };
const SAVE = 'kyntraze-tactics-v1-qa';
const watch = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x)));
  page.on('console', m => {
    if (m.type() === 'error') e.push(m.text());
  });
  page.on('response', r => {
    if (r.status() >= 400) e.push(`${r.status()} ${r.url()}`);
  });
  return e;
};
const stored = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), SAVE);
const has = async (page: Page, id: string) => (await page.getByTestId(id).count()) > 0;
const ctl = <T>(page: Page, f: string) => page.evaluate(`(c => (${f}))(window.__TX_QA__?.ctl)`) as Promise<T>;
const mode = (page: Page) => ctl<string | undefined>(page, 'c && c.mode');
const waitMode = (page: Page, m: string, timeout = 90000) =>
  page.waitForFunction(mm => (window as unknown as { __TX_QA__?: { ctl: Ctl } }).__TX_QA__?.ctl.mode === mm, m, { timeout });
const world = (page: Page) =>
  page.waitForFunction(() => (window as unknown as { __TXW_QA__?: W }).__TXW_QA__?.ctl.ready === true, null, { timeout: 60000 });
const view = (page: Page) => page.evaluate(() => (window as unknown as { __TXW_QA__: W }).__TXW_QA__.ctl.view);
async function title(page: Page) {
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible();
}
async function read(page: Page, stopAt?: number) {
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(120);
    if (stopAt !== undefined && (await stored(page)).campaign?.step === stopAt) return true;
    if (await has(page, 'tx-chapter')) {
      await page.getByTestId('tx-chapter-go').click();
      continue;
    }
    if (await has(page, 'tx-story')) {
      await page.getByTestId('tx-story-skip').click();
      continue;
    }
    return false;
  }
  return false;
}
async function walkTo(page: Page, id: string, expected: string) {
  await world(page);
  await page.evaluate(t => {
    (window as unknown as { __TXW_QA__: W }).__TXW_QA__.ctl.request = t;
  }, id);
  await expect(page.getByTestId(expected).first()).toBeVisible({ timeout: 40000 });
}
async function fillParty(page: Page, prefer = ['kai', 'ren', 'sora', 'vex', 'astra'], exact = false) {
  if (exact) {
    const on = await page
      .locator('.tx-hero[aria-pressed="true"]')
      .evaluateAll(els => els.map(e => e.getAttribute('data-testid')!.slice(8)));
    for (const id of on) if (!prefer.slice(0, 3).includes(id)) await page.getByTestId(`tx-hero-${id}`).click();
  }
  for (const h of prefer) {
    const tile = page.getByTestId(`tx-hero-${h}`);
    if (
      (await tile.count()) &&
      (await tile.getAttribute('aria-pressed')) === 'false' &&
      (await page.locator('.tx-hero[aria-pressed="true"]').count()) < 3
    )
      await tile.click();
  }
}
/** the quick route used only to reach a mature save: every foe left at 1 HP, heroes kept standing */
async function finishFast(page: Page) {
  for (let i = 0; i < 420; i++) {
    const m = await ctl<string>(
      page,
      `(() => { if (c.mode === 'command') { for (const a of c.state.actors) { if (a.side === 'enemy') { a.hp = Math.min(a.hp, 1); if (a.brk) a.brk.cur = a.brk.max; } else if (!a.ko) a.hp = a.maxHp; } const me = c.state.actors.find(a => a.id === c.state.active); for (const foe of c.state.actors.filter(a => a.side === 'enemy' && !a.ko && a.hp > 0)) if (!c.choose({ ability: me.defId + '_attack' + me.form, target: foe.id })) break; if (c.mode === 'command') c.choose({ ability: 'guard' }); } return c.mode; })()`,
    );
    if (m === 'over') break;
    await page.waitForTimeout(200);
  }
  await expect(page.getByTestId('tx-results')).toBeVisible({ timeout: 30000 });
}
type Tally = { commands: string[]; attacks: Record<string, number>; reactions: string[]; perfects: number };
/** plays a battle with real commands: every ability in rotation against the first legal target, keyboard timing presses and keyboard dodge/parry */
/** skilled: every strike timed and every telegraph answered (the story half); otherwise the timing plan rotates through perfect, early and none */
async function play(page: Page, tally: Tally, prompts = true, skilled = false) {
  let turn = 0,
    react = 0,
    seen = -1,
    timed = 0,
    since = Date.now(),
    last = '';
  for (const until = Date.now() + 900_000; Date.now() < until; ) {
    const m = await mode(page);
    if (m === 'over') break;
    if (m !== last) {
      last = m ?? '';
      since = Date.now();
    }
    if (m === 'presenting' && Date.now() - since > 30000) {
      const d = await ctl<unknown>(
        page,
        `({ own: Object.fromEntries(Object.entries(c).filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v))), out: c.state.outcome, ev: c.state.events.slice(-30), actors: c.state.actors.map(a => [a.id, a.hp, a.ko]) })`,
      );
      writeFileSync(`${p04RunDir()}/tx-flows/stall.json`, JSON.stringify(d, null, 1));
      await page.screenshot({ path: `${p04RunDir()}/tx-flows/stall.png` });
      throw new Error('presentation stalled for 30 s');
    }
    if (
      m === 'command' &&
      (await page
        .getByTestId('tx-coach-ok')
        .isVisible()
        .catch(() => false))
    ) {
      await page
        .getByTestId('tx-coach-ok')
        .click()
        .catch(() => undefined);
      continue;
    }
    if (m === 'command') {
      // skilled: the unit tests' sensible-player policy picks from the engine's own previews; the command still goes through the battle controller
      const used = skilled
        ? await ctl<string | null>(
            page,
            `(async () => { const { smart } = await import('/src/tests/tactics/bots.ts'); const cmd = smart('best', { ultimate: true, link: true, items: true })(c.state); return c.choose(cmd) === null ? cmd.ability : (c.choose({ ability: 'guard' }) === null ? 'guard' : null); })()`,
          )
        : await ctl<string | null>(
            page,
            `(() => { const foes = c.state.actors.filter(a => a.side === 'enemy' && !a.ko && a.hp > 0), abs = c.abilities(), n = ${turn}; for (let k = 0; k < abs.length; k++) { const ab = abs[(k + n) % abs.length]; for (const f of foes) if (c.choose({ ability: ab.id, target: f.id }) === null) return ab.id; } return c.choose({ ability: 'guard' }) === null ? 'guard' : null; })()`,
          );
      turn++;
      if (used) tally.commands.push(used);
      if (prompts && (await mode(page)) === 'timing') {
        const plan = skilled ? 'perfect' : (['perfect', 'early', 'none'] as const)[timed++ % 3];
        const before = await ctl<number>(page, 'c.state.stats.perfects');
        if (plan !== 'none') {
          await beat(page, plan === 'perfect' ? 10 : 260);
          await page.keyboard.press('Space');
        }
        await page.waitForFunction(() => (window as unknown as { __TX_QA__: { ctl: Ctl } }).__TX_QA__.ctl.mode !== 'timing', null, {
          timeout: 10000,
        });
        const after = await ctl<number>(page, 'c.state.stats.perfects');
        const k = `${plan}:${after > before ? 'perfect' : 'ok'}`;
        tally.attacks[k] = (tally.attacks[k] ?? 0) + 1;
      }
      continue;
    }
    if (m === 'reaction' && prompts) {
      await page.waitForFunction(
        () => {
          const c = (window as unknown as { __TX_QA__: { ctl: Ctl } }).__TX_QA__.ctl;
          return c.mode !== 'reaction' || !!c.prompt?.live;
        },
        null,
        { timeout: 15000 },
      );
      if ((await mode(page)) === 'reaction') {
        const plan = (['dodge', 'parry', 'none'] as const)[react++ % (skilled ? 2 : 3)];
        if (plan !== 'none') {
          await beat(page, 20);
          await page.keyboard.press(plan === 'dodge' ? 'j' : 'k');
        }
        await page.waitForFunction(() => (window as unknown as { __TX_QA__: { ctl: Ctl } }).__TX_QA__.ctl.mode !== 'reaction', null, {
          timeout: 10000,
        });
        const ev = await ctl<Ev | undefined>(page, `[...c.state.events].reverse().find(e => e.t === 'reaction' && e.seq > ${seen})`);
        if (ev) {
          seen = ev.seq;
          tally.reactions.push(`${plan}:${ev.kind}/${ev.grade}`);
        }
      }
      continue;
    }
    await page.waitForTimeout(100);
  }
  tally.perfects += await ctl<number>(page, 'c.state.stats.perfects');
  return ctl<string | null>(page, 'c.state.outcome');
}
/** waits until the live window is `before` ms short of the blow */
const beat = (page: Page, before: number) =>
  page.waitForFunction(
    b => {
      const c = (
        window as unknown as { __TX_QA__: { ctl: { mode: string; prompt: { live: boolean; elapsed: number; centre: number } | null } } }
      ).__TX_QA__.ctl;
      return (c.mode !== 'timing' && c.mode !== 'reaction') || (!!c.prompt?.live && c.prompt.elapsed >= c.prompt.centre - b);
    },
    before,
    { polling: 'raf', timeout: 15000 },
  );
async function lose(page: Page) {
  for (let i = 0; i < 120; i++) {
    const m = await ctl<string>(
      page,
      `(() => { for (const a of c.state.actors) if (a.side === 'hero' && !a.ko) a.hp = 1; if (c.mode === 'command') c.choose({ ability: 'guard' }); return c.mode; })()`,
    );
    if (m === 'over') break;
    await page.waitForTimeout(250);
  }
}

test('fresh story: real commands and timing, reward, camp, shop, rest, reload, defeat with try again and wake', async ({ page }) => {
  test.setTimeout(1_200_000);
  const dir = `${p04RunDir()}/tx-flows`;
  mkdirSync(dir, { recursive: true });
  const shot = (n: string) => page.screenshot({ path: `${dir}/fresh-${n}.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = watch(page);
  await title(page);
  await page.evaluate(k => {
    localStorage.removeItem(k);
    localStorage.removeItem(`${k}.bak`);
  }, SAVE);
  await title(page);
  await page.getByTestId('tx-newgame').click();
  await page.getByTestId('tx-new-confirm').click();
  await read(page);
  await world(page);
  expect((await stored(page)).settings.timing).not.toBe('auto');
  await walkTo(page, 'gate', 'tx-worldmap');
  await page.getByTestId('tx-area-gloam').click();
  await expect(page.getByTestId('tx-world')).toHaveAttribute('data-area', 'gloam');
  await read(page);
  await world(page);
  // the first fight, all real: the plate, the party, then commands with timing presses and reactions
  await walkTo(page, 'fight:patrol', 'tx-plate');
  await page.waitForTimeout(1200);
  await shot('plate');
  await page.getByTestId('tx-plate-fight').click();
  await page.waitForTimeout(600);
  await shot('party');
  await page.getByTestId('tx-begin').click();
  await waitMode(page, 'command');
  const s0 = await stored(page);
  const tally: Tally = { commands: [], attacks: {}, reactions: [], perfects: 0 };
  const out = await play(page, tally);
  expect(out).toBe('won');
  await expect(page.getByTestId('tx-results')).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(1600);
  await shot('reward');
  await page.getByTestId('tx-exit').click();
  await read(page);
  await world(page);
  const s1 = await stored(page);
  expect(s1.profile.shards).toBeGreaterThan(s0.profile.shards);
  expect(s1.profile.cleared.patrol).toBe(1);
  expect(s1.campaign.step).toBeGreaterThan(s0.campaign.step);
  expect(Object.keys(tally.attacks).some(k => k.startsWith('perfect:perfect'))).toBe(true);
  expect(tally.attacks['early:ok'] ?? 0).toBeGreaterThan(0);
  expect(tally.attacks['none:ok'] ?? 0).toBeGreaterThan(0);
  expect(tally.reactions.some(r => /^(dodge|parry):.*\/(perfect|good)$/.test(r))).toBe(true);
  // camp: rest heals whoever is hurt, then the button says everyone is ready
  await page.keyboard.press('m');
  await expect(page.getByTestId('tx-campmenu')).toBeVisible();
  await page.getByTestId('tx-tab-camp').click();
  await page.waitForTimeout(500);
  await shot('camp');
  if (/find a rest point/i.test(await page.getByTestId('tx-rest').innerText())) {
    await expect(page.getByTestId('tx-rest')).toBeDisabled();
    await page.keyboard.press('Escape');
    await walkTo(page, 'rest', 'tx-rested');
    await page.waitForTimeout(900);
    await shot('rested');
    await page.getByTestId('tx-rest-done').click();
    await page.keyboard.press('m');
    await expect(page.getByTestId('tx-campmenu')).toBeVisible();
    await page.getByTestId('tx-tab-camp').click();
  } else if (await page.getByTestId('tx-rest').isEnabled()) await page.getByTestId('tx-rest').click();
  await expect(page.getByTestId('tx-rest')).toBeDisabled();
  await expect(page.getByTestId('tx-rest')).toContainText('Everyone is ready');
  // the shop: buying a supply costs its price and fills the stock; buying and selling a piece of equipment moves the purse both ways
  const purse = async () => (await stored(page)).profile.shards as number;
  const p0 = await purse();
  const sup = page.locator('[data-testid^="tx-buy-"]:not([disabled])').first();
  const supId = (await sup.getAttribute('data-testid'))!.slice(7);
  const have0 = await page.getByTestId(`tx-have-${supId}`).innerText();
  await sup.click();
  await expect.poll(purse).toBeLessThan(p0);
  await expect(page.getByTestId(`tx-have-${supId}`)).not.toHaveText(have0);
  await shot('shop-bought');
  const p1 = await purse();
  await page.getByTestId('tx-counter-gear').click();
  const gear = page.locator('.tx-shop [data-testid^="tx-buy-"]:not([disabled])').first();
  if (await gear.count()) {
    const gid = (await gear.getAttribute('data-testid'))!.slice(7);
    await gear.click();
    await expect.poll(purse).toBeLessThan(p1);
    const p2 = await purse();
    await page.waitForTimeout(300);
    await shot('shop-gear');
    await page.getByTestId('tx-counter-sell').click();
    await page.getByTestId(`tx-sell-${gid}`).first().click();
    await expect.poll(purse).toBeGreaterThan(p2);
    await page.waitForTimeout(300);
    await shot('shop-sold');
  }
  await page.getByTestId('tx-tab-party').click();
  await page.waitForTimeout(400);
  await shot('party-tab');
  await page.getByTestId('tx-tab-quests').click();
  await page.waitForTimeout(400);
  await shot('quests');
  await page.keyboard.press('Escape');
  // reload: Continue restores exactly the save that was written
  const s2 = await stored(page);
  await title(page);
  await expect(page.getByTestId('tx-continue')).toBeVisible();
  await page.waitForTimeout(600);
  await shot('continue');
  await page.getByTestId('tx-continue').click();
  await read(page);
  await world(page);
  const s3 = await stored(page);
  expect(s3.profile).toEqual(s2.profile);
  expect(s3.campaign).toEqual(s2.campaign);
  // a lost fight: the defeat screen, Try again restarts the same encounter with the story unmoved, Wake returns to the last rest point
  const goal = (await view(page)).goal!;
  expect(goal).toMatch(/^fight:/);
  await walkTo(page, goal, 'tx-plate');
  await page.getByTestId('tx-plate-fight').click();
  await fillParty(page);
  await page.getByTestId('tx-begin').click();
  await waitMode(page, 'command');
  const enc = await ctl<string>(page, 'c.state.encounter'),
    step = (await stored(page)).campaign.step;
  await lose(page);
  await expect(page.getByTestId('tx-wake')).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(1600);
  await shot('defeat');
  await expect(page.getByTestId('tx-coach')).toHaveCount(0);
  await page.getByTestId('tx-retry').click();
  await waitMode(page, 'command');
  expect(await ctl<string>(page, 'c.state.encounter')).toBe(enc);
  expect((await stored(page)).campaign.step).toBe(step);
  await page.waitForTimeout(500);
  await shot('retry');
  await lose(page);
  await expect(page.getByTestId('tx-wake')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('tx-wake').click();
  await world(page);
  await page.waitForTimeout(800);
  await shot('woke');
  const s4 = await stored(page);
  expect(s4.campaign.step).toBe(step);
  expect(s4.session).toBeNull();
  report('tx-flows-fresh.json', { tally, shards: [s0.profile.shards, s1.profile.shards, s2.profile.shards], encounter: enc, errors });
  expect(errors).toEqual([]);
});

test('mature save: a file saved before Astra joins loads in a fresh browser and plays on with real commands', async ({ browser }) => {
  test.setTimeout(3_000_000);
  const dir = `${p04RunDir()}/tx-flows`;
  mkdirSync(dir, { recursive: true });
  const file = `${dir}/mature-save.json`;
  const STEP = await (async () => {
    const a = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await a.newPage();
    await page.goto('/?qa=1');
    const idx = await page.evaluate(async () => {
      const { STEPS } = await import(/* @vite-ignore */ '/src/tactics/campaign/steps.ts');
      return STEPS.findIndex(s => s.id === 'astra_join');
    });
    // fast-forward a fresh story to the step where Astra joins (fights shortened; this half only builds the save)
    await page.getByTestId('tactics-button').click();
    await page.evaluate(k => {
      localStorage.removeItem(k);
      localStorage.removeItem(`${k}.bak`);
    }, SAVE);
    await title(page);
    await page.getByTestId('tx-newgame').click();
    await page.getByTestId('tx-opt-timing').click();
    await page.getByTestId('tx-opt-timing-auto').click();
    await page.getByTestId('tx-new-confirm').click();
    for (let guard = 0; guard < 80; guard++) {
      if (await read(page, idx)) break;
      await world(page);
      const v = await view(page);
      if ((await stored(page)).campaign.step === idx) break;
      if (v.goal === 'gate') {
        await walkTo(page, 'gate', 'tx-worldmap');
        await page.locator('.tx-node.goal').click();
        await page.waitForTimeout(1400);
        continue;
      }
      if (!v.goal) {
        await page.waitForTimeout(300);
        continue;
      }
      await walkTo(page, v.goal, 'tx-plate');
      await page.getByTestId('tx-plate-fight').click();
      await fillParty(page);
      await page.getByTestId('tx-begin').click();
      await waitMode(page, 'command');
      await finishFast(page);
      await page.getByTestId('tx-exit').click();
    }
    const s = await stored(page);
    expect(s.campaign.step).toBe(idx);
    s.settings.timing = 'standard';
    writeFileSync(file, JSON.stringify(s));
    await a.close();
    return idx;
  })();
  // a fresh browser context loads the file and continues
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = watch(page);
  const shot = (n: string) => page.screenshot({ path: `${dir}/mature-${n}.png` });
  await page.goto('/?qa=1');
  await page.evaluate(
    ([k, v]) => {
      localStorage.setItem(k, v);
    },
    [SAVE, readFileSync(file, 'utf8')] as const,
  );
  await title(page);
  await expect(page.getByTestId('tx-continue')).toContainText('Chapter 3');
  await page.waitForTimeout(600);
  await shot('continue');
  await page.getByTestId('tx-continue').click();
  await expect(page.getByTestId('tx-story')).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(1800);
  await shot('astra-joins');
  await read(page);
  await world(page);
  const after = await stored(page);
  expect(after.campaign.step).toBeGreaterThan(STEP);
  await page.waitForTimeout(600);
  await shot('world');
  const results: Record<string, string[]> = {};
  const tally: Tally = { commands: [], attacks: {}, reactions: [], perfects: 0 };
  for (const [goal, prefer] of [
    ['fight:aether_mixed', ['astra', 'kai', 'sora', 'ren', 'vex']],
    ['fight:castellan', ['kai', 'astra', 'sora', 'ren', 'vex']],
  ] as const) {
    await read(page);
    await world(page);
    expect((await view(page)).goal).toBe(goal);
    results[goal] = [];
    // wounds carry between fights: a player rests before the next one
    await page.keyboard.press('m');
    await expect(page.getByTestId('tx-campmenu')).toBeVisible();
    await page.getByTestId('tx-tab-camp').click();
    const rest = await page.getByTestId('tx-rest').innerText();
    await page.keyboard.press('Escape');
    if (/find a rest point/i.test(rest)) {
      // a fallen hero picked for the fight is called out before the battle begins
      await walkTo(page, goal, 'tx-plate');
      await page.getByTestId('tx-plate-fight').click();
      await expect(page.getByTestId('tx-partyselect')).toBeVisible();
      if (await page.locator('.tx-hero[aria-pressed="true"]').filter({ hasText: 'DOWN' }).count()) {
        await expect(page.getByTestId('tx-party-note')).toContainText('down and will start the fight fallen');
        await page.waitForTimeout(400);
        await shot(`party-down-${goal.slice(6)}`);
      }
      await page.getByTestId('tx-party-back').click();
      await world(page);
      await walkTo(page, 'rest', 'tx-rested');
      await page.waitForTimeout(900);
      await shot(`rested-${goal.slice(6)}`);
      await page.getByTestId('tx-rest-done').click();
      await world(page);
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt === 0) {
        await walkTo(page, goal, 'tx-plate');
        await page.waitForTimeout(1200);
        await shot(`plate-${goal.slice(6)}`);
        const pb = (await page.getByTestId('tx-plate').boundingBox())!;
        expect(pb.y).toBeGreaterThanOrEqual(0);
        expect(pb.y + pb.height).toBeLessThanOrEqual(721);
        await page.getByTestId('tx-plate-fight').click();
        await fillParty(page, [...prefer], true);
        await expect(page.getByTestId('tx-hero-astra')).toHaveAttribute('aria-pressed', 'true');
        await page.waitForTimeout(400);
        await shot(`party-${goal.slice(6)}`);
        await page.getByTestId('tx-begin').click();
      } else await page.getByTestId('tx-retry').click();
      await waitMode(page, 'command');
      await page.waitForTimeout(800);
      await shot(`battle-${goal.slice(6)}-${attempt}`);
      const out = await play(page, tally, true, true);
      results[goal].push(out ?? '?');
      await page.waitForTimeout(1600);
      await shot(`result-${goal.slice(6)}-${attempt}`);
      if (out === 'won') {
        await page.getByTestId('tx-exit').click();
        break;
      }
      await expect(page.getByTestId('tx-retry')).toBeVisible();
    }
    expect(results[goal]).toContain('won');
  }
  await read(page);
  await world(page);
  const end = await stored(page);
  expect(end.profile.cleared.aether_mixed).toBe(1);
  expect(end.profile.cleared.castellan).toBe(1);
  await shot('after');
  report('tx-flows-mature.json', { step: STEP, results, tally, errors });
  expect(errors).toEqual([]);
  await ctx.close();
});
