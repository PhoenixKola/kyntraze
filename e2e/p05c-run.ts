import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
/** One evidence folder per Playwright invocation: test-results/p05-closeout/<run-id> (P05C_RUN). The id is a plain token, so it can never name a parent or sibling folder. */
const ROOT = resolve('test-results');
const RUN = (process.env.P05C_RUN ??= new Date().toISOString().replace(/[:.]/g, '-'));
export function p05cRunDir(): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(RUN)) throw new Error(`P05C_RUN must be a plain token, got "${RUN}"`);
  const dir = join(ROOT, 'p05-closeout', RUN);
  if (!dir.startsWith(ROOT + sep)) throw new Error('run folder escapes test-results');
  return dir;
}
export function shotDir(...parts: string[]): string {
  const d = join(p05cRunDir(), ...parts);
  mkdirSync(d, { recursive: true });
  return d;
}
/** Reports live beside pw-output (which Playwright cleans), never inside it. */
export function report(name: string, data: unknown) {
  const dir = p05cRunDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), JSON.stringify(data, null, 1));
}
