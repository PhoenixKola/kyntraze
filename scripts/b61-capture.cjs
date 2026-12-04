// B61 capture: node scripts/b61-capture.cjs <outDir> <w> <h> [port]
const { chromium } = require('@playwright/test'); const fs = require('fs'), path = require('path');
const [out, W, H, port = '5199'] = [process.argv[2], Number(process.argv[3] || 1920), Number(process.argv[4] || 1080), process.argv[5] || '5199'];
fs.mkdirSync(out, { recursive: true }); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: W, height: H } }); const page = await ctx.newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 240)); }); page.on('pageerror', e => errs.push('pageerror ' + String(e).slice(0, 300)));
  const shot = async n => { await page.screenshot({ path: path.join(out, `${n}-${W}x${H}.png`) }); };
  await page.goto(`http://127.0.0.1:${port}/?`); await page.getByTestId('beasts-button').click(); await page.getByTestId('bs-home').waitFor(); await sleep(800); await shot('01-home');
  await page.getByTestId('bs-new').click(); await sleep(500); await sleep(1500); await shot('02-new');
  await page.getByTestId('bs-name').fill('Mira'); await page.getByTestId('bs-next').click(); await sleep(1200); await sleep(1500); await shot('03-partner');
  await page.getByTestId('bs-start').click(); await sleep(1500); await shot('04-after-start');
  for (let i = 0; i < 12; i++) { if (await page.getByTestId('bs-dialogue').count()) { await page.keyboard.press('Enter'); await sleep(150); } else break; }
  await sleep(4200); await shot('05-world');
  await page.getByTestId('spot-tamsin').click({ force: true }); await sleep(3500); await shot('06-dialogue');
  for (let i = 0; i < 12; i++) { if (await page.getByTestId('bs-dialogue').count()) { await page.keyboard.press('Enter'); await sleep(250); } else break; }
  await sleep(3000); await shot('07-battle');
  if (process.argv.includes('--fx')) {
    const wait = async () => { for (let i = 0; i < 60; i++) { if (await page.locator('[data-testid=move-0]:not([disabled])').count()) return; await sleep(250); } };
    const burst = async (tag, n) => { const t0 = Date.now(); for (let i = 0; i < n; i++) { await page.screenshot({ path: path.join(out, `burst-${tag}-${String(i).padStart(2, '0')}.png`), clip: { x: 200, y: 60, width: 1500, height: 780 } }); } console.log(tag, 'burst ms/frame', Math.round((Date.now() - t0) / n)); };
    await page.getByTestId('move-1').click(); await burst('spirit', 12); await wait(); await sleep(300);
    await page.getByTestId('move-0').click(); await burst('phys', 12); await wait(); await sleep(300);
  }
  console.log('errors', JSON.stringify(errs.slice(0, 8))); await b.close();
})();
