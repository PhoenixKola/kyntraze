import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
/** One evidence folder per Playwright invocation: test-results/p04-<run-id>, or test-results/p04-closeout/<run-id> with P04_CLOSEOUT=1. The id is a plain token, so it can never name a parent or sibling folder. */
const ROOT = resolve('test-results');
const RUN = (process.env.P04_RUN ??= new Date().toISOString().replace(/[:.]/g, '-'));
export function p04RunDir(): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(RUN)) throw new Error(`P04_RUN must be a plain token, got "${RUN}"`);
  const dir = process.env.P04_CLOSEOUT ? join(ROOT, 'p04-closeout', RUN) : join(ROOT, `p04-${RUN}`);
  if (!dir.startsWith(ROOT + sep)) throw new Error('run folder escapes test-results');
  return dir;
}
/** Reports live beside pw-output (which Playwright cleans), never inside it. */
export function report(name: string, data: unknown) {
  const dir = p04RunDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), JSON.stringify(data, null, 1));
}
