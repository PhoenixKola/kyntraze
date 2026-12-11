import { defineConfig, devices } from '@playwright/test';
import { p02RunDir } from './e2e/p02-run';
/** Phase 02 browser checks. Every invocation writes to its own git-ignored folder test-results/p02/<run-id>/ (P02_RUN, default a timestamp); Playwright only cleans the pw-output inside it.
 *  dev (port 5197): QA hooks (?qa=1) and local real WebSocket servers.   npx playwright test -c playwright.p02.config.ts --project=dev */
const chrome = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] } };
export default defineConfig({
  testDir: './e2e', outputDir: `${p02RunDir()}/pw-output`, timeout: 600_000, workers: 1, reporter: [['list']],
  projects: [{ name: 'dev', testMatch: ['p02-dev-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5197' } }, { name: 'prod', testMatch: ['p02-prod-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5194' } }],
  webServer: [{ command: 'npx vite --port 5197 --strictPort', url: 'http://127.0.0.1:5197', reuseExistingServer: true, timeout: 120_000 }, ...(process.env.P02_PROD ? [{ command: `npx vite preview --port 5194 --strictPort${process.env.P02_PROD_DIR ? ` --outDir "${process.env.P02_PROD_DIR}"` : ''}`, url: 'http://127.0.0.1:5194', reuseExistingServer: false, timeout: 120_000 }] : [])],
});
