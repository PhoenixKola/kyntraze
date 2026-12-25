import { test, expect, type Page } from '@playwright/test';
/** B43 in the real app: a new story from the title to the credits and the postgame (fights shortened by leaving every foe 1 HP), plus walking, quests, camp, defeat, resume, controls and small screens. Stills in test-results/tx/campaign. */
type Actor = { id: string; defId: string; side: string; hp: number; maxHp: number; ko: boolean; brk: { cur: number; max: number } | null };
type Q = {
  ctl: {
    mode: string;
    choose: (c: { ability: string; target?: string }) => string | null;
    state: { active: string | null; encounter: string; actors: Actor[] };
  };
};
type W = {
  ctl: {
    ready: boolean;
    near: string | null;
    request: string | null;
    pos: [number, number];
    frozen: boolean;
    view: { area: string; goal: string | null; leader: string; things: { id: string; x: number; y: number }[] };
  };
};
const SAVE = 'kyntraze-tactics-v1-qa';
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', r => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
};
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/tx/campaign/${name}.png` });
const stored = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), SAVE);
const has = async (page: Page, id: string) => (await page.getByTestId(id).count()) > 0;
async function title(page: Page) {
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible();
}
const mode = (page: Page, m: string) =>
  page.waitForFunction(mm => (window as unknown as { __TX_QA__?: Q }).__TX_QA__?.ctl.mode === mm, m, { timeout: 90000 });
const world = (page: Page) =>
  page.waitForFunction(() => (window as unknown as { __TXW_QA__?: W }).__TXW_QA__?.ctl.ready === true, null, { timeout: 60000 });
const view = (page: Page) => page.evaluate(() => (window as unknown as { __TXW_QA__: W }).__TXW_QA__.ctl.view);
/** reads every story scene and chapter card that is up */
async function read(page: Page, shots?: Set<string>) {
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(120);
    if (await has(page, 'tx-chapter')) {
      if (shots) {
        await page.waitForTimeout(1600);
        await shot(page, `chapter-${shots.size}`);
        shots.add(`c${shots.size}`);
      }
      await page.getByTestId('tx-chapter-go').click();
      continue;
    }
    if (await has(page, 'tx-story')) {
      await page.getByTestId('tx-story-skip').click();
      continue;
    }
    return;
  }
}
/** walks the party to a thing and uses it */
async function walkTo(page: Page, id: string, expected: string) {
  await world(page);
  await page.evaluate(t => {
    (window as unknown as { __TXW_QA__: W }).__TXW_QA__.ctl.request = t;
  }, id);
  await expect(page.getByTestId(expected).first()).toBeVisible({ timeout: 40000 });
}
async function finish(page: Page) {
  for (let i = 0; i < 420; i++) {
    const m = await page.evaluate(() => {
      const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
      if (c.mode === 'command') {
        for (const a of c.state.actors) {
          if (a.side === 'enemy') {
            a.hp = Math.min(a.hp, 1);
            if (a.brk) a.brk.cur = a.brk.max;
          } else if (!a.ko) a.hp = a.maxHp;
        }
        const me = c.state.actors.find(a => a.id === c.state.active)! as Actor & { form: number };
        for (const foe of c.state.actors.filter(a => a.side === 'enemy' && !a.ko && a.hp > 0))
          if (!c.choose({ ability: `${me.defId}_attack${me.form}`, target: foe.id })) break;
        if (c.mode === 'command') c.choose({ ability: 'guard' });
      }
      return c.mode;
    });
    if (m === 'over') break;
    await page.waitForTimeout(200);
  }
  await expect(page.getByTestId('tx-results')).toBeVisible({ timeout: 30000 });
}
/** picks up to three heroes, keeping whoever is already picked */
async function fillParty(page: Page) {
  for (const h of ['kai', 'ren', 'sora', 'vex']) {
    const tile = page.getByTestId(`tx-hero-${h}`);
    if (
      (await tile.count()) &&
      (await tile.getAttribute('aria-pressed')) === 'false' &&
      (await page.locator('.tx-hero[aria-pressed="true"]').count()) < 3
    )
      await tile.click();
  }
}
async function fight(page: Page, thing: string) {
  await walkTo(page, thing, 'tx-plate').catch(async () => {
    await read(page);
    await walkTo(page, thing, 'tx-plate');
  });
  await page.getByTestId('tx-plate-fight').click();
  await fillParty(page);
  await page.getByTestId('tx-begin').click();
  await mode(page, 'command');
  await finish(page);
}
async function travel(page: Page, area: string) {
  await walkTo(page, 'gate', 'tx-worldmap');
  await page.getByTestId(`tx-area-${area}`).click();
  await expect(page.getByTestId('tx-world')).toHaveAttribute('data-area', area, { timeout: 20000 });
  await page.waitForTimeout(300);
}
/** plays story steps until `stop` says so */
async function advance(page: Page, stop: (v: { area: string; goal: string | null }) => boolean, log: string[]) {
  for (let guard = 0; guard < 80; guard++) {
    await read(page);
    if (await has(page, 'tx-credits')) return;
    await world(page);
    const v = await view(page);
    if (stop(v)) return;
    if (v.goal === 'gate') {
      const target = await page.evaluate(k => {
        const s = JSON.parse(localStorage.getItem(k)!);
        return s.campaign.step;
      }, SAVE);
      await walkTo(page, 'gate', 'tx-worldmap');
      await page.locator('.tx-node.goal').click();
      await page.waitForTimeout(1400);
      log.push(`travel@${target}`);
      continue;
    }
    if (!v.goal) {
      await page.waitForTimeout(300);
      continue;
    }
    await page.evaluate(() => undefined);
    await fight(page, v.goal);
    log.push(v.goal);
    if (!log.includes('reward-shot')) {
      await page.waitForTimeout(1600);
      await shot(page, '08-reward');
      log.push('reward-shot');
    }
    await page.getByTestId('tx-exit').click();
  }
  throw new Error(`story did not reach its stop: ${log.join(', ')}`);
}

test('a new story: title, prologue, walking, the first lesson fight, a quest, camp, then on to the credits and postgame', async ({
  page,
}) => {
  test.setTimeout(900000);
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = watch(page);
  await title(page);
  await page.evaluate(k => {
    localStorage.removeItem(k);
    localStorage.removeItem(`${k}.bak`);
  }, SAVE);
  await title(page);
  await expect(page.getByTestId('tx-continue')).toHaveCount(0);
  await page.waitForTimeout(900);
  await shot(page, '01-title');
  await page.getByTestId('tx-newgame').click();
  await page.waitForTimeout(500);
  await shot(page, '02-newgame');
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${'auto'}`).click();
  await page.getByTestId('tx-new-confirm').click();
  await expect(page.getByTestId('tx-story')).toBeVisible();
  await page.waitForTimeout(1800);
  await shot(page, '03-prologue');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await read(page);
  await world(page);
  await page.waitForTimeout(900);
  await shot(page, '04-sanctuary');
  // walking by keyboard moves the party and stays on the floor
  const from = await page.evaluate(() => [...(window as unknown as { __TXW_QA__: W }).__TXW_QA__.ctl.pos]);
  await page.keyboard.down('w');
  await page.waitForTimeout(900);
  await page.keyboard.up('w');
  await page.waitForTimeout(600);
  const to = await page.evaluate(() => [...(window as unknown as { __TXW_QA__: W }).__TXW_QA__.ctl.pos]);
  expect(to[1]).toBeLessThan(from[1] - 60);
  // the keepers
  await walkTo(page, 'npc:hesta', 'tx-story');
  await shot(page, '05-keeper');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tx-codex')).toBeVisible();
  await shot(page, '05b-codex');
  await page.keyboard.press('Escape');
  await walkTo(page, 'gate', 'tx-worldmap');
  await shot(page, '06-worldmap');
  await expect(page.getByTestId('tx-area-ashen')).toBeDisabled();
  await page.getByTestId('tx-area-gloam').click();
  await expect(page.getByTestId('tx-world')).toHaveAttribute('data-area', 'gloam');
  await read(page);
  await world(page);
  await page.waitForTimeout(900);
  await shot(page, '07-gloam');
  expect((await view(page)).goal).toBe('fight:patrol');
  // first fight, with the coach; a reload in the middle resumes it
  await walkTo(page, 'fight:patrol', 'tx-plate');
  await shot(page, '07b-plate');
  await page.getByTestId('tx-plate-fight').click();
  await shot(page, '07c-party');
  await page.getByTestId('tx-begin').click();
  await mode(page, 'command');
  await expect(page.getByTestId('tx-coach')).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, '07d-coach');
  await expect(page.getByTestId('tx-targets')).toBeVisible();
  await page.keyboard.press('q');
  await expect(page.getByTestId('tx-techs')).toBeVisible();
  await page.waitForTimeout(300);
  await shot(page, '07e-target');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tx-rail')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tx-pausemenu')).toBeVisible();
  await shot(page, '07f-pause');
  await page.keyboard.press('Escape');
  await title(page);
  await expect(page.getByTestId('tx-continue')).toContainText('Chapter 1');
  await shot(page, '07g-continue');
  await page.getByTestId('tx-continue').click();
  await mode(page, 'command');
  await finish(page);
  await page.waitForTimeout(1800);
  await shot(page, '08-reward');
  await page.getByTestId('tx-exit').click();
  await read(page);
  await world(page);
  const log: string[] = ['reward-shot'];
  // quest: the relay logs
  await walkTo(page, 'npc:mira', 'tx-story');
  await page.keyboard.press('Escape');
  for (const part of ['log_a', 'log_b']) {
    await walkTo(page, `part:${part}`, 'tx-story');
    await page.keyboard.press('Escape');
  }
  // camp: equip, temper, buy, quests
  await page.keyboard.press('m');
  await expect(page.getByTestId('tx-campmenu')).toBeVisible();
  await page.getByTestId('tx-equip-wraps_apprentice').click();
  await expect(page.getByTestId('tx-slot-focus')).toContainText('Apprentice Wraps');
  await shot(page, '09-party');
  await page.getByTestId('tx-temper-focus').click();
  await expect(page.getByTestId('tx-slot-focus')).toContainText('+1');
  await page.getByTestId('tx-tab-camp').click();
  await expect(page.getByTestId('tx-rest')).toBeDisabled();
  await shot(page, '10-shop');
  await page.getByTestId('tx-tab-quests').click();
  await expect(page.getByTestId('tx-quest-q_logs')).toContainText('2 of 3');
  await shot(page, '11-quests');
  await page.getByTestId('tx-tab-archive').click();
  await shot(page, '12-archive');
  await page.getByTestId('tx-tab-options').click();
  await shot(page, '13-options');
  await page.keyboard.press('Escape');
  // through chapter one, then the third log from the guardian ring
  await advance(page, v => v.area === 'gloam' && v.goal === 'fight:warden', log);
  await world(page);
  await page.waitForTimeout(500);
  await shot(page, '14-warden-gate');
  await walkTo(page, 'part:log_c', 'tx-story');
  await page.keyboard.press('Escape');
  await walkTo(page, 'npc:mira', 'tx-story');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tx-found')).toBeVisible();
  await page.waitForTimeout(700);
  await shot(page, '15-found');
  await page.getByTestId('tx-found-ok').click();
  await walkTo(page, 'rest', 'tx-rested');
  await page.getByTestId('tx-rest-done').click();
  // a defeat wakes the party at the rest crystal with the story unmoved
  await walkTo(page, 'fight:warden', 'tx-plate');
  await page.getByTestId('tx-plate-fight').click();
  await fillParty(page);
  await page.getByTestId('tx-begin').click();
  await mode(page, 'command');
  const before = (await stored(page)).campaign.step;
  for (let i = 0; i < 80; i++) {
    const m = await page.evaluate(() => {
      const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
      for (const a of c.state.actors) if (a.side === 'hero' && !a.ko) a.hp = 1;
      if (c.mode === 'command') c.choose({ ability: 'guard' });
      return c.mode;
    });
    if (m === 'over') break;
    await page.waitForTimeout(250);
  }
  await expect(page.getByTestId('tx-wake')).toBeVisible({ timeout: 30000 });
  await shot(page, '16-defeat');
  await page.getByTestId('tx-wake').click();
  await world(page);
  expect((await stored(page)).campaign.step).toBe(before);
  expect((await stored(page)).session).toBeNull();
  const chapters = new Set<string>();
  await advance(page, () => false, log).catch(async e => {
    if (!(await has(page, 'tx-credits'))) throw e;
  });
  await page.waitForTimeout(1500);
  await shot(page, '20-credits');
  await page.getByTestId('tx-credits-done').click();
  await read(page, chapters);
  await world(page);
  await shot(page, '21-postgame');
  const end = await stored(page);
  expect(end.profile.cleared.void_sovereign).toBe(1);
  expect(Object.keys(end.profile.cleared).length).toBeGreaterThanOrEqual(19);
  expect(end.campaign.flags).toContain('credits');
  // postgame: an optional trial, and a rematch from the archive that moves nothing
  if (!end.profile.cleared.mirror_tyrant) {
    await travel(page, 'ashen');
    await read(page);
    await world(page);
    await fight(page, 'fight:mirror_tyrant');
    await page.getByTestId('tx-exit').click();
    await read(page);
  }
  await world(page);
  await page.keyboard.press('m');
  await page.getByTestId('tx-tab-archive').click();
  await page.getByTestId('tx-contract-patrol').click();
  await page.getByTestId('tx-plate-fight').click();
  await page.getByTestId('tx-begin').click();
  await mode(page, 'command');
  await finish(page);
  await page.getByTestId('tx-exit').click();
  await expect(page.getByTestId('tx-campmenu')).toBeVisible();
  const again = await stored(page);
  expect(again.profile.cleared.patrol).toBe(2);
  expect(again.campaign.step).toBe(end.campaign.step);
  console.log(
    'route',
    log.filter(x => x.startsWith('fight')).length,
    'shards',
    again.profile.shards,
    'milestones',
    again.profile.milestones.length,
  );
  expect(errors).toEqual([]);
});

for (const [w, h] of [
  [1920, 1080],
  [960, 540],
  [640, 360],
] as const)
  test(`campaign screens at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width: w, height: h });
    const errors = watch(page);
    await title(page);
    await shot(page, `size-title-${w}`);
    await page.waitForTimeout(700);
    await shot(page, `size-title-${w}`);
    await page.getByTestId('tx-newgame').click();
    await page.waitForTimeout(500);
    await shot(page, `size-newgame-${w}`);
    await page.getByTestId('tx-new-confirm').click();
    await page.waitForTimeout(1600);
    await shot(page, `size-story-${w}`);
    await read(page);
    await world(page);
    await page.waitForTimeout(1100);
    await shot(page, `size-world-${w}`);
    await page.keyboard.press('m');
    for (const tab of ['party', 'camp', 'archive', 'quests', 'codex', 'options']) {
      await page.getByTestId(`tx-tab-${tab}`).click();
      await page.waitForTimeout(250);
      await shot(page, `size-menu-${tab}-${w}`);
      expect(
        await page.evaluate(() => {
          const m = document.querySelector<HTMLElement>('.tm-camp-body')!;
          return m.scrollWidth - m.clientWidth;
        }),
        tab,
      ).toBeLessThanOrEqual(1);
    }
    await page.getByTestId('tx-menu-close').click();
    await walkTo(page, 'gate', 'tx-worldmap');
    await shot(page, `size-map-${w}`);
    await page.getByTestId('tx-area-gloam').click();
    await expect(page.getByTestId('tx-world')).toHaveAttribute('data-area', 'gloam');
    await read(page);
    await world(page);
    await walkTo(page, 'fight:patrol', 'tx-plate');
    await shot(page, `size-plate-${w}`);
    await page.getByTestId('tx-plate-fight').click();
    await page.getByTestId('tx-begin').click();
    await mode(page, 'command');
    await page.waitForTimeout(600);
    await shot(page, `size-battle-${w}`);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    await shot(page, `size-target-${w}`);
    await page.getByTestId('tx-pause').click();
    await page.waitForTimeout(600);
    await shot(page, `size-pause-${w}`);
    expect(errors).toEqual([]);
  });
