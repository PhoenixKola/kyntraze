import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
/** One evidence folder per Playwright invocation: test-results/target-d/<run-id> (TD_RUN). The id is a plain token, so it can never name a parent or sibling folder. */
const ROOT = resolve('test-results');
const RUN = (process.env.TD_RUN ??= new Date().toISOString().replace(/[:.]/g, '-'));
export function tdRunDir(): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(RUN)) throw new Error(`TD_RUN must be a plain token, got "${RUN}"`);
  const dir = join(ROOT, 'target-d', RUN);
  if (!dir.startsWith(ROOT + sep)) throw new Error('run folder escapes test-results');
  return dir;
}
export function shotDir(...parts: string[]): string {
  const d = join(tdRunDir(), ...parts);
  mkdirSync(d, { recursive: true });
  return d;
}
/** Reports live beside pw-output (which Playwright cleans), never inside it. */
export function report(name: string, data: unknown) {
  const dir = tdRunDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), JSON.stringify(data, null, 1));
}
