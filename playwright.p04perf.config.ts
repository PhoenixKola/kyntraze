import { defineConfig, devices } from '@playwright/test';
/** P04 closeout production performance: one already-running `vite preview` per build (P04_PERF_URL), so baselines from other worktrees run the same spec. Same GPU flags as playwright.p04.config.ts, plus vsync and the frame-rate limit lifted so frame times show real headroom instead of the 60 Hz cap. */
const gl = process.env.P04_SWIFTSHADER ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
export default defineConfig({
  testDir: './e2e', testMatch: ['p04-perf.spec.ts'], outputDir: 'test-results/p04-closeout/perf/pw-output', timeout: 600_000, workers: 1, reporter: [['list']],
  use: { ...devices['Desktop Chrome'], actionTimeout: 20_000, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, baseURL: process.env.P04_PERF_URL ?? 'http://127.0.0.1:5192', video: 'off', launchOptions: { args: [...gl, '--disable-gpu-vsync', '--disable-frame-rate-limit', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] } },
});
