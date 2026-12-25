import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M4: the duel HUD at 1280x720, 960x540 and 854x480 in a real opening turn: the coach line must not cover the units, the hand, the action
   buttons or the piles, and nothing important may leave the screen (the hand is tucked under the lower edge by design: at least 70% of every card shows). Measured from the DOM, plus a screenshot per size. */
const SIZES = [
  [1280, 720],
  [960, 540],
  [854, 480],
] as const;
type R = { x: number; y: number; w: number; h: number; name: string };

for (const [w, h] of SIZES)
  test(`legends HUD at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(240_000);
    const dir = `${p04RunDir()}/lg-hud`;
    mkdirSync(dir, { recursive: true });
    await page.setViewportSize({ width: w, height: h });
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('/?seed=31&unlock=all&qa=1');
    await page.getByTestId('legends-button').click();
    await page.getByTestId('lg-duel-open').click();
    await page.getByTestId('lg-deck-kai').click();
    await page.getByTestId('lg-start').click();
    await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
    await page.getByTestId('lg-mulligan-ok').click();
    await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 120000 });
    // a unit on our near row, so its attack/health sit where the old coach line used to
    await page.evaluate(() => {
      const c = (window as unknown as { __LG_QA__: { ctl: { state: Record<string, any>; load: (s: unknown) => void } } }).__LG_QA__.ctl,
        s = structuredClone(c.state); // eslint-disable-line
      let iid = s.nextId + 50;
      const unit = (card: string, owner: number, slot: number) => ({
        iid: ++iid,
        card,
        owner,
        slot,
        damage: 0,
        atk: 0,
        hp: 0,
        roundAtk: 0,
        roundHp: 0,
        keywords: {},
        exhausted: false,
        relic: null,
        marks: {},
        guard: 0,
        form: 0,
        overdrive: false,
        progress: {},
        hurtBy: [],
        uses: {},
      });
      s.players[0].units = ['kai_champion', 'kai_bulwark', 'kai_lancer', 'kai_sigil', 'kai_castellan'].map((c2, i) => unit(c2, 0, i));
      s.players[1].units = ['ren_hammer', 'ren_stalker', null, null, null].map((c2, i) => c2 && unit(c2, 1, i));
      s.nextId = iid + 1;
      Object.assign(s, {
        revision: s.revision + 100,
        phase: 'main',
        priority: 0,
        token: 0,
        tokenUsed: false,
        initiator: 0,
        mainPasses: 0,
        stack: [],
        attack: null,
      });
      c.load(s);
    });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${dir}/hud-${w}x${h}.png` });
    const boxes = (await page.evaluate(() => {
      const r = (el: Element | null, name: string) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return b.width && b.height ? { x: b.x, y: b.y, w: b.width, h: b.height, name } : null;
      };
      const all = (sel: string, name: string) => [...document.querySelectorAll(sel)].map((e, i) => r(e, `${name}${i}`)).filter(Boolean);
      return {
        tip: r(document.querySelector('[data-testid="lg-coach-line"]'), 'tip'),
        others: [
          ...all('.lg-actions button', 'action'),
          ...all('.lg-hand > *', 'hand'),
          ...all('.lg-unit', 'unit'),
          ...all('.lg-slot', 'slot'),
        ],
      };
    })) as { tip: R | null; others: R[] };
    const hit = (a: R, b: R) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
    const covered = boxes.tip ? boxes.others.filter(o => hit(boxes.tip!, o)).map(o => o.name) : [];
    const off = [...(boxes.tip ? [boxes.tip] : []), ...boxes.others]
      .filter(b => b.x < -1 || b.y < -1 || b.x + b.w > w + 1 || (b.name.startsWith('hand') ? h - b.y < b.h * 0.7 : b.y + b.h > h + 1))
      .map(b => b.name);
    report(`lg-hud-${w}x${h}.json`, { tip: boxes.tip, covered, off, errors });
    expect(boxes.tip, 'the opening coach line shows').not.toBeNull();
    expect(covered).toEqual([]);
    expect(off).toEqual([]);
    expect(errors).toEqual([]);
  });
