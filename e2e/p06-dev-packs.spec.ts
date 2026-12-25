import { test, expect, type Page } from '@playwright/test';
import { report } from './p06-run';
/* P06 M6 load packs on the dev server (`?packs` turns them on in dev).
   1. GPU upload: a rectangle cut from a pack page onto a canvas (as the loader does) uploads to the same texels as the loose
      PNG, both uploaded the way Phaser uploads images (UNPACK_PREMULTIPLY_ALPHA and UNPACK_FLIP_Y on), so orientation is checked.
   2. Same run with and without packs: the texture keys the game looks up and fails to find are identical, no errors, and the
      packed run fetches fewer images. */
async function upload(page: Page, loose: string, page2: string, rect: number[]) {
  return page.evaluate(
    async ({ loose, page2, rect }) => {
      const gl = document.createElement('canvas').getContext('webgl2')!;
      const read = (src: TexImageSource, w: number, h: number) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        const px = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return px;
      };
      const img = new Image();
      img.src = loose;
      await img.decode();
      const pg = await createImageBitmap(await (await fetch(page2)).blob());
      const cut = document.createElement('canvas');
      cut.width = rect[2];
      cut.height = rect[3];
      cut.getContext('2d')!.drawImage(pg, rect[0], rect[1], rect[2], rect[3], 0, 0, rect[2], rect[3]);
      const a = read(img, img.width, img.height),
        b = read(cut, cut.width, cut.height);
      let max = 0,
        semi = 0;
      for (let i = 0; i < a.length; i++) {
        max = Math.max(max, Math.abs(a[i] - b[i]));
        if (i % 4 === 3 && a[i] > 0 && a[i] < 255) semi++;
      }
      return { w: img.width, h: img.height, cw: cut.width, ch: cut.height, max, semi };
    },
    { loose, page2, rect },
  );
}

test('pack slices upload to the same texels as the loose files', async ({ page }) => {
  await page.goto('/');
  const index = (await (await page.request.get('/art/packs/index.json')).json()) as {
    packs: Record<string, { dir: string; pages: string[]; entries: Record<string, number[]> }>;
  };
  const out: unknown[] = [];
  for (const name of ['fx-kai-o', 'fx-b21-dmg', 'b22', 'vex-f1-east', 'astra-f2-south']) {
    const p = index.packs[name];
    const [f, e] = Object.entries(p.entries)[0];
    const r = await upload(page, `/${p.dir}${f}`, `/${p.pages[e[0]]}`, e.slice(1, 5));
    out.push({ name, f, ...r });
    expect([r.cw, r.ch]).toEqual([r.w, r.h]);
    expect(r.max, `${name}/${f}`).toBeLessThanOrEqual(1);
  }
  report('packs-upload.json', out);
});

async function run(page: Page, packs: boolean, hero: string, partner?: string) {
  const errors: string[] = [],
    images = new Set<string>();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('requestfinished', r => {
    const u = new URL(r.url()).pathname;
    if (/\.(png|webp)$/.test(u)) images.add(u);
  });
  await page.goto(`/?seed=22&unlock=all&qa=1&texlog=1${packs ? '&packs' : ''}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  if (partner) {
    await page.getByTestId('mode-open').click();
    await page.getByTestId('coop-local').click();
    await page.getByTestId(`coop-${partner}`).click();
    await page.getByTestId('mode-confirm').click();
  }
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 300_000 });
  await page.waitForTimeout(12_000);
  const miss = await page.evaluate(() => [...((window as unknown as { __KYNT_TEXMISS__?: Set<string> }).__KYNT_TEXMISS__ ?? [])].sort());
  return { errors, images: images.size, miss };
}

for (const [hero, partner] of [['vex'], ['astra', 'kai'], ['ren', 'sora']] as [string, string?][])
  test(`same textures with and without packs: ${hero}${partner ? ` + ${partner}` : ''}`, async ({ browser }) => {
    const res: Record<string, Awaited<ReturnType<typeof run>>> = {};
    for (const packs of [false, true]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      res[packs ? 'packed' : 'loose'] = await run(await ctx.newPage(), packs, hero, partner);
      await ctx.close();
    }
    report(`packs-run-${hero}${partner ? `-${partner}` : ''}.json`, res);
    expect(res.packed.errors).toEqual([]);
    expect(res.packed.miss).toEqual(res.loose.miss);
    expect(res.packed.images).toBeLessThan(res.loose.images * 0.6);
  });

test('a failed or corrupt pack page falls back to its loose files (vex)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }),
    page = await ctx.newPage();
  let aborted = 0,
    corrupt = 0;
  await page.route(/\/art\/packs\/vex[^/]*\.webp$/, route => {
    if ((aborted + corrupt) % 2) {
      corrupt++;
      return route.fulfill({ status: 200, contentType: 'image/webp', body: Buffer.from('not a webp') });
    }
    aborted++;
    return route.abort();
  });
  const r = await run(page, true, 'vex');
  await ctx.close();
  const loose = await (async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const x = await run(await c.newPage(), false, 'vex');
    await c.close();
    return x;
  })();
  report('packs-fallback-vex.json', { aborted, corrupt, packed: r, loose });
  expect(aborted).toBeGreaterThan(0);
  expect(corrupt).toBeGreaterThan(0);
  expect(
    r.errors.filter(e => !/Failed to load resource|ERR_FAILED|^\[packs\] art\/packs\/vex|^\[boot\] failed to load art\/packs\/vex/.test(e)),
  ).toEqual([]); // the loader's own report of each failed page
  expect(r.miss).toEqual(loose.miss);
});
