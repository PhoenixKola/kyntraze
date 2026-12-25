import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './tc-run';

/* Pass C7 evidence: the results screen for a real win (Null Seraph down) and a real defeat, every hero, four viewports. Asserts that no
   semantic text (title, eyebrow, arena, stats) is clipped or ellipsised, that every action sits inside the viewport, and captures each. */
const TAG = process.env.TC_TAG ?? 'wip';
const VIEWS: [number, number][] = [
  [1920, 1080],
  [1280, 720],
  [960, 540],
  [640, 360],
];
const HEROES = (process.env.TC_HEROES ?? 'kai,ren,sora,vex,astra').split(',');
const OUTCOMES = (process.env.TC_OUTCOMES ?? 'win,loss').split(',');
const sim = (page: Page, f: string) =>
  page.evaluate(new Function(`return (function(){ const q = window.__KYNT_QA__, s = q.sim(); ${f} })()`) as never);

async function run(page: Page, hero: string, outcome: string, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/?qa=1&unlock=all&seed=22&arena=gloam');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(1200);
  if (outcome === 'win') {
    await sim(
      page,
      's.spawnTimer = 1e9; s.time = 905; s.kills = 1640; s.player.hp = 1e6; s.player.maxHp = 1e6; s.player.nextXp = 1e9; q.encounter("seraph");',
    );
    await page.waitForTimeout(600);
    await sim(page, 'q.killBoss("seraph");');
  } else {
    await sim(
      page,
      "s.spawnTimer = 1e9; s.time = 400; s.kills = 321; s.player.hp = 1; s.player.invulnerable = 0; s.enemies.push({ id: s.nextId++, kind: 'pursuer', x: s.player.x, y: s.player.y, hp: 9999, maxHp: 9999, radius: 16, damage: 30, speed: 0, touchCooldown: 0, attackCd: 99, aimX: 1, aimY: 0, mode: 'move', modeT: 1, stagger: 0 });",
    );
  }
  await expect(page.getByTestId('results-screen')).toBeVisible({ timeout: 25_000 });
  await page.waitForTimeout(1100);
}
const measure = (page: Page) =>
  page.evaluate(() => {
    const root = document.querySelector('[data-testid="results-screen"]') as HTMLElement,
      W = innerWidth,
      H = innerHeight;
    const clip = (e: Element) => {
      const x = e as HTMLElement,
        cs = getComputedStyle(x);
      return (
        x.scrollWidth > x.clientWidth + 1 ||
        (cs.overflowY !== 'visible' && x.scrollHeight > x.clientHeight + 1) ||
        (cs.textOverflow === 'ellipsis' && x.scrollWidth > x.clientWidth)
      );
    };
    const box = (e: Element) => e.getBoundingClientRect().toJSON() as DOMRect;
    const texts = [
      ...root.querySelectorAll('.rx-title, .rx-eyebrow, .rx-sub, .rx-stat span, .rx-stat strong, .rx-score-num, .rx-stage-name b'),
    ].map(e => ({ t: e.textContent, clipped: clip(e), b: box(e) }));
    const buttons = [...root.querySelectorAll('button')].map(e => ({ t: e.textContent?.trim(), b: box(e) }));
    const stage = root.querySelector('.rx-stage'),
      pose = root.querySelector('.res-pose');
    return {
      texts,
      buttons,
      stage: stage ? { shown: getComputedStyle(stage).display !== 'none', b: box(stage) } : null,
      pose: pose ? box(pose) : null,
      panel: box(root.querySelector('.rx-panel')!),
      docX: document.documentElement.scrollWidth - W,
      rootX: root.scrollWidth - root.clientWidth,
      W,
      H,
    };
  });

for (const hero of HEROES)
  for (const outcome of OUTCOMES)
    test(`results: ${hero} ${outcome}`, async ({ page }) => {
      test.setTimeout(400_000);
      if (process.env.TC_REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });
      const dir = shotDir(TAG, 'results', hero),
        log: Record<string, unknown> = {},
        bad: string[] = [];
      for (const [w, h] of VIEWS) {
        await run(page, hero, outcome, w, h);
        await page.screenshot({ path: join(dir, `${outcome}-${w}x${h}.png`) });
        const m = await measure(page);
        log[`${w}x${h}`] = m;
        if (m.docX > 1 || m.rootX > 1) bad.push(`${w}x${h} horizontal overflow`);
        for (const t of m.texts) if (t.clipped || t.b.right > w + 0.5 || t.b.left < -0.5) bad.push(`${w}x${h} clipped "${t.t}"`);
        for (const b of m.buttons)
          if (b.b.left < -0.5 || b.b.right > w + 0.5 || b.b.bottom > h + 0.5 || b.b.top < -0.5 || b.b.height < 4)
            bad.push(`${w}x${h} button "${b.t}" out of view`);
        for (const b of m.buttons)
          if (b.b.width > w * 0.5 && m.buttons.length > 1) bad.push(`${w}x${h} button "${b.t}" oversized ${Math.round(b.b.width)}px`);
        // the frame around the hero is empty for at least 7% of its width on each side, so only more than that cuts the hero
        if (m.pose && m.stage?.shown && (m.pose.top < 0 || m.pose.left < -m.pose.width * 0.07)) bad.push(`${w}x${h} hero pose cut`);
      }
      report(`results-${TAG}-${hero}-${outcome}.json`, { log, bad });
      expect(bad, bad.join('\n')).toEqual([]);
    });
