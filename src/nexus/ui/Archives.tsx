import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { GAME_IDS, GAMES, type GameId } from '../registry';
import type { DistrictStatus } from '../status';
import { friendlyLaunchError, relaunchAfterReload } from '../relaunch';
import { Glyph } from './glyphs';
import { Emblem } from '../../ui/emblems';
import './archives.css';

const art = (p: string) => `${ASSET_BASE}art/nexus/${p}`;
interface Props {
  statuses: Record<GameId, DistrictStatus>;
  focus: GameId | null;
  onOpen: (g: GameId) => Promise<void>;
  onRushVault: () => void;
  onRushLibrary?: () => void;
  onClose: () => void;
}
/** The franchise Archives: an emblem strip of the six games over one display of the selected game's own records, with Rush's Relic Vault and Archive Library as standing shortcuts. Reads progress only, never writes. */
export function Archives({ statuses, focus, onOpen, onRushVault, onRushLibrary, onClose }: Props) {
  const ref = useRef<HTMLElement>(null),
    [busy, setBusy] = useState<GameId | null>(null),
    [fail, setFail] = useState<{ game: GameId; text: string } | null>(null),
    [sel, setSel] = useState<GameId>(focus ?? 'rush');
  // biome-ignore lint/correctness/useExhaustiveDependencies: moves the focus in once and gives it back on closing
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>(`[data-testid="archives-open-${focus ?? 'rush'}"]`)?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => {
      window.removeEventListener('keydown', k, true);
      (prev?.isConnected && prev !== document.body ? prev : document.querySelector<HTMLElement>('[data-testid="archives-button"]'))?.focus({
        preventScroll: true,
      });
    };
  }, []);
  const open = (g: GameId) => {
    if (busy) return;
    setBusy(g);
    setFail(null);
    onOpen(g)
      .catch(e => setFail({ game: g, text: friendlyLaunchError(e) }))
      .finally(() => setBusy(null));
  };
  const trap = (e: RKeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const f = [...ref.current!.querySelectorAll<HTMLElement>('button:not([disabled])')];
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) {
      e.preventDefault();
      f[f.length - 1].focus();
    } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
      e.preventDefault();
      f[0].focus();
    }
  };
  const stripKey = (e: RKeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = GAME_IDS[(GAME_IDS.indexOf(sel) + d + GAME_IDS.length) % GAME_IDS.length];
    setSel(n);
    ref.current?.querySelector<HTMLElement>(`[data-testid="archives-open-${n}"]`)?.focus();
  };
  const g = GAMES[sel],
    st = statuses[sel],
    wait = !!busy,
    preview = st?.state === 'preview',
    empty = !preview && (st?.level ?? 0) === 0;
  return (
    <div
      className="nxq-scrim ka-scrim"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-pad-root
    >
      <section
        ref={ref}
        className="kx-sheet ka"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nxa-title"
        onKeyDown={trap}
        data-testid="archives"
        style={{ '--ac': g.accent } as CSSProperties}
      >
        <button
          type="button"
          className="kx-close"
          onClick={onClose}
          aria-label="Close Archives"
          title="Close (Esc)"
          data-pad-cancel
          data-testid="archives-close"
        >
          <Glyph n="close" size={18} />
        </button>
        <header className="ka-head">
          <span className="ka-mark" aria-hidden="true">
            <Emblem n="archive" size={26} />
          </span>
          <div>
            <p className="kx-eyebrow">KYNTRAZE · Records</p>
            <h2 id="nxa-title">Archives</h2>
          </div>
          <p className="ka-hint">Each game keeps its own records. Choose one to see what it holds, then open it.</p>
        </header>
        {fail && (
          <div className="nxq-err ka-err" role="alert">
            <b>Could not open {GAMES[fail.game].title}.</b>
            <span>{fail.text}</span>
            <button
              type="button"
              className="kx-btn kx-btn--secondary"
              onClick={() => relaunchAfterReload({ game: fail.game, from: 'title', shortcut: null, via: 'quick' })}
              data-testid="archives-retry"
            >
              Try again
            </button>
          </div>
        )}
        <ul className="ka-strip" aria-label="Games" aria-busy={busy ? true : undefined} onKeyDown={stripKey}>
          {GAME_IDS.map(id => {
            const gi = GAMES[id],
              s = statuses[id];
            return (
              <li
                key={id}
                style={{ '--ac': gi.accent } as CSSProperties}
                className={`${sel === id ? 'on' : ''} ${busy === id ? 'opening' : ''}`}
              >
                <button
                  type="button"
                  className="ka-pick"
                  aria-disabled={wait || undefined}
                  aria-current={sel === id ? 'true' : undefined}
                  onFocus={() => setSel(id)}
                  onMouseEnter={() => setSel(id)}
                  onClick={() => {
                    if (!wait) open(id);
                  }}
                  data-testid={`archives-open-${id}`}
                  aria-label={`Open ${gi.title}`}
                >
                  <span className="ka-medal">
                    <img src={art(`crest-${id}.webp`)} alt="" draggable={false} />
                    {busy === id && <i className="nxq-spin" />}
                  </span>
                  <b>{gi.short}</b>
                  <span className="ka-pips" aria-hidden="true">
                    {Array.from({ length: s?.max ?? 0 }, (_, k) => (
                      <i key={k} className={k < (s?.level ?? 0) ? 'lit' : ''} />
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <article className={`ka-show ${preview ? 'preview' : ''} ${empty ? 'empty' : ''}`} key={sel} aria-live="polite">
          <div className="ka-art" style={{ backgroundImage: `url(${ASSET_BASE}${g.key})` }} aria-hidden="true">
            <img src={art(`crest-${sel}.webp`)} alt="" draggable={false} />
          </div>
          <div className="ka-info">
            <p className="kx-eyebrow">
              {g.district} · {g.genre}
            </p>
            <h3>{g.title}</h3>
            {preview ? (
              <p className="ka-state">
                <b>Preview</b>
                <span>
                  Every record mark is shown for <code>?unlock=all</code> only. Your saved progress is not read or changed.
                </span>
              </p>
            ) : empty ? (
              <p className="ka-state">
                <b>{st?.label ?? 'Not started'}</b>
                <span>Nothing recorded yet. Your first session in {g.short} starts this archive.</span>
              </p>
            ) : (
              <p className="ka-state">
                <b>{st?.label}</b>
                <span>{st?.detail}</span>
              </p>
            )}
            <p className="ka-where">
              <Emblem n="tome" size={16} />
              Records live in {g.landing.replace(/^The /, 'the ')}.
            </p>
            <div className="ka-acts">
              <button
                type="button"
                className="kx-btn kx-btn--primary"
                aria-disabled={wait || undefined}
                onClick={() => {
                  if (!wait) open(sel);
                }}
                data-testid="archives-detail-open"
              >
                {busy === sel ? (
                  <>
                    <i className="nxq-spin" />
                    Opening…
                  </>
                ) : (
                  <>
                    Open {g.short}
                    <Glyph n="chev" size={14} />
                  </>
                )}
              </button>
            </div>
          </div>
        </article>
        <footer className="ka-foot">
          <span className="kx-eyebrow">Fracture Rush</span>
          <span className="ka-sc">
            <button
              type="button"
              className="kx-btn kx-btn--quiet"
              aria-disabled={wait || undefined}
              aria-describedby="ka-vault-d"
              onClick={() => {
                if (!wait) onRushVault();
              }}
              data-testid="archives-rush-vault"
            >
              <Emblem n="seal" size={20} />
              Rush Relic Vault
            </button>
            <small id="ka-vault-d">Armory, contracts and feats</small>
          </span>
          {onRushLibrary && (
            <span className="ka-sc">
              <button
                type="button"
                className="kx-btn kx-btn--quiet"
                aria-disabled={wait || undefined}
                aria-describedby="ka-lib-d"
                onClick={() => {
                  if (!wait) onRushLibrary();
                }}
                data-testid="archives-rush-library"
              >
                <Emblem n="folio" size={20} />
                Archive Library
              </button>
              <small id="ka-lib-d">Story, chronicles, codex, records</small>
            </span>
          )}
        </footer>
      </section>
    </div>
  );
}
