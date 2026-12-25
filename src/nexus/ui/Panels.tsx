/** Living Nexus overlays: launch panel, world map, avatar showcase, dialogue and hub pause. Each is a focus-trapped dialog (Escape / B closes), semantic buttons, and keeps readable states without relying on colour. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { activeRegistry } from '../../characters/resolve';
import { SPACES } from '../content';
import { HERO_SPEAKERS, type Speaker } from '../dialogue';
import { GAMES, type GameDef, type GameId, type SpaceId } from '../registry';
import { type AvatarId, type NexusPrefs } from '../save/profile';
import type { DistrictStatus } from '../status';
import { drawClip, formCount, loadHero, type HeroSet } from '../render/sprites';
import { CompassMark, Glyph } from './glyphs';
import { StatusChip } from './QuickPlay';

const art = (p: string) => `${ASSET_BASE}art/nexus/${p}`;
/** Shared dialog frame: focus moves in, Tab is trapped, Escape closes, focus returns to the opener. */
export function Dialog({
  label,
  className = '',
  onClose,
  children,
  testId,
  scrim = true,
}: {
  label: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
  testId?: string;
  scrim?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    prev = useRef<Element | null>(null);
  useEffect(() => {
    prev.current = document.activeElement;
    const el = ref.current!;
    (el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>('button:not([disabled])') ?? el).focus({
      preventScroll: true,
    });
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
    if (e.key === 'Tab') {
      const f = [...ref.current!.querySelectorAll<HTMLElement>('button:not([disabled]),[tabindex="0"]')];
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
  const body = (
    <section
      ref={ref}
      className={`nx-card ${className}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={key}
      data-testid={testId}
    >
      {children}
    </section>
  );
  return scrim ? (
    <div
      className="nxq-scrim"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-pad-root
    >
      {body}
    </div>
  ) : (
    <div className="nx-free" data-pad-root>
      {body}
    </div>
  );
}
export const Switch = ({
  on,
  onChange,
  label,
  hint,
  testId,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  testId?: string;
}) => (
  <label className="nxsw">
    <span>
      <b>{label}</b>
      {hint && <small>{hint}</small>}
    </span>
    <input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} data-testid={testId} />
    <i aria-hidden="true" />
  </label>
);
const CloseX = ({ onClose, id = 'panel-close' }: { onClose: () => void; id?: string }) => (
  <button type="button" className="nxq-x" onClick={onClose} aria-label="Close" title="Close (Esc)" data-pad-cancel data-testid={id}>
    <Glyph n="close" size={18} />
  </button>
);

// ---- launch panel -----------------------------------------------------------------------------------------------------------------------------------
export function LaunchPanel({
  game,
  status,
  phase,
  error,
  onPrimary,
  onShortcut,
  onClose,
  onRetry,
  fromCity,
}: {
  game: GameDef;
  status?: DistrictStatus;
  phase: 'ready' | 'loading' | 'failed';
  error: string;
  onPrimary: () => void;
  onShortcut: (id: string) => void;
  onClose: () => void;
  onRetry: () => void;
  fromCity: boolean;
}) {
  return (
    <Dialog label={`${game.title} launch panel`} className="nx-launch" onClose={onClose} testId="launch-panel">
      <div className="nxl-art" style={{ '--ac': game.accent } as CSSProperties}>
        <div className="nxl-pic" style={{ backgroundImage: `url(${art(`launch/${game.id}.webp`)})` }} />
        <span className="nxl-fade" aria-hidden="true" />
        <span className="nxl-sheen" aria-hidden="true" />
        <span className="nxl-crest">
          <img src={art(`crest-${game.id}.webp`)} alt="" draggable={false} />
        </span>
        <div className="nxl-title">
          <small>
            <i aria-hidden="true" />
            {game.district}
            <em>{game.genre}</em>
          </small>
          <h2>{game.title}</h2>
        </div>
        <CloseX onClose={onClose} id="launch-close" />
      </div>
      <div className="nxl-body" style={{ '--ac': game.accent } as CSSProperties}>
        <p className="nxl-line">{game.line}</p>
        <div className="nxl-meta">
          <span className="nxl-lands">
            <Glyph n="pin" size={14} />
            Opens {game.landing}
          </span>
          <StatusChip s={status} />
        </div>
        {status && status.state !== 'preview' && <small className="nxl-detail">{status.detail}</small>}
        {status?.state === 'preview' && <small className="nxl-detail">{status.detail}</small>}
        {phase === 'failed' ? (
          <div className="nxl-fail" role="alert">
            <b>Could not open {game.short}.</b>
            <span>{error || 'The game files did not load.'} Nothing was changed.</span>
            <div>
              <button type="button" className="nx-btn primary" onClick={onRetry} data-autofocus data-testid="launch-retry">
                Try again
              </button>
              <button type="button" className="nx-btn" onClick={onClose}>
                Back to the city
              </button>
              <button
                type="button"
                className="nx-btn quiet"
                onClick={() => window.location.reload()}
                data-testid="launch-reload"
                title="A browser keeps a failed download until the page reloads. Your saves are not touched."
              >
                Reload page
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="nx-btn primary big nxl-go"
              disabled={phase === 'loading'}
              onClick={onPrimary}
              data-autofocus
              data-testid="launch-primary"
            >
              <span className="nxl-go-glow" aria-hidden="true" />
              <Glyph n="play" size={18} />
              {phase === 'loading' ? 'Preparing…' : game.primary}
              <Glyph n="chev" size={18} className="nxl-go-arrow" />
            </button>
            {game.shortcuts.length > 0 && (
              <>
                <small className="nxl-or">Or jump straight to</small>
                <div className="nxl-short" role="group" aria-label="Open a specific screen">
                  {game.shortcuts.map(s => (
                    <button
                      key={s.id}
                      type="button"
                      className="nxl-card"
                      disabled={phase === 'loading'}
                      onClick={() => onShortcut(s.id)}
                      title={s.hint}
                      data-testid={`launch-${s.id}`}
                    >
                      <b>{s.label}</b>
                      <small>{s.hint}</small>
                      <Glyph n="chev" size={16} />
                    </button>
                  ))}
                </div>
              </>
            )}
            <button type="button" className="nx-btn quiet" onClick={onClose} data-pad-cancel data-testid="launch-cancel">
              {phase === 'loading' ? 'Cancel' : fromCity ? 'Stay in the city' : 'Back'}
            </button>
          </>
        )}
      </div>
    </Dialog>
  );
}

// ---- world map --------------------------------------------------------------------------------------------------------------------------------------
const MAP_POS: Record<SpaceId, [number, number]> = {
  plaza: [0.5, 0.36],
  rush: [0.23, 0.34],
  tactics: [0.31, 0.15],
  legends: [0.72, 0.12],
  convergence: [0.82, 0.34],
  beasts: [0.26, 0.56],
  arena: [0.7, 0.57],
};
const MAP_ORDER: SpaceId[] = ['plaza', 'rush', 'tactics', 'legends', 'convergence', 'arena', 'beasts'];
export function WorldMap({
  here,
  statuses,
  avatar,
  onTravel,
  onLaunch,
  onClose,
  busy,
}: {
  here: SpaceId;
  statuses: Record<GameId, DistrictStatus>;
  avatar: AvatarId;
  onTravel: (s: SpaceId) => void;
  onLaunch: (g: GameId) => void;
  onClose: () => void;
  busy: boolean;
}) {
  const [sel, setSel] = useState<SpaceId>(here),
    isGame = sel !== 'plaza',
    g = isGame ? GAMES[sel as GameId] : null,
    sp = SPACES[sel];
  // every district road meets at the Plaza, so a trip between two districts passes through it
  const route: SpaceId[] = here === sel ? [here] : here === 'plaza' || sel === 'plaza' ? [here, sel] : [here, 'plaza', sel];
  const inside: string[] = g
    ? [`Portal to ${g.title}`, ...(sp.host ? [`${sp.host.name}, ${sp.host.role.toLowerCase()}`] : []), ...sp.spots.map(s => s.label)]
    : ['The compass fountain', 'Six gates, one to each realm', ...sp.spots.map(s => s.label)];
  const key = (e: React.KeyboardEvent) => {
    const d =
      e.key === 'ArrowRight'
        ? [1, 0]
        : e.key === 'ArrowLeft'
          ? [-1, 0]
          : e.key === 'ArrowDown'
            ? [0, 1]
            : e.key === 'ArrowUp'
              ? [0, -1]
              : null;
    if (!d) return;
    e.preventDefault();
    const [cx, cy] = MAP_POS[sel];
    let best: SpaceId | null = null,
      bs = Infinity;
    for (const id of MAP_ORDER) {
      if (id === sel) continue;
      const [x, y] = MAP_POS[id],
        vx = x - cx,
        vy = y - cy,
        p = vx * d[0] + vy * d[1];
      if (p <= 0.02) continue;
      const s = p + 2.2 * Math.abs(vx * d[1] + vy * d[0]);
      if (s < bs) {
        bs = s;
        best = id;
      }
    }
    if (best) {
      setSel(best);
      document.querySelector<HTMLElement>(`[data-map="${best}"]`)?.focus();
    }
  };
  return (
    <Dialog label="World map" className="nx-map" onClose={onClose} testId="world-map">
      <header className="nxm-head">
        <div>
          <small>The Living Nexus</small>
          <h2>World map</h2>
        </div>
        <CloseX onClose={onClose} id="map-close" />
      </header>
      <div className="nxm-body" onKeyDown={key}>
        <div className="nxm-stage" style={{ backgroundImage: `url(${art('map.webp')})` }}>
          <svg className="nxm-routes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {MAP_ORDER.slice(1).map(id => (
              <line
                key={id}
                className={route.length > 1 && route.includes(id) ? 'on' : undefined}
                x1={MAP_POS.plaza[0] * 100}
                y1={MAP_POS.plaza[1] * 100}
                x2={MAP_POS[id][0] * 100}
                y2={MAP_POS[id][1] * 100}
              />
            ))}
          </svg>
          {MAP_ORDER.map(id => {
            const gm = id === 'plaza' ? null : GAMES[id as GameId],
              [x, y] = MAP_POS[id];
            return (
              <button
                key={id}
                type="button"
                data-map={id}
                className={`nxm-pin ${sel === id ? 'on' : ''} ${here === id ? 'here' : ''}`}
                style={{ left: `${x * 100}%`, top: `${y * 100}%`, '--ac': gm?.accent ?? SPACES.plaza.accent } as CSSProperties}
                onClick={() => setSel(id)}
                onFocus={() => setSel(id)}
                onDoubleClick={() => !busy && onTravel(id)}
                aria-pressed={sel === id}
                aria-label={`${SPACES[id].name}${here === id ? ' (you are here)' : ''}`}
                data-testid={`map-${id}`}
                data-autofocus={id === here ? true : undefined}
              >
                <span className="nxm-ring">
                  {gm ? <img src={art(`crest-${id}.webp`)} alt="" draggable={false} /> : <CompassMark size={28} />}
                </span>
                <span className="nxm-tag">{SPACES[id].name}</span>
                {here === id && (
                  <span className="nxm-here">
                    <img
                      src={`${ASSET_BASE}ui/heroes/${avatar}-crest-base.webp`}
                      alt=""
                      draggable={false}
                      onError={e => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                    <b>You are here</b>
                  </span>
                )}
              </button>
            );
          })}
          <div className="nxm-cartouche" aria-hidden="true" data-testid="map-cartouche">
            <b>{sp.name}</b>
            <span>{g ? `${g.title} · ${g.genre}` : 'Heart of the city · six gates'}</span>
          </div>
        </div>
        <aside className="nxm-info" style={{ '--ac': g?.accent ?? SPACES.plaza.accent } as CSSProperties} aria-live="polite">
          <small>{sp.kicker}</small>
          <h3>{sp.name}</h3>
          <p>{g ? g.line : 'The great fountain court at the heart of the city. Every road begins here.'}</p>
          {g && (
            <div className="nxl-status">
              <StatusChip s={statuses[g.id]} />
            </div>
          )}
          <div className="nxm-route" data-testid="map-route">
            <em>Route</em>
            {route.length === 1 ? <span>You are here</span> : <span>{route.map(id => SPACES[id].name).join(' → ')}</span>}
          </div>
          <ul className="nxm-inside" aria-label={`In ${sp.name}`} data-testid="map-inside">
            {inside.map(t => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <div className="nxm-acts">
            <button
              type="button"
              className="nx-btn primary"
              disabled={busy || here === sel}
              onClick={() => onTravel(sel)}
              data-testid="map-travel"
            >
              <Glyph n="pin" size={16} />
              {here === sel ? 'You are here' : 'Travel here'}
            </button>
            {g && (
              <button type="button" className="nx-btn" disabled={busy} onClick={() => onLaunch(g.id)} data-testid="map-play">
                <Glyph n="play" size={16} />
                Play {g.short}
              </button>
            )}
          </div>
          <p className="nxm-note">Travel only moves you across the city. It never starts a game.</p>
        </aside>
      </div>
    </Dialog>
  );
}

// ---- avatar showcase --------------------------------------------------------------------------------------------------------------------------------
function HeroPreview({ hero, form, size = 150 }: { hero: AvatarId; form: number; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let dead = false,
      raf = 0,
      set: HeroSet | null = null;
    const c = ref.current!,
      g = c.getContext('2d')!;
    void loadHero(hero, form).then(s => {
      if (!dead) set = s;
    });
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
      t0 = performance.now();
    const loop = (now: number) => {
      g.clearRect(0, 0, c.width, c.height);
      const clip = set?.south?.Idle;
      if (clip) drawClip(g, clip, reduced ? 0 : (now - t0) / 1000, c.width / 2, c.height - 8, ((c.height - 16) / clip.fh) * 0.98);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
    };
  }, [hero, form]);
  return <canvas ref={ref} width={size} height={size} className="nxa-prev" aria-hidden="true" />;
}
const BLURB: Partial<Record<AvatarId, string>> = {
  kai: 'Kinetic vanguard. Momentum and comet fists.',
  ren: 'Crimson brawler. Close, heavy, relentless.',
  sora: 'Azure duelist. Blades from a distance.',
  vex: 'Fallen vanguard. Riposte and dimensional cuts.',
  astra: 'Gravity sovereign. Orbiting blades, crushing fields, a weightless well.',
};
const portraitOf = (h: AvatarId) => `${ASSET_BASE}${activeRegistry().require(h).portrait}`;
/** cards per page: up to five share one row; larger rosters use two rows of four per page */
const AVATAR_PAGE = 8;
export function AvatarPicker({
  avatar,
  appearance,
  earned,
  hideFamiliar,
  onPick,
  onAppearance,
  onFamiliar,
  onClose,
}: {
  avatar: AvatarId;
  appearance: number;
  earned: Record<string, number>;
  hideFamiliar: boolean;
  onPick: (h: AvatarId) => void;
  onAppearance: (n: number) => void;
  onFamiliar: (hide: boolean) => void;
  onClose: () => void;
}) {
  const roster = activeRegistry()
      .forMode('nexus')
      .map(c => c.id as AvatarId),
    hero = activeRegistry().require(avatar),
    fam = hero.companion,
    max = Math.min(earned[avatar] ?? 0, formCount(avatar) - 1);
  const paged = roster.length > AVATAR_PAGE,
    pages = paged ? Math.ceil(roster.length / AVATAR_PAGE) : 1,
    idx = Math.max(0, roster.indexOf(avatar));
  const [page, setPage] = useState(() => (paged ? Math.floor(idx / AVATAR_PAGE) : 0)),
    grid = useRef<HTMLDivElement>(null),
    want = useRef<AvatarId | null>(null);
  const columns = roster.length <= 5 ? roster.length : 4;
  const shown = paged ? roster.slice(page * AVATAR_PAGE, page * AVATAR_PAGE + AVATAR_PAGE) : roster;
  useEffect(() => {
    if (want.current) {
      grid.current?.querySelector<HTMLElement>(`[data-testid="avatar-${want.current}"]`)?.focus();
      want.current = null;
    }
  }, [page]);
  const move = (e: React.KeyboardEvent, h: AvatarId) => {
    const cols = columns,
      i = roster.indexOf(h);
    let to = i;
    if (e.key === 'ArrowRight') to = Math.min(roster.length - 1, i + 1);
    else if (e.key === 'ArrowLeft') to = Math.max(0, i - 1);
    else if (e.key === 'ArrowDown') to = Math.min(roster.length - 1, i + cols);
    else if (e.key === 'ArrowUp') to = Math.max(0, i - cols);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = roster.length - 1;
    else if (e.key === 'PageDown' && paged) to = Math.min(roster.length - 1, (page + 1) * AVATAR_PAGE);
    else if (e.key === 'PageUp' && paged) to = Math.max(0, (page - 1) * AVATAR_PAGE);
    else return;
    e.preventDefault();
    e.stopPropagation();
    const target = roster[to],
      tp = paged ? Math.floor(to / AVATAR_PAGE) : 0;
    want.current = target;
    if (tp !== page) setPage(tp);
    else {
      grid.current?.querySelector<HTMLElement>(`[data-testid="avatar-${target}"]`)?.focus();
      want.current = null;
    }
  };
  return (
    <Dialog
      label="Choose your avatar"
      className={`nx-avatar ${roster.length > 4 ? 'nxa-dense' : ''}`}
      onClose={onClose}
      testId="avatar-picker"
    >
      <header className="nxm-head">
        <div>
          <small>Hub avatar</small>
          <h2>Who walks the city?</h2>
        </div>
        <CloseX onClose={onClose} id="avatar-close" />
      </header>
      <p className="nxa-note">
        <Glyph n="info" size={14} />
        This only changes how you look in the Nexus. Your party, deck and team in each game are untouched.
      </p>
      <div
        className="nxa-row"
        ref={grid}
        role="radiogroup"
        aria-label="Avatar"
        data-count={roster.length}
        data-page={page}
        style={{ '--cols': columns } as CSSProperties}
      >
        {shown.map(h => {
          const d = activeRegistry().require(h),
            on = h === avatar;
          return (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on || (!shown.includes(avatar) && h === shown[0]) ? 0 : -1}
              className={`nxa-card ${on ? 'on' : ''}`}
              style={{ '--ac': d.accent } as CSSProperties}
              onClick={() => onPick(h)}
              onKeyDown={e => move(e, h)}
              data-testid={`avatar-${h}`}
              data-autofocus={on ? true : undefined}
              title={`${d.name}: ${d.title}`}
            >
              <HeroPreview hero={h} form={on ? appearance : 0} />
              <b>{d.name}</b>
              <em>{d.title}</em>
              {on && (
                <span className="nxa-on">
                  <Glyph n="check" size={14} />
                  Chosen
                </span>
              )}
            </button>
          );
        })}
      </div>
      {paged && (
        <nav className="nxa-pager" aria-label="Avatar pages">
          <button
            type="button"
            className="nx-btn quiet"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
            data-testid="avatar-prev"
            aria-label="Previous page"
          >
            <Glyph n="back" size={16} />
          </button>
          <span aria-live="polite" data-testid="avatar-page">
            Page {page + 1} of {pages}
          </span>
          <button
            type="button"
            className="nx-btn quiet"
            disabled={page >= pages - 1}
            onClick={() => setPage(page + 1)}
            data-testid="avatar-next"
            aria-label="Next page"
          >
            <Glyph n="chev" size={16} />
          </button>
        </nav>
      )}
      <div className="nxa-detail" style={{ '--ac': hero.accent } as CSSProperties}>
        <div className="nxa-who">
          <img src={portraitOf(avatar)} alt="" draggable={false} />
          <div>
            <small>{hero.title}</small>
            <h3>{hero.name}</h3>
            <p>{BLURB[avatar] ?? hero.role}</p>
            <span className="nxa-pet">
              <Glyph n="paw" size={14} />
              {fam.name}
              <em>follows you</em>
            </span>
          </div>
        </div>
        <div className="nxa-opts">
          <Switch on={hideFamiliar} onChange={onFamiliar} label="Hide familiar" hint="Keep the view clear" testId="hide-familiar" />
          {max > 0 ? (
            <div className="nxa-forms" role="radiogroup" aria-label="Appearance (earned forms)">
              <small>
                Appearance <em>(visual only)</em>
              </small>
              <div>
                {Array.from({ length: max + 1 }, (_, i) => (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={appearance === i}
                    className={appearance === i ? 'on' : ''}
                    onClick={() => onAppearance(i)}
                    data-testid={`appearance-${i}`}
                  >
                    {i === 0 ? 'Base' : `Form ${i}`}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="nxa-hint">Earn transformations in Fracture Rush to unlock more looks.</p>
          )}
        </div>
      </div>
      <footer className="nxa-foot">
        <button type="button" className="nx-btn primary" onClick={onClose} data-pad-cancel data-testid="avatar-done">
          Done
        </button>
      </footer>
    </Dialog>
  );
}

// ---- dialogue ---------------------------------------------------------------------------------------------------------------------------------------
export function DialogueBox({
  speaker,
  lines,
  speed,
  onClose,
  host,
}: {
  speaker: Speaker;
  lines: string[];
  speed: 'normal' | 'fast';
  onClose: () => void;
  host?: string;
}) {
  const [i, setI] = useState(0),
    [shown, setShown] = useState(0),
    text = lines[i] ?? '',
    done = shown >= text.length;
  useEffect(() => {
    setShown(0);
    if (speed === 'fast' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown(text.length);
      return;
    }
    const id = window.setInterval(
      () =>
        setShown(s => {
          if (s >= text.length) {
            window.clearInterval(id);
            return s;
          }
          return s + 1;
        }),
      24,
    );
    return () => window.clearInterval(id);
  }, [i, text, speed]);
  const advance = () => {
    if (!done) {
      setShown(text.length);
      return;
    }
    if (i + 1 < lines.length) setI(i + 1);
    else onClose();
  };
  const back = () => {
    if (i > 0) setI(i - 1);
  };
  const box = useRef<HTMLElement>(null),
    adv = useRef(advance),
    bk = useRef(back);
  adv.current = advance;
  bk.current = back;
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if ((e.key === ' ' || e.key === 'e' || e.key === 'E') && !(e.target as HTMLElement | null)?.matches?.('button')) {
        e.preventDefault();
        adv.current();
      } else if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && !(e.target as HTMLElement | null)?.matches?.('input, textarea')) {
        e.preventDefault();
        bk.current();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);
  const img = speaker.hero ? portraitOf(speaker.hero) : art(`host-${host ?? speaker.id}-portrait.webp`);
  return (
    <div className="nx-free nx-speak" data-pad-root>
      <section
        ref={box}
        className="nx-dialogue"
        role="dialog"
        aria-modal="false"
        aria-label={`${speaker.name} says`}
        style={{ '--ac': speaker.accent } as CSSProperties}
        data-testid="dialogue"
      >
        <img src={img} alt="" draggable={false} />
        <div className="nxd-text">
          <header>
            <b>{speaker.name}</b>
            <small>{speaker.role}</small>
          </header>
          <p aria-hidden="true">
            {text.slice(0, shown)}
            <span className="nxd-ghost">{text.slice(shown)}</span>
          </p>
          <p className="nx-sr" aria-live="polite">
            {text}
          </p>
        </div>
        <div className="nxd-act">
          {lines.length > 1 && (
            <span className="nxd-count" aria-label={`Line ${i + 1} of ${lines.length}`} data-testid="dialogue-count">
              {lines.map((_, k) => (
                <i key={k} className={k === i ? 'on' : k < i ? 'seen' : ''} />
              ))}
            </span>
          )}
          <button type="button" className="nx-btn primary" onClick={advance} data-autofocus data-testid="dialogue-next">
            {done && i + 1 >= lines.length ? 'Close' : 'Next'}
          </button>
          {i > 0 && (
            <button type="button" className="nx-btn quiet" onClick={back} data-testid="dialogue-back">
              Back
            </button>
          )}
          {i + 1 < lines.length && (
            <button type="button" className="nx-btn quiet" onClick={onClose} data-pad-cancel data-testid="dialogue-close">
              Skip
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
export const speakerFor = (id: string, name: string, role: string, accent: string): Speaker =>
  id in HERO_SPEAKERS ? HERO_SPEAKERS[id as AvatarId] : { id, name, role, accent };

// ---- hub pause --------------------------------------------------------------------------------------------------------------------------------------
export function HubPause({
  prefs,
  onPrefs,
  onClose,
  onAvatar,
  onMap,
  onQuick,
  onSettings,
  onTitle,
  onReset,
}: {
  prefs: NexusPrefs;
  onPrefs: (p: Partial<NexusPrefs>) => void;
  onClose: () => void;
  onAvatar: () => void;
  onMap: () => void;
  onQuick: () => void;
  onSettings: () => void;
  onTitle: () => void;
  onReset: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const tile = (g: 'map' | 'bolt' | 'user' | 'gear', label: string, key: string | null, fn: () => void, id: string) => (
    <button type="button" className="nxp-tile" onClick={fn} data-testid={id}>
      <i>
        <Glyph n={g} size={22} />
      </i>
      <b>{label}</b>
      {key && <kbd>{key}</kbd>}
    </button>
  );
  return (
    <Dialog label="Living Nexus menu" className="nx-pause" onClose={onClose} testId="hub-pause">
      <header className="nxp-head">
        <div>
          <small>The Living Nexus</small>
          <h2>Paused</h2>
        </div>
        <CloseX onClose={onClose} id="pause-close" />
      </header>
      <button type="button" className="nx-btn primary big nxp-resume" onClick={onClose} data-autofocus data-testid="pause-resume">
        <Glyph n="play" size={18} />
        Resume
      </button>
      <div className="nxp-tiles">
        {tile('map', 'World map', 'M', onMap, 'pause-map')}
        {tile('bolt', 'Quick Play', 'Q', onQuick, 'pause-quick')}
        {tile('user', 'Avatar', 'C', onAvatar, 'pause-avatar')}
        {tile('gear', 'Settings', null, onSettings, 'pause-settings')}
      </div>
      <div className="nxp-switches">
        <Switch on={prefs.hideFamiliar} onChange={v => onPrefs({ hideFamiliar: v })} label="Hide familiar" />
        <Switch
          on={prefs.textSpeed === 'fast'}
          onChange={v => onPrefs({ textSpeed: v ? 'fast' : 'normal' })}
          label="Instant dialogue text"
        />
        <Switch on={prefs.showHints} onChange={v => onPrefs({ showHints: v })} label="Control hints" />
      </div>
      {confirm ? (
        <div className="nxl-fail" role="alert">
          <b>Reset Nexus preferences?</b>
          <span>Avatar, position and hub options return to defaults. Your games and their saves are not touched.</span>
          <div>
            <button
              type="button"
              className="nx-btn danger"
              onClick={() => {
                setConfirm(false);
                onReset();
              }}
              data-testid="pause-reset-yes"
            >
              Reset
            </button>
            <button type="button" className="nx-btn" onClick={() => setConfirm(false)}>
              Keep
            </button>
          </div>
        </div>
      ) : (
        <footer className="nxp-foot">
          <button type="button" className="nxp-link" onClick={onTitle} data-testid="pause-title">
            <Glyph n="home" size={15} />
            Back to the title
          </button>
          <button type="button" className="nxp-link dim" onClick={() => setConfirm(true)} data-testid="pause-reset">
            Reset preferences
          </button>
        </footer>
      )}
    </Dialog>
  );
}
