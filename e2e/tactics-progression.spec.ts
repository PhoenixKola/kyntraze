import { test, expect, type Page } from '@playwright/test';
/** B42 in the real app: the contract loop (win, rewards, level, equip, buy and use, unlock, link, suspend and resume) and every Ultimate and team technique in the scene. Stills in test-results/tx/progression. */
type Actor = { id: string; defId: string; side: string; hp: number; maxHp: number; energy: number; drive: number; od: number; ult: number; form: number; ko: boolean; nextAct: number; famCd: number; brk: { cur: number; max: number } | null; cooldowns: Record<string, number> };
type Spr = { x: number; y: number; visible: boolean; alpha: number; angle: number; texture: { key: string } };
type Q = { ctl: { mode: string; prompt: unknown; result: { outcome: string } | null; choose: (c: { ability: string; target?: string; form?: number }) => string | null; state: { active: string | null; link: number; items: Record<string, number>; actors: Actor[] } }; game: { scene: { scenes: { heroes?: Map<string, { spr: Spr; bx: number; by: number }> }[] } } };
const wait = (page: Page, m: string) => page.waitForFunction(mm => (window as unknown as { __TX_QA__?: Q }).__TX_QA__?.ctl.mode === mm, m, { timeout: 90000 });
const watch = (page: Page) => { const errors: string[] = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); }); return errors; };
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/tx/progression/${name}.png` });
const shards = async (page: Page) => Number(await page.getByTestId('tx-shards').textContent());
async function enter(page: Page, timing = 'auto') { await page.goto('/?qa=1'); await page.getByTestId('tactics-button').click(); await expect(page.getByTestId('tx-menu')).toBeVisible(); await page.getByTestId('tx-opt-timing').selectOption(timing); }
/** finishes the battle quickly: every foe at 1 HP, the heroes keep attacking */
async function finish(page: Page) {
  for (let i = 0; i < 120; i++) {
    const mode = await page.evaluate(() => { const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl; if (c.mode === 'command') { for (const a of c.state.actors) { if (a.side === 'enemy') { a.hp = 1; if (a.brk) a.brk.cur = a.brk.max; } else if (!a.ko) a.hp = a.maxHp; } const me = c.state.actors.find(a => a.id === c.state.active)!; const foe = c.state.actors.find(a => a.side === 'enemy' && !a.ko && a.hp > 0)!; c.choose({ ability: `${me.defId}_attack${me.form}`, target: foe.id }); } return c.mode; });
    if (mode === 'over') break; await page.waitForTimeout(250);
  }
  await expect(page.getByTestId('tx-results')).toBeVisible({ timeout: 30000 });
}

test('contract loop: win, level, equip, buy, rest, unlock, link, suspend and resume, claim once', async ({ page }) => {
  test.setTimeout(420000); await page.setViewportSize({ width: 1280, height: 720 }); const errors = watch(page); await enter(page);
  await expect(page.getByTestId('tx-contract-patrol')).toBeEnabled(); await expect(page.getByTestId('tx-contract-gloam_elite')).toBeDisabled(); await shot(page, '01-contracts'); expect(await shards(page)).toBe(120);
  await page.getByTestId('tx-contract-patrol').click(); await page.getByTestId('tx-hero-ren').click(); await expect(page.getByTestId('tx-unlock')).toContainText('Always available'); await page.getByTestId('tx-formtab-1').click(); await expect(page.getByTestId('tx-unlock')).toContainText('Locked'); await shot(page, '02-party');
  await page.getByTestId('tx-begin').click(); await wait(page, 'command'); await page.waitForTimeout(400); await shot(page, '03-battle');
  const start = await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors.filter(a => a.side === 'hero').map(a => [a.defId, a.maxHp, a.form])); expect(start).toEqual([['kai', 500, 0], ['ren', 560, 0]]);
  await finish(page); await expect(page.getByTestId('tx-rewards')).toBeVisible(); await expect(page.getByTestId('tx-grants')).toContainText('First Ignition'); await expect(page.getByTestId('tx-loot-wraps_apprentice')).toBeVisible(); await page.waitForTimeout(1800); await shot(page, '04-rewards');
  await page.getByTestId('tx-exit').click(); await expect(page.getByTestId('tx-contract-gloam_elite')).toBeEnabled(); expect(await shards(page)).toBe(190);
  // party: level, equip, compare
  await page.getByTestId('tx-tab-party').click(); await expect(page.getByTestId('tx-level')).toHaveText('Level 2'); await expect(page.getByTestId('tx-path')).toContainText('AWAKENED');
  await page.getByTestId('tx-equip-wraps_apprentice').hover(); await expect(page.locator('.tx-sheet dd em').first()).toBeVisible(); await shot(page, '05-compare'); await page.getByTestId('tx-equip-wraps_apprentice').click(); await expect(page.getByTestId('tx-slot-focus')).toContainText('Apprentice Wraps');
  await page.getByTestId('tx-slot-armor').click(); await page.getByTestId('tx-equip-travel_vest').click(); await page.getByTestId('tx-slot-charm').click(); await page.getByTestId('tx-equip-spark_charm').click(); await shot(page, '06-equipped');
  // camp: buy, sell stays closed for worn gear, rest
  await page.getByTestId('tx-tab-camp').click(); await page.getByTestId('tx-buy-vial').click(); await expect(page.getByTestId('tx-have-vial')).toContainText('×2'); expect(await shards(page)).toBe(145); await shot(page, '07-camp');
  if (await page.getByTestId('tx-rest').isEnabled()) await page.getByTestId('tx-rest').click(); await expect(page.getByTestId('tx-rest')).toBeDisabled();
  // persisted across a reload
  await enter(page); expect(await shards(page)).toBe(145); await page.getByTestId('tx-tab-party').click(); await expect(page.getByTestId('tx-slot-focus')).toContainText('Apprentice Wraps');
  await page.getByTestId('tx-tab-contracts').click(); await page.getByTestId('tx-contract-gloam_elite').click(); await page.getByTestId('tx-begin').click(); await wait(page, 'command'); await page.waitForTimeout(400);
  const geared = await page.evaluate(() => { const s = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state; return { hp: s.actors[0].maxHp, energy: s.actors[0].energy, items: s.items }; }); expect(geared).toEqual({ hp: 567, energy: 80, items: { draught: 3, vial: 2 } });
  // the awakened form, a supply and a link
  await page.evaluate(() => { const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl; for (const a of c.state.actors) { a.hp = a.maxHp = 1e6; if (a.side === 'enemy') a.nextAct += 100000; else { a.drive = 100; } } c.state.active = 'h0'; });
  expect(await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose({ ability: 'transform', form: 1 }))).toBeNull(); await page.waitForTimeout(600); await wait(page, 'command');
  await page.keyboard.press('2'); await page.waitForTimeout(250); await shot(page, '08-techs'); await page.keyboard.press('Escape');
  await page.getByTestId('tx-cmd-items').click(); await shot(page, '09-items'); await page.getByTestId('tx-use-item_draught').click(); await page.waitForTimeout(150); if (await page.getByTestId('tx-targets').count()) await page.keyboard.press('Enter'); await page.waitForTimeout(500); await shot(page, '10-item-use'); await wait(page, 'command');
  expect(await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.items.draught)).toBe(2);
  await page.evaluate(() => { const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl; c.state.link = 100; for (const a of c.state.actors) if (a.side === 'enemy') { a.hp = a.maxHp = 1e6; if (a.nextAct < 100000) a.nextAct += 100000; } }); await page.keyboard.press('Escape'); if (await page.getByTestId('tx-pausemenu').count()) await page.keyboard.press('Escape');
  await page.evaluate(() => { (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose({ ability: 'guard' }); }); await page.waitForTimeout(300); await wait(page, 'command');
  await page.getByTestId('tx-cmd-link').click(); await shot(page, '11-links'); await page.getByTestId('tx-use-link_kai_ren').click(); await page.waitForTimeout(150); if (await page.getByTestId('tx-targets').count()) await page.keyboard.press('Enter'); await page.waitForTimeout(900); await shot(page, '12-link'); await wait(page, 'command');
  expect(await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.link)).toBeLessThan(100);
  // suspend, buy meanwhile, resume: the battle keeps its bag, the purchase is kept
  await page.keyboard.press('Escape'); if (!(await page.getByTestId('tx-pausemenu').count())) await page.keyboard.press('Escape'); await page.getByTestId('tx-leave').click(); await expect(page.getByTestId('tx-resume-battle')).toBeVisible();
  await page.getByTestId('tx-tab-camp').click(); await expect(page.getByTestId('tx-have-draught')).toContainText('×2'); await page.getByTestId('tx-buy-draught').click(); await expect(page.getByTestId('tx-have-draught')).toContainText('×3');
  await page.getByTestId('tx-resume-battle').click(); await wait(page, 'command'); expect(await page.evaluate(() => { const s = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state; return [s.items.draught, s.actors[0].form]; })).toEqual([2, 1]);
  await finish(page); await page.waitForTimeout(1500); await shot(page, '13-rewards-elite'); await expect(page.getByTestId('tx-loot-shard_plate')).toBeVisible(); await page.getByTestId('tx-exit').click();
  await page.getByTestId('tx-tab-camp').click(); await expect(page.getByTestId('tx-have-draught')).toContainText('×3'); await expect(page.getByTestId('tx-resume-battle')).toHaveCount(0); expect(errors).toEqual([]);
});

const ARTS: [party: string[], moves: [hero: string, ability: string][]][] = [
  [['kai', 'ren', 'sora'], [['kai', 'ult_kai'], ['ren', 'ult_ren'], ['sora', 'ult_sora'], ['kai', 'link_kai_ren'], ['sora', 'link_kai_sora'], ['ren', 'link_ren_sora'], ['kai', 'trio_kai_ren_sora']]],
  [['ren', 'sora', 'vex'], [['vex', 'ult_vex'], ['vex', 'link_ren_vex'], ['sora', 'link_sora_vex'], ['ren', 'trio_ren_sora_vex']]],
  [['kai', 'vex'], [['vex', 'link_kai_vex']]],
];
for (const [party, moves] of ARTS) test(`arts in the scene: ${party.join(' + ')}`, async ({ page }) => {
  test.setTimeout(420000); await page.setViewportSize({ width: 1280, height: 720 }); const errors = watch(page); await enter(page); await page.getByTestId('tx-tab-practice').click(); await page.getByTestId('tx-opt-training').check(); await page.getByTestId('tx-card-patrol').click();
  if (!party.includes('kai')) await page.getByTestId('tx-hero-kai').click(); for (const h of party) if (h !== 'kai') await page.getByTestId(`tx-hero-${h}`).click(); await page.getByTestId('tx-begin').click(); await wait(page, 'command');
  for (const [hero, ability] of moves) {
    await wait(page, 'command'); await page.waitForTimeout(300);
    const err = await page.evaluate(([h, a]) => { const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl, s = c.state; for (const x of s.actors) { x.hp = x.maxHp = 1e6; if (x.side === 'enemy') { x.nextAct = 1e9; if (x.brk) x.brk.cur = x.brk.max = 1e6; } else { x.ult = 100; x.nextAct = 0; x.famCd = 9; } } s.link = 100; const me = s.actors.find(x => x.defId === h)!; s.active = me.id; const foe = s.actors.find(x => x.side === 'enemy')!; return c.choose({ ability: a!, target: ['ult_kai', 'ult_sora', 'link_kai_sora', 'link_ren_sora', 'link_sora_vex', 'trio_kai_ren_sora'].includes(a!) ? undefined : foe.id }); }, [hero, ability] as const); expect(err, ability).toBeNull();
    const t0 = Date.now(); let i = 0; while (Date.now() - t0 < 40000) { await page.screenshot({ path: `test-results/tx/progression/arts-${ability}-${String(i++).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 66 }); if (i > 5 && await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.mode === 'command')) break; await page.waitForTimeout(110); }
    await wait(page, 'command'); await page.waitForTimeout(500);
    const rest = await page.evaluate(() => [...(window as unknown as { __TX_QA__: Q }).__TX_QA__.game.scene.scenes.find(s => s.heroes)!.heroes!.values()].map(h => ({ dx: Math.round(h.spr.x - h.bx), dy: Math.round(h.spr.y - h.by), visible: h.spr.visible, alpha: h.spr.alpha, angle: h.spr.angle })));
    for (const r of rest) expect(r, ability).toEqual({ dx: 0, dy: 0, visible: true, alpha: 1, angle: 0 });
  }
  expect(errors).toEqual([]);
});

for (const [w, h] of [[1920, 1080], [960, 540], [640, 360]] as const) test(`hub screens at ${w}x${h}`, async ({ page }) => {
  test.setTimeout(120000); await page.setViewportSize({ width: w, height: h }); const errors = watch(page); await enter(page);
  for (const tab of ['contracts', 'party', 'camp', 'practice']) { await page.getByTestId(`tx-tab-${tab}`).click(); await page.waitForTimeout(500); await shot(page, `hub-${tab}-${w}`); const over = await page.evaluate(() => { const m = document.querySelector<HTMLElement>('[data-testid="tx-menu"]')!; return m.scrollWidth - m.clientWidth; }); expect(over, tab).toBeLessThanOrEqual(1); }
  await page.getByTestId('tx-tab-contracts').click(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight'); expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON'); expect(errors).toEqual([]);
});
