import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';

/** Rush and Arena played with fingers on a phone held sideways. */
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

interface Rush {
  sim: () => {
    phase: string;
    player: { x: number; y: number; nextXp: number; hp: number; maxHp: number; beamCooldown: number; dashCooldown: number };
  };
}
interface Arena {
  session: {
    paused: boolean;
    pause(): void;
    match: {
      phase: string;
      players: { x: number; y: number; energy: number; boosting: boolean; chargeT?: number; stats: { strikes: number } }[];
      core: { x: number; y: number; vx: number; vy: number };
    };
    bots: Map<number, unknown>;
  };
}
type W = { __KYNT_QA__: Rush; __arena: Arena };
type Finger = { x: number; y: number; id: number };
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Finger[]) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
const middle = async (page: Page, id: string) => {
  const b = (await page.getByTestId(id).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
/** nothing on top of it, nothing outside the window, and big enough for a thumb */
const reachable = (page: Page, ids: string[]) =>
  page.evaluate(
    list =>
      list.filter(id => {
        const e = document.querySelector(`[data-testid="${id}"]`);
        if (!e) return true;
        const r = e.getBoundingClientRect(),
          top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return r.width < 40 || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || !top || !e.contains(top);
      }),
    ids,
  );

test('Rush: the stick walks, a second thumb uses abilities, and lifting stops', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/?seed=21&qa=1');
  await page.getByTestId('play-button').tap();
  await page.getByTestId('nexus-heroes').tap();
  await page.getByTestId('start-run').tap();
  await expect(page.getByTestId('touch-stick')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => {
    const p = (window as unknown as W).__KYNT_QA__.sim().player;
    p.nextXp = 1e9;
    p.hp = p.maxHp = 1e6;
  });
  expect(await reachable(page, ['cd-shift', 'cd-q', 'cd-e', 'cd-r', 'cd-f', 'cd-sig', 'cd-od'])).toEqual([]);
  await expect(page.locator('.hud kbd').first()).toBeHidden();
  const at = () =>
      page.evaluate(() => {
        const p = (window as unknown as W).__KYNT_QA__.sim().player;
        return { x: p.x, beam: p.beamCooldown, dash: p.dashCooldown };
      }),
    cdp = await context.newCDPSession(page),
    thumb = { x: 120, y: 300, id: 1 },
    e = { ...(await middle(page, 'cd-e')), id: 2 };
  const from = await at();
  await touch(cdp, 'touchStart', [thumb]);
  await touch(cdp, 'touchMove', [{ ...thumb, x: 175 }]);
  await expect.poll(async () => (await at()).x - from.x, { timeout: 8000 }).toBeGreaterThan(60);
  await touch(cdp, 'touchStart', [{ ...thumb, x: 175 }, e]);
  await page.waitForTimeout(120);
  await touch(cdp, 'touchEnd', [{ ...thumb, x: 175 }]);
  await expect.poll(async () => (await at()).beam, { timeout: 4000 }).toBeGreaterThan(1);
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(700);
  const rest = await at();
  await page.waitForTimeout(400);
  expect(Math.abs((await at()).x - rest.x)).toBeLessThan(6);
  expect(errors).toEqual([]);
});

test('Arena: run, boost past the edge of the stick, and aim a charged strike by sliding', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/?qa=1&unlock=all');
  await page.getByTestId('arena-sport-button').tap({ timeout: 90_000 });
  await page.getByTestId('ar-quick').tap();
  await page.getByTestId('ar-start').tap();
  await page.waitForFunction(() => (window as unknown as Partial<W>).__arena?.session.match.phase === 'live', undefined, {
    timeout: 60_000,
    polling: 'raf',
  });
  expect(await reachable(page, ['art-strike', 'art-ab0', 'art-ab1', 'art-ab2', 'art-magnet', 'art-form'])).toEqual([]);
  await expect(page.getByTestId('ar-dock')).toHaveCount(0);
  await page.evaluate(() => {
    const s = (window as unknown as W).__arena.session;
    s.bots.clear();
    Object.assign(s.match.players[0], { x: 700, y: 400 });
  });
  const cdp = await context.newCDPSession(page),
    me = () =>
      page.evaluate(() => {
        const m = (window as unknown as W).__arena.session.match,
          p = m.players[0];
        return { x: p.x, boosting: p.boosting, vx: m.core.vx, vy: m.core.vy };
      }),
    thumb = { x: 120, y: 300, id: 1 };
  await touch(cdp, 'touchStart', [thumb]);
  await touch(cdp, 'touchMove', [{ ...thumb, x: 160 }]);
  await expect.poll(async () => (await me()).x, { timeout: 8000 }).toBeGreaterThan(740);
  expect((await me()).boosting).toBe(false);
  await touch(cdp, 'touchMove', [{ ...thumb, x: 215 }]);
  await expect.poll(async () => (await me()).boosting, { timeout: 4000 }).toBe(true);
  await touch(cdp, 'touchEnd', []);
  await page.evaluate(() => {
    const m = (window as unknown as W).__arena.session.match;
    Object.assign(m.players[0], { x: 1000, y: 900, vx: 0, vy: 0 });
    Object.assign(m.core, { x: 1000, y: 850, vx: 0, vy: 0 });
  });
  const strike = { ...(await middle(page, 'art-strike')), id: 3 };
  await touch(cdp, 'touchStart', [strike]);
  await touch(cdp, 'touchMove', [{ ...strike, y: strike.y - 60 }]);
  await page.waitForTimeout(350);
  await touch(cdp, 'touchEnd', []);
  await expect.poll(async () => (await me()).vy, { timeout: 4000 }).toBeLessThan(-200);
  expect(errors).toEqual([]);
});

const hold = async (page: Page, cdp: CDPSession, on: Locator, ms: number) => {
  const b = (await on.boundingBox())!,
    at = { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 4 };
  await touch(cdp, 'touchStart', [at]);
  await page.waitForTimeout(ms);
  await touch(cdp, 'touchEnd', []);
};

test('Convergence: holding a unit in the shop reads it, tapping buys it', async ({ page, context }) => {
  await page.goto('/?qa=1&unlock=all');
  await page.getByTestId('convergence-button').tap({ timeout: 90_000 });
  await page.getByTestId('cv-play').tap();
  await page.getByTestId('cv-start').tap();
  const offer = page.getByTestId('cv-offer-1');
  await expect(offer).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await hold(page, await context.newCDPSession(page), offer, 900);
  await expect(page.getByRole('tooltip')).toContainText('Hold to read without buying');
  await page.waitForTimeout(500);
  await expect(page.getByTestId('cv-live')).not.toContainText('Bought');
  await offer.tap();
  await expect(page.getByTestId('cv-live')).toContainText('Bought');
});

test('Legends: holding a card in hand opens it large and does not choose it', async ({ page, context }) => {
  await page.goto('/?qa=1&unlock=all');
  await page.getByTestId('legends-button').tap({ timeout: 90_000 });
  await page.getByTestId('lg-duel-open').tap();
  await page.getByText('Start the duel').tap();
  await page.getByTestId('lg-mulligan-ok').tap({ timeout: 60_000 });
  const card = page.locator('.lg-held').first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(2500);
  const name = (await card.getAttribute('aria-label'))!.split(',')[0];
  await hold(page, await context.newCDPSession(page), card, 900);
  await expect(page.getByRole('dialog').getByRole('heading', { level: 2 })).toContainText(name);
});
