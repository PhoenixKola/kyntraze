import { defineConfig, devices } from '@playwright/test';
import { p01cRunDir } from './e2e/p01c-run';
/** Phase 01 closeout browser checks. Every invocation writes to its own git-ignored folder test-results/p01-closeout/<run-id>/ (P01C_RUN, default a timestamp); Playwright may only clean the pw-output inside it, never a sibling or parent evidence folder.
 *  dev   (port 5196): QA hooks (?qa=1) for texture traces, co-op and transformation flows.   npx playwright test -c playwright.p01c.config.ts --project=dev
 *  prod  (port 5195): production preview for load and in-play lifecycle measurements.          npx playwright test -c playwright.p01c.config.ts --project=prod */
const chrome = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] } };
export default defineConfig({
  testDir: './e2e', outputDir: `${p01cRunDir()}/pw-output`, timeout: 600_000, workers: 1, reporter: [['list']],
  projects: [
    { name: 'dev', testMatch: ['p01c-dev-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5196' } },
    { name: 'prod', testMatch: ['p01c-prod-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5195' } },
  ],
  webServer: [
    { command: 'npx vite --port 5196 --strictPort', url: 'http://127.0.0.1:5196', reuseExistingServer: true, timeout: 120_000 },
    { command: 'npx vite preview --port 5195 --strictPort', url: 'http://127.0.0.1:5195', reuseExistingServer: true, timeout: 120_000 },
  ],
});
