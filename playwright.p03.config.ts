import { defineConfig, devices } from '@playwright/test';
import { p03RunDir } from './e2e/p03-run';
/** Phase 03 browser evidence. Real GPU through ANGLE D3D11 (this machine: RTX 3070 Ti); P03_SWIFTSHADER=1 falls back to software GL. Each invocation writes to test-results/p03-<run-id>/ (P03_RUN).
 *  dev (port 5197): QA hooks (?qa=1) and local real WebSocket servers. prod (port 5194, P03_PROD=1): `vite preview` of dist/ (or P03_PROD_DIR). */
const gl = process.env.P03_SWIFTSHADER ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const chrome = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, launchOptions: { args: [...gl, '--autoplay-policy=no-user-gesture-required'] } };
export default defineConfig({
  testDir: './e2e', outputDir: `${p03RunDir()}/pw-output`, timeout: 900_000, workers: 1, reporter: [['list']],
  projects: [{ name: 'dev', testMatch: ['p03-dev-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5197' } }, { name: 'prod', testMatch: ['p03-prod-*.spec.ts'], use: { ...chrome, baseURL: 'http://127.0.0.1:5194' } }],
  webServer: [{ command: 'npx vite --port 5197 --strictPort', url: 'http://127.0.0.1:5197', reuseExistingServer: true, timeout: 120_000 }, ...(process.env.P03_PROD ? [{ command: `npx vite preview --port 5194 --strictPort${process.env.P03_PROD_DIR ? ` --outDir "${process.env.P03_PROD_DIR}"` : ''}`, url: 'http://127.0.0.1:5194', reuseExistingServer: false, timeout: 120_000 }] : [])],
});
