// B61 screens: node scripts/b61-screens.cjs <outDir> <w> <h> [port]
const { chromium } = require('@playwright/test'); const fs = require('fs'), path = require('path');
const [out, W, H, port = '5199'] = [process.argv[2], Number(process.argv[3] || 1920), Number(process.argv[4] || 1080), process.argv[5] || '5199'];
fs.mkdirSync(out, { recursive: true }); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: W, height: H } })).newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 240)); }); page.on('pageerror', e => errs.push('pageerror ' + String(e).slice(0, 300)));
  const shot = async n => { await sleep(500); await page.screenshot({ path: path.join(out, `${n}-${W}x${H}.png`) }); };
  await page.goto(`http://127.0.0.1:${port}/?unlock=all`); await page.getByTestId('beasts-button').click(); await page.getByTestId('bs-home').waitFor(); await sleep(600); await shot('h-home');
  await page.getByTestId('bs-continue').click(); await sleep(1500);
  for (let i = 0; i < 14; i++) { if (await page.getByTestId('bs-dialogue').count()) { await page.keyboard.press('Enter'); await sleep(150); } else break; }
  await sleep(3500); await shot('h-world');
  await page.getByTestId('hud-party').click(); await sleep(600); await shot('h-party');
  await page.getByRole('button', { name: 'Close' }).first().click(); await sleep(500);
  await page.getByTestId('hud-journal').click(); await sleep(600); await shot('h-journal-species');
  for (const t of ['quests', 'atlas', 'milestones']) { await page.getByTestId('tab-' + t).click(); await sleep(500); await shot('h-journal-' + t); }
  await page.getByTestId('journal-close').click(); await sleep(500);
  await page.getByTestId('spot-shop').click({ force: true }); await sleep(5000);
  await page.keyboard.press('e'); await sleep(900);
  for (let i = 0; i < 8; i++) { if (await page.getByTestId('bs-dialogue').count()) { await page.keyboard.press('Enter'); await sleep(200); } }
  await shot('h-shop');
  if (await page.getByTestId('buy-seal').count()) { await page.getByTestId('buy-seal').click(); await sleep(300); }
  await page.getByTestId('shop-close').click().catch(() => {}); await sleep(400);
  await page.getByTestId('hud-menu').click(); await sleep(500); await shot('h-pause');
  console.log('errors', JSON.stringify(errs.slice(0, 8))); await b.close();
})();
