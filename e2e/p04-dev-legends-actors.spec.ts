import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M4: the nine Astra units on the real table (their authored pose sheets: walk, wind-up, strike, recoil, fall). Two showcase tables with the
   sides swapped, each a real all-out attack that the computer answers with real blocks, played by the real scene at Normal pace.
   P04_LG_ACT=astra (default) or a comma list of unit card ids for the near row; the far row is the rest. */
type Q = { ctl: { state: Record<string, unknown>; load: (s: unknown) => void; act: (a: unknown) => string | null } };
const ASTRA = [
  'astra_squire',
  'astra_sentinel',
  'astra_surveyor',
  'astra_keeper',
  'astra_duelist',
  'astra_adept',
  'astra_knight',
  'astra_harbinger',
  'astra_colossus',
];
const ready = (page: Page) =>
  page.waitForSelector('[data-testid="lg-duel"][data-ready="1"], [data-testid="lg-result"]', { timeout: 120000 });
async function table(page: Page, mine: (string | null)[], theirs: (string | null)[]) {
  await page.evaluate(
    ([mine, theirs]) => {
      const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
        s = structuredClone(c.state) as Record<string, unknown> & { players: Record<string, unknown>[]; revision: number };
      let iid = 900;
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
      [mine, theirs].forEach((row, side) =>
        Object.assign(s.players[side], {
          energy: side ? 0 : 10,
          maxEnergy: 10,
          reserve: 0,
          fused: null,
          field: null,
          showcase: true,
          hand: [],
          units: [0, 1, 2, 3, 4].map(slot => (row[slot] ? unit(row[slot] as string, side, slot) : null)),
        }),
      );
      s.players[1].core = 60;
      s.players[0].core = 60;
      Object.assign(s, {
        revision: s.revision + 100,
        round: 6,
        phase: 'main',
        priority: 0,
        token: 0,
        tokenUsed: false,
        initiator: 0,
        stack: [],
        attack: null,
        outcome: null,
      });
      c.load(s);
    },
    [mine, theirs] as const,
  );
  await page.waitForTimeout(1600);
}
async function attackAll(page: Page) {
  await ready(page);
  return page.evaluate(() => {
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
      s = c.state as { players: { units: ({ iid: number } | null)[] }[] };
    return c.act({ type: 'attack', side: 0, attackers: s.players[0].units.filter(Boolean).map(u => u!.iid) });
  });
}

test('legends actors: Astra units on the table', async ({ browser }) => {
  test.setTimeout(600_000);
  const dir = `${p04RunDir()}/lg-actors`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir, size: { width: 1280, height: 720 } },
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e.stack ?? e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?seed=31&unlock=all&qa=1');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-deck-kai').click();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
  await page.getByTestId('lg-mulligan-ok').click();
  await ready(page);
  const near = (process.env.P04_LG_ACT ?? '').split(',').filter(Boolean),
    A = near.length ? near : ASTRA.slice(0, 5),
    B = ASTRA.filter(x => !A.includes(x)).slice(0, 5);
  const refused: string[] = [];
  let shot = 0;
  for (const [mine, theirs] of [
    [A, B],
    [B, A],
  ] as const) {
    await table(page, [...mine, null, null, null, null, null].slice(0, 5), [...theirs, null, null, null, null, null].slice(0, 5));
    await page.screenshot({ path: `${dir}/t${shot++}-idle.png` });
    const why = await attackAll(page);
    if (why) refused.push(why);
    for (let i = 0; i < 14; i++) {
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${dir}/t${shot - 1}-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 80 });
    }
    await page.waitForTimeout(5000);
  }
  report('lg-actors.json', { refused, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/astra-units.webm`);
  await v?.delete();
  expect(errors).toEqual([]);
  expect(refused).toEqual([]);
});
