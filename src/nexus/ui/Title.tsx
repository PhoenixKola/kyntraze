/** The universal KYNTRAZE title: franchise key art, one dominant "Enter the Nexus", a visible Quick Play, a quiet utility row. The legacy per-game test hooks appear only on QA / seed routes (see docs/project/B63-STATUS.md). */
import { systemReducedMotion } from '../../core/format';
import { useEffect, useRef, useState } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { GAME_IDS, GAMES, type GameId } from '../registry';
import { Glyph } from './glyphs';
import { Emblem } from '../../ui/emblems';
import './title.css';

const art = (p: string) => `${ASSET_BASE}art/nexus/${p}`;
export const isCompatRoute = () => {
  try {
    const q = new URLSearchParams(location.search);
    return (
      q.get('qa') === '1' ||
      q.has('seed') ||
      q.has('arena') ||
      q.has('hero') ||
      q.has('ascend') ||
      q.has('unlock') ||
      q.get('legacy') === '1'
    );
  } catch {
    return false;
  }
};
interface Props {
  onEnter: () => void;
  onQuick: () => void;
  onSettings: () => void;
  onArchives: () => void;
  onLaunch: (g: GameId) => void;
  onHorizons: () => void;
  best: string;
  resume?: boolean;
}
let introSeen = false;
const CREDITS: [string, string][] = [
  ['Design & direction', 'The KYNTRAZE owner'],
  ['Production', 'Built with Claude Code'],
  ['Artwork', "Original, generated with ImageGen from original prompts, then cleaned and fitted by the project's own scripts"],
  ['Music & sound', "Original, synthesised in code and by the project's own scripts; no samples or third-party recordings"],
  ['Software', 'Phaser, React, Vite (MIT) · TypeScript (Apache 2.0)'],
  ['Fonts', 'Barlow, Cinzel, Chakra Petch, Big Shoulders, Almendra, Philosopher, Alegreya and Kanit (SIL Open Font License 1.1)'],
];
function Credits({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => {
      window.removeEventListener('keydown', k, true);
      (prev as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);
  return (
    <div
      className="nxq-scrim kt-scrim"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-pad-root
    >
      <section
        ref={ref}
        className="kx-sheet kt-credits"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kt-credits-h"
        data-testid="credits"
      >
        <button type="button" className="kx-close" onClick={onClose} aria-label="Close credits" data-pad-cancel data-testid="credits-close">
          <Glyph n="close" size={18} />
        </button>
        <span className="kt-credits-glow" aria-hidden="true" />
        <header className="kt-credits-head">
          <img src={`${ASSET_BASE}ui/kit/logo-mark.webp`} alt="" draggable={false} />
          <p className="kx-eyebrow">Credits</p>
          <h2 id="kt-credits-h">KYNTRAZE</h2>
          <p className="kt-credits-line">Six games. One living world.</p>
        </header>
        <dl className="kt-credits-list">
          {CREDITS.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <footer className="kt-credits-foot">
          <b>Working title, not cleared for commercial release.</b>
          <br />
          Sources and licences: <code>LICENSE-NOTICES.md</code>
        </footer>
      </section>
    </div>
  );
}
/** "The Fracture Gate": the world art carries the right of the frame; brand, one dominant Enter, a quieter Quick Play and a utility rail sit in the calm left field. */
export function UniversalTitle({ onEnter, onQuick, onSettings, onArchives, onLaunch, onHorizons, best, resume }: Props) {
  const [credits, setCredits] = useState(false),
    compat = isCompatRoute(),
    root = useRef<HTMLElement>(null),
    [returning] = useState(() => introSeen);
  useEffect(() => {
    introSeen = true;
  }, []);
  const move = (e: React.PointerEvent) => {
    const el = root.current;
    if (!el || systemReducedMotion()) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    el.style.setProperty('--my', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  };
  return (
    <main
      ref={root}
      className={`nx63 nxt kt${returning ? ' nxt-return' : ''}`}
      data-testid="title-screen"
      aria-label="KYNTRAZE"
      onPointerMove={move}
    >
      <div className="kt-world" aria-hidden="true">
        <img
          src={art('title-gate.webp')}
          srcSet={`${art('title-gate-960.webp')} 960w, ${art('title-gate.webp')} 1920w`}
          sizes="100vw"
          alt=""
          draggable={false}
          decoding="async"
        />
      </div>
      <div className="kt-portal" aria-hidden="true" />
      <div className="kt-mist" aria-hidden="true">
        <i />
        <i />
      </div>
      <div className="kt-veil" aria-hidden="true" />
      <div className="nxt-bars" aria-hidden="true" />
      <div className="nxt-curtain" aria-hidden="true" />
      <section className="kt-panel" aria-label="Start">
        <header className="nxt-brand kt-brand">
          <img className="kt-crest" src={`${ASSET_BASE}ui/kit/logo-mark.webp`} alt="" draggable={false} />
          <h1 aria-label="KYNTRAZE">
            <span aria-hidden="true">KYNTRAZE</span>
          </h1>
          <p>Six games. One living world.</p>
        </header>
        <div className="kt-actions">
          <button type="button" className="kt-primary" onClick={onEnter} data-testid="enter-nexus-button" data-pad-default data-pad-start>
            <span className="kt-medal" aria-hidden="true">
              <Emblem n="gate" size={34} />
            </span>
            <span className="kt-label">
              <b>{resume ? 'Return to the Nexus' : 'Enter the Nexus'}</b>
              <small>Walk the living city between the six games</small>
            </span>
            <span className="kt-seam" aria-hidden="true" />
            <Glyph n="chev" size={22} className="kt-arrow" />
          </button>
          <button type="button" className="kt-secondary" onClick={onQuick} data-testid="quick-play-button">
            <span className="kt-medal" aria-hidden="true">
              <Emblem n="compass" size={26} />
            </span>
            <span className="kt-label">
              <b>Quick Play</b>
              <small>Go straight to any game</small>
            </span>
            <Glyph n="chev" size={18} className="kt-arrow" />
          </button>
        </div>
        <nav className="kt-util" aria-label="Utilities">
          <button type="button" onClick={onSettings} data-testid="settings-button">
            <Emblem n="settings" size={20} />
            <span>Settings</span>
          </button>
          <button type="button" onClick={onArchives} data-testid="archives-button">
            <Emblem n="archive" size={20} />
            <span>Archives</span>
          </button>
          <button type="button" onClick={() => setCredits(true)} data-testid="credits-button">
            <Emblem n="credits" size={20} />
            <span>Credits</span>
          </button>
        </nav>
      </section>
      <span className="kt-ver">v{typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'}</span>
      {compat && (
        <aside className="kt-dev" aria-label="Test and legacy shortcuts" data-testid="legacy-shortcuts">
          <span>QA</span>
          <button type="button" onClick={onEnter} data-testid="nexus-city-button">
            City
          </button>
          {GAME_IDS.map(id => (
            <button key={id} type="button" onClick={() => onLaunch(id)} data-testid={GAMES[id].testId}>
              {GAMES[id].short}
            </button>
          ))}
          <button type="button" onClick={onHorizons} data-testid="horizons-button" title={best}>
            Horizons
          </button>
        </aside>
      )}
      {credits && <Credits onClose={() => setCredits(false)} />}
    </main>
  );
}
