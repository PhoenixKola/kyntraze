import { defineConfig, devices } from '@playwright/test';
import { teRunDir } from './e2e/te-run';
/** Targeted Pass E browser evidence (four-hero ability VFX). Real GPU through ANGLE D3D11; TA_SWIFTSHADER=1 falls back to software GL. Each invocation writes to test-results/target-e/<run-id>/ (TE_RUN).
 *  dev (port 5191): QA hooks (?qa=1) and the local game server on 2567. TA_VIDEO=1 records 1280x720 films. TC_BASE points the dev project at another server (a baseline build). */
const gl = process.env.TA_SWIFTSHADER ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const chrome = { ...devices['Desktop Chrome'], actionTimeout: 20_000, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, video: process.env.TA_VIDEO ? { mode: 'on' as const, size: { width: 1280, height: 720 } } : 'off' as const, launchOptions: { args: [...gl, ...(process.env.TC_UNCAP ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] } };
export default defineConfig({
  testDir: './e2e', outputDir: `${teRunDir()}/pw-output`, timeout: 900_000, workers: 1, reporter: [['list']],
  projects: [{ name: 'dev', testMatch: ['te-dev-*.spec.ts'], use: { ...chrome, baseURL: process.env.TC_BASE ?? 'http://127.0.0.1:5191' } }],
  webServer: [{ command: 'npx vite --port 5191 --strictPort', url: 'http://127.0.0.1:5191', reuseExistingServer: true, timeout: 120_000 }, { command: 'npx vite-node src/server/main.ts', url: 'http://127.0.0.1:2567/legends/health', reuseExistingServer: true, timeout: 120_000 }],
});
