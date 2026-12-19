import { afterEach } from 'vitest';

// Synchronous suites never reach the event loop on their own, so a long file makes vitest's worker messages time out.
const yieldLoop = setImmediate;
afterEach(() => new Promise<void>(resolve => void yieldLoop(resolve)));
