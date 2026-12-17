import { defineConfig, devices } from '@playwright/test';
import { p07RunDir } from './e2e/p07-run';
/** Phase 07 browser evidence (final integration, lifecycle, defect regressions). Real GPU through ANGLE D3D11; P07_SWIFTSHADER=1 falls back to software GL. Each invocation writes to test-results/p07/<run-id>/ (P07_RUN).
 *  dev (port 5191): QA hooks (?qa=1) and the local game server on 2567. prod (port 5192, P07_PROD=1): `vite preview` of dist/. P07_VIDEO=1 records 1280x720 films. */
const gl = process.env.P07_SWIFTSHADER ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const chrome = { ...devices['Desktop Chrome'], actionTimeout: 20_000, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, video: process.env.P07_VIDEO ? { mode: 'on' as const, size: { width: 1280, height: 720 } } : 'off' as const, launchOptions: { args: [...gl, '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] } };
export default defineConfig({
  testDir: './e2e', outputDir: `${p07RunDir()}/pw-output`, timeout: 900_000, workers: 1, reporter: [['list']],
  projects: [{ name: 'dev', testMatch: ['p07-dev-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5191' } }, { name: 'prod', testMatch: ['p07-prod-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5192' } }],
  webServer: [{ command: 'npx vite --port 5191 --strictPort', url: 'http://127.0.0.1:5191', reuseExistingServer: true, timeout: 120_000 }, { command: 'npx vite-node src/server/main.ts', url: 'http://127.0.0.1:2567/legends/health', reuseExistingServer: true, timeout: 120_000 },
    ...(process.env.P07_PROD ? [{ command: 'npx vite preview --port 5192 --strictPort', url: 'http://127.0.0.1:5192', reuseExistingServer: false, timeout: 120_000 }] : [])],
});
