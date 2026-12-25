import { expect, test, type Page } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 M4 Living Nexus: world map (D09) and Bond Sanctuary (D10) at the sizes the owner reviews. */

async function city(page: Page, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/?qa=1');
  await page.getByTestId('nexus-city-button').click();
  await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]', { timeout: 30000 });
}
const inView = async (page: Page, testId: string, w: number, h: number) => {
  const b = (await page.getByTestId(testId).boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(w + 0.5);
  expect(b.y + b.height).toBeLessThanOrEqual(h + 0.5);
};

for (const [w, h] of [
  [1280, 720],
  [960, 540],
  [640, 360],
] as const)
  test(`world map at ${w}x${h}: parchment names the place, the trip from here is lit and spelled out, focus is a ring`, async ({
    page,
  }) => {
    await city(page, w, h);
    await page.evaluate(() => window.__nexus!.goto('rush', 'from_plaza'));
    await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]');
    await page.keyboard.press('m');
    const map = page.getByTestId('world-map');
    await expect(map).toBeVisible();
    await inView(page, 'world-map', w, h);
    await expect(page.getByTestId('map-rush')).toBeFocused();
    await expect(page.getByTestId('map-cartouche')).toContainText('Combat Sanctum');
    await expect(page.getByTestId('map-route')).toContainText('You are here');
    // a district to district trip goes through the Plaza: both roads are lit, the rest stay dim
    await page.keyboard.press('ArrowRight');
    const sel = await page.evaluate(() => document.activeElement?.getAttribute('data-map'));
    expect(sel).not.toBe('rush');
    await page.getByTestId('map-arena').focus();
    await expect(page.getByTestId('map-cartouche')).toContainText('Grand Stadium');
    await expect(page.getByTestId('map-cartouche')).toContainText('Fracture Arena');
    await expect(page.getByTestId('map-route')).toContainText('Combat Sanctum → The Nexus Plaza → Grand Stadium');
    await expect(map.locator('.nxm-routes line.on')).toHaveCount(2);
    if (w >= 960) await expect(page.getByTestId('map-inside')).toContainText('Portal to Fracture Arena');
    // the focus indicator is round (on the ring), not the button's square outline
    const pin = page.getByTestId('map-arena');
    expect(await pin.evaluate(el => getComputedStyle(el).outlineStyle)).toBe('none');
    await expect
      .poll(() => pin.evaluate(el => getComputedStyle(el.querySelector('.nxm-ring')!).boxShadow), { timeout: 2000 })
      .toContain('111, 224, 214');
    // the parchment caption sits inside the stage and does not spill
    const st = (await map.locator('.nxm-stage').boundingBox())!,
      ca = (await page.getByTestId('map-cartouche').locator('b').boundingBox())!;
    expect(ca.y + ca.height).toBeLessThanOrEqual(st.y + st.height);
    expect(ca.x).toBeGreaterThanOrEqual(st.x);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shotDir('city')}/map_${w}x${h}.png` });
    await page.getByTestId('map-travel').click();
    await expect(map).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.__nexus!.state().space), { timeout: 8000 }).toBe('arena');
  });

for (const [w, h] of [
  [1280, 720],
  [960, 540],
  [640, 360],
] as const)
  test(`bond sanctuary at ${w}x${h}: proper hero names, the details scroll with a visible cue, the shadow sits under the creature`, async ({
    page,
  }) => {
    await city(page, w, h);
    await page.evaluate(() => window.__nexus!.openBonds());
    const tabs = page.locator('.bd-pick button');
    await expect(tabs.first()).toBeVisible();
    await expect(tabs.first()).toContainText("Kai's companion");
    await expect(page.locator('.bd-pick')).not.toContainText("KAI's");
    await expect(page.locator('.bd-title small')).toContainText("Kai's companion");
    // shadow: its centre is within the lower part of the creature's box, never below it
    const fig = page.locator('.bd-figure');
    await expect(fig).toBeVisible();
    await page.waitForTimeout(300);
    const fb = (await fig.boundingBox())!,
      gb = (await fig.locator('.bd-ground').boundingBox())!,
      gc = gb.y + gb.height / 2;
    expect(gc).toBeLessThanOrEqual(fb.y + fb.height + 1);
    expect(gc).toBeGreaterThan(fb.y + fb.height * 0.6);
    // details: when they overflow, the region scrolls and says so; at the bottom the cue goes away
    const info = page.getByTestId('bond-info'),
      over = await info.evaluate(el => el.scrollHeight > el.clientHeight + 4);
    if (over) {
      await expect(info).toHaveAttribute('data-more', '1');
      expect(await info.evaluate(el => getComputedStyle(el).overflowY)).toBe('auto');
      await info.evaluate(el => {
        el.scrollTop = el.scrollHeight;
      });
      await expect(info).toHaveAttribute('data-more', '0');
      await info.evaluate(el => {
        el.scrollTop = 0;
      });
    }
    const body = page.getByTestId('bond-body');
    if (await body.evaluate(el => el.scrollHeight > el.clientHeight + 4)) await expect(body).toHaveAttribute('data-more', '1');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shotDir('city')}/bonds_${w}x${h}.png` });
    // every companion: the shadow follows its own sheet
    for (let i = 1; i < (await tabs.count()); i++) {
      await tabs.nth(i).click();
      const f2 = (await fig.boundingBox())!,
        g2 = (await fig.locator('.bd-ground').boundingBox())!;
      expect(g2.y + g2.height / 2).toBeLessThanOrEqual(f2.y + f2.height + 1);
    }
  });

test('travel: the veil carries the destination (its accent, plate and name), then the district title arrives', async ({ page }) => {
  await city(page, 1280, 720);
  await page.keyboard.press('m');
  await page.getByTestId('map-legends').focus();
  await page.getByTestId('map-travel').click();
  const veil = page.getByTestId('city-veil');
  await expect(veil).toHaveClass(/\bon\b/);
  await expect(veil).toContainText('Travelling to Dueling Observatory');
  expect(await veil.evaluate(el => (el as HTMLElement).style.getPropertyValue('--plate'))).toContain('art/nexus/legends.webp');
  await page.waitForTimeout(220);
  await page.screenshot({ path: `${shotDir('city')}/travel-veil.png` });
  await expect(veil).not.toHaveClass(/\bon\b/, { timeout: 8000 });
  await expect(page.getByTestId('district-title')).toContainText('Dueling Observatory');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shotDir('city')}/travel-arrived.png` });
});
