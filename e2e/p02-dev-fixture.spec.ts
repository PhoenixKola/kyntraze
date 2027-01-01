import { test, expect, type Page } from '@playwright/test';
import { p02RunDir, report } from './p02-run';
/* P02 E: the synthetic TEST-ONLY hero through the real production app, composed by the dev-only harness (harness/fixture.html: the shipped five plus
   the fixture, installed through the public extension points). Real scenes, real input at normal speed. Labelled QA use: ?qa=1&ascend=1 opens the
   transformations; window.__KYNT_QA__ is only READ except where a line says "labelled". */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 1280, height: 720 } });
type QA = { sim: () => any };
const H = 'fixture-hero';
const errs = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x =>
    e.push(
      String(x.stack ?? x)
        .split('\n')
        .slice(0, 4)
        .join(' | '),
    ),
  );
  page.on('console', m => {
    if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) e.push(m.text());
  });
  return e;
};
const missing = (page: Page) => {
  const m: string[] = [];
  page.on('console', x => {
    if (/__MISSING|texture .* not found|Failed to process file/i.test(x.text())) m.push(x.text());
  });
  page.on('response', r => {
    const ty = r.request().resourceType(),
      ct = r.headers()['content-type'] ?? '';
    if (r.status() >= 400 || (ty === 'image' && r.status() !== 304 && !ct.startsWith('image/'))) m.push(`${r.status()} ${ct} ${r.url()}`);
  });
  page.on('requestfailed', r => m.push(`failed ${r.url()}`));
  return m;
}; /* a dev server answers an unknown file with its HTML page: an image request that gets HTML is missing art */
const shot = (page: Page, name: string) => page.screenshot({ path: `${p02RunDir()}/fixture-${name}.png` });
const read = <T>(page: Page, body: string) => page.evaluate(`(() => { const s = window.__KYNT_QA__.sim(); ${body} })()`) as Promise<T>;
async function offers(page: Page) {
  for (let i = 0; i < 8; i++) {
    if (
      !(await page
        .getByTestId('level-up')
        .isVisible()
        .catch(() => false))
    )
      return;
    await page
      .locator('[data-testid^="upgrade-"]')
      .first()
      .click({ timeout: 5000 })
      .catch(() => undefined);
    await page.waitForTimeout(400);
  }
}

test('Rush: the fixture hero is picked in the real hero select, plays its own kit, transforms through both forms, its companion assists, fuses and returns', async ({
  page,
}) => {
  const e = errs(page),
    miss = missing(page);
  await page.goto(`/harness/fixture.html?seed=41&qa=1&hero=fixture-hero&ascend=1`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByTestId(`hero-card-${H}`)).toBeVisible();
  await page.getByTestId(`hero-card-${H}`).click();
  await shot(page, 'rush-select');
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: QA }).__KYNT_QA__));
  await page.waitForTimeout(1500);
  expect(await read<string>(page, 'return s.hero;')).toBe(H);
  await page.evaluate(() => {
    const s = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim();
    s.player.maxHp = s.player.hp = 1e5;
  }); // labelled: survival for the clip
  const t0 = await read<number>(page, 'return s.kills;');
  for (let i = 0; i < 10; i++) {
    await offers(page);
    await page.keyboard.down(['KeyW', 'KeyD', 'KeyS', 'KeyA'][i % 4]);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(500);
    await page.keyboard.up(['KeyW', 'KeyD', 'KeyS', 'KeyA'][i % 4]);
  }
  await shot(page, 'rush-combat');
  if (e.length) console.log('PAGE ERRORS', e.slice(0, 5));
  const k1 = await read<number>(page, 'return s.kills;');
  expect(k1).toBeGreaterThan(t0);
  const famStrikes = await read<number>(page, 'return s.fam ? 1 : 0;');
  expect(famStrikes).toBe(1);
  const forms: number[] = [];
  for (const f of [1, 2]) {
    if (f === 2) {
      // a form can only be chosen from the base form, after its cooldown: end form 1 (labelled: Drive nearly drained) and wait the cooldown out in real time
      await page.evaluate(() => {
        (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player.drive = 0.01;
      });
      await page.waitForFunction(
        () => {
          const p = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player;
          return p.form === 0 && p.formCooldown <= 0;
        },
        undefined,
        { timeout: 40_000, polling: 250 },
      );
    }
    await page.evaluate(() => {
      (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player.drive = 100;
    }); // labelled: Drive filled instead of earned
    for (let a = 0; a < 3; a++) {
      await offers(page);
      await page.keyboard.press('KeyF');
      await page.waitForTimeout(400);
      await page.keyboard.press(`Digit${f}`);
      await page.waitForTimeout(3500);
      if ((await read<number>(page, 'return s.player.form;')) === f) break;
    }
    forms.push(await read<number>(page, 'return s.player.form;'));
    await shot(page, `rush-form${f}`);
  }
  expect(forms).toEqual([1, 2]);
  // fusion: the Overdrive meter is labelled-filled, G starts it on the real input path; the companion merges, is gone while fused, and reforms after
  await page.evaluate(() => {
    (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player.odMeter = 100;
  });
  await offers(page);
  await page.keyboard.press('KeyG');
  await page.waitForTimeout(700);
  const fused = await read<{ odT: number; fam: string }>(page, 'return { odT: s.player.odT, fam: s.fam ? s.fam.mode : "none" };');
  await shot(page, 'rush-fusion');
  expect(fused.odT).toBeGreaterThan(0);
  expect(['merge', 'gone']).toContain(fused.fam);
  let reformed = false;
  for (let i = 0; i < 80 && !reformed; i++) {
    await offers(page);
    reformed = await read<boolean>(page, 'return s.player.odT <= 0 && !!s.fam && !["merge", "gone"].includes(s.fam.mode);');
    if (!reformed) await page.waitForTimeout(250);
  }
  expect(reformed).toBe(true);
  const back = await read<string>(page, 'return s.fam.mode;');
  await page.waitForTimeout(800);
  await shot(page, 'rush-reform');
  report(`fixture-rush.json`, { hero: H, kills: k1, forms, fused, back, errors: e, missing: miss });
  expect(e).toEqual([]);
  expect(miss).toEqual([]);
});

const city = (page: Page) => page.waitForSelector('[data-testid=nexus-city][data-ready="1"]', { timeout: 30000 });
const nx = <T>(page: Page, body: string) => page.evaluate(`(() => { const n = window.__nexus; ${body} })()`) as Promise<T>;
test('Nexus: the fixture is chosen in the real avatar picker, walks with its follower, interacts with a portal, enters a game and returns', async ({
  page,
}) => {
  const e = errs(page),
    miss = missing(page);
  await page.goto('/harness/fixture.html?qa=1');
  await page.getByTestId('nexus-city-button').click();
  await city(page);
  await page.waitForTimeout(1300);
  if (await page.getByTestId('dialogue').count()) await page.keyboard.press('Escape');
  await page.keyboard.press('c');
  await expect(page.getByTestId('avatar-picker')).toBeVisible();
  await shot(page, 'nexus-picker');
  const card = page.getByTestId(`avatar-${H}`);
  if (!(await card.isVisible().catch(() => false))) await page.getByTestId('avatar-next').click();
  await card.click();
  await expect(card).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('avatar-done').click();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('hud-avatar')).toContainText('fixture', { ignoreCase: true });
  const a = await nx<{ pos: [number, number] }>(page, 'return n.state();');
  await page.keyboard.down('d');
  await page.waitForTimeout(900);
  await page.keyboard.up('d');
  const b = await nx<{ pos: [number, number]; face: string }>(page, 'return n.state();');
  expect(b.pos[0] - a.pos[0]).toBeGreaterThan(60);
  expect(b.face).toBe('east');
  await shot(page, 'nexus-walk');
  await page.evaluate(() => (window as unknown as { __nexus: NexusHook }).__nexus.goto('tactics', 'from_plaza'));
  await city(page);
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const r = (window as unknown as { __nexus: NexusHook }).__nexus.rt;
    r.avatar.pos = [r.current.portal.spot[0], r.current.portal.spot[1] + 6];
  });
  await page.waitForTimeout(400);
  await page.keyboard.press('e');
  await expect(page.getByTestId('launch-panel')).toBeVisible();
  await shot(page, 'nexus-portal');
  await page.getByTestId('launch-primary').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible({ timeout: 20000 });
  await page.getByTestId('tx-back').click();
  await city(page);
  await page.waitForTimeout(900);
  const back = await nx<{ space: string }>(page, 'return n.state();');
  expect(back.space).toBe('tactics');
  await expect(page.getByTestId('hud-avatar')).toContainText('fixture', { ignoreCase: true });
  await shot(page, 'nexus-return');
  const prof = await page.evaluate(() => JSON.parse(localStorage.getItem('kyntraze-nexus-v1-qa') ?? 'null'));
  expect(prof.avatar).toBe(H);
  report('fixture-nexus.json', { avatar: prof.avatar, walked: b.pos[0] - a.pos[0], back, errors: e, missing: miss });
  expect(e).toEqual([]);
  expect(miss).toEqual([]);
});

type TxQ = {
  ctl: {
    mode: string;
    prompt: { elapsed: number; live: boolean; kind: string; kinds: string[] } | null;
    result: { outcome: string; turns: number } | null;
    state: {
      active: string | null;
      actors: {
        id: string;
        defId?: string;
        hp: number;
        ko: boolean;
        drive: number;
        energy: number;
        form: number;
        cooldowns: Record<string, number>;
      }[];
    };
  };
};
const tx = (page: Page) =>
  page.evaluate(() => {
    const c = (window as unknown as { __TX_QA__: TxQ }).__TX_QA__.ctl,
      a = c.state.active ? c.state.actors.find(x => x.id === c.state.active) : null;
    return {
      mode: c.mode,
      el: c.prompt?.elapsed ?? 0,
      live: !!c.prompt?.live,
      kinds: c.prompt?.kinds ?? [],
      drive: a?.drive ?? 0,
      energy: a?.energy ?? 0,
      form: a?.form ?? 0,
      active: a?.id ?? '',
      outcome: c.result?.outcome ?? null,
      forms: c.state.actors.filter(x => /fixture/.test(x.id)).map(x => x.form),
    };
  });
test('Tactics: the fixture joins the real party select, fights a practice battle by keys, transforms, and the battle settles', async ({
  page,
}) => {
  const e = errs(page),
    miss = missing(page);
  await page.goto('/harness/fixture.html?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible();
  await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-card-patrol').click();
  await page.waitForTimeout(800);
  await shot(page, 'tactics-card');
  await expect(page.getByTestId('tx-partyselect')).toBeVisible();
  await page.getByTestId(`tx-hero-${H}`).click();
  if ((await page.getByTestId('tx-hero-kai').getAttribute('aria-pressed')) === 'true') await page.getByTestId('tx-hero-kai').click();
  await shot(page, 'tactics-party');
  await page.getByTestId('tx-begin').click();
  await page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]', { timeout: 60000 }).catch(async x => {
    console.log('PAGE ERRORS', e.slice(0, 4), miss.slice(0, 6));
    await shot(page, 'tactics-stuck');
    throw x;
  });
  await expect(page.getByTestId('tx-party-h0')).toBeVisible();
  expect(
    await page.evaluate(() =>
      (window as unknown as { __TX_QA__: { ctl: { state: { actors: { id: string; defId: string }[] } } } }).__TX_QA__.ctl.state.actors
        .filter(a => a.id.startsWith('h'))
        .map(a => a.defId),
    ),
  ).toEqual([H]);
  await shot(page, 'tactics-battle');
  let transformed = false,
    last = '';
  for (let i = 0; i < 9000; i++) {
    const s = await tx(page);
    if (s.mode === 'over') break;
    if (s.mode === 'reaction' && s.live && s.el >= 275) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(40);
      continue;
    }
    if (s.mode === 'timing' && s.el >= 495) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(40);
      continue;
    }
    if (s.mode === 'command') {
      const key = `${s.active}:${s.form}:${Math.round(s.energy)}:${Math.round(s.drive)}:${i}`;
      if (key === last) {
        await page.waitForTimeout(20);
        continue;
      }
      last = key;
      if (s.form === 0 && s.drive >= 65 && !transformed) {
        await page.keyboard.press('5');
        const f = page.locator('[data-testid^="tx-form-"]').first();
        if (await f.isVisible().catch(() => false)) {
          await f.click();
          transformed = true;
          await page.waitForTimeout(1200);
          await shot(page, 'tactics-transform');
        }
        continue;
      }
      await page.keyboard.press('Backspace');
      if (s.energy >= 26) {
        await page.keyboard.press('q');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(60);
        if ((await tx(page)).mode !== 'command') continue;
        await page.keyboard.press('Backspace');
      }
      await page.keyboard.press('1');
      await page.waitForTimeout(60);
      continue;
    }
    await page.waitForTimeout(12);
  }
  const end = await tx(page);
  await expect(page.getByTestId('tx-results')).toBeVisible({ timeout: 20000 });
  await shot(page, 'tactics-result');
  report('fixture-tactics.json', { end, transformed, errors: e, missing: miss });
  expect(end.mode).toBe('over');
  expect(['won', 'lost']).toContain(end.outcome);
  expect(e).toEqual([]);
  expect(miss).toEqual([]);
});

/** plays a hand card into the first open slot, and a target if it asks */
async function deploy(page: Page, card: string): Promise<boolean> {
  const held = page.locator(`[data-testid="lg-hand-${card}"][data-playable="1"]`);
  if (!(await held.count())) return false;
  await held.first().click();
  await page.locator('[data-testid^="lg-slot-"]').first().click();
  if (await page.getByTestId('lg-confirm').isDisabled()) await page.locator('.lg-unit.targetable').first().click();
  await page.getByTestId('lg-confirm').click();
  return true;
}
test('Legends: the fixture deck is chosen in the real deck list, its champion is summoned, awakens to its top form, fuses with its familiar and the familiar returns', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const e = errs(page),
    miss = missing(page);
  page.on('console', m => {
    if (m.text().includes('[legends]')) e.push(m.text());
  });
  const ready = () =>
    page.waitForSelector('[data-testid="lg-duel"][data-ready="1"], [data-testid="lg-result"]', { timeout: 90000 }).catch(async x => {
      console.log(
        'STUCK',
        e.slice(0, 6),
        miss.slice(0, 6),
        await page.getByTestId('lg-duel').evaluate(d => Object.fromEntries([...d.attributes].map(a => [a.name, a.value]))),
      );
      throw x;
    });
  await page.goto('/harness/fixture.html?unlock=all&seed=11');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-opponent').click();
  await page.getByTestId('lg-opponent-sora').click();
  await page.getByTestId('lg-showcase').check();
  await page.getByTestId(`lg-deck-${H}`).scrollIntoViewIfNeeded();
  await shot(page, 'legends-decks');
  await page.getByTestId(`lg-deck-${H}`).click();
  await page.getByTestId('lg-start').click();
  await page.waitForTimeout(700);
  await page.getByTestId('lg-mulligan-ok').click();
  const champion = page.locator(`[data-testid^="lg-unit-0-"][data-card="${H}_champion"]`),
    fused = page.getByTestId('lg-fused-0'),
    forms: string[] = [];
  let merged = false,
    returned = false;
  for (let step = 0; step < 90 && !returned; step++) {
    await ready();
    if (await page.getByTestId('lg-result').count()) break;
    const form = (await champion.count()) ? ((await champion.getAttribute('data-form')) ?? '') : '';
    if (form && !forms.includes(form)) {
      forms.push(form);
      await shot(page, `legends-${form}`);
    }
    if (merged && !(await fused.count())) {
      returned = true;
      await page.waitForTimeout(600);
      await shot(page, 'legends-returned');
      break;
    }
    if ((await page.getByTestId('lg-duel').getAttribute('data-phase')) !== 'main') {
      await page.getByTestId((await page.getByTestId('lg-pass').count()) ? 'lg-pass' : 'lg-confirm').click();
      await page.waitForTimeout(250);
      continue;
    }
    if (!form && (await deploy(page, `${H}_champion`))) continue;
    if (
      form &&
      !merged &&
      !(await page.locator(`[data-testid^="lg-unit-0-"][data-card="${H}_beast"]`).count()) &&
      (await deploy(page, `${H}_beast`))
    )
      continue;
    if (await page.getByTestId('lg-awaken').count()) {
      await page.keyboard.press('w');
      await page.getByTestId('lg-confirm').click();
      await page.waitForTimeout(1000);
      continue;
    }
    if (await page.getByTestId('lg-fuse').count()) {
      await page.getByTestId('lg-fuse').click();
      await page.getByTestId('lg-confirm').click();
      merged = true;
      await page.waitForTimeout(700);
      await ready();
      await expect(fused).toBeVisible();
      await shot(page, 'legends-merged');
      continue;
    }
    await page.getByTestId('lg-pass').click();
    await page.waitForTimeout(250);
  }
  report('fixture-legends.json', { forms, merged, returned, errors: e, missing: miss });
  expect(forms).toEqual(expect.arrayContaining([`${H}_f1`, `${H}_f2`, `${H}_od`]));
  expect(merged).toBe(true);
  expect(returned).toBe(true);
  await expect(champion).toHaveAttribute('data-form', `${H}_f2`);
  expect(e).toEqual([]);
  expect(miss).toEqual([]);
});

test('Convergence: the fixture hero and its companion are bought from the real shop, fielded, fight real rounds, transform, merge and reform', async ({
  page,
}) => {
  test.setTimeout(420_000);
  const e = errs(page),
    miss = missing(page);
  const cv = (code: string) =>
    page.evaluate(async c => {
      const h = (window as unknown as { __CV_MATCH__: { match: unknown; refresh: () => void } }).__CV_MATCH__;
      const r = new Function('m', `return (${c})(m)`)(h.match);
      h.refresh();
      return r;
    }, code);
  await page.goto('/harness/fixture.html?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor();
  await page.getByTestId('cv-play').click();
  await page.getByTestId('cv-start').click();
  await page.getByTestId('cv-trial').waitFor();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 15000 });
  await cv(`m => { const s = m.seats[0]; s.aether = 40; s.shop = ['${H}', 'fixture-sprite', 'lancer', 'cantor', 'scribe']; }`); // labelled: the shop is forced to offer the test pair
  await page.getByTestId('cv-offer-0').click();
  await page.waitForTimeout(200);
  await page.getByTestId('cv-bench-0').locator('button').click();
  await page.getByTestId('cv-cell-45').click();
  await page.getByTestId('cv-offer-1').click();
  await page.waitForTimeout(200);
  await page.getByTestId('cv-bench-0').locator('button').click();
  await page.getByTestId('cv-cell-46').click();
  await page.waitForTimeout(800);
  await shot(page, 'convergence-placed');
  expect(await cv(`m => Object.values(m.seats[0].board).map(u => m.seats[0].pieces[u].def).sort()`)).toEqual(['fixture-sprite', H].sort());
  await cv(`m => { for (const u of Object.values(m.seats[0].board)) m.seats[0].pieces[u].rank = 3; }`); // labelled: rank 3, so the pair lives long enough to fill its Bond
  await page.evaluate(() => {
    const w = window as unknown as {
      __CV_QA__: { scene: { play: (...a: unknown[]) => unknown } };
      __cvEv: { kind: string; ability: string }[][];
    };
    w.__cvEv = [];
    const sc = w.__CV_QA__.scene,
      p = sc.play.bind(sc);
    sc.play = (r: unknown, ...rest: unknown[]) => {
      w.__cvEv.push((r as { events: { kind: string; ability: string }[] }).events.map(v => ({ kind: v.kind, ability: v.ability })));
      return p(r, ...rest);
    };
  });
  const kinds = new Set<string>(),
    formAbilities = new Set<string>();
  let rounds = 0;
  for (; rounds < 20 && !(kinds.has('form') && kinds.has('merge') && kinds.has('reform')); rounds++) {
    await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 30000 });
    await cv(`m => { m.seats[0].integrity = Math.max(m.seats[0].integrity, 60); }`); // labelled: the trial cannot end before the pair has fought
    await page.getByTestId('cv-ready').click();
    await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'combat', { timeout: 15000 });
    if (rounds === 0) {
      await page.waitForTimeout(4000);
      await shot(page, 'convergence-combat');
    }
    await page
      .getByTestId('cv-ctl-skip')
      .click()
      .catch(() => undefined);
    await expect(page.getByTestId('cv-result')).toBeVisible({ timeout: 120000 });
    for (const ev of await page.evaluate(
      () => (window as unknown as { __cvEv: { kind: string; ability: string }[][] }).__cvEv.at(-1) ?? [],
    )) {
      kinds.add(ev.kind);
      if (ev.kind === 'form') formAbilities.add(ev.ability);
    }
    await page.getByTestId('cv-next').click();
  }
  report('fixture-convergence.json', { rounds, kinds: [...kinds], formAbilities: [...formAbilities], errors: e, missing: miss });
  expect([...formAbilities], 'the fixture itself transformed through both forms').toEqual(
    expect.arrayContaining(['fx_ascent', 'fx_zenith']),
  );
  expect([...kinds]).toEqual(expect.arrayContaining(['spawn', 'form', 'merge', 'reform']));
  expect(e).toEqual([]);
  expect(miss).toEqual([]);
});

test('Beasts: the fixture echo trial stands on the real world screen, its companion mentor greets the Keeper, the echo fights with its signature and joins the journal', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const e = errs(page),
    miss = missing(page);
  const talk = async () => {
    for (
      let i = 0;
      i < 30 &&
      (await page
        .getByTestId('bs-dialogue')
        .isVisible()
        .catch(() => false));
      i++
    ) {
      await page.getByTestId('bs-dialogue').click();
      await page.waitForTimeout(250);
    }
  };
  await page.goto('/harness/fixture.html?qa=1');
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-home').waitFor({ timeout: 60000 });
  await page.getByTestId('bs-new').click();
  await page.getByTestId('bs-name').fill('Tester');
  await page.getByTestId('bs-next').click();
  await page.getByTestId('starter-cinderling').click();
  await page.getByTestId('bs-start').click();
  for (
    let i = 0;
    i < 40 &&
    !(await page
      .getByTestId('bs-worldscreen')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await talk();
    await page.waitForTimeout(300);
  }
  await expect(page.getByTestId('bs-worldscreen')).toBeVisible();
  /* labelled: the QA journal is moved to the gate of the trial (the seal it requires, the heart zone, one strong partner) through the real save, then reloaded */
  await page.waitForTimeout(800);
  await page.evaluate(async () => {
    const { makeCreature } = await import('/src/beasts/core/progress.ts');
    const { maxHp } = await import('/src/beasts/core/stats.ts');
    const key = 'kyntraze-beasts-v1-qa',
      j = JSON.parse(localStorage.getItem(key)!);
    j.flags.seal_spire = 1;
    j.zone = 'heart';
    j.at = { x: 700, y: 820 };
    for (const sp of ['solcrest', 'tidemantle', 'canopy_king']) {
      const c = makeCreature(j, sp, 30, 'gift', 80);
      c.hp = maxHp(c);
      j.team.unshift(c);
    }
    localStorage.setItem(key, JSON.stringify(j));
  });
  await page.reload();
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-continue').click();
  await expect(page.getByTestId('bs-worldscreen')).toBeVisible({ timeout: 30000 });
  await talk();
  const spot = page.getByTestId('spot-trial_fixture');
  await expect(spot).toBeVisible();
  await shot(page, 'beasts-world');
  for (
    let i = 0;
    i < 6 &&
    !(await page
      .getByTestId('bs-dialogue')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await spot.click({ force: true });
    await page.waitForTimeout(1500);
  }
  await expect(page.getByTestId('bs-dlg-mentor')).toBeVisible();
  await shot(page, 'beasts-mentor');
  await talk();
  await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(1500);
  await shot(page, 'beasts-battle');
  let turns = 0;
  for (
    ;
    turns < 500 &&
    (await page
      .getByTestId('bs-battle')
      .isVisible()
      .catch(() => false));
    turns++
  ) {
    const pick = page.locator('[data-testid^="pick-"]:not([disabled])').first();
    if (await pick.isVisible().catch(() => false)) {
      await pick.click();
      continue;
    }
    if (
      await page
        .getByTestId('act-brace')
        .isEnabled({ timeout: 500 })
        .catch(() => false)
    ) {
      const best = await page.locator('[data-testid^="move-"]:not([disabled])').evaluateAll(
        els =>
          els
            .map(el => ({
              id: el.getAttribute('data-testid')!,
              dmg: Number((el.querySelector('.dmg b')?.textContent ?? '').match(/\d+$/)?.[0] ?? 0),
            }))
            .filter(x => x.dmg > 0)
            .sort((a, b) => b.dmg - a.dmg)[0]?.id,
      );
      await page.getByTestId(best ?? 'act-brace').click();
      await page.waitForTimeout(400);
      continue;
    }
    await talk();
    await page.waitForTimeout(300);
  }
  await talk();
  await page.waitForTimeout(800);
  await shot(page, 'beasts-after');
  const j = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('kyntraze-beasts-v1-qa')!) as {
        beaten: string[];
        team: { species: string }[];
        storage: { species: string }[];
      },
  );
  report('fixture-beasts.json', {
    turns,
    beaten: j.beaten.includes('trial_fixture'),
    echoOwned: [...j.team, ...j.storage].some(c => c.species === 'fixture_sprite_echo'),
    errors: e,
    missing: miss,
  });
  expect(j.beaten).toContain('trial_fixture');
  expect([...j.team, ...j.storage].some(c => c.species === 'fixture_sprite_echo')).toBe(true);
  expect(e).toEqual([]);
  expect(miss).toEqual([]);
});

test('Arena: the fixture athlete is picked in the real quick-match setup, plays by keys, fires its own registered abilities and transforms in a live match', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const e = errs(page),
    miss = missing(page);
  await page.goto('/harness/fixture.html?qa=1');
  await page.getByTestId('arena-sport-button').click();
  await expect(page.getByTestId('ar-home')).toBeVisible();
  await page.getByTestId('ar-quick').click();
  await page.getByTestId(`ar-hero-${H}`).scrollIntoViewIfNeeded();
  await page.getByTestId(`ar-hero-${H}`).click();
  await shot(page, 'arena-setup');
  await page.getByTestId('ar-start').click();
  await expect(page.locator('canvas')).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(() =>
    Boolean((window as unknown as { __arena?: { session: { onEvents: unknown } } }).__arena?.session.onEvents),
  );
  await page.evaluate(() => {
    const w = window as unknown as {
      __arena: {
        session: {
          onEvents: ((evs: { t: string; p: number; kind?: string; form?: number; on?: boolean }[], rv: unknown) => void) | null;
          localSeats: number[];
        };
      };
      __arEv: string[];
    };
    w.__arEv = [];
    const s = w.__arena.session,
      f = s.onEvents!,
      me = s.localSeats[0];
    s.onEvents = (evs, rv) => {
      for (const v of evs)
        if (v.p === me && (v.t === 'ability' || v.t === 'form'))
          w.__arEv.push(v.t === 'ability' ? `ability:${v.kind}` : `form:${v.form}:${v.on}`);
      f(evs, rv);
    };
  });
  await page.waitForTimeout(4500);
  for (let i = 0; i < 90; i++) {
    const k = ['KeyW', 'KeyD', 'KeyS', 'KeyA'][i % 4];
    await page.keyboard.down(k);
    await page.keyboard.press(['KeyQ', 'KeyE', 'KeyR', 'KeyJ', 'KeyF', 'Space'][i % 6]);
    await page.keyboard.down('ShiftLeft');
    await page.waitForTimeout(350);
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up(k);
    if (i === 30) await shot(page, 'arena-play');
    const got = await page.evaluate(() => (window as unknown as { __arEv: string[] }).__arEv);
    if (['fx_pull', 'fx_hold', 'fx_burst'].every(a => got.includes(`ability:${a}`)) && got.some(x => x.startsWith('form:'))) break;
  }
  await shot(page, 'arena-end');
  const got = await page.evaluate(() => (window as unknown as { __arEv: string[] }).__arEv);
  report('fixture-arena.json', { events: [...new Set(got)], errors: e, missing: miss });
  expect(got).toEqual(expect.arrayContaining(['ability:fx_pull', 'ability:fx_hold']));
  expect(got.some(x => x.startsWith('form:'))).toBe(true);
  expect(e).toEqual([]);
  expect(miss).toEqual([]);
});
