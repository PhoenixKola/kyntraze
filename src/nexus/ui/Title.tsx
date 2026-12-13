/** The universal KYNTRAZE title: franchise key art, one dominant "Enter the Nexus", a visible Quick Play, a quiet utility row. The legacy per-game test hooks appear only on QA / seed routes (see docs/project/B63-STATUS.md). */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { GAME_IDS, GAMES, type GameId } from '../registry';
import { Glyph } from './glyphs';

const art = (p: string) => `${ASSET_BASE}art/nexus/${p}`;
export const isCompatRoute = () => { try { const q = new URLSearchParams(location.search); return q.get('qa') === '1' || q.has('seed') || q.has('arena') || q.has('hero') || q.has('ascend') || q.has('unlock') || q.get('legacy') === '1'; } catch { return false; } };
interface Props { onEnter: () => void; onQuick: () => void; onSettings: () => void; onArchives: () => void; onLaunch: (g: GameId) => void; onHorizons: () => void; best: string; resume?: boolean }
let introSeen = false;
const CREDITS: [string, string][] = [
  ['Design & direction', 'The KYNTRAZE owner'], ['Production', 'Built with Claude Code'],
  ['Artwork', 'Original, generated with ImageGen from original prompts, then cleaned and fitted by the project\'s own scripts'],
  ['Music & sound', 'Original, synthesised in code and by the project\'s own scripts; no samples or third-party recordings'],
  ['Software', 'Phaser, React, Vite (MIT) · TypeScript (Apache 2.0)'], ['Fonts', 'Your system\'s own; none are bundled'],
];
function Credits({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const prev = document.activeElement; ref.current?.querySelector<HTMLElement>('button')?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }; window.addEventListener('keydown', k, true); return () => { window.removeEventListener('keydown', k, true); (prev as HTMLElement | null)?.focus?.(); }; }, [onClose]);
  return <div className="nxq-scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }} data-pad-root><section ref={ref} className="nx-card nx-credits" role="dialog" aria-modal="true" aria-label="Credits" data-testid="credits">
    <button type="button" className="nxq-x" onClick={onClose} aria-label="Close credits" data-pad-cancel data-testid="credits-close"><Glyph n="close" size={18}/></button>
    <header><img src={`${ASSET_BASE}ui/kit/logo-mark.webp`} alt="" draggable={false}/><h2>KYNTRAZE</h2><p>Credits</p></header>
    <dl>{CREDITS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <footer><b>Working title, not cleared for commercial release.</b><br/>Sources and licences: <code>LICENSE-NOTICES.md</code></footer></section></div>;
}
export function UniversalTitle({ onEnter, onQuick, onSettings, onArchives, onLaunch, onHorizons, best, resume }: Props) {
  const [credits, setCredits] = useState(false), compat = isCompatRoute(), root = useRef<HTMLElement>(null), [returning] = useState(() => introSeen);
  useEffect(() => { introSeen = true; }, []);
  const move = (e: React.PointerEvent) => { const el = root.current; if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return; const r = el.getBoundingClientRect(); el.style.setProperty('--mx', ((e.clientX - r.left) / r.width - 0.5).toFixed(3)); el.style.setProperty('--my', ((e.clientY - r.top) / r.height - 0.5).toFixed(3)); };
  const spot = (e: React.PointerEvent<HTMLButtonElement>) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--bx', `${e.clientX - r.left}px`); e.currentTarget.style.setProperty('--by', `${e.clientY - r.top}px`); };
  return <main ref={root} className={`nx63 nxt${returning ? ' nxt-return' : ''}`} data-testid="title-screen" aria-label="KYNTRAZE" onPointerMove={move}>
    <div className="nxt-art" aria-hidden="true"><i style={{ backgroundImage: `url(${art('title.webp')})` }}/></div><div className="nxt-flare" aria-hidden="true"/><div className="nxt-bars" aria-hidden="true"><i/><i/></div><div className="nxt-curtain" aria-hidden="true"/>
    <div className="nxt-rays" aria-hidden="true"/><div className="nxt-motes" aria-hidden="true">{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties}/>)}</div>
    <div className="nxt-shade" aria-hidden="true"/>
    <header className="nxt-top"><span className="nxt-ver">v{typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'}</span></header>
    <section className="nxt-dock">
      <div className="nxt-brand"><img src={`${ASSET_BASE}ui/kit/logo-mark.webp`} alt="" draggable={false}/><div><h1 aria-label="KYNTRAZE">{'KYNTRAZE'.split('').map((c, i) => <span key={i} aria-hidden="true" style={{ '--i': i } as CSSProperties}>{c}</span>)}</h1><p>Six games. One living world.</p></div></div>
      <div className="nxt-actions">
        <button type="button" className="nxt-main nxt-cta" onPointerMove={spot} onClick={onEnter} data-testid="enter-nexus-button" data-pad-default data-pad-start><span className="nxt-main-glow" aria-hidden="true"/><span className="nxt-edge" aria-hidden="true"/><span className="nxt-spark" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map(k => <u key={k} style={{ '--k': k } as CSSProperties}/>)}</span><i><Glyph n="star" size={22}/></i><span><b>{resume ? 'RETURN TO THE NEXUS' : 'ENTER THE NEXUS'}</b><small>Walk the living city</small></span><Glyph n="chev" size={22} className="nxt-arrow"/></button>
        <button type="button" className="nxt-quick nxt-cta" onPointerMove={spot} onClick={onQuick} data-testid="quick-play-button"><span className="nxt-edge" aria-hidden="true"/><i><Glyph n="bolt" size={20}/></i><span><b>QUICK PLAY</b><small>Any game, one step</small></span><Glyph n="chev" size={20} className="nxt-arrow"/></button>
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
