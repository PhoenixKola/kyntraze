// P02 E: production separation check on built artifacts. Builds the client (dist/, already built by `npm run build`) and a standalone server bundle,
// greps both for any test-fixture or dev-harness string, then starts the BUILT server on a local port and proves it refuses a hero it does not ship.
// Usage: npm run build && npx vite-node scripts/p02-separation.ts <evidence-dir>
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRODUCTION } from '../src/characters/catalog';
import { createRegistry } from '../src/characters/registry';
import { provideRegistry } from '../src/characters/resolve';
import { fixtureHero } from '../src/tests/characters/fixtures';
import { ARENA_PATH, ARENA_PROTOCOL, contentHash as arenaHash } from '../src/arena/net/protocol';
import { CV_PATH, CV_PROTOCOL, contentHash as cvHash } from '../src/convergence/net/protocol';
import { LEGENDS_PATH, LEGENDS_PROTOCOL, contentHash as lgHash } from '../src/legends/net/protocol';
import { BEASTS_PATH, BEASTS_PROTOCOL, contentHash as bsHash } from '../src/beasts/net/protocol';

const out = process.argv[2] ?? 'test-results/p02/separation';
mkdirSync(out, { recursive: true });
const srvDir = join(out, 'server-build');
execSync(`npx vite build --ssr src/server/main.ts --outDir "${srvDir}" --emptyOutDir`, { stdio: 'ignore' });
const files = (d: string): string[] =>
  readdirSync(d).flatMap(n => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
const text = files('dist').filter(f => /\.(js|html|css|json)$/.test(f)),
  server = join(srvDir, 'main.js');
const PATTERNS = [
  'fixture-hero',
  'fixture-pet',
  'fixture_sprite_echo',
  'fixture-sprite',
  'Fixture Prism',
  'installFixtureHeroes',
  'harness/',
  'fixtureRuntime',
  '__CV_MATCH__',
  '__arena',
  'window.__nexus=',
];
const hits: Record<string, { client: string[]; server: boolean }> = {};
for (const p of PATTERNS)
  hits[p] = { client: text.filter(f => readFileSync(f, 'utf8').includes(p)), server: readFileSync(server, 'utf8').includes(p) };
const leaks = Object.entries(hits).filter(([, h]) => h.client.length || h.server);

const port = 25600 + Math.floor(Math.random() * 300);
const proc = spawn(process.execPath, [server], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
const probe = (hero: string) =>
  new Promise<{ error?: string; replies?: { t: string; code?: string; id?: unknown; token?: unknown }[] }>(res => {
    const t0 = Date.now(),
      tryOnce = () => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}`),
          got: { t: string; code?: string }[] = [];
        ws.onerror = () => {
          if (Date.now() - t0 < 15000) setTimeout(tryOnce, 300);
          else res({ error: 'server did not start' });
        };
        ws.onopen = () => {
          ws.send(JSON.stringify({ t: 'hello', v: 6, name: 'Probe' }));
          setTimeout(() => ws.send(JSON.stringify({ t: 'create', hero, mode: 'classic', arena: 'gloam' })), 300);
          setTimeout(() => {
            ws.close();
            res({ replies: got });
          }, 1500);
        };
        ws.onmessage = e => got.push(JSON.parse(String(e.data)));
      };
    tryOnce();
  });
const refuse = await probe('fixture-hero'),
  control = await probe('kai');
/* the content-hashed modes: a client whose roster carries the fixture presents a genuinely different hash and must be refused; the matching build is welcomed */
const talk = (path: string, msg: object) =>
  new Promise<string>(res => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`),
      tm = setTimeout(() => res('no reply'), 4000);
    ws.onopen = () => ws.send(JSON.stringify(msg));
    ws.onmessage = e => {
      const m = JSON.parse(String(e.data));
      if (m.t === 'welcome' || m.t === 'error') {
        clearTimeout(tm);
        ws.close();
        res(m.t + (m.code ? `:${m.code}` : ''));
      }
    };
  });
const withFixture = <T>(f: () => T): T => {
  const undo = provideRegistry(createRegistry([...PRODUCTION, { ...fixtureHero, status: 'published' as const }]) as never);
  try {
    return f();
  } finally {
    undo();
  }
};
const staleRush = await talk('', { t: 'hello', v: 5, name: 'Old' }),
  currentRush = await talk('', { t: 'hello', v: 6, name: 'New' });
const hashed: Record<string, { forged: string; honest: string }> = {};
for (const [name, path, v, hash] of [
  ['legends', LEGENDS_PATH, LEGENDS_PROTOCOL, lgHash],
  ['convergence', CV_PATH, CV_PROTOCOL, cvHash],
  ['beasts', BEASTS_PATH, BEASTS_PROTOCOL, bsHash],
  ['arena', ARENA_PATH, ARENA_PROTOCOL, arenaHash],
] as const)
  hashed[name] = {
    forged: await talk(path, { t: 'hello', v, name: 'Forger', hash: withFixture(hash) }),
    honest: await talk(path, { t: 'hello', v, name: 'Honest', hash: hash() }),
  };
const created = (refuse.replies ?? []).some(m => m.t === 'room' || (m.t === 'welcome' && m.id !== undefined && !!m.token));
const result = {
  clientFiles: text.length,
  harnessInDist: existsSync('dist/harness'),
  leaks: leaks.map(([p]) => p),
  builtServer: {
    started: !refuse.error,
    replies: (refuse.replies ?? []).map(m => m.t + (m.code ? `:${m.code}` : '')),
    fixtureRoomCreated: created,
    shippedHeroControl: (control.replies ?? []).map(m => m.t),
    staleRush,
    currentRush,
    hashed,
  },
};
proc.kill();
writeFileSync(join(out, 'separation.json'), JSON.stringify(result, null, 1));
console.log(JSON.stringify(result));
const hashOk = Object.values(hashed).every(h => h.forged === 'error:content' && h.honest === 'welcome');
process.exit(
  !hashOk ||
    !staleRush.startsWith('error') ||
    currentRush !== 'welcome' ||
    leaks.length ||
    result.harnessInDist ||
    created ||
    refuse.error ||
    !(control.replies ?? []).some(m => m.t === 'room')
    ? 1
    : 0,
);
