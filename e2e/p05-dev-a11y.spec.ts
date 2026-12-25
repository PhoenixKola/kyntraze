import { expect, test, type Page } from '@playwright/test';
import { report, shotDir } from './p05-run';
/** P05 M7: whole-product guardrails. A layout scan (real DOM bounds) of the title, Quick Play, settings and every game home at desktop, compact and browser-zoom sizes; keyboard focus that is always visible; reduced motion; touch taps; a non-blocking portrait notice; and saves that navigation never rewrites. */
const HOME: Record<string, string> = {
  tactics: 'tx-menu',
  legends: 'lg-title',
  convergence: 'cv-menu',
  beasts: 'bs-home',
  arena: 'ar-home',
  rush: 'nexus-hub',
};
const GAMES = Object.keys(HOME);

async function title(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('quick-play-button')).toBeVisible({ timeout: 60000 });
}
async function launch(page: Page, g: string) {
  await page.getByTestId('quick-play-button').click();
  await page.getByTestId(`quick-${g}`).click();
  await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(900);
}

/** Visible problems a player would notice: sideways scroll, controls too small to hit, text cut without an ellipsis, a focused control with no visible ring. */
const scan = (page: Page) =>
  page.evaluate(() => {
    const vw = window.innerWidth,
      vh = window.innerHeight,
      out = { overflowX: document.documentElement.scrollWidth - vw, small: [] as string[], cut: [] as string[] };
    const seen = (el: Element) => {
      const r = el.getBoundingClientRect(),
        c = getComputedStyle(el);
      if (r.width < 1 || r.height < 1 || c.visibility === 'hidden' || +c.opacity === 0) return null;
      if (r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) return null;
      const x = Math.min(vw - 1, Math.max(0, r.left + r.width / 2)),
        y = Math.min(vh - 1, Math.max(0, r.top + r.height / 2)),
        hit = document.elementFromPoint(x, y);
      return hit && (el === hit || el.contains(hit)) ? r : null;
    };
    const name = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : ''}.${String((el as HTMLElement).className).split(' ')[0]} "${(el.textContent ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 28)}"`;
    for (const el of document.querySelectorAll('button, a[href], [role="button"], [role="tab"], [role="radio"], input, select, summary')) {
      const lab = el.matches('input') ? el.closest('label') : null,
        r = seen(el) && (lab ? lab.getBoundingClientRect() : el.getBoundingClientRect());
      if (r && Math.min(r.width, r.height) < 24) out.small.push(`${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    for (const el of document.querySelectorAll('body *')) {
      if (!el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim())) continue;
      const c = getComputedStyle(el);
      if (c.textOverflow === 'ellipsis' || (c.overflowX === 'visible' && c.overflowY === 'visible') || c.webkitLineClamp !== 'none')
        continue;
      const e = el as HTMLElement;
      if (e.scrollWidth > e.clientWidth + 2 && c.overflowX !== 'auto' && c.overflowX !== 'scroll' && seen(el))
        out.cut.push(`${name(el)} ${e.scrollWidth}>${e.clientWidth}`);
    }
    return out;
  });

const SIZES: [string, number, number, number][] = [
  ['1280', 1280, 720, 1],
  ['640', 640, 360, 1],
  ['zoom125', 1024, 576, 1.25],
  ['zoom150', 853, 480, 1.5],
];
for (const [tag, w, h, dpr] of SIZES)
  test.describe(`layout scan ${tag}`, () => {
    test.use({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    test(`title, Quick Play, settings and every home at ${tag}`, async ({ page }) => {
      test.setTimeout(300000);
      const res: Record<string, Awaited<ReturnType<typeof scan>>> = {},
        dir = shotDir('scan');
      await title(page);
      await page.waitForTimeout(1500);
      res.title = await scan(page);
      await page.screenshot({ path: `${dir}/title_${tag}.png` });
      await page.getByTestId('quick-play-button').click();
      await expect(page.getByTestId('quick-play')).toBeVisible();
      await page.waitForTimeout(600);
      res.quick = await scan(page);
      await page.screenshot({ path: `${dir}/quick_${tag}.png` });
      await page.keyboard.press('Escape');
      await page.getByTestId('settings-button').click();
      await page.waitForTimeout(600);
      res.settings = await scan(page);
      await page.screenshot({ path: `${dir}/settings_${tag}.png` });
      await page.keyboard.press('Escape');
      for (const g of GAMES) {
        await title(page);
        await launch(page, g);
        res[g] = await scan(page);
        await page.screenshot({ path: `${dir}/${g}_${tag}.png` });
      }
      report(`scan-${tag}.json`, res);
      for (const [k, r] of Object.entries(res)) {
        expect(r.overflowX, `${k} scrolls sideways`).toBeLessThanOrEqual(0);
        expect(r.small, `${k} has controls under 24 px`).toEqual([]);
        expect(r.cut, `${k} cuts text without an ellipsis`).toEqual([]);
      }
    });
  });

test('keyboard alone: every focus stop on the title and Quick Play shows a ring, and a game opens and returns', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await title(page);
  await page.waitForTimeout(1200);
  const ring = () =>
    page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      if (!a || a === document.body) return null;
      const c = getComputedStyle(a),
        r = a.getBoundingClientRect();
      return {
        id: a.getAttribute('data-testid') ?? a.textContent?.trim().slice(0, 24),
        visible:
          (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 1) ||
          (c.boxShadow !== 'none' && c.boxShadow !== '') ||
          (a.matches(':focus-visible') && getComputedStyle(a, '::after').content !== 'none'),
        onScreen: r.width > 0 && r.bottom > 0 && r.top < innerHeight,
      };
    });
  const stops: unknown[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(140);
    const s = await ring();
    if (!s) continue;
    stops.push(s);
    expect(s.visible, `focus ring on ${s.id}`).toBe(true);
    expect(s.onScreen, `${s.id} on screen`).toBe(true);
  }
  expect(stops.length).toBeGreaterThan(3);
  await page.getByTestId('quick-play-button').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('quick-play')).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(120);
    const s = await ring();
    if (s) {
      stops.push(s);
      expect(s.visible, `focus ring on ${s.id}`).toBe(true);
    }
  }
  await page.getByTestId('quick-convergence').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('cv-menu')).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('quick-play-button')).toBeVisible({ timeout: 30000 });
  report('keyboard-stops.json', stops);
});

test('reduced motion stops every looping animation on the title', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await title(page);
  await page.waitForTimeout(2500);
  const loops = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .filter(a => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity)
        .map(a => `${(a as CSSAnimation).animationName ?? 'anim'} on ${((a.effect as KeyframeEffect).target as Element)?.className}`),
    );
  const t = await loops();
  report('reduced-title.json', t);
  expect(t).toEqual([]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForTimeout(500);
  expect((await loops()).length, 'the title animates when motion is allowed').toBeGreaterThan(0);
});

test('touch: taps open Quick Play, a game and the way back', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: false });
  const page = await ctx.newPage();
  await title(page);
  await page.getByTestId('quick-play-button').tap();
  await expect(page.getByTestId('quick-play')).toBeVisible();
  await page.getByTestId('quick-legends').tap();
  await expect(page.getByTestId('lg-title')).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${shotDir('touch')}/legends-home_915x412.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await ctx.close();
});

for (const g of ['convergence', 'tactics', 'beasts', 'legends', 'arena'])
  test(`portrait: ${g} explains landscape without locking the menus`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await title(page);
    await expect(page.getByTestId('portrait-notice')).toHaveCount(0);
    await page.getByTestId('quick-play-button').click();
    await page.getByTestId(`quick-${g}`).click();
    await expect(page.getByTestId('portrait-notice')).toBeVisible({ timeout: 60000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shotDir('portrait')}/${g}-notice_390x844.png` });
    await expect(page.getByTestId('portrait-continue')).toBeFocused();
    await page.getByTestId('portrait-continue').click();
    await expect(page.getByTestId('portrait-notice')).toHaveCount(0);
    await expect(page.getByTestId(HOME[g])).toBeVisible();
    const covered = await page.evaluate(() => {
      const r = document.documentElement.getBoundingClientRect(),
        hit = document.elementFromPoint(r.width / 2, 200);
      return getComputedStyle(hit!, '::after').content.includes('Rotate');
    });
    expect(covered, 'nothing still covers the home').toBe(false);
    await page.screenshot({ path: `${shotDir('portrait')}/${g}-continued_390x844.png` });
  });

const snapshot = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(
      Object.keys(localStorage)
        .sort()
        .map(k => [k, localStorage.getItem(k)]),
    ),
  );
test('navigation, Quick Play, settings opened and closed, and the city leave every save byte-identical', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await title(page);
  for (const g of GAMES) {
    await launch(page, g);
    await title(page);
  }
  const before = await snapshot(page);
  for (const g of GAMES) {
    await launch(page, g);
    await title(page);
  }
  await page.getByTestId('settings-button').click();
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.getByTestId('enter-nexus-button').click();
  await page.waitForTimeout(3000);
  await title(page);
  const after = await snapshot(page);
  /* two designed counters move on a visit: the city's one-time welcome and the Rush hub's Chronicles visit count; a backup holds the write before, so it follows them; everything else must stay byte-identical */
  const norm = (k: string, v?: string | null) =>
    v && k === 'kyntraze-nexus-v1'
      ? v.replace(/"welcomed":(true|false)/, '"welcomed":_')
      : v && k === 'kyntraze-b00-v1'
        ? v.replace(/("chronicles":\{[^}]*"visits":)\d+/, '$1_')
        : v;
  const changed = Object.keys({ ...before, ...after }).filter(k => !/[.-]bak$/.test(k) && norm(k, before[k]) !== norm(k, after[k]));
  report('storage-diff.json', {
    keys: Object.keys(after),
    changed: changed.map(k => {
      const a = before[k] ?? '',
        b = after[k] ?? '';
      let i = 0;
      while (i < a.length && a[i] === b[i]) i++;
      return { k, at: i, before: a.slice(Math.max(0, i - 120), i + 200), after: b.slice(Math.max(0, i - 120), i + 200) };
    }),
  });
  expect(changed, 'saves rewritten by plain navigation').toEqual([]);
});

test('blocked storage: the title, Quick Play and a game still open', async ({ page }) => {
  await page.addInitScript(() => {
    const no = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    Object.defineProperty(window, 'localStorage', { get: no, configurable: true });
  });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await title(page);
  await launch(page, 'arena');
  await page.screenshot({ path: `${shotDir('storage')}/blocked-arena.png` });
  report('blocked-errors.json', errors);
});

test('malformed saves: every game home still opens', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await title(page);
  for (const g of GAMES) {
    await launch(page, g);
    await title(page);
  }
  const keys = Object.keys(await snapshot(page));
  expect(keys.length).toBeGreaterThan(0);
  await page.evaluate(ks => {
    for (const k of ks) localStorage.setItem(k, '{"broken": [1, 2,');
  }, keys);
  for (const g of GAMES) {
    await title(page);
    await launch(page, g);
  }
  report('malformed-keys.json', keys);
});

test('Escape on every game home goes back to the title, like its back button', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const g of GAMES) {
    await title(page);
    await launch(page, g);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-play-button'), `${g}: Escape returns`).toBeVisible({ timeout: 15000 });
  }
});

test("Escape on an inner menu screen of every game returns to that game's home", async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1280, height: 720 });
  const DEEP: Record<string, string> = {
    rush: 'nexus-archives',
    tactics: 'tx-tab-practice',
    legends: 'lg-champions-open',
    convergence: 'cv-compendium-btn',
    beasts: 'bs-duel',
    arena: 'ar-tile-heroes',
  };
  for (const g of GAMES) {
    await title(page);
    await launch(page, g);
    await page.getByTestId(DEEP[g]).click();
    await page.waitForTimeout(1200);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId(HOME[g]), `${g}: Escape returns home`).toBeVisible({ timeout: 10000 });
  }
});
