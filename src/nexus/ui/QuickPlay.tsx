/** Quick Play: six illustrated tiles, each straight to the game's own landing screen. Reachable from the universal title and from anywhere in the city; in the city each tile also offers a separate Travel action (teleport to the district without launching). */
import { useEffect, useRef, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { GAME_IDS, GAMES, type GameId } from '../registry';
import type { DistrictStatus } from '../status';
import { Glyph } from './glyphs';
import { Emblem } from '../../ui/emblems';
import './quickplay.css';
import { moveFocus } from '../../app/ui/useControllerNav';
import type { NavDir } from '../../game/input/gamepadMap';

const art = (p: string) => `${ASSET_BASE}art/nexus/${p}`;
export function StatusChip({ s }: { s?: DistrictStatus }) {
  if (!s) return null;
  const tone =
    s.state === 'earned'
      ? 'earned'
      : s.state === 'preview'
        ? 'preview'
        : s.state === 'unreadable'
          ? 'unreadable'
          : s.state === 'unavailable'
            ? 'unavailable'
            : 'fresh';
  return (
    <span className={`nxq-chip ${tone}`}>
      <i aria-hidden="true" />
      {s.state === 'preview' ? 'Preview' : s.label}
    </span>
  );
}
/** `busy` names the game being opened (its tile shows the pending state; every other launch and travel action waits). */
interface Props {
  statuses: Record<GameId, DistrictStatus>;
  focus: GameId;
  mode: 'title' | 'city';
  busy: GameId | null;
  error?: string;
  failed?: GameId | null;
  onRetry?: () => void;
  onClose: () => void;
  onLaunch: (g: GameId) => void;
  onTravel?: (g: GameId) => void;
  onFocus: (g: GameId) => void;
}
const DIRS: Record<string, NavDir> = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT' };
export function QuickPlay({ statuses, focus, mode, busy, error, failed, onRetry, onClose, onLaunch, onTravel, onFocus }: Props) {
  const root = useRef<HTMLDivElement>(null),
    prev = useRef<Element | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: moves the focus in once and gives it back on closing
  useEffect(() => {
    prev.current = document.activeElement;
    root.current?.querySelector<HTMLElement>(`:scope [data-game="${focus}"] .nxq-go`)?.focus({ preventScroll: true });
    return () => {
      (prev.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    };
  }, []);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    // arrows follow the real grid (two or three columns, Travel under each tile in the city), never a guessed column count
    const dir = DIRS[e.key];
    if (dir && root.current) {
      e.preventDefault();
      moveFocus(root.current.querySelector<HTMLElement>('.nxq-grid') ?? root.current, dir);
      return;
    }
    if (e.key === 'Tab') {
      const f = [...root.current!.querySelectorAll<HTMLElement>('button:not([disabled])')].filter(
        b => b.getAttribute('aria-disabled') !== 'true' || b.matches('.nxq-go'),
      );
      if (!f.length) return;
      const a = f[0],
        b = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        b.focus();
      } else if (!e.shiftKey && document.activeElement === b) {
        e.preventDefault();
        a.focus();
      }
    }
  };
  const g0 = GAMES[focus],
    s0 = statuses[focus];
  return (
    <div
      className="nxq-scrim kq-scrim"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-pad-root
    >
      <section
        ref={root}
        className="kx-sheet kq"
        role="dialog"
        aria-modal="true"
        aria-label="Quick Play"
        onKeyDown={key}
        data-testid="quick-play"
        style={{ '--ac': g0.accent } as CSSProperties}
      >
        <button
          type="button"
          className="kx-close"
          onClick={onClose}
          aria-label="Close Quick Play"
          title="Close (Esc)"
          data-pad-cancel
          data-testid="quick-close"
        >
          <Glyph n="close" size={18} />
        </button>
        <header className="kq-head">
          <span className="kq-head-mark" aria-hidden="true">
            <Emblem n="compass" size={26} />
          </span>
          <div>
            <p className="kx-eyebrow">KYNTRAZE</p>
            <h2>Quick Play</h2>
          </div>
          <p className="kq-hint">
            {mode === 'city' ? 'Launch a game now, or travel to its district.' : 'Pick a game and go straight to its home screen.'}
          </p>
        </header>
        {error && (
          <div className="nxq-err kq-err" role="alert">
            <b>Could not open {failed ? GAMES[failed].title : 'the game'}.</b>
            <span>{error} Nothing was changed.</span>
            {onRetry ? (
              <button type="button" className="kx-btn kx-btn--secondary" onClick={onRetry} data-testid="quick-retry">
                Try again
              </button>
            ) : (
              <button type="button" className="kx-btn kx-btn--quiet" onClick={() => window.location.reload()} data-testid="quick-reload">
                Reload page
              </button>
            )}
          </div>
        )}
        <div className="kq-body">
          <div className="nxq-grid kq-list" aria-busy={busy ? true : undefined}>
            {GAME_IDS.map(id => {
              const g = GAMES[id],
                opening = busy === id,
                wait = !!busy;
              return (
                <div
                  key={id}
                  className={`kq-row ${focus === id ? 'on' : ''} ${opening ? 'opening' : ''}`}
                  data-game={id}
                  style={{ '--ac': g.accent } as CSSProperties}
                >
                  {/* while a game opens every tile stays focusable (aria-disabled) so focus never jumps, but none can start a second launch */}
                  <button
                    type="button"
                    className="nxq-go kq-go"
                    aria-disabled={wait || undefined}
                    onClick={() => {
                      if (!wait) onLaunch(id);
                    }}
                    onFocus={() => onFocus(id)}
                    onMouseEnter={() => {
                      if (!wait) onFocus(id);
                    }}
                    data-testid={`quick-${id}`}
                    aria-label={`${g.title}. ${g.genre}. ${opening ? 'Opening.' : g.line}`}
                  >
                    <img className="kq-crest" src={art(`crest-${id}.webp`)} alt="" draggable={false} />
                    <span className="kq-name">
                      <b>{g.title}</b>
                      <em>{g.genre}</em>
                    </span>
                    <span className="kq-state">
                      {opening ? (
                        <span className="kq-opening">
                          <i className="nxq-spin" />
                          Opening…
                        </span>
                      ) : (
                        <StatusChip s={statuses[id]} />
                      )}
                    </span>
                    <span className="kq-play" aria-hidden="true">
                      <Glyph n="play" size={13} />
                    </span>
                  </button>
                  {mode === 'city' && onTravel && (
                    <button
                      type="button"
                      className="kq-travel"
                      aria-disabled={wait || undefined}
                      onClick={() => {
                        if (!wait) onTravel(id);
                      }}
                      data-testid={`travel-${id}`}
                      aria-label={`Travel to ${g.district}`}
                      title={`Travel to ${g.district}`}
                    >
                      <Glyph n="pin" size={15} />
                      <span>Travel</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <aside className="kq-inspect" aria-live="polite" key={focus}>
            <div className="kq-art" style={{ backgroundImage: `url(${art(`launch/${focus}.webp`)})` }} aria-hidden="true">
              <img src={art(`crest-${focus}.webp`)} alt="" draggable={false} />
            </div>
            <div className="kq-info">
              <p className="kx-eyebrow">{g0.genre}</p>
              <h3>{g0.title}</h3>
              <p>{g0.line}</p>
              <StatusChip s={s0} />
            </div>
            <div className="kq-acts">
              <button
                type="button"
                className="kx-btn kx-btn--primary kq-launch"
                aria-disabled={busy ? true : undefined}
                onClick={() => {
                  if (!busy) onLaunch(focus);
                }}
                data-testid="quick-inspect-play"
              >
                <Glyph n="play" size={15} />
                {busy === focus ? 'Opening…' : `Play ${g0.short}`}
              </button>
              {mode === 'city' && onTravel && (
                <button
                  type="button"
                  className="kx-btn kx-btn--secondary"
                  aria-disabled={busy ? true : undefined}
                  onClick={() => {
                    if (!busy) onTravel(focus);
                  }}
                  data-testid="quick-inspect-travel"
                >
                  <Glyph n="pin" size={15} />
                  Travel to {g0.district}
                </button>
              )}
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
