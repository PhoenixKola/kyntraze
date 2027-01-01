import { test, expect, type Page } from '@playwright/test';
/* The rebuilt Legends table: cards are played by dragging, units attack and block by dragging, one button always says what happens next, and nothing covers anything else. */
type Q = { ctl: { state: Record<string, any>; load: (s: unknown) => void; settings: Record<string, unknown> } };
async function table(page: Page, w = 1280, h = 720) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/?seed=31&unlock=all&qa=1');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-deck-kai').click();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 60000 });
  await page.getByTestId('lg-mulligan-ok').click();
  await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 120000 });
  await page.mouse.move(w / 2, 2); // off the hand: a card under the pointer opens its reading view
}
const load = (page: Page, over: { hand: string[]; mine?: (string | null)[]; foes?: (string | null)[]; block?: boolean }) =>
  page.evaluate(o => {
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
      s = structuredClone(c.state);
    let iid = s.nextId + 50;
    const unit = (card: string | null, owner: number, slot: number) =>
      card && {
        iid: ++iid,
        card,
        owner,
        slot,
        damage: 0,
        atk: 0,
        hp: 0,
        roundAtk: 0,
        roundHp: 0,
        keywords: {},
        exhausted: false,
        relic: null,
        marks: {},
        guard: 0,
        form: 0,
        overdrive: false,
        progress: {},
        hurtBy: [],
        uses: {},
      };
    s.players[0].units = (o.mine ?? [null, null, null, null, null]).map((x, i) => unit(x, 0, i));
    s.players[1].units = (o.foes ?? [null, null, null, null, null]).map((x, i) => unit(x, 1, i));
    s.players[0].hand = o.hand.map(card => ({ iid: ++iid, card }));
    Object.assign(s.players[0], { energy: 10, maxEnergy: 10, reserve: 0 });
    s.nextId = iid + 1;
    Object.assign(s, {
      revision: s.revision + 100,
      round: 6,
      phase: 'main',
      priority: 0,
      token: 0,
      tokenUsed: false,
      initiator: 0,
      mainPasses: 0,
      stack: [],
      attack: null,
    });
    if (o.block)
      Object.assign(s, {
        phase: 'block',
        token: 1,
        tokenUsed: true,
        initiator: 1,
        attack: {
          side: 1,
          lanes: s.players[1].units.filter(Boolean).map((x: { iid: number }) => ({ attacker: x.iid, blocker: null, blocked: false })),
        },
      });
    c.load(s);
  }, over);
const mid = async (page: Page, id: string) => {
  const b = (await page.getByTestId(id).first().boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + Math.min(b.height / 2, 60) };
};
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, drop = true) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  if (drop) await page.mouse.up();
}

test('cards are played by dragging them, and come back when let go over the hand', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await table(page);
  await load(page, {
    hand: ['n_walker', 'kai_lancer', 'n_spark'],
    mine: ['kai_champion', null, null, null, null],
    foes: [null, 'ren_hammer', null, null, null],
  });
  await page.waitForTimeout(900);
  // let go over the hand: nothing is played
  const from = await mid(page, 'lg-hand-n_walker');
  await drag(page, from, { x: from.x + 90, y: from.y + 20 });
  await expect(page.locator('.lg-slot')).toHaveCount(0);
  await expect(page.getByTestId('lg-hand-n_walker')).toHaveCount(1);
  // onto a slot: played at once, no second press
  await drag(page, await mid(page, 'lg-hand-n_walker'), { x: 794, y: 426 }, false);
  await expect(page.locator('.lg-ghost')).toBeVisible();
  await expect(page.getByTestId('lg-slot-3')).toHaveClass(/near/);
  await expect(page.getByTestId('lg-inspect')).toHaveCount(0);
  await page.mouse.up();
  await expect(page.getByTestId('lg-unit-0-3')).toHaveAttribute('data-card', 'n_walker', { timeout: 30000 });
  await expect(page.locator('.lg-ghost')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a Technique is dragged onto its target with an arrow that locks on', async ({ page }) => {
  test.setTimeout(240_000);
  await table(page);
  const spell = 'kai_lance';
  await load(page, { hand: [spell], mine: ['kai_champion', null, null, null, null], foes: [null, 'ren_hammer', null, null, null] });
  await page.waitForTimeout(900);
  await drag(page, await mid(page, `lg-hand-${spell}`), await mid(page, 'lg-unit-1-1'), false);
  await expect(page.locator('.lg-aim path.lock')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.getByTestId(`lg-hand-${spell}`)).toHaveCount(0);
  await expect(page.getByTestId('lg-aim')).toHaveCount(0);
});

test('units attack and block by dragging, and the one button always says what it does', async ({ page }) => {
  test.setTimeout(240_000);
  await table(page);
  await load(page, {
    hand: ['n_walker'],
    mine: ['kai_champion', 'kai_lancer', null, null, null],
    foes: [null, 'ren_hammer', null, null, null],
  });
  await page.waitForTimeout(900);
  await expect(page.getByTestId('lg-pass')).toContainText(/PASS|END ROUND/);
  await expect(page.locator('.lg-turn')).toHaveCount(1);
  await drag(page, await mid(page, 'lg-unit-0-1'), { x: 640, y: 200 });
  await expect(page.getByTestId('lg-confirm')).toHaveClass(/attack/);
  await expect(page.getByTestId('lg-confirm')).toContainText('WITH 1');
  await expect(page.locator('.lg-lanes path')).toHaveCount(1);
  await drag(page, await mid(page, 'lg-unit-0-0'), { x: 640, y: 200 });
  await expect(page.getByTestId('lg-confirm')).toContainText('WITH 2');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('lg-pass')).toBeVisible();
  await load(page, {
    hand: ['n_walker'],
    mine: ['kai_champion', 'kai_lancer', null, null, null],
    foes: [null, 'ren_hammer', null, null, null],
    block: true,
  });
  await page.waitForTimeout(900);
  await expect(page.getByTestId('lg-confirm')).toContainText('NO BLOCKS');
  await drag(page, await mid(page, 'lg-unit-0-0'), await mid(page, 'lg-unit-1-1'));
  await expect(page.getByTestId('lg-confirm')).toContainText('BLOCK');
  await expect(page.locator('.lg-lanes path.blocked')).toHaveCount(1);
});

test('a fight is forecast on the cards before it happens: what each loses, what is left, who falls', async ({ page }) => {
  test.setTimeout(240_000);
  await table(page);
  await load(page, {
    hand: ['n_walker'],
    mine: ['kai_champion', 'kai_lancer', null, null, null],
    foes: [null, 'ren_hammer', null, null, null],
    block: true,
  });
  await page.waitForTimeout(900);
  await expect(page.locator('.lg-tag.falls')).toHaveCount(0);
  await drag(page, await mid(page, 'lg-unit-0-0'), await mid(page, 'lg-unit-1-1'));
  await expect(page.getByTestId('lg-hp-0-0')).toHaveAttribute('data-after', '0');
  await expect(page.getByTestId('lg-hp-1-1')).toHaveAttribute('data-after', '1');
  await expect(page.locator('.lg-tag.falls')).toHaveCount(1);
  await expect.poll(() => page.locator('.lg-tag.falls img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
});

test("an awakening takes the screen, then lights the champion's half of the table", async ({ page }) => {
  test.setTimeout(240_000);
  const errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await table(page);
  await load(page, { hand: ['n_walker'], mine: ['kai_champion', null, null, null, null], foes: [null, 'ren_hammer', null, null, null] });
  await page.waitForTimeout(900);
  await expect(page.getByTestId('lg-risen-0')).toHaveAttribute('data-hero', '');
  await page.evaluate(() => {
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
      s = structuredClone(c.state);
    s.players[0].units[0].progress = { damage: 9, kills: 9, play: 9, guard: 9 };
    s.players[0].showcase = true;
    s.revision += 100;
    c.load(s);
  });
  await page.waitForTimeout(700);
  await page.keyboard.press('w');
  await page.getByTestId('lg-confirm').click();
  const shown = page.getByTestId('form-reveal');
  await expect(shown).toBeVisible({ timeout: 20_000 });
  await expect(shown).toHaveAttribute('data-form', 'kai1');
  await expect(shown).toHaveAttribute('data-mode', 'full');
  await expect(page.getByTestId('lg-risen-0')).toHaveAttribute('data-hero', 'kai', { timeout: 20_000 });
  await expect(page.getByTestId('lg-risen-1')).toHaveAttribute('data-hero', '');
  await expect(shown).toHaveCount(0);
  expect(errs).toEqual([]);
});

for (const [w, h] of [
  [1280, 720],
  [854, 480],
  [2560, 1080],
] as const)
  test(`nothing on the table covers anything else at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(240_000);
    await table(page, w, h);
    await load(page, {
      hand: ['kai_guard', 'n_walker', 'kai_sigil', 'kai_castellan', 'kai_sigil', 'n_walker', 'kai_castellan', 'kai_lancer'],
      mine: ['kai_champion', 'kai_bulwark', 'kai_lancer', 'kai_sigil', 'kai_castellan'],
      foes: ['ren_champion', 'ren_hammer', 'ren_stalker', 'ren_hammer', 'ren_stalker'],
    });
    await page.waitForTimeout(1200);
    const hits = await page.evaluate(() => {
      const want: [string, string][] = [
        ['history', '.lg-feed'],
        ['turn', '.lg-turn'],
        ['attack', '.lg-act.attack'],
        ['menu', '.lg-menu-btn'],
        ['round', '.lg-round'],
        ['hint', '.lg-coach.tip'],
        ['tracker', '.lg-tracker'],
        ['plate', '.lg-plate'],
        ['token', '.lg-plate .token'],
        ['gems', '.lg-energy .gems u:last-child'],
        ['core', '.lg-core > span'],
        ['prompt', '.lg-prompt'],
        ['badge', '.lg-badge'],
        ['deck', '.lg-deck-n'],
        ['field', '.lg-lay.field'],
        ['hand', '.lg-held'],
      ];
      const all = want.flatMap(([n, sel]) =>
          [...document.querySelectorAll(sel)].map((e, i) => ({ n: `${n}${i}`, kind: n, r: e.getBoundingClientRect() })),
        ),
        out: string[] = [];
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i],
            b = all[j];
          if (a.kind === b.kind || (a.kind === 'plate' && ['gems', 'token'].includes(b.kind))) continue;
          const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left),
            y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          if (x > 3 && y > 3) out.push(`${a.n}/${b.n} ${Math.round(x)}x${Math.round(y)}`);
        }
      for (const p of document.querySelectorAll('.lg-plate'))
        for (const row of p.children)
          if (
            row.scrollWidth > row.clientWidth + 1 ||
            [...row.querySelectorAll('b, u')].some(e => e.getBoundingClientRect().right > p.getBoundingClientRect().right)
          )
            out.push(`${row.className || 'name'} overflows`);
      const small = [...document.querySelectorAll('.lg-over *')]
        .filter(
          e =>
            e.childNodes.length &&
            [...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) &&
            e.getBoundingClientRect().width > 2 &&
            getComputedStyle(e).display !== 'none' &&
            !e.closest('.lg-sr, .more'),
        )
        .filter(e => parseFloat(getComputedStyle(e).fontSize) < 8)
        .map(e => e.className || e.tagName);
      return { out, small: [...new Set(small)], count: all.length };
    });
    expect(hits.count).toBeGreaterThan(30);
    expect(hits.small).toEqual([]);
    expect(hits.out).toEqual([]);
    // reading a card in the hand shows all of it on the screen
    await page.locator('.lg-held').first().hover();
    await page.waitForTimeout(300);
    const card = (await page.getByTestId('lg-inspect').locator('.lg-card').boundingBox())!;
    expect(card.y).toBeGreaterThan(0);
    expect(card.y + card.height).toBeLessThanOrEqual(h + 1);
    expect(card.width).toBeGreaterThan(120);
  });

for (const [w, h] of [
  [1280, 720],
  [640, 360],
])
  test(`a waiting card shows its targets, and OUTCOME says what an answer changes, at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(240_000);
    await table(page, w, h);
    await load(page, {
      hand: ['kai_echo'],
      mine: ['kai_champion', 'n_aegis', null, null, null],
      foes: ['n_aegis', null, null, null, null],
    });
    await page.evaluate(() => {
      const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
        s = structuredClone(c.state);
      s.players[0].units[0].damage = 4;
      s.stack = [0, 1].map(i => ({
        id: s.nextId + i,
        side: 1,
        inst: { iid: s.nextId + 10 + i, card: 'n_spark' },
        targets: [`u:${s.players[0].units[i].iid}`],
      }));
      Object.assign(s, {
        nextId: s.nextId + 20,
        revision: s.revision + 1,
        phase: 'window',
        token: 1,
        tokenUsed: true,
        initiator: 1,
        windowPasses: 0,
      });
      c.settings.autoPass = false;
      c.load(s);
    });
    await expect(page.getByTestId('lg-aimed-0-0')).toBeVisible();
    await expect(page.getByTestId('lg-aimed-0-1')).toBeVisible();
    await expect(page.locator('.lg-aims path')).not.toHaveCount(0);
    await page.getByTestId('lg-outcome').click();
    await expect(page.getByTestId('lg-outcome-panel')).toContainText(/Your Kai, Kinetic Vanguard\s*falls/);
    await page.getByTestId('lg-hand-kai_echo').click();
    await page.getByTestId('lg-unit-0-0').click();
    const show = page.getByTestId('lg-outcome');
    if ((await show.innerText()).includes('OUTCOME')) await show.click();
    await expect(page.getByTestId('lg-outcome-panel')).toContainText('If you play Silver Echo');
    await expect(page.getByTestId('lg-outcome-panel')).toContainText(/Your Kai, Kinetic Vanguard\s*survives/);
    for (const id of ['lg-outcome', 'lg-cancel', 'lg-outcome-panel']) {
      const b = (await page.getByTestId(id).boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(w);
      expect(b.y + b.height).toBeLessThanOrEqual(h);
    }
    const last = (await page.locator('.lg-stack li').last().boundingBox())!,
      cast = (await page.getByTestId('lg-cancel').boundingBox())!;
    expect(last.y + last.height).toBeLessThan(cast.y);
    await show.click();
    await expect(page.getByTestId('lg-outcome-panel')).toHaveCount(0);
  });

test('the Duel log keeps every line inside its window', async ({ page }) => {
  test.setTimeout(240_000);
  await table(page);
  await page.evaluate(() => {
    const c = (window as unknown as { __LG_QA__: { ctl: { log: string[]; touch: () => void } } }).__LG_QA__.ctl;
    for (let i = 1; i < 9; i++)
      c.log.push(`Round ${i}: the opponent’s attack`, 'You draw Citadel Bulwark', 'Opponent plays Crimson Break on your Aegis Shardbearer');
    c.touch();
  });
  await page.getByTestId('lg-history-open').click();
  const cut = await page.locator('.lg-log').evaluate(l => {
    const b = l.closest('.kz-sheet-body')!.getBoundingClientRect();
    return [...l.children].filter(x => x.getBoundingClientRect().right > b.right || x.getBoundingClientRect().left < b.left).length;
  });
  expect(cut).toBe(0);
});

test('the form tracker opens over the number badges of the units beside it, on both sides', async ({ page }) => {
  test.setTimeout(240_000);
  await table(page);
  await load(page, {
    hand: ['n_walker'],
    mine: ['kai_champion', 'n_walker', 'n_walker', null, null],
    foes: ['ren_champion', 'n_walker', 'n_walker', null, null],
  });
  await page.waitForTimeout(900);
  for (const side of [0, 1]) {
    await page.getByTestId(`lg-tracker-${side}`).hover();
    const hidden = await page.evaluate(s => {
      const more = document.querySelector(`[data-testid="lg-tracker-${s}"] .more`)!,
        r = more.getBoundingClientRect(),
        // hit testing follows paint order once every layer takes the pointer
        sheet = document.head.appendChild(document.createElement('style'));
      sheet.textContent = '.lg-duel * { pointer-events: auto !important; }';
      let bad = 0;
      for (let x = 6; x < r.width - 6; x += 8)
        for (let y = 6; y < r.height - 6; y += 8) if (!more.contains(document.elementFromPoint(r.x + x, r.y + y))) bad++;
      sheet.remove();
      return r.width ? bad : -1;
    }, side);
    await page.screenshot({ path: `test-results/lg-tracker-${side}.png` });
    expect(hidden).toBe(0);
  }
});

test('skipping an attack leaves no arrow on the table', async ({ page }) => {
  test.setTimeout(240_000);
  await table(page);
  await load(page, {
    hand: [],
    mine: ['n_aegis', null, null, null, null],
    foes: ['ren_hammer', 'n_walker', 'ren_stalker', 'n_mortar', null],
    block: true,
  });
  await page.waitForTimeout(900);
  await expect(page.locator('.lg-lanes path')).not.toHaveCount(0);
  await page.getByTestId('lg-confirm').click();
  await expect(page.locator('.lg-stage')).toHaveClass(/fight/, { timeout: 30_000 });
  await page.keyboard.press('s');
  await page.waitForFunction(() => !(window as unknown as { __LG_QA__: { ctl: { playing: boolean } } }).__LG_QA__.ctl.playing);
  await page.waitForTimeout(500);
  await expect(page.locator('.lg-lanes path')).toHaveCount(0);
});

test('a unit that draws shows each card on its way to the hand', async ({ page }) => {
  test.setTimeout(240_000);
  await table(page);
  await load(page, { hand: ['n_chrono'], mine: [null, null, null, null, null] });
  await page.waitForTimeout(900);
  await drag(page, await mid(page, 'lg-hand-n_chrono'), { x: 640, y: 400 });
  const flying = page.getByTestId('lg-drawn');
  await expect(flying).toBeVisible({ timeout: 20_000 });
  if (process.env.SHOT)
    for (let i = 0; i < 9; i++) {
      await page.screenshot({ path: `test-results/zz/draw-${i}.png` });
      await page.waitForTimeout(60);
    }
  await expect(flying).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator('[data-testid^="lg-hand-"]')).toHaveCount(2);
});

test('a champion that reached its highest form comes back in it', async ({ page }) => {
  test.setTimeout(240_000);
  const errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await table(page);
  await load(page, { hand: ['kai_champion'], mine: [null, null, null, null, null], foes: ['n_walker', null, null, null, null] });
  await page.evaluate(() => {
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
      s = structuredClone(c.state);
    s.players[0].reached = { kai_champion: 3 };
    s.revision += 100;
    c.load(s);
  });
  await page.waitForTimeout(900);
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/zz/return-0.png' });
  await drag(page, await mid(page, 'lg-hand-kai_champion'), { x: 640, y: 400 });
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl.state.players[0].units.find(Boolean)?.form))
    .toBe(3);
  if (process.env.SHOT)
    for (let i = 1; i < 6; i++) {
      await page.waitForTimeout(700);
      await page.screenshot({ path: `test-results/zz/return-${i}.png` });
    }
  await expect(page.getByTestId('lg-unit-0-0').or(page.getByTestId('lg-unit-0-2')).first()).toBeVisible({ timeout: 20_000 });
  expect(errs).toEqual([]);
});
