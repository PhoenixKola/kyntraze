// Two real browser pages duel through a real local server. node scripts/b61-duel.cjs <outDir> [port]
const { chromium } = require('@playwright/test'); const fs = require('fs'), path = require('path');
const out = process.argv[2], port = process.argv[3] || '5199'; fs.mkdirSync(out, { recursive: true }); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const mk = async () => { const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage(); p.errs = []; p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.text().slice(0, 200)); }); p.on('pageerror', e => p.errs.push(String(e).slice(0, 200))); return p; };
  const A = await mk(), B = await mk(); const open = async p => { await p.goto(`http://127.0.0.1:${port}/?`); await p.getByTestId('beasts-button').click(); await p.getByTestId('bs-home').waitFor(); await p.getByTestId('bs-duel').click(); await p.getByTestId('duel-server').waitFor({ state: 'attached' }).catch(() => {}); };
  await open(A); await open(B);
  for (const p of [A, B]) { await p.getByText('Server address').click(); await p.getByTestId('duel-server').fill('ws://127.0.0.1:2599/beasts'); }
  await A.getByTestId('duel-connect').click(); await sleep(2500); await A.screenshot({ path: path.join(out, 'after-connect.png') }); console.log('err', await A.getByTestId('duel-error').allInnerTexts()); await A.getByTestId('duel-create').click(); await A.getByTestId('duel-room-code').waitFor();
  const code = (await A.getByTestId('duel-room-code').innerText()).replace(/\s/g, ''); console.log('code', code);
  await B.getByTestId('duel-connect').click(); await B.getByTestId('duel-code').fill(code); await B.getByTestId('duel-join').click(); await B.getByTestId('duel-room-code').waitFor();
  await sleep(500); await A.screenshot({ path: path.join(out, 'lobby-A.png') });
  for (const p of [A, B]) { await p.getByTestId('duel-send-team').click(); await sleep(300); } for (const p of [A, B]) await p.getByTestId('duel-ready').click();
  await A.getByTestId('bs-battle').waitFor(); await B.getByTestId('bs-battle').waitFor(); await sleep(800); await A.screenshot({ path: path.join(out, 'duel-A.png') }); await B.screenshot({ path: path.join(out, 'duel-B.png') });
  for (let t = 0; t < 6; t++) {
    for (const p of [A, B]) { if (await p.getByTestId('result-continue').count() || await p.getByTestId('duel-result-close').count()) continue; const m = p.getByTestId('move-' + (t % 2 ? 1 : 3)); if (await m.count() && await m.isEnabled().catch(() => false)) await m.click().catch(() => {}); const pick = p.getByTestId('pick-1'); if (await pick.count() && await pick.isEnabled().catch(() => false)) await pick.click().catch(() => {}); const pick2 = p.getByTestId('pick-2'); if (await pick2.count() && await pick2.isEnabled().catch(() => false)) await pick2.click().catch(() => {}); const pick3 = p.getByTestId('pick-3'); if (await pick3.count() && await pick3.isEnabled().catch(() => false)) await pick3.click().catch(() => {}); const pick0 = p.getByTestId('pick-0'); if (await pick0.count() && await pick0.isEnabled().catch(() => false)) await pick0.click().catch(() => {}); }
    await sleep(1500); if (await A.getByTestId('duel-result-close').count() && await B.getByTestId('duel-result-close').count()) break;
  }
  if (!(await A.getByTestId('duel-result-close').count())) { await B.context().close(); await A.getByTestId('duel-result-close').waitFor({ timeout: 150000 }).catch(() => {}); await sleep(1500); }
  await A.screenshot({ path: path.join(out, 'result-A.png') }); console.log('A result', await A.locator('.bs-modal h2').allInnerTexts(),  'errs', A.errs, B.errs); await b.close();
})();
