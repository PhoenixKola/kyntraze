import { defineConfig, devices } from '@playwright/test';
/** The existing per-game e2e suites, run against the P04 dev server (port 5191) so they never touch ports other local projects use. */
export default defineConfig({
  testDir: './e2e', testIgnore: ['p04-*.spec.ts', 'p05-*.spec.ts', 'p05c-*.spec.ts'], outputDir: process.env.LEGACY_OUT ?? 'test-results/p04-closeout/legacy/pw-output', timeout: 30000, workers: 2, reporter: [['list']],
  // P04_LEGACY_GPU=1: the same real-GPU flags as playwright.p04.config (ANGLE D3D11), to tell a software-GL limitation from a code fault
  use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:5191', ...(process.env.P04_LEGACY_GPU ? { launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } } : {}) },
  // the online specs (Convergence B60) talk to the game server on its local default port (npm run server): started here so they never need the official one
  webServer: [{ command: 'npx vite --port 5191 --strictPort', url: 'http://127.0.0.1:5191', reuseExistingServer: true, timeout: 120_000 }, { command: 'npx vite-node src/server/main.ts', url: 'http://127.0.0.1:2567/legends/health', reuseExistingServer: true, timeout: 120_000 }],
});
