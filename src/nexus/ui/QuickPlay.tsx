/** Quick Play: six illustrated tiles, each straight to the game's own landing screen. Reachable from the universal title and from anywhere in the city; in the city each tile also offers a separate Travel action (teleport to the district without launching). */
import { useEffect, useRef, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { GAME_IDS, GAMES, type GameId } from '../registry';
import type { DistrictStatus } from '../status';
import { Glyph } from './glyphs';

const art = (p: string) => `${ASSET_BASE}art/nexus/${p}`;
export function StatusChip({ s }: { s?: DistrictStatus }) {
  if (!s) return null;
  const tone = s.state === 'earned' ? 'earned' : s.state === 'preview' ? 'preview' : s.state === 'unreadable' ? 'unreadable' : s.state === 'unavailable' ? 'unavailable' : 'fresh';
  return <span className={`nxq-chip ${tone}`}><i aria-hidden="true"/>{s.state === 'preview' ? 'Preview' : s.label}</span>;
}
interface Props { statuses: Record<GameId, DistrictStatus>; focus: GameId; mode: 'title' | 'city'; busy: boolean; error?: string; onRetry?: () => void; onClose: () => void; onLaunch: (g: GameId) => void; onTravel?: (g: GameId) => void; onFocus: (g: GameId) => void }
export function QuickPlay({ statuses, focus, mode, busy, error, onRetry, onClose, onLaunch, onTravel, onFocus }: Props) {
  const root = useRef<HTMLDivElement>(null), prev = useRef<Element | null>(null);
  useEffect(() => {
    prev.current = document.activeElement; root.current?.querySelector<HTMLElement>(`[data-game="${focus}"] .nxq-go`)?.focus({ preventScroll: true });
    return () => { (prev.current as HTMLElement | null)?.focus?.({ preventScroll: true }); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    const cols = window.matchMedia('(max-width: 720px) and (min-height: 560px)').matches ? 2 : 3, cur = GAME_IDS.indexOf((document.activeElement?.closest('[data-game]') as HTMLElement | null)?.dataset.game as GameId);
    const move = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? cols : e.key === 'ArrowUp' ? -cols : 0;
    if (move && cur >= 0) { const n = cur + move; if (n >= 0 && n < GAME_IDS.length) { e.preventDefault(); root.current?.querySelector<HTMLElement>(`[data-game="${GAME_IDS[n]}"] .nxq-go`)?.focus(); } }
    if (e.key === 'Tab') { const f = [...root.current!.querySelectorAll<HTMLElement>('button:not([disabled])')]; if (!f.length) return; const a = f[0], b = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } }
  };
  return <div className="nxq-scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }} data-pad-root>
    <section ref={root} className="nxq" role="dialog" aria-modal="true" aria-label="Quick Play" onKeyDown={key} data-testid="quick-play">
      <header className="nxq-head"><div><small>KYNTRAZE</small><h2>Quick Play</h2></div><p>{mode === 'city' ? 'Launch a game now, or travel to its district.' : 'Pick a game and go straight to its home screen.'}</p>
        <button type="button" className="nxq-x" onClick={onClose} aria-label="Close Quick Play" title="Close (Esc)" data-pad-cancel data-testid="quick-close"><Glyph n="close" size={18}/></button></header>
      {error && <div className="nxq-err" role="alert"><b>Could not open the game.</b><span>{error} Nothing was changed.</span>{onRetry && <button type="button" className="nx-btn" onClick={onRetry}>Try again</button>}<button type="button" className="nx-btn quiet" onClick={() => window.location.reload()} data-testid="quick-reload">Reload page</button></div>}
      <div className="nxq-grid">{GAME_IDS.map(id => { const g = GAMES[id]; return <div key={id} className={`nxq-tile ${focus === id ? 'last' : ''}`} data-game={id} style={{ '--ac': g.accent } as CSSProperties}>
        <button type="button" className="nxq-go" disabled={busy} onClick={() => onLaunch(id)} onFocus={() => onFocus(id)} onMouseEnter={() => onFocus(id)} data-testid={`quick-${id}`} aria-label={`${g.title}. ${g.genre}. ${g.line}`}>
          <span className="nxq-art" style={{ backgroundImage: `url(${art(`launch/${id}.webp`)})` }} aria-hidden="true"/><span className="nxq-shade" aria-hidden="true"/>
          <img className="nxq-crest" src={art(`crest-${id}.webp`)} alt="" draggable={false}/>
          <span className="nxq-text"><b>{g.title}</b><em>{g.genre}</em><span className="nxq-line">{g.line}</span><StatusChip s={statuses[id]}/></span>
          <span className="nxq-play" aria-hidden="true"><Glyph n="play" size={14}/>Play</span></button>
        {mode === 'city' && onTravel && <button type="button" className="nxq-travel" disabled={busy} onClick={() => onTravel(id)} data-testid={`travel-${id}`} aria-label={`Travel to ${g.district}`}><Glyph n="pin" size={14}/>Travel</button>}
      </div>; })}</div>
    </section>
  </div>;
}
