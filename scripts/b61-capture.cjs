// B61 capture: node scripts/b61-capture.cjs <outDir> <w> <h> [port]
const { chromium } = require('@playwright/test'); const fs = require('fs'), path = require('path');
const [out, W, H, port = '5199'] = [process.argv[2], Number(process.argv[3] || 1920), Number(process.argv[4] || 1080), process.argv[5] || '5199'];
fs.mkdirSync(out, { recursive: true }); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: W, height: H } }); const page = await ctx.newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 240)); }); page.on('pageerror', e => errs.push('pageerror ' + String(e).slice(0, 300)));
  const shot = async n => { await page.screenshot({ path: path.join(out, `${n}-${W}x${H}.png`) }); };
  await page.goto(`http://127.0.0.1:${port}/?beasts=1`); await sleep(1500); await shot('01-home');
  await page.getByTestId('bs-new').click(); await sleep(500); await shot('02-new');
  await page.getByTestId('bs-name').fill('Mira'); await page.getByTestId('bs-next').click(); await sleep(1200); await shot("03-partner");
  await page.getByTestId('bs-start').click(); await sleep(1500); await shot('04-after-start');
  for (let i = 0; i < 12; i++) { if (await page.getByTestId('bs-dialogue').count()) { await page.keyboard.press('Enter'); await sleep(150); } else break; }
  await sleep(4200); await shot('05-world');
  await page.getByTestId('spot-tamsin').click({ force: true }); await sleep(3500); await shot('06-dialogue');
  for (let i = 0; i < 12; i++) { if (await page.getByTestId('bs-dialogue').count()) { await page.keyboard.press('Enter'); await sleep(250); } else break; }
  await sleep(3000); await shot('07-battle');
  console.log('errors', JSON.stringify(errs.slice(0, 8))); await b.close();
})();
