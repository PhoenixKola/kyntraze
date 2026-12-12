import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 Tactics review films. Labelled QA (?qa=1, Practice > training): survival and ready resources are arranged on the controller's state between commands; every action
   is a real command (ctl.choose) played by the real scene at Standard pace with auto timing. Stills every frame-ish into test-results/p04-<run>/tx-<set>/, plus a video.
   P04_TX=kai,ren,sora,vex,astra,arts,foes (default kai). */
type Actor = { id: string; defId: string; side: string; hp: number; maxHp: number; energy: number; drive: number; form: number; formLeft: number; cooldowns: Record<string, number>; nextAct: number; ult: number; famCd: number; od: number; brk: { cur: number; max: number } | null };
type Q = { ctl: { mode: string; prompt: { elapsed: number; live: boolean; kinds: string[] } | null; choose: (c: { ability: string; target?: string; form?: number }) => string | null; abilities: () => { id: string; target: string }[]; state: { active: string | null; link: number; actors: Actor[] } } };
const SETS = (process.env.P04_TX ?? 'kai').split(',').filter(Boolean);
const FORMS: Record<string, number> = { kai: 4, ren: 3, sora: 3, vex: 3, astra: 3 };
const ARTS: Record<string, [string[], [string, string][]]> = {
  'arts-a': [['kai', 'ren', 'sora'], [['kai', 'ult_kai'], ['ren', 'ult_ren'], ['sora', 'ult_sora'], ['kai', 'link_kai_ren'], ['sora', 'link_kai_sora'], ['ren', 'link_ren_sora'], ['kai', 'trio_kai_ren_sora']]],
  'arts-b': [['ren', 'sora', 'vex'], [['vex', 'ult_vex'], ['vex', 'link_ren_vex'], ['sora', 'link_sora_vex'], ['ren', 'trio_ren_sora_vex']]],
  'arts-c': [['kai', 'vex', 'astra'], [['vex', 'link_kai_vex'], ['astra', 'ult_astra'], ['astra', 'link_kai_astra'], ['vex', 'link_vex_astra']]],
  'arts-d': [['ren', 'sora', 'astra'], [['ren', 'link_ren_astra'], ['sora', 'link_sora_astra']]],
};
const NO_TARGET = new Set(['self', 'all', 'ally', 'fallen']);
const wait = (page: Page, m: string) => page.waitForFunction(mm => (window as unknown as { __TX_QA__?: Q }).__TX_QA__?.ctl.mode === mm, m, { timeout: 120000 });
async function open(page: Page, encounter: string, party: string[]) {
  await page.goto('/?qa=1'); await page.getByTestId('tactics-button').click(); await page.getByTestId('tx-tab-practice').click(); await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-opt-timing').click(); await page.getByTestId('tx-opt-timing-auto').click();
  await page.getByTestId(`tx-card-${encounter}`).click(); if (!party.includes('kai')) await page.getByTestId('tx-hero-kai').click(); for (const h of party) if (h !== 'kai') await page.getByTestId(`tx-hero-${h}`).click();
  await page.getByTestId('tx-begin').click(); await wait(page, 'command'); await page.waitForTimeout(1200);
}
/** everyone alive and ready; the chosen hero acts next; foes wait */
const ready = (page: Page, hero: string) => page.evaluate(h => { const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl, s = c.state; for (const a of s.actors) { a.hp = a.maxHp = 100000; if (a.side === 'hero') { a.energy = 100; a.cooldowns = {}; a.drive = 100; a.ult = 100; a.od = 100; a.famCd = 9; a.nextAct = 0; if (a.form) a.formLeft = 9; } else { if (a.brk) a.brk.cur = a.brk.max = 1e6; a.nextAct = 1e9; } } s.link = 100; s.active = s.actors.find(a => a.defId === h)!.id; }, hero);
async function cast(page: Page, hero: string, cmd: { ability: string; target?: string; form?: number }, marks: Record<string, number>, frame: () => number) {
  await wait(page, 'command'); await ready(page, hero); await page.waitForTimeout(350);
  marks[`${hero}:${cmd.ability}${cmd.form ?? ''}`] = frame();
  const err = await page.evaluate(({ NO, ...c }) => { const q = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl; const ab = q.abilities().find(a => a.id === c.ability); const foe = q.state.actors.find(a => a.side === 'enemy' && a.hp > 0)!; const me = q.state.actors.find(a => a.id === q.state.active)!; const t = c.target ?? (ab && NO.includes(ab.target) ? (ab.target === 'ally' ? me.id : undefined) : foe.id); return q.choose({ ...c, target: t }); }, { ...cmd, NO: [...NO_TARGET] });
  expect(err, cmd.ability).toBeNull(); await page.waitForTimeout(250); await wait(page, 'command');
}
async function film(page: Page, dir: string, act: (frame: () => number) => Promise<void>) {
  let i = 0, done = false; const loop = (async () => { while (!done) await page.screenshot({ path: `${dir}/f-${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 72 }); })();
  await act(() => i); done = true; await loop; return i;
}
for (const set of SETS) test(`tactics film: ${set}`, async ({ browser }) => {
  test.setTimeout(900_000); const dir = `${p04RunDir()}/tx-${set}`; mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } }); const page = await ctx.newPage();
  const errors: string[] = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const marks: Record<string, number> = {};
  const n = await film(page, dir, async frame => {
    if (FORMS[set]) {
      const party = [set]; await open(page, 'patrol', party);
      for (let f = 0; f < FORMS[set]; f++) {
        if (f) await cast(page, set, { ability: 'transform', form: f }, marks, frame);
        await ready(page, set);
        const kit = await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.abilities().map(a => a.id).filter(id => !['transform', 'revert', 'overdrive'].includes(id)));
        for (const id of kit) await cast(page, set, { ability: id }, marks, frame);
        if (f) { await cast(page, set, { ability: 'overdrive' }, marks, frame); await cast(page, set, { ability: kit[0] }, marks, frame); await cast(page, set, { ability: 'revert' }, marks, frame); }
      }
    } else if (ARTS[set]) {
      const [party, moves] = ARTS[set]; await open(page, 'patrol', party);
      for (const [h, a] of moves) await cast(page, h, { ability: a }, marks, frame);
    } else if (set === 'foes') {
      for (const enc of ['patrol', 'warden']) {
        await open(page, enc, ['kai', 'ren']);
        for (let k = 0; k < 6; k++) {
          await wait(page, 'command');
          await page.evaluate(() => { const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl, s = c.state; for (const a of s.actors) { a.hp = a.maxHp = 100000; if (a.side === 'enemy' && a.brk) a.brk.cur = a.brk.max = 1e6; } c.choose({ ability: 'guard' }); });
          await page.waitForTimeout(200);
        }
      }
    }
    await page.waitForTimeout(800);
  });
  report(`tx-${set}.json`, { frames: n, marks, errors });
  const v = page.video(); await ctx.close(); await v?.saveAs(`${dir}/${set}.webm`); await v?.delete();
  expect(errors).toEqual([]);
});
