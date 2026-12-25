import { expect, test, type Page } from '@playwright/test';
import { report, shotDir } from './p05c-run';
/** P05 closeout C5: exhaustive Legends card-fit audit. (1) every catalog definition (collectible, champion forms, Overdrive, familiars, encounter and
 *  adventure cards) as the real CardFace at the hand, library, board-reveal, inspector and zoom widths; (2) the same checks on the live screens where
 *  cards appear — every library page, the inspector on the longest cards, the mulligan, a duel hand dealt the longest cards, champions — at 1280x720
 *  and 640x360. Allowed: an ellipsis below the 208 px inspector size (the inspector and zoom show every word) and a sigil-only type line. */
type Issue = { id: string; w: number; what: string; where?: string; detail?: string };
const ALLOWED = ['art-pending', 'text-ellipsis-small', 'type-sigil-only'];

/** runs in the page: the P04 measures for every `.lg-card` under `root` */
async function scan(page: Page, root: string, where: string): Promise<{ n: number; widths: number[]; issues: Issue[] }> {
  await page.evaluate(() => document.fonts.ready);
  // the hand fans its cards (rotation and lift): line counts and frame alpha are measured on the flat card, then the fan is restored
  const flat =
    where === 'hand'
      ? await page.addStyleTag({
          content:
            '.lg-hand, .lg-hand * { transform: none !important; rotate: none !important; translate: none !important; animation: none !important; transition: none !important; }',
        })
      : null;
  try {
    return await scanFlat(page, root, where);
  } finally {
    if (flat) await flat.evaluate(e => (e as Element).remove());
  }
}
async function scanFlat(page: Page, root: string, where: string): Promise<{ n: number; widths: number[]; issues: Issue[] }> {
  await page
    .waitForFunction(r => [...document.querySelectorAll<HTMLImageElement>(`${r} img`)].every(i => i.complete), root, { timeout: 60_000 })
    .catch(() => undefined);
  return page.evaluate(
    async ([root, where]) => {
      const out: Issue[] = [],
        widths = new Set<number>();
      const alpha = new Map<string, { w: number; h: number; d: Uint8ClampedArray }>();
      for (const src of new Set([...document.querySelectorAll<HTMLImageElement>(`${root} img.lg-fr`)].map(i => i.src))) {
        const im = new Image();
        im.src = src;
        await im.decode().catch(() => undefined);
        if (!im.naturalWidth) continue;
        const cv = document.createElement('canvas');
        cv.width = im.naturalWidth;
        cv.height = im.naturalHeight;
        const g = cv.getContext('2d')!;
        g.drawImage(im, 0, 0);
        alpha.set(src, { w: cv.width, h: cv.height, d: g.getImageData(0, 0, cv.width, cv.height).data });
      }
      const lines = (el: Element) => {
        const r = document.createRange(),
          b = el.getBoundingClientRect();
        r.selectNodeContents(el);
        return new Set([...r.getClientRects()].filter(q => q.width > 1 && q.bottom <= b.bottom + 1).map(q => Math.round(q.top))).size;
      }; // visible lines only
      const cards = [...document.querySelectorAll<HTMLElement>(`${root} .lg-card`)].filter(
        c => c.getBoundingClientRect().width > 0 && !c.classList.contains('back'),
      );
      for (const card of cards) {
        const fr0 = card.querySelector('.lg-frame');
        if (!fr0) continue;
        const frame = fr0.getBoundingClientRect(),
          w = Math.round(card.getBoundingClientRect().width);
        widths.add(w);
        const id =
          card.dataset.card ??
          card.closest<HTMLElement>('[data-card]')?.dataset.card ??
          card.querySelector<HTMLElement>('.lg-name')?.textContent ??
          '?';
        const add = (what: string, detail?: string) => out.push({ id, w, what, where, detail });
        const text = card.querySelector<HTMLElement>('.lg-text'),
          name = card.querySelector<HTMLElement>('.lg-name'),
          type = card.querySelector<HTMLElement>('.lg-type');
        const shown = (el: HTMLElement | null) =>
          !!el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
        if (shown(text) && text!.classList.contains('clamp'))
          add(w < 208 ? 'text-ellipsis-small' : 'text-clamped', text!.style.webkitLineClamp);
        else if (shown(text) && text!.scrollHeight > text!.clientHeight + 1)
          add('text-clipped', `${text!.scrollHeight}>${text!.clientHeight}`);
        if (shown(name) && name!.scrollWidth > name!.clientWidth + 1) add('name-overflow');
        if (shown(name) && lines(name!) > 2) add('name-3-lines', String(lines(name!)));
        if (shown(name) && w >= 150 && !/hand/.test(where) && lines(name!) > 1) add('name-2-lines', name!.textContent ?? '');
        const pic = card.querySelector('.lg-art')?.getBoundingClientRect(),
          whole = card.getBoundingClientRect();
        if (pic && !card.style.getPropertyValue('--art') && pic.height / whole.height < 0.55)
          add('art-small', (pic.height / whole.height).toFixed(2));
        if (shown(name) && name!.scrollHeight > name!.clientHeight * 1.4 && !/hand/.test(where)) add('name-clamped');
        if (shown(type) && (type!.scrollWidth > type!.clientWidth + 1 || lines(type!) > 1)) add('type-wraps', String(lines(type!)));
        if (shown(type) && type!.classList.contains('short')) add('type-sigil-only');
        for (const el of [name, type, text])
          if (shown(el)) {
            const r = el!.getBoundingClientRect();
            if (r.left < frame.left - 1 || r.right > frame.right + 1) add('outside-frame', el!.className);
          }
        if (shown(text)) {
          const r = document.createRange();
          r.selectNodeContents(text!);
          const tb = text!.getBoundingClientRect(),
            vis = [...r.getClientRects()].filter(q => q.width > 1 && q.bottom <= tb.bottom + 1);
          for (const gem of card.querySelectorAll('.lg-atk, .lg-hp')) {
            const g = gem.getBoundingClientRect();
            if (vis.some(q => q.bottom > g.top + 2 && q.top < g.bottom - 2 && q.right > g.left + 2 && q.left < g.right - 2)) {
              add('text-under-gem', gem.className);
              break;
            }
          }
          const px = parseFloat(getComputedStyle(text!).fontSize);
          if (w >= 208 && px < 10) add('text-too-small', `${px}px`);
        }
        const frImg = card.querySelector<HTMLImageElement>('img.lg-fr'),
          fa = frImg && alpha.get(frImg.src),
          fr = frImg?.getBoundingClientRect();
        if (fa && fr)
          for (const el of [name, type, text])
            if (shown(el)) {
              const r = document.createRange();
              r.selectNodeContents(el!);
              const box = el!.getBoundingClientRect();
              const hit = [...r.getClientRects()]
                .filter(q => q.width > 1 && q.bottom <= box.bottom + 1 && q.top >= box.top - 1)
                .some(q =>
                  [0.08, 0.3, 0.5, 0.7, 0.92].some(f => {
                    const x = q.left + q.width * f,
                      y = q.bottom - 2,
                      ix = Math.floor(((x - fr.left) / fr.width) * fa.w),
                      iy = Math.floor(((y - fr.top) / fr.height) * fa.h);
                    return ix >= 0 && iy >= 0 && ix < fa.w && iy < fa.h && fa.d[(iy * fa.w + ix) * 4 + 3] > 110;
                  }),
                );
              if (hit) add('text-under-frame', el!.className);
            }
        const art = card.querySelector<HTMLImageElement>('img.lg-art');
        if (art && art.complete && !art.naturalWidth) add('art-missing', art.src);
        if (frImg && frImg.complete && !frImg.naturalWidth) add('frame-missing', frImg.src);
        // the card itself must stay inside the viewport horizontally where it is meant to be read (hand, inspector)
        const cb = card.getBoundingClientRect();
        if (/hand|inspect/.test(where) && (cb.right > innerWidth + 1 || cb.left < -1))
          add('offscreen', `${Math.round(cb.left)}..${Math.round(cb.right)}`);
      }
      return { n: cards.length, widths: [...widths].sort((a, b) => a - b), issues: out };
    },
    [root, where] as const,
  );
}
/** a thumbnail may end its rules in an ellipsis; the duel inspector is a full-rule view and may not (the library inspector is checked for its printed rules) */
const bad = (i: Issue[]) => i.filter(x => !ALLOWED.includes(x.what) || (x.what === 'text-ellipsis-small' && x.where === 'duel-inspect'));
const tally = (i: Issue[]) => {
  const t: Record<string, number> = {};
  for (const x of i) t[x.what] = (t[x.what] ?? 0) + 1;
  return t;
};

test('C5 catalog gallery: every card definition at every in-game width', async ({ page }) => {
  test.setTimeout(900_000);
  const dir = shotDir('c5', 'gallery'),
    WIDTHS = (process.env.P05C_LG_W ?? '96,110,128,150,180,208,260,320').split(',').map(Number);
  await page.goto('/?qa=1');
  // one width at a time: the same cards and checks, without thousands of them sharing one page
  const res = { n: 0, issues: [] as Issue[] };
  let n = 0,
    longest: string[] = [];
  for (const w of [...WIDTHS].sort((a, b) => Number(b === 208) - Number(a === 208))) {
    await page.evaluate(() => {
      document.body.innerHTML = '<div id="p04-gallery"></div>';
      document.body.style.cssText = 'margin:0;background:#05060f;overflow:auto';
    });
    n = await page.evaluate(async w => {
      const m = await import('/e2e/p04-lg-gallery.tsx');
      return m.mount(document.getElementById('p04-gallery')!, [w]);
    }, w);
    await page.waitForFunction(count => document.querySelectorAll('#p04-gallery .lg-card').length === count, n, { timeout: 60_000 });
    const r = await scan(page, '#p04-gallery', 'gallery');
    res.n += r.n;
    res.issues.push(...r.issues);
    // the longest rules and names, for the eye
    if (w === 208)
      longest = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('#p04-gallery [data-w="208"]')]
          .map(e => ({
            id: e.dataset.card!,
            len: (e.querySelector('.lg-text')?.textContent ?? '').length + (e.querySelector('.lg-name')?.textContent ?? '').length,
          }))
          .sort((a, b) => b.len - a.len)
          .slice(0, 24)
          .map(x => x.id),
      );
    if (![110, 208, 320].includes(w)) continue;
    await page.evaluate(
      ids =>
        document.querySelectorAll<HTMLElement>('#p04-gallery [data-card]').forEach(el => {
          el.style.display = ids.includes(el.dataset.card!) ? '' : 'none';
        }),
      longest,
    );
    await page.locator('#p04-gallery').screenshot({ path: `${dir}/longest-w${w}.png` });
  }
  expect(res.n).toBe(n * WIDTHS.length);
  report('c5-gallery.json', { definitions: n, widths: WIDTHS, cards: res.n, byWhat: tally(res.issues), longest, issues: res.issues });
  expect(bad(res.issues)).toEqual([]);
});

for (const [vw, vh] of [
  [1280, 720],
  [640, 360],
] as const) {
  test(`C5 live screens at ${vw}x${vh}: library pages, inspector, mulligan, hand, champions`, async ({ page }) => {
    test.setTimeout(900_000);
    const dir = shotDir('c5', `live-${vw}`),
      errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.setViewportSize({ width: vw, height: vh });
    const all: Issue[] = [],
      seen: Record<string, { n: number; widths: number[] }> = {};
    const take = async (root: string, where: string, shot?: string) => {
      const r = await scan(page, root, where);
      all.push(...r.issues);
      const s = (seen[where] ??= { n: 0, widths: [] });
      s.n += r.n;
      s.widths = [...new Set([...s.widths, ...r.widths])].sort((a, b) => a - b);
      if (shot) await page.screenshot({ path: `${dir}/${shot}.png` });
    };
    await page.goto('/?seed=31&unlock=all&qa=1');
    await page.getByTestId('legends-button').click();
    await expect(page.getByTestId('lg-title')).toBeVisible();
    // library: every page of the full pool
    await page.getByTestId('lg-library-open').click();
    await page.getByTestId('lg-library').waitFor();
    await page
      .getByTestId('lg-f-reset')
      .click()
      .catch(() => undefined);
    await page.waitForTimeout(300);
    const tiles = new Set<string>();
    for (let p = 0; p < 40; p++) {
      await take('[data-testid=lg-library] .lm-book', 'library', p < 2 ? `library-p${p}` : undefined);
      for (const t of await page
        .locator('[data-testid^="lg-card-"]')
        .evaluateAll(els => els.map(e => e.getAttribute('data-testid')!.slice(8))))
        tiles.add(t);
      const next = page.getByTestId('lg-next');
      if (!(await next.isEnabled().catch(() => false))) break;
      await next.click();
      await page.waitForTimeout(500);
    }
    // the inspector on the cards with the most rules text
    const longest = await page.evaluate(
      async ids => {
        const m = await import('/src/legends/content/cards.ts');
        return Object.values(m.CARD as Record<string, { id: string; name: string; text: string }>)
          .filter(c => ids.includes(c.id))
          .sort((a, b) => b.text.length - a.text.length)
          .slice(0, 8)
          .map(c => ({ id: c.id, name: c.name }));
      },
      [...tiles],
    );
    expect(longest.length).toBe(8);
    for (const [i, c] of longest.entries()) {
      await page.getByTestId('lg-search').fill(c.name);
      await page.waitForTimeout(200);
      const tile = page.getByTestId(`lg-card-${c.id}`);
      if (!(await tile.count())) continue;
      await tile.click();
      await page.getByTestId('lg-inspector').waitFor();
      await page.waitForTimeout(250);
      await take('[data-testid=lg-inspector] .lm-view-card', 'inspector', i < 3 ? `inspector-${c.id}` : undefined);
      // the inspector is the full-rule view: if its card is too small to print every word, the whole rules text is printed beside it
      const full = await page.evaluate(() => {
        const t = document.querySelector<HTMLElement>('[data-testid=lg-inspector] .lm-view-card .lg-text'),
          p = document.querySelector<HTMLElement>('[data-testid=lg-rules-full]');
        const onCard =
          !!t && !t.classList.contains('clamp') && t.scrollHeight <= t.clientHeight + 1 && getComputedStyle(t).display !== 'none';
        return onCard || (!!p && getComputedStyle(p).display !== 'none' && p.getBoundingClientRect().height > 0);
      });
      if (!full) all.push({ id: c.id, w: 0, what: 'inspector-rules-hidden', where: 'inspector' });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      if (
        await page
          .getByTestId('lg-inspector')
          .isVisible()
          .catch(() => false)
      )
        await page
          .getByTestId('lg-inspector-x')
          .click()
          .catch(() => undefined);
    }
    await page.getByTestId('lg-library-back').click();
    // champions: every hero tab
    await page
      .getByTestId('lg-champions-open')
      .click()
      .catch(() => undefined);
    if (
      await page
        .getByTestId('lg-champions')
        .isVisible()
        .catch(() => false)
    ) {
      for (const t of await page.locator('[data-testid^="lg-tab-"]').all()) {
        await t.click();
        await page.waitForTimeout(250);
        await take('[data-testid=lg-champions]', 'champions');
      }
      await page.screenshot({ path: `${dir}/champions.png` });
      await page.getByTestId('lg-panel-x').click();
    }
    // a duel: the opening hand, then a hand dealt the longest playable cards
    await page.getByTestId('lg-duel-open').click();
    await page.getByTestId('lg-deck-kai').click();
    await page.getByTestId('lg-start').click();
    await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
    await take('.lg-opening', 'mulligan', 'mulligan');
    await page.getByTestId('lg-mulligan-ok').click();
    await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 60000 });
    const ids = longest.map(c => c.id).slice(0, 8);
    await page.evaluate(ids => {
      type Q = { ctl: { state: { players: { hand: { iid: number; card: string }[] }[] }; load: (s: unknown) => void } };
      const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
        s = structuredClone(c.state);
      s.players[0].hand = ids.map((card, i) => ({ iid: 9100 + i, card }));
      c.load(s);
    }, ids);
    await page.waitForTimeout(900);
    await take('.lg-hand', 'hand', 'hand-longest');
    // every card in that hand through the duel inspector (hover), the full-rule view during play
    const hand = page.locator('.lg-hand .lg-card'),
      hn = await hand.count();
    for (let i = 0; i < hn; i++) {
      await hand
        .nth(i)
        .hover({ force: true })
        .catch(() => undefined);
      await page.waitForTimeout(350);
      if (
        await page
          .getByTestId('lg-inspect')
          .isVisible()
          .catch(() => false)
      )
        await take('[data-testid=lg-inspect]', 'duel-inspect', i === 0 ? 'duel-inspect' : undefined);
    }
    expect(seen['duel-inspect']?.n ?? 0).toBeGreaterThanOrEqual(hn - 1);
    expect(seen.inspector?.n ?? 0).toBeGreaterThanOrEqual(8);
    report(`c5-live-${vw}.json`, { seen, byWhat: tally(all), issues: all, errs });
    expect(bad(all)).toEqual([]);
    expect(errs).toEqual([]);
  });
}
