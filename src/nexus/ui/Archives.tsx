import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { GAME_IDS, GAMES, type GameId } from '../registry';
import type { DistrictStatus } from '../status';
import { friendlyLaunchError, relaunchAfterReload } from '../relaunch';
import { Glyph } from './glyphs';
import { StatusChip } from './QuickPlay';

const art = (p: string) => `${ASSET_BASE}art/nexus/${p}`;
interface Props { statuses: Record<GameId, DistrictStatus>; focus: GameId | null; onOpen: (g: GameId) => Promise<void>; onRushVault: () => void; onClose: () => void }
/** The franchise Archives: where each game keeps its own records, with that game's progress beside it. Opening a row goes to that game's home (its records live there); Rush's Relic Vault is named as Rush's. Reads progress only, never writes. */
export function Archives({ statuses, focus, onOpen, onRushVault, onClose }: Props) {
  const ref = useRef<HTMLElement>(null), [busy, setBusy] = useState<GameId | null>(null), [fail, setFail] = useState<{ game: GameId; text: string } | null>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    (ref.current?.querySelector<HTMLElement>(focus ? `[data-testid="archives-open-${focus}"]` : '[data-testid^="archives-open-"]'))?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true); return () => { window.removeEventListener('keydown', k, true); (prev?.isConnected && prev !== document.body ? prev : document.querySelector<HTMLElement>('[data-testid="archives-button"]'))?.focus({ preventScroll: true }); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const open = (g: GameId) => { if (busy) return; setBusy(g); setFail(null); onOpen(g).catch(e => setFail({ game: g, text: friendlyLaunchError(e) })).finally(() => setBusy(null)); };
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab') return; const f = [...ref.current!.querySelectorAll<HTMLElement>('button:not([disabled])')]; if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  };
  return <div className="nxq-scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }} data-pad-root>
    <section ref={ref} className="nx-card nx-archives" role="dialog" aria-modal="true" aria-labelledby="nxa-title" onKeyDown={trap} data-testid="archives">
      <button type="button" className="nxq-x" onClick={onClose} aria-label="Close Archives" title="Close (Esc)" data-pad-cancel data-testid="archives-close"><Glyph n="close" size={18}/></button>
      <header><small>KYNTRAZE</small><h2 id="nxa-title">Archives</h2><p>Each game keeps its own records. Pick one to open it where its records live.</p></header>
      {fail && <div className="nxq-err" role="alert"><b>Could not open {GAMES[fail.game].title}.</b><span>{fail.text}</span><button type="button" className="nx-btn" onClick={() => relaunchAfterReload({ game: fail.game, from: 'title', shortcut: null, via: 'quick' })} data-testid="archives-retry">Try again</button></div>}
      <ul className="nxa-list" aria-busy={busy ? true : undefined}>{GAME_IDS.map(id => { const g = GAMES[id], wait = !!busy; return <li key={id} style={{ '--ac': g.accent } as CSSProperties} className={busy === id ? 'opening' : ''}>
        <img src={art(`crest-${id}.webp`)} alt="" draggable={false}/>
        <span className="nxa-text"><b>{g.title}</b><small>{statuses[id]?.detail || g.genre}</small><StatusChip s={statuses[id]}/></span>
        <span className="nxa-acts">
          {id === 'rush' && <button type="button" className="nx-btn" aria-disabled={wait || undefined} onClick={() => { if (!wait) onRushVault(); }} data-testid="archives-rush-vault">Rush Relic Vault</button>}
          <button type="button" className="nx-btn primary" aria-disabled={wait || undefined} onClick={() => open(id)} data-testid={`archives-open-${id}`} aria-label={`Open ${g.title}`}>{busy === id ? <><i className="nxq-spin"/>Opening…</> : <>Open<Glyph n="chev" size={14}/></>}</button>
        </span></li>; })}</ul>
    </section></div>;
}
