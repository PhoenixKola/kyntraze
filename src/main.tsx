import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import { ModeBoundary } from './ui/ModeBoundary';
import { loadFonts } from './ui/fonts';
import './ui/touch';
import { applyAccess } from './core/access';
import { validateContent } from './content/validateContent';
const issues = validateContent();
if (issues.length) throw new Error(`Content validation failed: ${issues.join('; ')}`);
applyAccess();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ModeBoundary title="KYNTRAZE" backLabel="Reload the game" reloadOnly onExit={() => window.location.reload()}>
      <App />
    </ModeBoundary>
  </React.StrictMode>,
);
/** the title art is decoded before the splash lifts, so the first thing seen is the finished screen and never a half-drawn glow */
const boot = document.getElementById('boot'),
  art = new Image();
art.src = `${import.meta.env.BASE_URL}ui/title-bg.webp`;
const lift = () => {
  if (!boot) return;
  boot.classList.add('gone');
  window.setTimeout(() => boot.remove(), 700);
};
const t0 = performance.now();
Promise.race([Promise.all([art.decode().catch(() => undefined), loadFonts()]), new Promise(r => window.setTimeout(r, 3500))]).then(() =>
  window.setTimeout(lift, Math.max(0, 700 - (performance.now() - t0))),
);
