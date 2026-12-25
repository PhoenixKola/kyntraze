import { expect, test, type Page } from '@playwright/test';
/** The weight of a transformation in Rush: the painted reveal, a shorter one for repeats, a new outline that lasts, a visible burn-out, and nothing left behind after a pause, an end or a quit. */
type Form = { id: string | null; pieces: number; open: number; burn: number; marks: number; loose: number; grow: number };
type Sim = { phase: string; cinema: unknown; spawnTimer: number; enemies: unknown[]; player: Record<string, number> };
type W = { __KYNT_QA__: { sim: () => Sim; form: () => Form } };
const form = (page: Page) => page.evaluate(() => (window as unknown as W).__KYNT_QA__.form());
const set = (page: Page, p: Record<string, number>) =>
  page.evaluate(v => {
    Object.assign((window as unknown as W).__KYNT_QA__.sim().player, v);
  }, p);
const reveal = (page: Page) => page.getByTestId('form-reveal');
async function deploy(page: Page, hero: string) {
  const errs: string[] = [],
    got: string[] = [];
  page.on('requestfinished', r => got.push(r.url()));
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errs.push(m.text());
  });
  await page.addInitScript(() => {
    for (const k of ['qa', 'unlockall']) localStorage.setItem(`kyntraze-mastery-v1-${k}`, JSON.stringify({ v: 1, invite: 'dismissed' }));
  });
  await page.goto(`/?seed=31&qa=1&unlock=all&hero=${hero}${hero === 'kai' ? '&form3=1' : '&ascend=1'}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__), undefined, { timeout: 90_000 });
  await page.waitForTimeout(1800);
  await expect.poll(() => ['hero', 'back'].every(p => got.some(u => u.includes(`/${hero}2-${p}.webp`))), { timeout: 30_000 }).toBe(true); // the run loads its paintings ahead of the first transformation
  await page.evaluate(() => {
    const s = (window as unknown as W).__KYNT_QA__.sim();
    s.spawnTimer = 1e9;
    s.enemies.length = 0;
    Object.assign(s.player, { hp: 1e6, maxHp: 1e6, nextXp: 1e9, drive: 100 });
  });
  return errs;
}
async function transform(page: Page, n: number) {
  await page.keyboard.press('KeyF');
  await expect(page.getByTestId('form-selector')).toBeVisible();
  await page.keyboard.press(`Digit${n}`);
}

test('Ren: the painting owns the screen, his tails come out, they burn low, and a repeat is a shorter band', async ({ page }) => {
  const errs = await deploy(page, 'ren');
  expect((await form(page)).pieces).toBe(0);
  await transform(page, 1);
  await expect(reveal(page)).toHaveAttribute('data-mode', 'full', { timeout: 8000 });
  await expect(reveal(page)).toHaveAttribute('data-form', 'ren1');
  await expect(page.locator('.fr-words')).toContainText(/crimson/i);
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const l = [...document.querySelectorAll<HTMLImageElement>('.fr img')];
          return l.length === 2 && l.every(i => i.complete && i.naturalWidth > 0);
        }),
      { timeout: 900, intervals: [50] },
    )
    .toBe(true);
  await expect(reveal(page)).toHaveCount(0, { timeout: 8000 });
  await expect.poll(async () => (await form(page)).open, { timeout: 8000 }).toBeGreaterThan(0.9);
  const on = await form(page);
  expect(on).toMatchObject({ id: 'ren1', pieces: 5, burn: 0 });
  expect(on.marks).toBeGreaterThan(0);
  expect(on.grow).toBeGreaterThan(0.03);
  await expect(page.getByTestId('form-edge')).toBeVisible();
  await expect(page.locator('.form-frame')).toHaveCount(1);
  await set(page, { drive: 9 });
  await expect.poll(async () => (await form(page)).burn).toBeGreaterThan(0.4);
  await expect(page.getByTestId('form-edge')).toHaveClass(/burn/);
  await set(page, { drive: 0.05 });
  await expect.poll(async () => (await form(page)).id, { timeout: 8000 }).toBeNull();
  await expect(page.getByTestId('form-edge')).toHaveCount(0);
  await expect
    .poll(
      async () => {
        const f = await form(page);
        return f.pieces + f.loose;
      },
      { timeout: 4000 },
    )
    .toBe(0);
  await set(page, { drive: 100, formCooldown: 0 });
  await transform(page, 1);
  await expect(reveal(page)).toHaveAttribute('data-mode', 'band', { timeout: 8000 });
  await expect(reveal(page)).toHaveCount(0, { timeout: 8000 });
  expect(errs).toEqual([]);
});
test('Kai: a form that starts at once still gets its painting; pausing during it is safe; quitting leaves nothing on screen', async ({
  page,
}) => {
  const errs = await deploy(page, 'kai');
  await transform(page, 1);
  await expect(reveal(page)).toHaveAttribute('data-form', 'kai1', { timeout: 5000 });
  await page.keyboard.press('Escape');
  const resume = page.getByRole('button', { name: /resume/i }).first();
  await expect(resume).toBeVisible();
  const top = await resume.evaluate(b => {
    const r = b.getBoundingClientRect(),
      e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return b === e || b.contains(e);
  });
  expect(top).toBe(true);
  await resume.click();
  await expect(reveal(page)).toHaveCount(0, { timeout: 8000 });
  await expect.poll(async () => (await form(page)).id, { timeout: 5000 }).toBe('kai1');
  await page.evaluate(() => {
    const s = (window as unknown as W).__KYNT_QA__.sim();
    s.player.drive = 100;
    s.player.formCooldown = 0;
  });
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: /abandon|quit|hub|end run|leave/i })
    .first()
    .click();
  await expect(reveal(page)).toHaveCount(0);
  expect(errs).toEqual([]);
});
test('reduced effects: the same painting, but nothing moves or flashes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errs = await deploy(page, 'sora');
  await transform(page, 2);
  await expect(reveal(page)).toHaveClass(/calm/, { timeout: 8000 });
  expect(
    await page.evaluate(() => {
      const q = (s: string) => getComputedStyle(document.querySelector(s)!);
      return [q('.fr-hero').animationName, q('.fr-back').animationName, q('.fr-flash').display];
    }),
  ).toEqual(['none', 'none', 'none']);
  await expect(reveal(page)).toHaveCount(0, { timeout: 8000 });
  await expect.poll(async () => (await form(page)).pieces, { timeout: 6000 }).toBe(4);
  expect(errs).toEqual([]);
});
test('co-op: a slim band above the fight, and the fight never stops', async ({ page }) => {
  const errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('/?seed=22&qa=1&unlock=all&arena=gloam&hero=kai');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId('coop-local').click();
  await page.getByTestId('coop-ren').click();
  await page.getByTestId('mode-confirm').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__), undefined, { timeout: 90_000 });
  await page.waitForTimeout(2500);
  const time = () => page.evaluate(() => (window as unknown as { __KYNT_QA__: { sim: () => { time: number } } }).__KYNT_QA__.sim().time);
  await page.evaluate(() => {
    const s = (
      window as unknown as {
        __KYNT_QA__: { sim: () => Sim & { party: { cur: number; slots: { bag: { player: Record<string, number> } }[] } } };
      }
    ).__KYNT_QA__.sim();
    s.spawnTimer = 1e9;
    s.enemies.length = 0;
    for (let i = 0; i < 2; i++)
      Object.assign(s.party.cur === i ? s.player : s.party.slots[i].bag.player, { hp: 9000, maxHp: 9000, drive: 100 });
  });
  await page.keyboard.press('KeyF');
  const pick = page.getByTestId('form-selector');
  if (await pick.isVisible({ timeout: 800 }).catch(() => false)) await page.keyboard.press('Digit1');
  await expect(reveal(page)).toHaveAttribute('data-mode', 'slim', { timeout: 8000 });
  const a = await time();
  await page.screenshot({ path: 'test-results/b2/coop-slim.png' });
  await expect(reveal(page)).toHaveCount(0, { timeout: 5000 });
  expect(await time()).toBeGreaterThan(a + 0.3);
  expect(errs).toEqual([]);
});
