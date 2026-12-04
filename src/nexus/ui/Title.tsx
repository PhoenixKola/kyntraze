/** The universal KYNTRAZE title: franchise key art, one dominant "Enter the Nexus", a visible Quick Play, a quiet utility row. The legacy per-game test hooks appear only on QA / seed routes (see docs/project/B63-STATUS.md). */
import { useEffect, useRef, useState } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { GAME_IDS, GAMES, type GameId } from '../registry';
import { Glyph } from './glyphs';

const art = (p: string) => `${ASSET_BASE}art/nexus/${p}`;
export const isCompatRoute = () => { try { const q = new URLSearchParams(location.search); return q.get('qa') === '1' || q.has('seed') || q.has('arena') || q.has('hero') || q.has('ascend') || q.has('unlock') || q.get('legacy') === '1'; } catch { return false; } };
interface Props { onEnter: () => void; onQuick: () => void; onSettings: () => void; onArchives: () => void; onLaunch: (g: GameId) => void; onHorizons: () => void; best: string; resume?: boolean }
const CREDITS: [string, string][] = [
  ['Design & direction', 'The KYNTRAZE owner'], ['Production', 'Built with Claude Code'], ['Artwork', 'Original art generated with ImageGen from the project art bible, then cleaned and composed by hand'],
  ['Music & sound', 'Synthesised in the browser by the game; no third-party recordings'], ['Engine & libraries', 'React, Phaser, Vite, TypeScript (MIT)'], ['Notices', 'Full third-party licence notices: LICENSE-NOTICES.md in the project'],
];
function Credits({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const prev = document.activeElement; ref.current?.querySelector<HTMLElement>('button')?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }; window.addEventListener('keydown', k, true); return () => { window.removeEventListener('keydown', k, true); (prev as HTMLElement | null)?.focus?.(); }; }, [onClose]);
  return <div className="nxq-scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }} data-pad-root><section ref={ref} className="nx-card nx-credits" role="dialog" aria-modal="true" aria-label="Credits" data-testid="credits">
    <header><div><small>KYNTRAZE</small><h2>Credits</h2></div><button type="button" className="nxq-x" onClick={onClose} aria-label="Close credits" data-pad-cancel data-testid="credits-close"><Glyph n="close" size={18}/></button></header>
    <dl>{CREDITS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section></div>;
}
export function UniversalTitle({ onEnter, onQuick, onSettings, onArchives, onLaunch, onHorizons, best, resume }: Props) {
  const [credits, setCredits] = useState(false), compat = isCompatRoute();
  return <main className="nx63 nxt" data-testid="title-screen" aria-label="KYNTRAZE">
    <div className="nxt-art" style={{ backgroundImage: `url(${art('title.webp')})` }} aria-hidden="true"/>
    <div className="nxt-rays" aria-hidden="true"/><div className="nxt-motes" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties}/>)}</div>
    <div className="nxt-shade" aria-hidden="true"/>
    <header className="nxt-top"><span className="nxt-ver">v{typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'}</span></header>
    <section className="nxt-dock">
      <div className="nxt-brand"><img src={`${ASSET_BASE}ui/kit/logo-mark.webp`} alt="" draggable={false}/><div><h1>KYNTRAZE</h1><p>Six games. One living world.</p></div></div>
      <div className="nxt-actions">
        <button type="button" className="nxt-main" onClick={onEnter} data-testid="enter-nexus-button" data-pad-default data-pad-start><span className="nxt-main-glow" aria-hidden="true"/><i><Glyph n="star" size={22}/></i><span><b>{resume ? 'RETURN TO THE NEXUS' : 'ENTER THE NEXUS'}</b><small>Walk the living city</small></span></button>
        <button type="button" className="nxt-quick" onClick={onQuick} data-testid="quick-play-button"><i><Glyph n="bolt" size={20}/></i><span><b>QUICK PLAY</b><small>Any game, one step</small></span></button>
      </div>
      <nav className="nxt-util" aria-label="Utilities">
        <button type="button" onClick={onSettings} data-testid="settings-button"><Glyph n="gear" size={16}/>Settings</button>
        <button type="button" onClick={onArchives} data-testid="archives-button"><Glyph n="star" size={16}/>Archives</button>
        <button type="button" onClick={() => setCredits(true)} data-testid="credits-button"><Glyph n="info" size={16}/>Credits</button>
      </nav>
    </section>
    {compat && <aside className="nxt-compat" aria-label="Test and legacy shortcuts" data-testid="legacy-shortcuts"><span>QA</span>
      <button type="button" onClick={onEnter} data-testid="nexus-city-button">City</button>
      {GAME_IDS.map(id => <button key={id} type="button" onClick={() => onLaunch(id)} data-testid={GAMES[id].testId}>{GAMES[id].short}</button>)}
      <button type="button" onClick={onHorizons} data-testid="horizons-button" title={best}>Horizons</button></aside>}
    {credits && <Credits onClose={() => setCredits(false)}/>}
  </main>;
}
