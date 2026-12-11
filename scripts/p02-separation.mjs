// P02 E: production separation check on built artifacts. Builds the client (dist/, already built by `npm run build`) and a standalone server bundle,
// greps both for any test-fixture or dev-harness string, then starts the BUILT server on a local port and proves it refuses a hero it does not ship.
// Usage: npm run build && node scripts/p02-separation.mjs <evidence-dir>
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'test-results/p02/separation'; mkdirSync(out, { recursive: true });
const srvDir = join(out, 'server-build');
execSync(`npx vite build --ssr src/server/main.ts --outDir "${srvDir}" --emptyOutDir`, { stdio: 'ignore' });
const files = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : [p]; });
const text = files('dist').filter(f => /\.(js|html|css|json)$/.test(f)), server = join(srvDir, 'main.js');
const PATTERNS = ['fixture-hero', 'fixture-pet', 'fixture_sprite_echo', 'fixture-sprite', 'Fixture Prism', 'installFixtureHeroes', 'harness/', 'fixtureRuntime', '__CV_MATCH__', '__arena', 'window.__nexus='];
const hits = {};
for (const p of PATTERNS) hits[p] = { client: text.filter(f => readFileSync(f, 'utf8').includes(p)), server: readFileSync(server, 'utf8').includes(p) };
const leaks = Object.entries(hits).filter(([, h]) => h.client.length || h.server);

const port = 25600 + Math.floor(Math.random() * 300);
const proc = spawn(process.execPath, [server], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
const probe = hero => new Promise(res => {
  const t0 = Date.now(), tryOnce = () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`), got = [];
    ws.onerror = () => { if (Date.now() - t0 < 15000) setTimeout(tryOnce, 300); else res({ error: 'server did not start' }); };
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', v: 6, name: 'Probe' })); setTimeout(() => ws.send(JSON.stringify({ t: 'create', hero, mode: 'classic', arena: 'gloam' })), 300); setTimeout(() => { ws.close(); res({ replies: got }); }, 1500); };
    ws.onmessage = e => got.push(JSON.parse(String(e.data)));
  }; tryOnce();
});
const refuse = await probe('fixture-hero'), control = await probe('kai');
proc.kill();
const created = (refuse.replies ?? []).some(m => m.t === 'room' || (m.t === 'welcome' && m.id !== undefined && m.token));
const result = { clientFiles: text.length, harnessInDist: existsSync('dist/harness'), leaks: leaks.map(([p]) => p), builtServer: { started: !refuse.error, replies: (refuse.replies ?? []).map(m => m.t + (m.code ? `:${m.code}` : '')), fixtureRoomCreated: created, shippedHeroControl: (control.replies ?? []).map(m => m.t) } };
writeFileSync(join(out, 'separation.json'), JSON.stringify(result, null, 1));
console.log(JSON.stringify(result));
process.exit(leaks.length || result.harnessInDist || created || refuse.error || !(control.replies ?? []).some(m => m.t === 'room') ? 1 : 0);
