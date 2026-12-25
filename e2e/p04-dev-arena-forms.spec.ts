import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M7: every Arena form kit (16 states over five athletes) in a real quick match at normal speed. Dev setup (labelled): before each awakening the
   dev-only __arena hook tops the athlete's Resonance up and, once a form has been seen, lets it lapse; the awakening itself is the real F key and every
   move, boost, strike and ability inside the form is real keyboard input the sim judges as usual. P04_AR_FORMS=kai,ren,sora,vex,astra. */
const HEROES = (process.env.P04_AR_FORMS ?? 'kai,ren,sora,vex,astra').split(',').filter(Boolean);
type W = {
  __arena: {
    session: {
      match: {
        players: {
          idx: number;
          hero: string;
          form: number;
          tier: number;
          formT: number;
          resonance: number;
          resBudget: number;
          team: number;
          abCd: number[];
          sigCd: number;
          energy: number;
        }[];
      };
      localSeats: number[];
      onEvents: ((evs: { t: string; p: number; kind?: string; form?: number; on?: boolean }[], rv: unknown) => void) | null;
    };
  };
  __arLog: string[];
  __arForm: number;
};
async function burst(page: Page, ms: number) {
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < ms) {
    // like a player: abilities spread out, boost and dash sparingly so the energy for the costlier slot and the signature is there
    const k = ['KeyD', 'KeyW', 'KeyD', 'KeyS'][i % 4];
    await page.keyboard.down(k);
    if (i % 6 === 5) await page.keyboard.down('ShiftLeft');
    await page.keyboard.press(['KeyR', 'KeyJ', 'KeyE', 'KeyJ', 'KeyQ', 'KeyJ', 'KeyJ', i % 14 === 7 ? 'Space' : 'KeyJ'][i % 8]);
    await page.waitForTimeout(380);
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up(k);
    i++;
  }
}

for (const hero of HEROES)
  test(`arena forms: ${hero}`, async ({ browser }) => {
    test.setTimeout(600_000);
    const dir = `${p04RunDir()}/ar-forms-${hero}`;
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
    await page.goto('/?qa=1');
    await page.getByTestId('arena-sport-button').click();
    await expect(page.getByTestId('ar-home')).toBeVisible();
    await page.getByTestId('ar-quick').click();
    await page.getByTestId(`ar-hero-${hero}`).scrollIntoViewIfNeeded();
    await page.getByTestId(`ar-hero-${hero}`).click();
    await page.getByTestId('ar-start').click();
    await expect(page.locator('canvas')).toBeVisible({ timeout: 20000 });
    await page.waitForFunction(() => Boolean((window as unknown as W).__arena?.session.onEvents));
    await page.evaluate(() => {
      const w = window as unknown as W,
        s = w.__arena.session,
        me = s.localSeats[0],
        f = s.onEvents!;
      w.__arLog = [];
      w.__arForm = 0;
      s.onEvents = (evs, rv) => {
        for (const v of evs) {
          if (v.t === 'form' && v.p === me) {
            if (v.on) w.__arForm = v.form!;
            w.__arLog.push(`form:${v.form}:${v.on ? 'on' : 'off'}`);
          } else if (v.t === 'ability' && v.p === me) w.__arLog.push(`f${w.__arForm}:ability:${v.kind}`);
          else if (v.t === 'goal') w.__arLog.push('goal');
        }
        f(evs, rv);
      };
    });
    await page.waitForTimeout(3500);
    await page.evaluate(() => {
      const w = window as unknown as W,
        s = w.__arena.session,
        p = s.match.players[s.localSeats[0]];
      p.abCd = [0, 0];
      p.sigCd = 0;
      p.energy = 100;
    });
    await burst(page, 5000);
    await page.screenshot({ path: `${dir}/form0.png` });
    const forms = await page.evaluate(() => {
      const w = window as unknown as W,
        s = w.__arena.session;
      return s.match.players[s.localSeats[0]].hero;
    });
    void forms;
    const stuck: string[] = [];
    for (let f = 1; f <= 3; f++) {
      const ok = await page.evaluate(() => {
        const w = window as unknown as W,
          s = w.__arena.session,
          p = s.match.players[s.localSeats[0]];
        if (p.formT > 0) p.formT = 1;
        p.resonance = 100;
        p.resBudget = 100;
        return true;
      });
      if (!ok) break;
      let woke = false;
      // only in live play: during a goal, its replay and the kickoff the athletes are not updated, so a key press there means nothing
      await page.waitForFunction(
        () => (window as unknown as { __arena: { session: { match: { phase: string } } } }).__arena.session.match.phase === 'live',
        undefined,
        { timeout: 30000 },
      );
      await page.evaluate(() => {
        const w = window as unknown as W,
          s = w.__arena.session,
          p = s.match.players[s.localSeats[0]];
        p.resonance = 100;
        p.resBudget = 100;
      });
      for (let tries = 0; tries < 16 && !woke; tries++) {
        await page.keyboard.press('KeyF');
        await page.waitForTimeout(300);
        woke = await page.evaluate(f => {
          const w = window as unknown as W,
            s = w.__arena.session;
          return s.match.players[s.localSeats[0]].tier >= f;
        }, f);
      }
      if (!woke) {
        stuck.push(
          await page.evaluate(() => {
            const w = window as unknown as W,
              s = w.__arena.session,
              p = s.match.players[s.localSeats[0]] as unknown as Record<string, unknown>;
            return JSON.stringify(
              Object.fromEntries(
                ['tier', 'form', 'formT', 'formReady', 'resonance', 'abilT', 'stagger', 'dashT', 'energy'].map(k => [k, p[k]]),
              ),
            );
          }),
        );
        break;
      }
      await page.waitForTimeout(2600);
      await page.screenshot({ path: `${dir}/form${f}-awake.png` });
      // coverage setup (labelled): the form's three abilities start off cooldown with full energy, so each is seen in each form; what they do is untouched
      await page.evaluate(() => {
        const w = window as unknown as W,
          s = w.__arena.session,
          p = s.match.players[s.localSeats[0]];
        p.abCd = [0, 0];
        p.sigCd = 0;
        p.energy = 100;
      });
      await burst(page, 6500);
      await page.screenshot({ path: `${dir}/form${f}-play.png` });
    }
    const log = await page.evaluate(() => (window as unknown as W).__arLog),
      tiers = await page.evaluate(() => {
        const w = window as unknown as W,
          s = w.__arena.session;
        return s.match.players[s.localSeats[0]].tier;
      });
    const byForm: Record<string, string[]> = {};
    for (const e of log) {
      const m = /^f(\d):ability:(.*)$/.exec(e);
      if (m) (byForm[m[1]] ??= []).includes(m[2]) || byForm[m[1]].push(m[2]);
    }
    report(`ar-forms-${hero}.json`, { stuck, tierReached: tiers, abilitiesByForm: byForm, log, errors });
    const v = page.video();
    await ctx.close();
    await v?.saveAs(`${dir}/${hero}.webm`);
    await v?.delete();
    expect(errors).toEqual([]);
  });
