/* Dependency-light smoke test for the authoritative TypeScript core.
 * The core is bundled once with esbuild (shipped with Vite) into a temporary CommonJS file, because Node 22
 * strips types from .ts itself and loads them as ES modules, which a require hook cannot override.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '../src');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kyn-smoke-')), 'core.cjs');
esbuild.buildSync({
  stdin: {
    contents: [
      "export { Simulation } from './sim/Simulation';",
      "export { damageEnemy, damagePlayer } from './sim/CombatSystem';",
      "export { addEnemy } from './sim/EntityRegistry';",
      "export { validateContent } from './content/validateContent';",
      "export { migrateSave } from './sim/SaveSystem';",
    ].join('\n'),
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: out,
  logLevel: 'error',
  define: { 'import.meta.env': '{"DEV":false,"PROD":true}' },
});
const { Simulation, damageEnemy, damagePlayer, addEnemy, validateContent, migrateSave } = require(out);
const idle = { x: 0, y: 0, dash: false, q: false, f: false };
assert.deepEqual(validateContent(), []);
const sim = new Simulation(1234);
for (let i = 0; i < 500; i++) sim.step(1 / 60, idle);
assert(sim.state.time > 8 && sim.state.enemies.length > 0);
sim.forcePause();
const elapsed = sim.state.time;
for (let i = 0; i < 10; i++) sim.step(1 / 60, idle);
assert.equal(elapsed, sim.state.time);
const s = new Simulation(4);
const enemy = addEnemy(s.state, {
  kind: 'pursuer',
  x: 1100,
  y: 790,
  hp: 10,
  maxHp: 10,
  speed: 20,
  radius: 17,
  damage: 5,
  touchCooldown: 0,
});
damageEnemy(s.state, enemy, 25);
assert.equal(s.state.pickups.length, 1);
assert.equal(s.state.kills, 1);
assert.equal(damagePlayer(s.state, 30), true);
assert.equal(damagePlayer(s.state, 30), false);
assert.equal(migrateSave({ settings: { mute: true } }).settings.mute, true);
const a = new Simulation(71),
  b = new Simulation(71);
for (let i = 0; i < 240; i++) {
  a.step(1 / 60, idle);
  b.step(1 / 60, idle);
}
assert.deepEqual(a.state.enemies, b.state.enemies);
fs.rmSync(path.dirname(out), { recursive: true, force: true });
console.log('B00 core smoke: 8 groups of checks PASSED');
