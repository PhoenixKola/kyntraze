import { test, expect, type Page } from '@playwright/test';
/** B69 Fracture Mastery through the real UI at normal speed: the opt-in switch, invitation and combo cards at five viewports, a Mastery run with real key presses, the Dojo, and a Standard run that shows none of it. Evidence goes to test-results/b69/. */
type Ma = {
  chain: { step: number };
  stats: Record<string, number>;
  ev: { k: string }[];
  dojo?: { lesson: number; result: string; done: Record<string, true> };
};
const VIEWS: [number, number][] = [
  [1920, 1080],
  [1280, 720],
  [960, 540],
  [640, 360],
  [2560, 1080],
];
const qa = <T>(page: Page, fn: string) => page.evaluate(`(() => { const w = window.__KYNT_QA__; ${fn} })()`) as Promise<T>;
const shot = (page: Page, n: string) => page.screenshot({ path: `test-results/b69/${n}.png` });
async function boot(page: Page, w: number, h: number, hero = 'kai', fresh = true) {
  await page.setViewportSize({ width: w, height: h });
  if (fresh)
    await page.addInitScript(h0 => {
      if (!sessionStorage.getItem('b69')) {
        localStorage.clear();
        localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: h0, settings: {} }));
        sessionStorage.setItem('b69', '1');
      }
    }, hero);
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
}
async function overflow(page: Page, sel: string) {
  return page.evaluate(s => {
    const out: string[] = [];
    const root = document.querySelector(s);
    if (!root) return ['missing ' + s];
    const vw = window.innerWidth,
      vh = window.innerHeight;
    for (const el of [root, ...root.querySelectorAll('*')] as HTMLElement[]) {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
      if (r.right > vw + 1 || r.left < -1)
        out.push(`${el.className || el.tagName} x ${Math.round(r.left)}..${Math.round(r.right)} / ${vw}`);
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX === 'hidden' && el.children.length === 0)
        out.push(`${el.className || el.tagName} clipped text`);
      void vh;
    }
    return out.slice(0, 8);
  }, sel);
}

test.describe('B69 Fracture Mastery', () => {
  for (const [w, h] of VIEWS)
    test(`mode select switch, invite and combo cards fit at ${w}x${h}`, async ({ page }) => {
      await boot(page, w, h);
      await page.getByTestId('mode-open').click();
      await page.getByTestId('mode-classic').click();
      await expect(page.getByTestId('mastery-rules')).toBeVisible();
      await expect(page.getByTestId('mastery-invite')).toBeVisible();
      await page.getByTestId('mastery-rules').scrollIntoViewIfNeeded();
      await shot(page, `mode-${w}x${h}`);
      expect(await overflow(page, '[data-testid="mastery-rules"]')).toEqual([]);
      await page.getByTestId('mastery-toggle').click();
      await expect(page.getByTestId('mastery-toggle')).toHaveAttribute('aria-pressed', 'true');
      await shot(page, `mode-on-${w}x${h}`);
      await page.getByTestId('mastery-codex').click();
      await expect(page.getByTestId('mastery-codex-panel')).toBeVisible();
      await page.waitForTimeout(350);
      await shot(page, `codex-${w}x${h}`);
      expect(await overflow(page, '.ma-codex')).toEqual([]);
      await page.getByTestId('codex-vex').click();
      await page.getByRole('tab', { name: 'Shared rules' }).click();
      await page.waitForTimeout(250);
      await shot(page, `codex-rules-${w}x${h}`);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('mastery-codex-panel')).toHaveCount(0);
      for (const m of ['rival_hunt', 'odyssey', 'endless']) {
        await page.getByTestId(`mode-${m}`).click();
        await expect(page.getByTestId('mastery-toggle')).toHaveAttribute('aria-pressed', 'true');
      }
      for (const m of ['boss_rush', 'daily_challenge', 'weekly_challenge', 'vex_trial']) {
        await page.getByTestId(`mode-${m}`).click();
        await expect(page.getByTestId('mastery-rules')).toHaveCount(0);
      }
      await page.getByTestId('mode-rival_hunt').click();
      await page.getByTestId('mastery-rules').scrollIntoViewIfNeeded();
      await shot(page, `mode-rival-${w}x${h}`);
      expect(await overflow(page, '[data-testid="mastery-rules"]')).toEqual([]);
    });

  test('invitation is dismissed for good and the hero select offers combo cards', async ({ page }) => {
    await boot(page, 1280, 720);
    await page.getByTestId('mode-open').click();
    await page.getByRole('button', { name: 'Not now' }).click();
    await expect(page.getByTestId('mastery-invite')).toHaveCount(0);
    await page.reload();
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('mode-open').click();
    await expect(page.getByTestId('mastery-rules')).toBeVisible();
    await expect(page.getByTestId('mastery-invite')).toHaveCount(0);
    expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('kyntraze-mastery')))).toEqual([
      'kyntraze-mastery-v1-qa',
    ]);
    await page.getByTestId('mode-confirm').click();
    await page.getByTestId('hs-tab-kit').click();
    await page.getByTestId('hs-mastery-combos').click();
    await expect(page.getByTestId('mastery-codex-panel')).toContainText('Momentum');
    await shot(page, 'hero-combos-1280');
    await page.keyboard.press('Escape');
  });

  test('a Mastery run: real key presses at normal speed build a chain, the cue shows it, results list the run', async ({ page }) => {
    await boot(page, 1280, 720);
    await page.getByTestId('mode-open').click();
    await page.getByTestId('mastery-toggle').click();
    await page.getByTestId('mode-confirm').click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
    await page.waitForTimeout(1500);
    expect(await qa<boolean>(page, 'return !!w.sim().plan.mastery && !!w.sim().mastery && w.sim().plan.ranked === false;')).toBe(true);
    await expect(page.getByTestId('mastery-cue')).toHaveClass(/idle/);
    let best = 0;
    for (let round = 0; round < 6 && best < 3; round++) {
      await qa(
        page,
        "const s = w.sim(); s.enemies.forEach(e => { if (e.stepId === 'qa') e.hp = 0; }); s.spawnTimer = 9; w.spawn('bruiser', 110, 0); w.spawn('bruiser', 150, 30); s.player.invulnerable = 3;",
      );
      const vp = page.viewportSize()!;
      await page.mouse.move(vp.width / 2 + 200, vp.height / 2 + 10);
      for (const k of ['KeyQ', 'KeyE', 'KeyR']) {
        await page.keyboard.down(k);
        await page.waitForTimeout(k === 'KeyE' ? 450 : 90);
        await page.keyboard.up(k);
        await page
          .waitForFunction(
            () => {
              const s = (window as unknown as { __KYNT_QA__: { sim: () => { cast: unknown; hx: { act: unknown } } } }).__KYNT_QA__.sim();
              return !s.cast && !s.hx.act;
            },
            null,
            { timeout: 5000 },
          )
          .catch(() => undefined);
        await page.waitForTimeout(250);
        best = Math.max(best, await qa<number>(page, 'const m = w.sim().mastery; return m.stats.chains > 0 ? 3 : m.chain.step;'));
        if (best >= 2) await shot(page, `run-cue-${round}-${k}`);
      }
      await page.waitForTimeout(600);
    }
    const fin = await qa<number>(page, 'return w.sim().mastery.stats.finishers;');
    await shot(page, 'run-finisher');
    expect(fin).toBeGreaterThan(0);
    const m = await qa<Ma>(page, 'return w.sim().mastery;');
    console.log(
      'mastery stats',
      JSON.stringify(m.stats),
      'events',
      m.ev.map(e => `${e.k}:${(e as unknown as { n: number }).n}:${(e as unknown as { tag?: string }).tag ?? ''}`).join(','),
    );
    expect(best).toBeGreaterThanOrEqual(3);
    await qa(
      page,
      "const s = w.sim(); s.player.invulnerable = 0; s.player.hp = 0.0001; s.enemies.push({ id: 99999, kind: 'pursuer', x: s.player.x, y: s.player.y, hp: 50, maxHp: 50, radius: 17, speed: 0, damage: 500, touchCooldown: 0, mode: 'move', modeT: 0, attackCd: 99, aimX: 1, aimY: 0, stagger: 0, spawnedAt: 0 });",
    );
    await expect(page.getByTestId('mastery-news')).toBeVisible({ timeout: 15000 });
    await shot(page, 'run-results');
  });

  test('the Mastery Dojo: lessons, free practice and a real perfect evade at normal speed', async ({ page }) => {
    await boot(page, 1280, 720);
    await page.getByTestId('mode-open').click();
    await page.getByTestId('mastery-dojo').click();
    await expect(page.getByTestId('coop-local')).toBeDisabled();
    await page.getByTestId('mode-confirm').click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
    await expect(page.getByTestId('dojo-panel')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(800);
    await shot(page, 'dojo-1280');
    expect(await qa<boolean>(page, 'return !!w.sim().plan.dojo && w.sim().plan.practice && w.sim().enemies.length >= 1;')).toBe(true);
    await page.getByTestId('dojo-l2').click();
    await expect(page.getByTestId('dojo-goal')).toContainText('lunge');
    let ok = false;
    for (let i = 0; i < 12 && !ok; i++) {
      const h = await page
        .waitForFunction(
          () => {
            const s = (
              window as unknown as {
                __KYNT_QA__: {
                  sim: () => {
                    player: { x: number; y: number };
                    enemies: { hp: number; mode: string; modeT: number; x: number; y: number }[];
                  };
                };
              }
            ).__KYNT_QA__.sim();
            const e = s.enemies.find(x => x.hp > 0);
            return e && e.mode === 'windup' && e.modeT < 0.06 ? { dx: e.x - s.player.x, dy: e.y - s.player.y } : null;
          },
          null,
          { polling: 'raf', timeout: 8000 },
        )
        .then(
          r => r.jsonValue(),
          () => null,
        );
      if (h) {
        const keys = [
          Math.abs(h.dx) > 20 ? (h.dx > 0 ? 'KeyD' : 'KeyA') : '',
          Math.abs(h.dy) > 20 ? (h.dy > 0 ? 'KeyS' : 'KeyW') : '',
        ].filter(Boolean);
        for (const k of keys) await page.keyboard.down(k);
        await page.keyboard.press('Space', { delay: 60 });
        for (const k of keys) await page.keyboard.up(k);
        await page.waitForTimeout(400);
      }
      ok = await qa<boolean>(page, "return w.sim().mastery.dojo.result === 'success';");
      if (!ok) await page.waitForTimeout(3300); // the dash cooldown is 3.2 s
    }
    console.log('dojo evade success', ok);
    await shot(page, 'dojo-evade');
    expect(ok).toBe(true);
    await page.getByTestId('dojo-l9').click();
    await expect(page.getByTestId('dojo-goal')).toContainText(/Vex/);
    await page.getByTestId('dojo-free').click();
    await shot(page, 'dojo-free');
    for (const [w, h] of [
      [640, 360],
      [960, 540],
      [1920, 1080],
      [2560, 1080],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(400);
      await shot(page, `dojo-${w}x${h}`);
      expect(await overflow(page, '[data-testid="dojo-panel"]')).toEqual([]);
    }
  });

  test('Standard runs show no Mastery cue and carry no Mastery state', async ({ page }) => {
    await boot(page, 1280, 720);
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
    await page.waitForTimeout(1200);
    expect(await qa<boolean>(page, 'return w.sim().mastery === undefined && !w.sim().plan.mastery;')).toBe(true);
    await expect(page.getByTestId('mastery-cue')).toHaveCount(0);
    await expect(page.getByTestId('dojo-panel')).toHaveCount(0);
  });
});
