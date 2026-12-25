import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './tc-run';
import { branchesFor } from '../src/b22/branches';
import { RELIC_IDS } from '../src/b22/relics';

/* Pass C8 evidence: the Ascension branch picker with a real sim offer for every hero and slot (30 branches), at four viewports,
   checking clipped text and overflow; then a real pick through the keyboard (2) and through a click, and the relic claim. */
const TAG = process.env.TC_TAG ?? 'wip';
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const VIEWS: [number, number][] = [
  [1920, 1080],
  [1280, 720],
  [960, 540],
  [640, 360],
];
const HEROES = (process.env.TC_HEROES ?? 'kai,ren,sora,vex,astra').split(',') as ('kai' | 'ren' | 'sora' | 'vex' | 'astra')[];

async function boot(page: Page, hero: string) {
  await page.goto('/?qa=1&unlock=all&seed=22&arena=gloam');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2000);
  await sim(page, 's.enemies.length = 0; s.spawnTimer = 1e9; const p = s.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9;');
}
const offer = (page: Page, slot: string, a: string, b: string) =>
  sim(page, `s.b22.branchOffer = { slot: '${slot}', a: '${a}', b: '${b}' }; s.phase = 'upgrade'; s.upgradeOffers = [];`);
const measure = (page: Page) =>
  page.evaluate(() => {
    const r = document.querySelector('[data-testid="asc-picker"] section')!,
      vb = { w: innerWidth, h: innerHeight };
    const clip = (el: Element) => {
      const e = el as HTMLElement;
      return e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
    };
    const out = (el: Element) => {
      const b = el.getBoundingClientRect();
      return b.left < -1 || b.top < -1 || b.right > vb.w + 1 || b.bottom > vb.h + 1;
    };
    const paths = [...r.querySelectorAll('.ev-path')];
    return {
      title: r.querySelector('h2')?.textContent,
      modalOut: out(r),
      modalClipped: clip(r),
      hscroll: document.documentElement.scrollWidth > innerWidth,
      paths: paths.map(p => ({
        id: p.getAttribute('data-testid'),
        out: out(p),
        bodyClipped: clip(p.querySelector('.ev-body')!),
        rows: p.querySelectorAll('.ev-row').length,
        clippedText: [...p.querySelectorAll('.ev-title strong, .ev-row span, .ev-cta')]
          .filter(e => clip(e) || out(e))
          .map(e => e.textContent),
        img: (() => {
          const i = p.querySelector('.ev-scene img') as HTMLImageElement | null;
          return i ? { src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 } : null;
        })(),
      })),
    };
  });

for (const hero of HEROES)
  test(`branch: ${hero}`, async ({ page }) => {
    test.setTimeout(400_000);
    if (process.env.TC_REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });
    await boot(page, hero);
    const dir = shotDir(TAG, 'branch', hero),
      log: Record<string, unknown> = {},
      bad: string[] = [];
    for (const slot of ['q', 'e', 'r'] as const) {
      const [a, b] = branchesFor(hero, slot);
      for (const [w, h] of VIEWS) {
        await page.setViewportSize({ width: w, height: h });
        await offer(page, slot, a.id, b.id);
        await expect(page.getByTestId('asc-picker')).toBeVisible();
        await page.waitForTimeout(900);
        await page.screenshot({ path: join(dir, `${slot}-${w}x${h}.png`) });
        const m = await measure(page);
        log[`${slot}-${w}x${h}`] = m;
        if (m.modalOut || m.hscroll) bad.push(`${slot} ${w}x${h} modal out`);
        for (const p of m.paths) {
          if (p.out || p.bodyClipped || p.clippedText.length) bad.push(`${slot} ${w}x${h} ${p.id} clipped ${p.clippedText.join('|')}`);
          if (p.img && !p.img.ok) bad.push(`${slot} ${p.id} image missing`);
        }
        if (!process.env.TC_BASE) expect(m.title).toContain(`Evolve ${a.skill === 'Kai Q' ? 'Surge Step' : a.skill}`);
        await sim(page, 's.b22.branchOffer = null; s.phase = "running";');
        await page.waitForTimeout(150);
      }
    }
    // Real choice: key 2 picks the second path of Q; a click picks the first of E. Each is applied by the sim and closes the picker.
    await page.setViewportSize({ width: 1280, height: 720 });
    const [, q2] = branchesFor(hero, 'q');
    await offer(page, 'q', branchesFor(hero, 'q')[0].id, q2.id);
    await expect(page.getByTestId('asc-picker')).toBeVisible();
    await page.waitForTimeout(500);
    await page.keyboard.press('2');
    await page.waitForTimeout(120);
    await page.screenshot({ path: join(dir, 'pick-key2.png') });
    await expect(page.getByTestId('asc-picker')).toBeHidden();
    expect(await sim(page, 'return s.b22.branches.slice()')).toContain(q2.id);
    const [e1, e2] = branchesFor(hero, 'e');
    await offer(page, 'e', e1.id, e2.id);
    await expect(page.getByTestId('asc-picker')).toBeVisible();
    await page.waitForTimeout(500);
    await page.getByTestId(`asc-${e1.id}`).hover();
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(dir, 'hover.png') });
    await page.getByTestId(`asc-${e1.id}`).click();
    await expect(page.getByTestId('asc-picker')).toBeHidden();
    expect(await sim(page, 'return s.b22.branches.slice()')).toContain(e1.id);
    if (hero === 'kai') {
      await sim(page, `s.b22.relicOffer = ${JSON.stringify(RELIC_IDS.slice(0, 3))}; s.phase = "upgrade"; s.upgradeOffers = [];`);
      await expect(page.getByTestId('asc-picker')).toBeVisible();
      await page.waitForTimeout(700);
      await page.screenshot({ path: join(dir, 'relics.png') });
      const rm = await measure(page);
      log.relics = rm;
      for (const p of rm.paths) if (p.clippedText.length || p.out) bad.push(`relic ${p.id} clipped`);
      await page.keyboard.press('1');
      await expect(page.getByTestId('asc-picker')).toBeHidden();
      expect(await sim(page, 'return s.b22.relics.slice()')).toContain(RELIC_IDS[0]);
    }
    report(`branch-${TAG}-${hero}.json`, { log, bad });
    expect(bad, bad.join('\n')).toEqual([]);
  });
