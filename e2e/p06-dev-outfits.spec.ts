import { test, expect } from '@playwright/test';
import { report } from './p06-run';
/* Every shipped outfit starts a Rush run without a missing texture: no failed art request, no loader or texture error, and the run reaches the HUD.
   The hero's sheets for every form are loaded at boot, so a stale outfit set shows up here as failed requests. */
const OUTFITS = [
  ['kai', 'kai_celestial_wanderer'],
  ['kai', 'kai_circuit_vanguard'],
  ['ren', 'ren_ember_ronin'],
  ['ren', 'ren_ironheart_bruiser'],
  ['sora', 'sora_azure_artificer'],
  ['sora', 'sora_skybound_oracle'],
  ['vex', 'vex_eclipse_nomad'],
  ['vex', 'vex_oathkeepers_ruin'],
  ['astra', 'astra_tideglass_keeper'],
  ['astra', 'astra_duskfall_regent'],
] as const;
for (const [hero, outfit] of OUTFITS)
  test(`outfit ${outfit}: run starts with every sheet present`, async ({ page }) => {
    await page.addInitScript(
      ([h, o]) =>
        localStorage.setItem(
          'kyntraze-b00-v1-qa',
          JSON.stringify({
            version: 1,
            hero: h,
            settings: {},
            b22: { v: 1, owned: [o], equipped: { outfit: { [h]: o }, crest: null, aura: {} } },
          }),
        ),
      [hero, outfit],
    );
    const failed: string[] = [],
      errors: string[] = [],
      outfitReqs: string[] = [];
    page.on('response', r => {
      const u = new URL(r.url()).pathname;
      if (u.includes('/art/outfits/')) outfitReqs.push(u);
      if (r.status() >= 400) failed.push(`${r.status()} ${u}`);
    });
    page.on('requestfailed', r => failed.push(`failed ${new URL(r.url()).pathname}`));
    page.on('console', m => {
      if (m.type() === 'error' || /failed to (load|process)|texture/i.test(m.text())) errors.push(m.text());
    });
    await page.goto(`/?qa=1&hero=${hero}&seed=7`);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('start-run').click();
    await expect(page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
    await page.waitForTimeout(1500);
    report(`outfit-${outfit}.json`, { hero, outfit, failed, errors, outfitRequests: outfitReqs.length });
    expect(outfitReqs.length, 'the outfit set is actually used').toBeGreaterThan(0);
    expect(failed).toEqual([]);
    expect(errors).toEqual([]);
  });
