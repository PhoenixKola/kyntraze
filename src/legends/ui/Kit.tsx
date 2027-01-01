/** The Legends interface kit: the page every screen stands on, the full-screen layer, choices, tabs, the tilting card and the art helpers. */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CloseX, Sheet, sealed, useLayer } from '../../ui/Frame';
import { ASSET_BASE } from '../../app/assetBase';
import { portraitPath } from '../../characters/resolve';
import { heroPainting } from '../../presentation/forms/heroArt';
import { TOP, formId, overdriveId } from '../content/champions';
import type { HeroId } from '../core/types';

/** B53 production art: emblems, frames, backs, layers (public/art/legends/b53). */
export const artUrl = (name: string) => `${ASSET_BASE}art/legends/${name}.webp`;
export const lgArt = (name: string) => `${ASSET_BASE}art/legends/b53/${name}.webp`;
export const bgOf = (name: string): CSSProperties => ({ backgroundImage: `url(${artUrl(name)})` });
/** Overhaul icons (public/art/legends/ui). A missing file simply leaves the ring empty. */
const uiArt = (name: string) => `${ASSET_BASE}art/legends/ui/${name}.webp`;
export const Medal = ({ n, className = '', size }: { n: string; className?: string; size?: 'sm' | 'lg' }) => (
  <span className={`lgf-medal ${size ?? ''} ${className}`} aria-hidden="true">
    <img
      src={uiArt(n)}
      alt=""
      draggable={false}
      onError={e => {
        e.currentTarget.style.visibility = 'hidden';
      }}
    />
  </span>
);
/** the rarity gem: round, rhombus, hexagon or star, the same on cards, filters and lists */
export const Gem = ({ rarity }: { rarity: string }) => (
  <img className="lg-ic" src={artUrl(`living/gem_${rarity}`)} alt="" draggable={false} />
);
export const Ic = ({ n, className = '' }: { n: string; className?: string }) => (
  <img className={`lg-ic ${className}`} src={lgArt(n)} alt="" draggable={false} />
);

/** Every state of a champion in order: summoned, its forms, the fusion. */
export const statesOf = (hero: HeroId) => [
  `${hero}_champion`,
  ...Array.from({ length: TOP[hero] }, (_, i) => formId(hero, i + 1)),
  overdriveId(hero),
];
const forms = (name: string) => `${ASSET_BASE}art/forms/${name}.webp`;
/** The large painting of a champion card in that state, and the sky it stands under. */
export function paintingOf(hero: HeroId, card?: string) {
  const at = Math.max(0, statesOf(hero).indexOf(card ?? '')),
    top = TOP[hero];
  if (!heroPainting(hero))
    return { src: `${ASSET_BASE}${portraitPath(hero, Math.min(at, top), 'legends')}`, back: artUrl('key_title'), stand: false };
  return {
    src: at > top ? forms(`${hero}od-hero`) : heroPainting(hero, at)!.src,
    back: forms(`${hero}${at > top ? 'od' : Math.max(1, at)}-back`),
    stand: at === 0,
  };
}
export function Painting({ hero, card, className = '' }: { hero: HeroId; card?: string; className?: string }) {
  const p = paintingOf(hero, card);
  return <img key={p.src} className={`lm-fig ${p.stand ? 'stand' : 'half'} ${className}`} src={p.src} alt="" draggable={false} />;
}

/** One choice out of a few, always visible, with an example under each. */
export function Seg<T extends string>({
  label,
  value,
  options,
  onChange,
  testId,
  note,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; hint?: string }[];
  onChange: (v: T) => void;
  testId: string;
  note?: string;
}) {
  return (
    <div className="lm-field">
      <span id={`${testId}-l`}>{label}</span>
      <div className="lm-seg" role="radiogroup" aria-labelledby={`${testId}-l`} data-testid={testId} data-value={value}>
        {options.map(o => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            className={value === o.value ? 'on' : ''}
            onClick={() => onChange(o.value)}
            data-testid={`${testId}-${o.value}`}
          >
            <b>{o.label}</b>
            {o.hint && <small>{o.hint}</small>}
          </button>
        ))}
      </div>
      {note && <small>{note}</small>}
    </div>
  );
}

/** An on/off row with its one-line explanation. */
export function Switch({
  label,
  note,
  checked,
  onChange,
  testId,
}: {
  label: string;
  note?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  testId: string;
}) {
  return (
    <label className={`lm-sw ${checked ? 'on' : ''}`}>
      <span>
        <b>{label}</b>
        {note && <small>{note}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        aria-checked={checked}
        onChange={e => onChange(e.target.checked)}
        data-testid={testId}
      />
      <i aria-hidden="true" />
    </label>
  );
}

export function Tabs<T extends string>({
  value,
  tabs,
  onChange,
  label,
  testPrefix,
}: {
  value: T;
  tabs: readonly { id: T; label: string; count?: number | string; face?: string }[];
  onChange: (v: T) => void;
  label: string;
  testPrefix: string;
}) {
  return (
    <div className="lm-tabs" role="tablist" aria-label={label}>
      {tabs.map(t => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          className={value === t.id ? 'on' : ''}
          onClick={() => onChange(t.id)}
          data-testid={`${testPrefix}-${t.id}`}
          {...(value === t.id ? { 'data-pad-default': true } : {})}
        >
          {t.face && <img src={t.face} alt="" draggable={false} />}
          <span>{t.label}</span>
          {t.count !== undefined && <em>{t.count}</em>}
        </button>
      ))}
    </div>
  );
}

/** A group of always-visible chips: one value out of a few. */
export function Chips<T extends string>({
  label,
  value,
  options,
  onChange,
  testId,
  className = '',
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
  testId: string;
  className?: string;
}) {
  return (
    <div className={`lm-chips ${className}`}>
      <span id={`${testId}-l`}>{label}</span>
      <div role="radiogroup" aria-labelledby={`${testId}-l`} data-testid={testId} data-value={value}>
        {options.map(o => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            className={value === o.value ? 'on' : ''}
            onClick={() => onChange(o.value)}
            data-testid={`${testId}-${o.value}`}
            title={o.icon && className === 'bare' ? o.label : undefined}
          >
            {o.icon}
            <span>{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

interface PageProps {
  testId: string;
  title: string;
  sub?: ReactNode;
  onBack: () => void;
  backTestId?: string;
  backLabel?: string;
  mid?: ReactNode;
  right?: ReactNode;
  foot?: ReactNode;
  art?: string;
  className?: string;
  children: ReactNode;
  escape?: boolean;
  attrs?: Record<string, string | number | undefined>;
}
/** A full Legends screen: way back and title always visible, a body that fits the window, an optional footer. */
export function Page({
  testId,
  title,
  sub,
  onBack,
  backTestId = 'lg-page-back',
  backLabel = 'Back',
  mid,
  right,
  foot,
  art,
  className = '',
  children,
  escape: closes = true,
  attrs,
}: PageProps) {
  useEffect(() => {
    if (!closes) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[data-lg-layer], .kz-layer, [data-select-pop]')) {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [closes, onBack]);
  return (
    <main className={`lm ${className}`} data-testid={testId} {...attrs}>
      <div className="lm-bg" aria-hidden="true" style={art ? bgOf(art) : undefined} />
      <header className="lm-head">
        <button type="button" className="lm-back" onClick={onBack} data-testid={backTestId} data-pad-cancel>
          <i aria-hidden="true" />
          <span>{backLabel}</span>
        </button>
        <div className="lm-ttl">
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {mid && <div className="lm-mid">{mid}</div>}
        {right && <div className="lm-right">{right}</div>}
      </header>
      <div className="lm-body">{children}</div>
      {foot && <footer className="lm-foot">{foot}</footer>}
    </main>
  );
}

const LAYER = { 'data-lg-layer': '' };
/** A window of this game: the shared sheet with the game's own measures inside. */
export const Dialog = ({ closeTestId = 'lg-dialog-x', className = '', ...p }: Parameters<typeof Sheet>[0]) => (
  <Sheet {...p} closeTestId={closeTestId} className={`lg-sheet ${className}`} scrimClass="lg-layer" attrs={LAYER} />
);
/** A layer over everything, for one thing shown as large as the screen allows. */
export function Full({
  label,
  onClose,
  testId,
  closeTestId,
  className = '',
  outside = false,
  children,
}: {
  label: string;
  onClose: () => void;
  testId?: string;
  closeTestId?: string;
  className?: string;
  /** a press on the empty space closes it */ outside?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayer(ref, onClose);
  return createPortal(
    <div
      className={`kz-layer lm-full ${className}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      data-testid={testId}
      data-pad-root=""
      data-lg-layer=""
      ref={ref}
      {...sealed}
      onClick={e => {
        sealed.onClick(e);
        if (outside && e.target === e.currentTarget) onClose();
      }}
    >
      {children}
      <CloseX onClick={onClose} testId={closeTestId} />
    </div>,
    document.body,
  );
}

/** Leans toward the pointer and lets a sheen run over the card. */
export function Tilt({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null),
    set = (x: number, y: number) => {
      const s = ref.current!.style;
      s.setProperty('--tx', x.toFixed(3));
      s.setProperty('--ty', y.toFixed(3));
    };
  return (
    <div
      ref={ref}
      className={`lm-tilt ${className}`}
      onPointerMove={e => {
        const r = e.currentTarget.getBoundingClientRect();
        set(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
      }}
      onPointerLeave={() => set(0, 0)}
    >
      <div>
        {children}
        <i aria-hidden="true" />
      </div>
    </div>
  );
}
