import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
/** One evidence folder per Playwright invocation: test-results/target-e/<run-id> (TE_RUN). The id is a plain token, so it can never name a parent or sibling folder. */
const ROOT = resolve('test-results');
const RUN = (process.env.TE_RUN ??= new Date().toISOString().replace(/[:.]/g, '-'));
export function teRunDir(): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(RUN)) throw new Error(`TE_RUN must be a plain token, got "${RUN}"`);
  const dir = join(ROOT, 'target-e', RUN);
  if (!dir.startsWith(ROOT + sep)) throw new Error('run folder escapes test-results');
  return dir;
}
export function shotDir(...parts: string[]): string {
  const d = join(teRunDir(), ...parts);
  mkdirSync(d, { recursive: true });
  return d;
}
/** Reports live beside pw-output (which Playwright cleans), never inside it. */
export function report(name: string, data: unknown) {
  const dir = teRunDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), JSON.stringify(data, null, 1));
}
