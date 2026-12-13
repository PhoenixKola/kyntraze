/** Quick Play: six illustrated tiles, each straight to the game's own landing screen. Reachable from the universal title and from anywhere in the city; in the city each tile also offers a separate Travel action (teleport to the district without launching). */
import { useEffect, useRef, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { GAME_IDS, GAMES, type GameId } from '../registry';
import type { DistrictStatus } from '../status';
import { Glyph } from './glyphs';
import { moveFocus } from '../../app/ui/useControllerNav';
import type { NavDir } from '../../game/input/gamepadMap';

const art = (p: string) => `${ASSET_BASE}art/nexus/${p}`;
export function StatusChip({ s }: { s?: DistrictStatus }) {
  if (!s) return null;
  const tone = s.state === 'earned' ? 'earned' : s.state === 'preview' ? 'preview' : s.state === 'unreadable' ? 'unreadable' : s.state === 'unavailable' ? 'unavailable' : 'fresh';
  return <span className={`nxq-chip ${tone}`}><i aria-hidden="true"/>{s.state === 'preview' ? 'Preview' : s.label}</span>;
}
/** `busy` names the game being opened (its tile shows the pending state; every other launch and travel action waits). */
interface Props { statuses: Record<GameId, DistrictStatus>; focus: GameId; mode: 'title' | 'city'; busy: GameId | null; error?: string; failed?: GameId | null; onRetry?: () => void; onClose: () => void; onLaunch: (g: GameId) => void; onTravel?: (g: GameId) => void; onFocus: (g: GameId) => void }
const DIRS: Record<string, NavDir> = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT' };
export function QuickPlay({ statuses, focus, mode, busy, error, failed, onRetry, onClose, onLaunch, onTravel, onFocus }: Props) {
  const root = useRef<HTMLDivElement>(null), prev = useRef<Element | null>(null);
  useEffect(() => {
    prev.current = document.activeElement; root.current?.querySelector<HTMLElement>(`[data-game="${focus}"] .nxq-go`)?.focus({ preventScroll: true });
    return () => { (prev.current as HTMLElement | null)?.focus?.({ preventScroll: true }); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    // arrows follow the real grid (two or three columns, Travel under each tile in the city), never a guessed column count
    const dir = DIRS[e.key]; if (dir && root.current) { e.preventDefault(); moveFocus(root.current.querySelector<HTMLElement>('.nxq-grid') ?? root.current, dir); return; }
    if (e.key === 'Tab') { const f = [...root.current!.querySelectorAll<HTMLElement>('button:not([disabled])')].filter(b => b.getAttribute('aria-disabled') !== 'true' || b.matches('.nxq-go')); if (!f.length) return; const a = f[0], b = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } }
  };
  return <div className="nxq-scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }} data-pad-root>
    <section ref={root} className="nxq" role="dialog" aria-modal="true" aria-label="Quick Play" onKeyDown={key} data-testid="quick-play">
      <header className="nxq-head"><div><small>KYNTRAZE</small><h2>Quick Play</h2></div><p>{mode === 'city' ? 'Launch a game now, or travel to its district.' : 'Pick a game and go straight to its home screen.'}</p>
        <button type="button" className="nxq-x" onClick={onClose} aria-label="Close Quick Play" title="Close (Esc)" data-pad-cancel data-testid="quick-close"><Glyph n="close" size={18}/></button></header>
      {error && <div className="nxq-err" role="alert"><b>Could not open {failed ? GAMES[failed].title : 'the game'}.</b><span>{error} Nothing was changed.</span>{onRetry ? <button type="button" className="nx-btn" onClick={onRetry} data-testid="quick-retry">Try again</button> : <button type="button" className="nx-btn quiet" onClick={() => window.location.reload()} data-testid="quick-reload">Reload page</button>}</div>}
      <div className="nxq-grid" aria-busy={busy ? true : undefined}>{GAME_IDS.map(id => { const g = GAMES[id], opening = busy === id, wait = !!busy; return <div key={id} className={`nxq-tile ${focus === id ? 'last' : ''} ${opening ? 'opening' : ''}`} data-game={id} style={{ '--ac': g.accent } as CSSProperties}>
        {/* while a game opens every tile stays focusable (aria-disabled) so focus never jumps, but none can start a second launch */}
        <button type="button" className="nxq-go" aria-disabled={wait || undefined} onClick={() => { if (!wait) onLaunch(id); }} onFocus={() => onFocus(id)} onMouseEnter={() => { if (!wait) onFocus(id); }} data-testid={`quick-${id}`} aria-label={`${g.title}. ${g.genre}. ${opening ? 'Opening.' : g.line}`}>
          <span className="nxq-art" style={{ backgroundImage: `url(${art(`launch/${id}.webp`)})` }} aria-hidden="true"/><span className="nxq-shade" aria-hidden="true"/>
          <img className="nxq-crest" src={art(`crest-${id}.webp`)} alt="" draggable={false}/>
          <span className="nxq-text"><b>{g.title}</b><em>{g.genre}</em><span className="nxq-line">{g.line}</span><StatusChip s={statuses[id]}/></span>
          <span className="nxq-play" aria-hidden="true">{opening ? <><i className="nxq-spin"/>Opening…</> : <><Glyph n="play" size={14}/>Play</>}</span></button>
        {mode === 'city' && onTravel && <button type="button" className="nxq-travel" aria-disabled={wait || undefined} onClick={() => { if (!wait) onTravel(id); }} data-testid={`travel-${id}`} aria-label={`Travel to ${g.district}`}><Glyph n="pin" size={14}/>Travel</button>}
      </div>; })}</div>
    </section>
  </div>;
}
