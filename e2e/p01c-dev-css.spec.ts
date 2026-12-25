import { test, expect, type Page } from '@playwright/test';
import { report } from './p01c-run';
/* A05/A06 + CSS guard fixes, checked in the real cascade.
   1) The Legends boss portrait: computed style of the element and its ::before (run once on the old tree, once on the new; P01C_LABEL names the run).
   2) Mode stylesheets no longer restyle the rest of the app: a <kbd> and a focused <button> outside Convergence / Arena keep the shell look after those modes loaded, while inside them the mode look still applies. */
const PROPS = [
  'position',
  'display',
  'flex-shrink',
  'width',
  'height',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'border-top-width',
  'border-radius',
  'overflow',
  'box-shadow',
  'background-color',
  'background-position',
  'background-size',
  'background-image',
  'clip-path',
  'z-index',
  'inset',
  'pointer-events',
  'content',
  'filter',
];
async function portrait(page: Page, cls: string) {
  return page.evaluate(
    ([cls, props]) => {
      const host = document.querySelector('[data-testid="lg-title"]')?.closest('main') ?? document.body;
      const aside = document.createElement('aside');
      aside.className = 'lg-ad-boss boss';
      const span = document.createElement('span');
      span.className = cls as string;
      span.style.backgroundImage = 'url(/x.webp)';
      aside.append(span);
      host.append(aside);
      const pick = (cs: CSSStyleDeclaration) => Object.fromEntries((props as string[]).map(p => [p, cs.getPropertyValue(p)]));
      const r = { el: pick(getComputedStyle(span)), before: pick(getComputedStyle(span, '::before')) };
      aside.remove();
      return r;
    },
    [cls, PROPS] as const,
  );
}
const KB = ['font-family', 'font-size', 'border-radius', 'border-top-width', 'border-bottom-width', 'background-color', 'padding-left'];
async function probe(page: Page, inside: string | null) {
  await page.keyboard.press('Shift'); // last input from the keyboard: a programmatic focus() is then :focus-visible
  return page.evaluate(
    ([inside, props]) => {
      const host = inside ? document.querySelector(inside as string)!.appendChild(document.createElement('div')) : document.body;
      if (inside) host.className = 'cv-probe';
      const k = document.createElement('kbd');
      k.textContent = 'Q';
      const b = document.createElement('button');
      b.textContent = 'x';
      host.append(k, b);
      b.focus({ focusVisible: true } as FocusOptions);
      const cs = getComputedStyle(k),
        out = {
          kbd: Object.fromEntries((props as string[]).map(p => [p, cs.getPropertyValue(p)])),
          focusOutline: `${getComputedStyle(b).outlineStyle} ${getComputedStyle(b).outlineWidth}`,
        };
      k.remove();
      b.remove();
      if (inside) host.remove();
      return out;
    },
    [inside, KB] as const,
  );
}
test('Legends boss portrait computed style', async ({ page }) => {
  await page.goto('/?seed=31');
  await page.getByTestId('legends-button').click();
  await expect(page.getByTestId('lg-title')).toBeVisible();
  const r: Record<string, unknown> = {};
  for (const vp of [
    [1280, 720],
    [1920, 1080],
    [1024, 640],
  ] as const) {
    await page.setViewportSize({ width: vp[0], height: vp[1] });
    await page.waitForTimeout(200);
    r[`${vp[0]}x${vp[1]}`] = { portrait: await portrait(page, 'portrait'), own: await portrait(page, 'lg-ad-portrait') };
  }
  report(`portrait-${process.env.P01C_LABEL ?? 'after'}.json`, r);
});
test('mode stylesheets stay inside their mode', async ({ page }) => {
  await page.goto('/?seed=31');
  await expect(page.getByTestId('play-button')).toBeVisible();
  await page.keyboard.press('Tab');
  const shell = await probe(page, null);
  await page.getByTestId('convergence-button').click();
  await expect(page.getByTestId('cv-menu')).toBeVisible();
  const cvOut = await probe(page, null),
    cvIn = await probe(page, '[data-testid="cv-menu"]');
  report(`css-scope-${process.env.P01C_LABEL ?? 'after'}.json`, { shell, cvOut, cvIn });
  expect(cvOut).toEqual(shell);
  expect(cvIn.kbd['border-radius']).toBe('4px');
  expect(cvIn.focusOutline.startsWith('solid 3px')).toBe(true);
});
test('arena stylesheet stays inside arena', async ({ page }) => {
  await page.goto('/?seed=31');
  await expect(page.getByTestId('play-button')).toBeVisible();
  await page.keyboard.press('Tab');
  const shell = await probe(page, null);
  await page.getByTestId('arena-sport-button').click();
  await expect(page.getByTestId('ar-root')).toBeVisible({ timeout: 60_000 });
  const arOut = await probe(page, null),
    arIn = await probe(page, '[data-testid="ar-root"]');
  report(`css-scope-arena-${process.env.P01C_LABEL ?? 'after'}.json`, { shell, arOut, arIn });
  expect(arOut).toEqual(shell);
  expect(arIn.kbd['border-bottom-width']).toBe('2px');
});
