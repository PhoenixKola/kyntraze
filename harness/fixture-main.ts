/* DEV-ONLY isolated composition: the production app with the synthetic test hero installed through the same public extension points a new hero uses
   (registry, Rush kit/combat/form policy/familiar, Tactics/Legends/Convergence/Beasts/Arena bundles). `?crowd=N` adds N long-named Rush/Nexus-only
   heroes for picker stress. Nothing here is reachable from index.html or the production build. */
import { PRODUCTION } from '../src/characters/catalog';
import { activeRegistry } from '../src/characters/resolve';
import type { CharacterDef } from '../src/characters/model';
import { fixtureHero, crowd } from '../src/tests/characters/fixtures';
import { installFixtureHeroes } from '../src/tests/characters/fixtureRuntime';
import { tacticsFixture, beastsFixture, installArenaFixture } from '../src/tests/characters/modeFixtures';
import { legendsFixture } from '../src/tests/characters/legendsFixture';
import { convergenceFixture } from '../src/tests/characters/convergenceFixture';
import { registerTacticsHero } from '../src/tactics/content';
import { CHOREO, registerTacticsView } from '../src/tactics/presentation/choreo';
import { KITS, registerLegendsView } from '../src/legends/presentation/kits';
import { registerLegendsHero } from '../src/legends/content/register';
import { registerConvergenceHero } from '../src/convergence/content/register';
import { registerBeastsEcho } from '../src/beasts/content/register';
import { registerHeroFx } from '../src/game/render/registeredHero';
import { registerHeroView, type FormView } from '../src/app/heroKitView';

const q = new URLSearchParams(location.search),
  n = Math.max(0, Math.min(12, Number(q.get('crowd') ?? 0) | 0));
const fixture = { ...fixtureHero, status: 'published' as const };
const extras: CharacterDef[] = crowd(n).map(
  c =>
    ({
      ...c,
      modes: { rush: { role: 'action-hero' }, nexus: { role: 'avatar' } },
      staged: {
        tactics: 'picker stress fixture',
        legends: 'picker stress fixture',
        convergence: 'picker stress fixture',
        beasts: 'picker stress fixture',
        arena: 'picker stress fixture',
      },
    }) as never,
);
installFixtureHeroes([fixture, ...extras]);
const reg = activeRegistry() as never;
registerTacticsHero(tacticsFixture(), reg);
registerTacticsView(fixture.id, {
  hit: 'tf/hit_sora',
  choreo: Object.fromEntries(
    Object.keys(CHOREO)
      .filter(k => k.startsWith('sora_'))
      .map(k => [k.replace('sora_', `${fixture.id}_`), CHOREO[k]]),
  ),
});
registerLegendsHero(legendsFixture(), reg);
registerLegendsView(fixture.id, {
  tint: 0x9fe8ff,
  family: 'sora/sm_hit',
  kits: Object.fromEntries(['champion', 'f1', 'f2', 'od'].map(k => [`${fixture.id}_${k}`, KITS[`sora_${k}`]])),
});
registerConvergenceHero(convergenceFixture(), reg);
registerBeastsEcho(beastsFixture(), reg);
installArenaFixture();
/* the selector read-out of each test hero through the public hero-view hook: its own appearances (idle sheets from the art folders its forms declare) */
const FRAME: Record<string, [number, number]> = { sora: [152, 167], 'sora-f1': [152, 177], 'sora-f2': [156, 180] };
for (const d of [fixture, ...extras]) {
  const forms: FormView[] = d.forms.map((fm, k) => ({
    k: k === 0 ? 'base' : `f${k}`,
    label: k === 0 ? 'Base' : fm.name,
    full: fm.name,
    kitIcon: 'base',
    sheet: `art/${fm.animFolder}/south/sheets/${fm.animFolder.split('-')[0]}_south_idle.png`,
    frame: FRAME[fm.animFolder] ?? [152, 167],
    how: k === 0 ? 'Always available' : 'Awakens in a run with F (test unlock)',
  }));
  registerHeroView(
    d.id,
    {
      forms,
      fantasy: 'A synthetic hero that proves the character framework through real scenes.',
      style: 'Test hero · extensibility fixture',
      kit: () => [
        { key: 'Q', name: 'Prism Burst', text: 'Ring burst around the hero.', icon: 'sora_q' },
        { key: 'E', name: 'Tether', text: 'One heavy hit.', icon: 'sora_e' },
        { key: 'R', name: 'Collapse', text: 'A big single hit.', icon: 'sora_r' },
      ],
    },
    d.forms.length,
  );
}
/* the fixture's own effect layer through the public hook: a thin ring that follows the hero (no camera shake, zoom or hitstop of its own) */
for (const id of [fixture.id, ...extras.map(c => c.id)])
  registerHeroFx(id, scene => {
    const g = scene.add.graphics().setDepth(5);
    return {
      update(_s, _dt, reduced, _crowded, wx, wy) {
        g.clear();
        if (!reduced) g.lineStyle(2, 0x33ccaa, 0.5).strokeEllipse(wx, wy, 70, 26);
      },
      takeShake: () => 0,
      cameraZoom: () => 1,
      takeHitstop: () => 0,
      destroy() {
        g.destroy();
      },
    };
  });
(window as unknown as { __fixture: unknown }).__fixture = { heroes: [...PRODUCTION.map(c => c.id), fixture.id, ...extras.map(c => c.id)] };
await import('../src/main');
