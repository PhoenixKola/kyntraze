import { defineConfig, devices } from '@playwright/test';
import { p04RunDir } from './e2e/p04-run';
/** Phase 04 browser evidence (Tactics, Legends, Convergence, Beasts, Arena). Real GPU through ANGLE D3D11; P04_SWIFTSHADER=1 falls back to software GL. Each invocation writes to test-results/p04-<run-id>/ (P04_RUN).
 *  dev (port 5191): QA hooks (?qa=1) and local real WebSocket servers. prod (port 5192, P04_PROD=1): `vite preview` of dist/. */
const gl = process.env.P04_SWIFTSHADER ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const chrome = { ...devices['Desktop Chrome'], actionTimeout: 20_000, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, launchOptions: { args: [...gl, '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] },
  video: process.env.P04_VIDEO ? { mode: 'on' as const, size: { width: 1280, height: 720 } } : 'off' as const };
export default defineConfig({
  testDir: './e2e', outputDir: `${p04RunDir()}/pw-output`, timeout: 900_000, workers: 1, reporter: [['list']],
  projects: [{ name: 'dev', testMatch: ['p04-dev-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5191' } }, { name: 'prod', testMatch: ['p04-prod-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5192' } }],
  webServer: [{ command: 'npx vite --port 5191 --strictPort', url: 'http://127.0.0.1:5191', reuseExistingServer: true, timeout: 120_000 }, ...(process.env.P04_PROD ? [{ command: 'npx vite preview --port 5192 --strictPort', url: 'http://127.0.0.1:5192', reuseExistingServer: false, timeout: 120_000 }] : [])],
});
