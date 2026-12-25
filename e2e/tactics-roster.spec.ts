import { test, expect, type Page } from '@playwright/test';
/** Every hero, every form, every command played in the real scene (stills in test-results/tx/roster), then whole three-hero battles through the real keys: party select, target selection, transformation, defeat and retry. */
type Actor = {
  id: string;
  defId: string;
  side: string;
  hp: number;
  maxHp: number;
  energy: number;
  drive: number;
  form: number;
  ko: boolean;
  cooldowns: Record<string, number>;
  brk: { cur: number; max: number } | null;
  statuses: { id: string }[];
  nextAct: number;
};
type Q = {
  ctl: {
    mode: string;
    paused: boolean;
    prompt: { elapsed: number; live: boolean; kinds: string[] } | null;
    result: { outcome: string } | null;
    choose: (c: { ability: string; target?: string; form?: number }) => string | null;
    abilities: () => { id: string; kind: string; target: string }[];
    state: { active: string | null; actors: Actor[] };
  };
};
const wait = (page: Page, m: string) =>
  page.waitForFunction(mm => (window as unknown as { __TX_QA__?: Q }).__TX_QA__?.ctl.mode === mm, m, { timeout: 90000 });
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('requestfailed', r => {
    const why = r.failure()?.errorText ?? '';
    if (!why.includes('ERR_ABORTED')) errors.push(`request failed ${r.url()} ${why}`);
  });
  page.on('response', r => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
};
async function open(page: Page, encounter: string, party: string[], opts: { training?: boolean; timing?: string; shot?: string } = {}) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  if (opts.training) await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${opts.timing ?? 'auto'}`).click();
  await page.getByTestId(`tx-card-${encounter}`).click();
  await expect(page.getByTestId('tx-partyselect')).toBeVisible();
  if (!party.includes('kai')) await page.getByTestId('tx-hero-kai').click();
  for (const h of party) if (h !== 'kai') await page.getByTestId(`tx-hero-${h}`).click();
  if (opts.shot) await page.screenshot({ path: opts.shot });
  await page.getByTestId('tx-begin').click();
  await wait(page, 'command');
}
const prep = (page: Page, form: number) =>
  page.evaluate(f => {
    const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
    for (const a of c.state.actors) {
      if (a.side === 'hero') {
        a.hp = a.maxHp = 1e6;
        a.energy = 100;
        a.cooldowns = {};
        a.drive = 100;
        if (f && a.form) (a as unknown as { formLeft: number }).formLeft = 9;
      } else {
        a.hp = a.maxHp = 1e6;
        if (a.brk) a.brk.cur = a.brk.max = 1e6;
        a.nextAct += 100000;
      }
    }
  }, form);
const clip = { x: 100, y: 130, width: 1100, height: 500 };

for (const [hero, forms] of [
  ['kai', 4],
  ['ren', 3],
  ['sora', 3],
  ['vex', 3],
] as const)
  test(`${hero}: every form and command plays in the scene`, async ({ page }) => {
    test.setTimeout(600000);
    const errors = watch(page);
    await open(page, 'patrol', [hero], { training: true });
    const shot = async (name: string, n: number) => {
      for (let i = 0; i < n; i++)
        await page.screenshot({
          path: `test-results/tx/roster/${name}-${String(i).padStart(2, '0')}.jpg`,
          type: 'jpeg',
          quality: 68,
          clip,
        });
    };
    const done: string[] = [];
    for (let form = 0; form < forms; form++) {
      if (form) {
        await wait(page, 'command');
        await prep(page, 0);
        expect(
          await page.evaluate(f => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose({ ability: 'transform', form: f }), form),
          `transform ${form}`,
        ).toBeNull();
        await shot(`${hero}-f${form}-transform`, 12);
        await wait(page, 'command');
        expect(await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors[0].form)).toBe(form);
      }
      const list = await page.evaluate(() =>
        (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl
          .abilities()
          .filter(a => a.kind === 'attack' || a.kind === 'technique' || a.kind === 'signature')
          .map(a => ({ id: a.id, target: a.target })),
      );
      expect(list.length).toBe(form ? 5 : 4);
      for (const ab of list) {
        await wait(page, 'command');
        await prep(page, form);
        await page.waitForTimeout(120);
        const target = ab.target === 'ally' ? 'h0' : ab.target === 'all' || ab.target === 'self' ? undefined : 'e1';
        const err = await page.evaluate(
          ([a, t]) => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose({ ability: a!, target: t ?? undefined }),
          [ab.id, target ?? null] as const,
        );
        expect(err, ab.id).toBeNull();
        await shot(ab.id, 12);
        done.push(ab.id);
      }
      if (form) {
        await wait(page, 'command');
        await prep(page, form);
        expect(await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose({ ability: 'revert' }))).toBeNull();
      }
    }
    await wait(page, 'command');
    expect(done.length).toBe(4 + (forms - 1) * 5);
    expect(errors).toEqual([]);
  });

/** Drives the whole party with keys only: dodges and strikes on time, transforms when ready, uses techniques. */
async function playKeys(page: Page, shots: boolean, limit = 60000) {
  const seen = new Set<string>();
  let turn = 0,
    lastKey = '';
  for (let i = 0; i < limit; i++) {
    const s = await page.evaluate(() => {
      const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl,
        a = c.state.active ? c.state.actors.find(x => x.id === c.state.active)! : null;
      return {
        mode: c.mode,
        el: c.prompt?.elapsed ?? 0,
        live: !!c.prompt?.live,
        kinds: c.prompt?.kinds ?? [],
        hero: a?.defId ?? '',
        form: a?.form ?? 0,
        drive: a?.drive ?? 0,
        energy: a?.energy ?? 0,
        seq: (c.state as unknown as { actionSeq: number }).actionSeq,
        outcome: c.result?.outcome,
      };
    });
    if (s.mode === 'over') return { ...s, seen, turn };
    if (s.mode === 'reaction' && s.live && s.el >= 275) {
      await page.keyboard.press(s.kinds.includes('parry') && turn % 3 === 0 ? 'f' : 'Space');
      await page.waitForTimeout(40);
      continue;
    }
    if (s.mode === 'timing' && s.el >= 495) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(40);
      continue;
    }
    if (s.mode === 'command') {
      const key = `${s.seq}:${s.hero}`;
      if (key === lastKey) {
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        if (await page.getByTestId('tx-pausemenu').count()) await page.keyboard.press('Escape');
        await page.keyboard.press('1');
        await page.waitForTimeout(80);
        if (await page.getByTestId('tx-targets').count()) await page.keyboard.press('Enter');
        await page.waitForTimeout(60);
        continue;
      }
      lastKey = key;
      turn++;
      await page.waitForTimeout(60);
      const first = !seen.has(s.hero);
      seen.add(s.hero);
      if (shots && first) await page.screenshot({ path: `test-results/tx/party/command-${s.hero}.png` });
      if (s.form === 0 && s.drive >= 100) {
        await page.keyboard.press('5');
        await page.waitForTimeout(120);
        if (shots && !seen.has('forms')) {
          seen.add('forms');
          await page.screenshot({ path: 'test-results/tx/party/forms.png' });
        }
        await page.keyboard.press('Enter');
        if (shots && !seen.has('transform')) {
          seen.add('transform');
          await page.waitForTimeout(900);
          await page.screenshot({ path: 'test-results/tx/party/transform.png' });
        }
        continue;
      }
      if (turn % 2 === 0 && s.energy >= 30) {
        await page.keyboard.press('2');
        await page.waitForTimeout(80);
        for (let k = 0; k < turn % 3; k++) await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
      } else await page.keyboard.press('1');
      await page.waitForTimeout(90);
      if (await page.getByTestId('tx-targets').count()) {
        if (shots && !seen.has('target')) {
          seen.add('target');
          await page.screenshot({ path: 'test-results/tx/party/target.png' });
        }
        await page.keyboard.press('Enter');
      }
      continue;
    }
    if (shots && s.mode === 'reaction' && s.live && !seen.has('react')) {
      seen.add('react');
      await page.screenshot({ path: 'test-results/tx/party/reaction.png' });
    }
    await page.waitForTimeout(12);
  }
  throw new Error('battle did not finish');
}
for (const [name, encounter, party] of [
  ['patrol', 'patrol', ['kai', 'sora', 'vex']],
  ['warden', 'warden', ['ren', 'vex', 'sora']],
] as const)
  test(`three heroes, ${name}: a full battle by keyboard with timed prompts`, async ({ page }) => {
    test.setTimeout(600000);
    const errors = watch(page);
    await open(page, encounter, [...party], {
      timing: 'standard',
      training: name === 'warden',
      shot: `test-results/tx/party/select-${name}.png`,
    });
    await expect(page.locator('[data-testid^="tx-party-h"]')).toHaveCount(3);
    await page.screenshot({ path: `test-results/tx/party/${name}-start.png` });
    const r = await playKeys(page, name === 'patrol');
    for (const h of party) expect(r.seen.has(h), h).toBe(true);
    await expect(page.getByTestId('tx-results')).toBeVisible();
    await page.screenshot({ path: `test-results/tx/party/${name}-results.png` });
    await page.getByTestId('tx-retry').click();
    await wait(page, 'command');
    await expect(page.locator('[data-testid^="tx-party-h"]')).toHaveCount(3);
    expect(errors).toEqual([]);
  });

test('party knock-outs and defeat, retry, and a battle resumed with its party', async ({ page }) => {
  test.setTimeout(240000);
  const errors = watch(page);
  await open(page, 'warden', ['kai', 'ren']);
  await page.evaluate(() => {
    const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
    for (const a of c.state.actors) if (a.side === 'hero') a.hp = 1;
  });
  let shot = false;
  for (let i = 0; i < 200; i++) {
    const m = await page.evaluate(() => {
      const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
      return { mode: c.mode, down: c.state.actors.filter(a => a.side === 'hero' && a.ko).length };
    });
    if (m.mode === 'over') break;
    if (m.down === 1 && m.mode === 'command' && !shot) {
      shot = true;
      await page.screenshot({ path: 'test-results/tx/party/one-down.png' });
    }
    if (m.mode === 'command') await page.keyboard.press('3');
    await page.waitForTimeout(150);
  }
  await expect(page.getByTestId('tx-results')).toContainText('Defeat');
  await page.screenshot({ path: 'test-results/tx/party/defeat.png' });
  await page.getByTestId('tx-retry').click();
  await wait(page, 'command');
  await expect(page.locator('[data-testid^="tx-party-h"]')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await page.getByTestId('tx-tomenu').click();
  await page.getByTestId('tx-resume-battle').click();
  await wait(page, 'command');
  await expect(page.locator('[data-testid^="tx-party-h"]')).toHaveCount(2);
  expect(errors).toEqual([]);
});
for (const [w, h] of [
  [1920, 1080],
  [960, 540],
  [640, 360],
] as const)
  test(`party select and a three-hero HUD at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(180000);
    const errors = watch(page);
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?qa=1');
    await page.getByTestId('tactics-button').click();
    await page.getByTestId('tx-tab-practice').click();
    await page.getByTestId('tx-card-patrol').click();
    await page.getByTestId('tx-hero-sora').click();
    await page.getByTestId('tx-hero-vex').click();
    await page.getByTestId('tx-formtab-1').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/tx/party/select-${w}.png` });
    await expect(page.getByTestId('tx-begin')).toBeInViewport();
    await page.getByTestId('tx-begin').click();
    await wait(page, 'command');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/tx/party/battle-${w}.png` });
    await page.keyboard.press('2');
    await page.waitForTimeout(250);
    await page.screenshot({ path: `test-results/tx/party/techs-${w}.png` });
    expect(errors).toEqual([]);
  });
