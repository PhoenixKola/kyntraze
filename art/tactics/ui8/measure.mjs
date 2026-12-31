/** Measures when each move first lands (ms at pace 1) in the running battle scene and writes src/tactics/presentation/contactTimes.ts.
 *  node art/tactics/ui8/measure.mjs [dev server url] [--missing] (--missing: only link arts and foe strikes not measured yet). Every hero plays each form's moves, every foe its strikes; several pages at a time. */
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), require = createRequire(path.join(root, 'package.json'));
const { chromium } = require('@playwright/test');
const url = process.argv.slice(2).find(a => a.startsWith('http')) ?? 'http://localhost:5191', POOL = 7, OUT = path.join(root, 'src/tactics/presentation/contactTimes.ts');
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const found = JSON.parse(fs.readFileSync(OUT, 'utf8').match(/= (\{[\s\S]*\});/)?.[1].replace(/,(\s*\})/, '$1').replace(/'/g, '').replace(/^\s*([\w:]+):/gm, '"$1":') ?? '{}');
const probe = await browser.newPage();
await probe.goto(`${url}/?qa=1`);
const facts = await probe.evaluate(async () => {
  const c = await import('/src/tactics/content/index.ts');
  const strike = a => !a.friendly && a.target !== 'self' && !a.summon;
  return {
    heroes: Object.fromEntries(c.HERO_IDS.map(id => [id, c.HEROES[id].forms.length])),
    links: c.LINK_ABILITIES.map(a => a.id),
    foes: Object.fromEntries(c.ENCOUNTER_IDS.map(id => [id, c.ENCOUNTERS[id]])),
    kits: Object.fromEntries(Object.entries(c.ENEMIES).map(([id, e]) => [id, e.abilities.filter(a => strike(c.ABILITIES[a]))])),
  };
});
await probe.close();
const jobs = [];
for (const [h, forms] of Object.entries(facts.heroes)) for (let f = 0; f < forms; f++) jobs.push({ card: 'patrol', heroes: [h], form: f });
const ids = Object.keys(facts.heroes);
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) jobs.push({ card: 'patrol', heroes: [ids[i], ids[j]], links: true });
for (const id of facts.links) if (id.startsWith('trio_')) jobs.push({ card: 'patrol', heroes: id.split('_').slice(1), links: true });
const missing = process.argv.includes('--missing'), listed = new Set();
for (const [card, e] of Object.entries(facts.foes)) {
  const kinds = [...new Set(JSON.stringify(e).match(/"([a-z_0-9]+)"/g).map(x => x.slice(1, -1)))].filter(k => facts.kits[k]?.length && !listed.has(k));
  if (!kinds.length || (missing && kinds.every(k => facts.kits[k].every(a => `${k}:${a}` in found)))) continue;
  kinds.forEach(k => listed.add(k)); jobs.push({ card, heroes: ids.slice(0, 3), foes: true });
}
async function run(job) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } }), p = await ctx.newPage();
  try {
    await p.goto(`${url}/?qa=1&unlock=all`); await p.getByTestId('tactics-button').click({ timeout: 90000 }); await p.getByTestId('tx-tab-practice').click({ timeout: 60000 });
    const card = p.getByTestId(`tx-card-${job.card}`);
    if (!(await card.count())) for (const t of await p.locator('[role=tab]').all()) { await t.click(); if (await card.count()) break; }
    await card.click(); await p.getByTestId('tx-begin').waitFor();
    for (const h of ids) { const b = p.getByTestId(`tx-hero-${h}`); if (((await b.getAttribute('aria-pressed')) === 'true') !== job.heroes.includes(h)) await b.click(); }
    for (const h of job.heroes) { const b = p.getByTestId(`tx-hero-${h}`); if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click(); }
    await p.getByTestId('tx-begin').click(); await p.waitForFunction(() => window.__TX_QA__?.ctl.mode === 'command', null, { timeout: 90000 });
    return await p.evaluate(async ({ job, kits, known }) => {
      const { ctl, game } = window.__TX_QA__, seen = game.scene.scenes[0].actions.contacts, tried = new Set(), t0 = performance.now();
      const live = side => ctl.state.actors.filter(a => a.side === side && !a.ko);
      const tries = {}, open = e => (kits[e.defId] ?? []).filter(a => !(`${e.defId}:${a}` in seen) && !known.includes(`${e.defId}:${a}`) && (tries[`${e.defId}:${a}`] ?? 0) < 14);
      const left = () => live('enemy').flatMap(open);
      let idle = 0;
      while (performance.now() - t0 < 110000 && idle < 3) {
        await new Promise(r => setTimeout(r, 30));
        if (ctl.mode === 'over') break;
        if (ctl.mode !== 'command') continue;
        const s = ctl.state, me = s.actors.find(a => a.id === s.active);
        for (const a of s.actors) if (!a.ko) { a.maxHp = 60000; a.hp = 60000; a.cooldowns = {}; if (a.side === 'hero') { a.energy = 100; a.drive = 100; a.statuses = []; if (a.formLeft) a.formLeft = 4; if (job.links || !job.foes) { a.arts = true; a.ult = 100; } } else { a.brk && (a.brk.cur = 0); if (!job.foes) a.delay = undefined; } }
        s.link = job.links ? 100 : 0;
        if (job.foes) {
          for (const e of live('enemy')) { const o = open(e), next = o[(tries.n = (tries.n ?? 0) + 1) % o.length]; if (next) { const k = `${e.defId}:${next}`; tried.add(k); tries[k] = (tries[k] ?? 0) + 1; e.intent = { ability: next, targets: [me.id] }; } }
          idle = left().length || ctl.mode !== 'command' ? 0 : idle + 1;
          ctl.choose({ ability: 'guard' }); continue;
        }
        if (job.form && me.form !== job.form) { if (tried.has('t')) break; tried.add('t'); const no = ctl.choose({ ability: 'transform', form: job.form }); if (no) return { seen, note: no }; continue; }
        const next = [...ctl.abilities(), ...ctl.extras()].find(a => (job.links ? a.kind === 'link' : ['attack', 'technique', 'signature', 'ultimate'].includes(a.kind)) && (a.hits.length || a.status?.length) && a.target !== 'self' && a.target !== 'ally' && !tried.has(a.id));
        if (!next) break;
        tried.add(next.id); const need = ctl.preview(next.id);
        ctl.choose(need?.needsTarget ? { ability: next.id, target: need.legalTargets[0] } : { ability: next.id });
      }
      return { seen: { ...seen }, tried: [...tried], s: Math.round((performance.now() - t0) / 1000) };
    }, { job, kits: facts.kits, known: Object.keys(found) });
  } catch (e) { return { seen: {}, note: String(e).slice(0, 160) }; } finally { await ctx.close(); }
}
const queue = missing ? jobs.filter(j => j.foes || (j.links && facts.links.some(id => !(id in found) && id.split('_').slice(1).sort().join() === [...j.heroes].sort().join()))) : [...jobs];
await Promise.all(Array.from({ length: POOL }, async () => {
  for (let j = queue.shift(); j; j = queue.shift()) {
    const r = await run(j); Object.assign(found, r.seen);
    console.log(j.card, j.heroes.join('+'), j.form ?? '', Object.keys(r.seen).length, 'measured', r.s ?? '', r.note ?? '', (r.tried ?? []).filter(t => t !== 't' && !(t in r.seen)).join(' '));
  }
}));
await browser.close();
const rows = Object.entries(found).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `  ${/^\w+$/.test(k) ? k : `'${k}'`}: ${v},`);
fs.writeFileSync(path.join(process.env.TX_OUT ?? path.dirname(OUT), 'contactTimes.ts'), `// GENERATED by art/tactics/ui8/measure.mjs - do not edit.\nexport const CONTACT: Record<string, number> = {\n${rows.join('\n')}\n};\n`);
console.log(rows.length, 'moves');
