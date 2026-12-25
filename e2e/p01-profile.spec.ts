import { test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
/** Perfection P01: CPU profile (self time by function) of a real Convergence trial match, to find the long-task source. Results: test-results/p01/<P01_LABEL>/profile-convergence.json */
const DIR = `test-results/p01/${process.env.P01_LABEL ?? 'run'}`;
type Node = {
  id: number;
  callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number };
  hitCount?: number;
  children?: number[];
};

test('profile convergence trial', async ({ page }) => {
  test.setTimeout(240000);
  mkdirSync(DIR, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=11');
  await page.getByTestId('convergence-button').click({ timeout: 60000 });
  await page.getByTestId('cv-menu').waitFor({ timeout: 60000 });
  await page.getByTestId('cv-play').click();
  await page.getByTestId('cv-start').click();
  await page.getByTestId('cv-trial').waitFor({ timeout: 60000 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('Profiler.start');
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    for (const id of ['cv-offer-0', 'cv-offer-1']) {
      const o = page.getByTestId(id);
      if (await o.count()) await o.click({ timeout: 500 }).catch(() => undefined);
    }
    const r = page.getByTestId('cv-ready');
    if (await r.count()) await r.click({ timeout: 500 }).catch(() => undefined);
    await page.waitForTimeout(700);
  }
  const { profile } = (await cdp.send('Profiler.stop')) as { profile: { nodes: Node[]; samples: number[]; timeDeltas: number[] } };
  const self = new Map<number, number>();
  profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0)));
  const byFn = new Map<string, number>(),
    byFile = new Map<string, number>();
  let total = 0;
  for (const n of profile.nodes) {
    const t = (self.get(n.id) ?? 0) / 1000;
    total += t;
    const f = n.callFrame,
      file = f.url.split('/').pop() || f.functionName || '(native)';
    const k = `${f.functionName || '(anon)'} @ ${file}:${f.lineNumber + 1}:${f.columnNumber + 1}`;
    byFn.set(k, (byFn.get(k) ?? 0) + t);
    byFile.set(file, (byFile.get(file) ?? 0) + t);
  }
  const top = (m: Map<string, number>, n: number) =>
    [...m]
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k, v]) => ({ k, ms: Math.round(v), pct: Math.round((v / total) * 1000) / 10 }));
  writeFileSync(
    `${DIR}/profile-convergence.json`,
    JSON.stringify({ totalMs: Math.round(total), byFile: top(byFile, 15), byFunction: top(byFn, 40) }, null, 1),
  );
  writeFileSync(`${DIR}/profile-convergence.cpuprofile`, JSON.stringify(profile));
});
