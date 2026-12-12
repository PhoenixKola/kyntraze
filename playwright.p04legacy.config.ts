import { defineConfig, devices } from '@playwright/test';
/** The existing per-game e2e suites, run against the P04 dev server (port 5191) so they never touch ports other local projects use. */
export default defineConfig({
  testDir: './e2e', testIgnore: ['p04-*.spec.ts'], outputDir: 'test-results/p04-closeout/legacy/pw-output', timeout: 30000, workers: 2, reporter: [['list']],
  use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:5191' },
  webServer: { command: 'npx vite --port 5191 --strictPort', url: 'http://127.0.0.1:5191', reuseExistingServer: true, timeout: 120_000 },
});
