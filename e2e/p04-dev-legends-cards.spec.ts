import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M4: every Legends card definition (collectible, awakened, Overdrive, encounter rules, adventure upgrades) rendered as the real CardFace at the
   widths the game uses (hand, inspector, library, zoom). Measures clipped rules text, overflowing names/type lines, text under the attack/health gems,
   text outside the frame window and missing art/frames; screenshots every width for visual review. P04_LG_W=110,150,208,260 */
/* allowed: an ellipsis below the 208px inspector size (the inspector and zoom show every word) and a type line that keeps only the allegiance sigil */
const WIDTHS = (process.env.P04_LG_W ?? '110,150,208,260').split(',').map(Number);

test('every Legends card renders readably at every size', async ({ page }) => {
  test.setTimeout(600_000);
  const dir = `${p04RunDir()}/lg-cards`;
  mkdirSync(dir, { recursive: true });
  await page.goto('/?qa=1');
  await page.evaluate(() => {
    document.body.innerHTML = '<div id="p04-gallery"></div>';
    document.body.style.cssText = 'margin:0;background:#05060f;overflow:auto';
  });
  const n = await page.evaluate(async widths => {
    const m = await import('/e2e/p04-lg-gallery.tsx');
    return m.mount(document.getElementById('p04-gallery')!, widths);
  }, WIDTHS);
  await page.waitForFunction(count => document.querySelectorAll('#p04-gallery .lg-card').length === count, n * WIDTHS.length, {
    timeout: 60_000,
  });
  await page.evaluate(() => document.fonts.ready);
  // let every image settle (lazy decode)
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('#p04-gallery img')].every(i => i.complete), undefined, {
    timeout: 120_000,
  });
  const issues = await page.evaluate(async () => {
    const out: { id: string; w: number; what: string; detail?: string }[] = [];
    // the frame art's own alpha: a printed line must not sit behind any opaque part of it
    const alpha = new Map<string, { w: number; h: number; d: Uint8ClampedArray }>();
    for (const src of new Set([...document.querySelectorAll<HTMLImageElement>('#p04-gallery img.lg-fr')].map(i => i.src))) {
      const im = new Image();
      im.src = src;
      await im.decode();
      const cv = document.createElement('canvas');
      cv.width = im.naturalWidth;
      cv.height = im.naturalHeight;
      const g = cv.getContext('2d')!;
      g.drawImage(im, 0, 0);
      alpha.set(src, { w: cv.width, h: cv.height, d: g.getImageData(0, 0, cv.width, cv.height).data });
    }
    const lines = (el: Element) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      const ys = new Set([...r.getClientRects()].filter(q => q.width > 1).map(q => Math.round(q.top)));
      return ys.size;
    };
    for (const box of document.querySelectorAll<HTMLElement>('#p04-gallery [data-card]')) {
      const id = box.dataset.card!,
        w = Number(box.dataset.w),
        card = box.querySelector('.lg-card')!,
        frame = card.querySelector('.lg-frame')!.getBoundingClientRect();
      const add = (what: string, detail?: string) => out.push({ id, w, what, detail });
      const text = card.querySelector<HTMLElement>('.lg-text'),
        name = card.querySelector<HTMLElement>('.lg-name'),
        type = card.querySelector<HTMLElement>('.lg-type');
      const shown = (el: HTMLElement | null) => !!el && getComputedStyle(el).display !== 'none';
      if (shown(text) && text!.classList.contains('clamp'))
        add(w < 208 ? 'text-ellipsis-small' : 'text-clamped', text!.style.webkitLineClamp);
      else if (shown(text) && text!.scrollHeight > text!.clientHeight + 1)
        add('text-clipped', `${text!.scrollHeight}>${text!.clientHeight}`);
      if (shown(name) && name!.scrollWidth > name!.clientWidth + 1) add('name-overflow');
      if (shown(name) && lines(name!) > 2) add('name-3-lines', String(lines(name!)));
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
        const rects = [...r.getClientRects()].filter(q => q.width > 1);
        const tb = text!.getBoundingClientRect(),
          visible = rects.filter(q => q.bottom <= tb.bottom + 1);
        for (const gem of card.querySelectorAll('.lg-atk, .lg-hp')) {
          const g = gem.getBoundingClientRect();
          if (visible.some(q => q.bottom > g.top + 2 && q.top < g.bottom - 2 && q.right > g.left + 2 && q.left < g.right - 2)) {
            add('text-under-gem', gem.className);
            break;
          }
        }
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
      if (art && !art.naturalWidth) add('art-missing', art.src);
      if (card.querySelector('.lg-art.pending')) add('art-pending');
      if (!frImg?.naturalWidth) add('frame-missing', frImg?.src);
    }
    return out;
  });
  const shots: string[] = [];
  for (const w of WIDTHS) {
    const boxes = page.locator(`#p04-gallery [data-w="${w}"]`),
      count = await boxes.count(),
      perShot = w <= 150 ? 72 : 40;
    for (let i = 0; i < count; i += perShot) {
      await page.evaluate(
        ([w, a, b]) =>
          document.querySelectorAll<HTMLElement>('#p04-gallery [data-card]').forEach((el, _k, all) => {
            const mine = Number(el.dataset.w) === w;
            const idx = [...all].filter(e => Number(e.dataset.w) === w).indexOf(el);
            el.style.display = mine && idx >= a && idx < b ? '' : 'none';
          }),
        [w, i, i + perShot] as const,
      );
      const f = `${dir}/w${w}-${String(i / perShot).padStart(2, '0')}.png`;
      await page.locator('#p04-gallery').screenshot({ path: f });
      shots.push(f);
    }
  }
  const byWhat: Record<string, number> = {};
  for (const i of issues) byWhat[i.what] = (byWhat[i.what] ?? 0) + 1;
  report('lg-cards.json', { cards: n, widths: WIDTHS, byWhat, issues, shots });
  console.log('cards', n, 'issues', JSON.stringify(byWhat));
  expect(issues.filter(i => !['art-pending', 'text-ellipsis-small', 'type-sigil-only'].includes(i.what))).toEqual([]);
});
