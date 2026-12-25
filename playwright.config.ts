import { defineConfig, devices } from '@playwright/test';
/** Every browser suite, in one place.
 *    npx playwright test --project=dev te-dev-fixes      feature evidence (real GPU, long budget): *-dev-*.spec.ts
 *    npx playwright test --project=game legends.spec     per-game flows (2 min budget): everything else
 *    PW_PROD=1 npx playwright test --project=prod        the built game (run `npm run build` first): *-prod-*.spec.ts and the frame-time specs
 *  PW_VIDEO=1 records films, PW_SWIFTSHADER=1 uses software GL, PW_UNCAP=1 lifts vsync, PW_BASE points at another running build.
 *  Ports 5191, 5192 and 2591 keep clear of other local projects and of a game server left running on 2567; no spec ever talks to the official one. */
const on = (k: string) => Boolean(process.env[k]);
const DEV = process.env.PW_BASE ?? 'http://127.0.0.1:5191',
  PROD = process.env.PW_BASE ?? 'http://127.0.0.1:5192',
  GAME_PORT = '2591',
  SERVER = `http://127.0.0.1:${GAME_PORT}/health`;
const size = { width: 1280, height: 720 };
const gl = on('PW_SWIFTSHADER')
  ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']
  : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const args = [
  ...gl,
  ...(on('PW_UNCAP') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
  '--autoplay-policy=no-user-gesture-required',
  '--enable-precise-memory-info',
  '--js-flags=--expose-gc',
];
const film = {
  ...devices['Desktop Chrome'],
  actionTimeout: 20_000,
  viewport: size,
  deviceScaleFactor: 1,
  video: on('PW_VIDEO') ? { mode: 'on' as const, size } : ('off' as const),
  launchOptions: { args },
};
const prodSpecs = ['*-prod-*.spec.ts', 'prod-smoke.spec.ts', 'p01-*.spec.ts', 'p04-perf.spec.ts'];
const serve = (command: string, url: string, env: Record<string, string> = {}) => ({
  command,
  url,
  env,
  reuseExistingServer: true,
  timeout: 240_000,
});
export default defineConfig({
  testDir: './e2e',
  outputDir: process.env.PW_OUT ?? 'test-results/pw-output',
  reporter: [['list']],
  projects: [
    { name: 'dev', testMatch: ['*-dev-*.spec.ts'], timeout: 900_000, fullyParallel: false, use: { ...film, baseURL: DEV } },
    {
      name: 'game',
      testIgnore: ['*-dev-*.spec.ts', ...prodSpecs],
      timeout: 120_000,
      use: { ...devices['Desktop Chrome'], baseURL: DEV, launchOptions: { args: gl } },
    },
    ...(on('PW_PROD') ? [{ name: 'prod', testMatch: prodSpecs, timeout: 600_000, use: { ...film, baseURL: PROD } }] : []),
  ],
  workers: 2,
  webServer: process.env.PW_BASE
    ? []
    : [
        serve('npx vite --port 5191 --strictPort', DEV, { VITE_KYNT_LOCAL_PORT: GAME_PORT }),
        serve('npx vite-node src/server/main.ts', SERVER, { PORT: GAME_PORT }),
        ...(on('PW_PROD') ? [serve('npx vite preview --port 5192 --strictPort', PROD)] : []),
      ],
});
