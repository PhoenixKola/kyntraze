/** TEST-ONLY harness (not a production build input): the real Rush HeroSelect against an isolated registry of the shipped five plus synthetic (n = total) identities: ?n=5|8|12. */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PRODUCTION } from '../src/characters/catalog';
import { createRegistry } from '../src/characters/registry';
import { provideRegistry } from '../src/characters/resolve';
import { crowd } from '../src/tests/characters/fixtures';
import { HeroSelect } from '../src/app/ui/HeroSelect';
import { registerHeroView, type FormView } from '../src/app/heroKitView';
import { migrateSave, withEverythingUnlocked } from '../src/sim/SaveSystem';
import type { HeroId } from '../src/content/heroes';

import '../src/ui/fonts.css';
import '../src/ui/tokens.css';
import '../src/ui/themes.css';
import '../src/ui/kx.css';
import '../src/app/ui.css';
import '../src/nexus/ui/css/shared.css';
import '../src/nexus/ui/css/avatar.css';
import '../src/nexus/ui/css/city.css';
import '../src/nexus/ui/css/launch.css';
import '../src/nexus/ui/css/world-map.css';
import '../src/app/nexus.css';
import '../src/app/b29.css';
import '../src/app/b29-title.css';
import '../src/app/b30.css';
import '../src/app/css/kit.css';
import '../src/app/css/kit-passes.css';
import '../src/app/css/modes-and-horizons.css';
import '../src/app/css/rival-hunt.css';
import '../src/app/b30-1-hud.css';
import '../src/app/b31b.css';
const n = Math.max(PRODUCTION.length, Math.min(24, Number(new URLSearchParams(location.search).get('n')) || 5));
const fixtures = crowd(n - PRODUCTION.length).map((c, i) => ({
  ...c,
  status: 'published' as const,
  name: i === 0 ? 'AN EXTREMELY LONG SYNTHETIC NAME' : `TESTER ${i + 1}`,
  title: i % 3 === 0 ? 'A VERY LONG SYNTHETIC TITLE LINE' : 'TEST ONLY',
}));
provideRegistry(createRegistry([...PRODUCTION, ...fixtures]) as never);
for (const f of fixtures) {
  const forms: FormView[] = f.forms.map((fm, k) => ({
    k: k === 0 ? 'base' : `f${k}`,
    label: k === 0 ? 'Base' : fm.name,
    full: fm.name,
    kitIcon: 'base',
    sheet: `art/${fm.animFolder}/south/sheets/kai_south_idle.png`,
    frame: [152, 167],
    how: k === 0 ? 'Always available' : 'Test unlock',
  }));
  registerHeroView(
    f.id,
    {
      forms,
      fantasy: 'A synthetic identity used to prove the roster layout.',
      style: 'Test hero · layout fixture',
      kit: () => [{ key: 'Q', name: 'Fixture strike', text: 'A test ability.', icon: 'dash' }],
    },
    f.forms.length,
  );
}
const save = withEverythingUnlocked(migrateSave(null));
function App() {
  const [hero, setHero] = useState<HeroId>((new URLSearchParams(location.search).get('pick') ?? 'kai') as HeroId),
    [seed, setSeed] = useState('');
  return (
    <div className="app">
      <HeroSelect
        hero={hero}
        onHero={setHero}
        onProgress={() => undefined}
        onBack={() => undefined}
        onStart={() => {
          (window as unknown as { __started?: string }).__started = hero;
        }}
        seed={seed}
        onSeed={setSeed}
        arena={'gloam' as never}
        onArena={() => undefined}
        save={save}
      />
    </div>
  );
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
