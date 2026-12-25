import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['src/tests/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['src/tests/setup.ts'],
    maxWorkers: '50%',
    testTimeout: 30_000,
  },
}); // at one worker per core the long synchronous suites starve the main process and onTaskUpdate RPCs time out
