import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
/** One evidence folder per Playwright invocation: test-results/p02/<run-id>. The id is a plain token, so it can never name a parent or sibling folder. */
const ROOT = resolve('test-results', 'p02');
const RUN = (process.env.P02_RUN ??= new Date().toISOString().replace(/[:.]/g, '-'));
export function p02RunDir(): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(RUN)) throw new Error(`P02_RUN must be a plain token, got "${RUN}"`);
  const dir = join(ROOT, RUN);
  if (!dir.startsWith(ROOT + sep)) throw new Error('run folder escapes test-results/p02');
  return dir;
}
/** Reports live beside pw-output (which Playwright cleans), never inside it. */
export function report(name: string, data: unknown) {
  const dir = p02RunDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), JSON.stringify(data, null, 1));
}
