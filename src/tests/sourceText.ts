import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Source text with every run of whitespace collapsed, so a check on what the code says never depends on how it is laid out. */
export const flat = (text: string) => text.replace(/\s+/g, ' ');

/** The stylesheets one part of the game loads, in cascade order, as one text (reads its styles.ts). */
export const stylesOf = (part: string) => {
  const list = join('src', part, 'styles.ts');
  return [...readFileSync(list, 'utf8').matchAll(/^import '([^']+\.css)';/gm)]
    .map(m => readFileSync(join(dirname(list), m[1]), 'utf8').replace(/\r\n/g, '\n'))
    .join('\n');
};
