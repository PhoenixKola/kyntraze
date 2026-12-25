/** TEST-ONLY harness (never part of the production build: vite builds index.html only). Renders the real Nexus avatar picker against an isolated registry of the four shipped heroes plus N synthetic identities: ?n=5|8|12. */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PRODUCTION } from '../src/characters/catalog';
import { createRegistry } from '../src/characters/registry';
import { provideRegistry } from '../src/characters/resolve';
import { crowd } from '../src/tests/characters/fixtures';
import { AvatarPicker } from '../src/nexus/ui/Panels';
import '../src/ui/fonts.css';
import '../src/ui/tokens.css';
import '../src/ui/themes.css';
import '../src/app/ui.css';
import '../src/nexus/ui/css/shared.css';
import '../src/nexus/ui/css/avatar.css';
import '../src/nexus/ui/css/city.css';
import '../src/nexus/ui/css/launch.css';
import '../src/nexus/ui/css/world-map.css';

const n = Math.max(PRODUCTION.length, Math.min(24, Number(new URLSearchParams(location.search).get('n')) || 5));
const fixtures = crowd(n - PRODUCTION.length).map((c, i) => ({
  ...c,
  status: 'published' as const,
  name: i === 0 ? 'AN EXTREMELY LONG SYNTHETIC NAME' : `TESTER ${i + 1}`,
  title: i % 3 === 0 ? 'A VERY LONG SYNTHETIC TITLE LINE' : 'TEST ONLY',
}));
provideRegistry(createRegistry([...PRODUCTION, ...fixtures]) as never);
function App() {
  const [avatar, setAvatar] = useState<string>(new URLSearchParams(location.search).get('pick') ?? 'kai');
  const [app, setApp] = useState(0),
    [hide, setHide] = useState(false);
  return (
    <div className="nx63">
      <AvatarPicker
        avatar={avatar}
        appearance={app}
        earned={{ kai: 2 }}
        hideFamiliar={hide}
        onPick={h => {
          setAvatar(h);
          setApp(0);
        }}
        onAppearance={setApp}
        onFamiliar={setHide}
        onClose={() => undefined}
      />
    </div>
  );
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
