import { defineConfig, devices } from '@playwright/test';
import { p05cRunDir } from './e2e/p05c-run';
/** Phase 05 closeout browser evidence (title, Living Nexus, all six games' UI). Real GPU through ANGLE D3D11; P05_SWIFTSHADER=1 falls back to software GL. Each invocation writes to test-results/p05-closeout/<run-id>/ (P05C_RUN).
 *  dev (port 5191): QA hooks (?qa=1) and the local game server on 2567. prod (port 5192, P05C_PROD=1): `vite preview` of dist/. */
const gl = process.env.P05_SWIFTSHADER ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const chrome = { ...devices['Desktop Chrome'], actionTimeout: 20_000, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, launchOptions: { args: [...gl, '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] },
  video: process.env.P05C_VIDEO ? { mode: 'on' as const, size: { width: 1280, height: 720 } } : 'off' as const };
export default defineConfig({
  testDir: './e2e', outputDir: `${p05cRunDir()}/pw-output`, timeout: 900_000, workers: 1, reporter: [['list']],
  projects: [{ name: 'dev', testMatch: ['p05c-dev-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5191' } }, { name: 'prod', testMatch: ['p05c-prod-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5192' } }],
  webServer: [{ command: 'npx vite --port 5191 --strictPort', url: 'http://127.0.0.1:5191', reuseExistingServer: true, timeout: 120_000 }, { command: 'npx vite-node src/server/main.ts', url: 'http://127.0.0.1:2567/legends/health', reuseExistingServer: true, timeout: 120_000 },
    ...(process.env.P05C_PROD ? [{ command: 'npx vite preview --port 5192 --strictPort', url: 'http://127.0.0.1:5192', reuseExistingServer: false, timeout: 120_000 }] : [])],
});
