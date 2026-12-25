/** The page every Arena menu stands on, and the pieces they share: athletes, medals and club crests. */
import type { CSSProperties, ReactNode } from 'react';
import { HEROES } from '../content/kits';
import { HERO_IDS, type HeroId } from '../core/types';
import { Ic } from './icons';
import { Back, crestArt, portrait, starArt } from './kit';

export const bg = (url: string): CSSProperties => ({ backgroundImage: `url(${url})` });
export const tint = (h: HeroId): CSSProperties => ({ '--h': HEROES[h].accent }) as CSSProperties;
interface PageProps {
  testId: string;
  title: string;
  sub?: ReactNode;
  scene: string;
  onBack: () => void;
  backLabel?: string;
  middle?: ReactNode;
  right?: ReactNode;
  className?: string;
  children: ReactNode;
  style?: CSSProperties;
  done?: boolean;
}
export function Page({ testId, title, sub, scene, onBack, backLabel, middle, right, className = '', children, style, done }: PageProps) {
  return (
    <main
      className={`am am-page ${className}`}
      data-testid={testId}
      style={style}
      data-done={done === undefined ? undefined : done ? 1 : 0}
    >
      <div className="am-bg" key={scene} style={bg(scene)} aria-hidden="true" />
      <header className="am-head">
        <Back onClick={onBack} label={backLabel} />
        <div className="am-ttl">
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {middle}
        {right && <div className="am-right">{right}</div>}
      </header>
      {children}
    </main>
  );
}
export const Figure = ({ h, className = '' }: { h: HeroId; className?: string }) => (
  <img key={h} className={`am-fig ${className}`} src={starArt(h)} alt="" draggable={false} />
);
export const Crest = ({ i, className = '' }: { i: number; className?: string }) => (
  <img className={`am-crest ${className}`} src={crestArt(i)} alt="" draggable={false} />
);

/** The roster standing side by side; the chosen athlete steps into the light. */
export function Athletes({ value, onPick, label }: { value: HeroId; onPick: (h: HeroId) => void; label: string }) {
  return (
    <div className="am-line" role="group" aria-label={label}>
      {HERO_IDS.map((h, i) => (
        <button
          key={h}
          type="button"
          className={`am-ath ${value === h ? 'on' : ''}`}
          style={{ ...tint(h), '--i': i } as CSSProperties}
          onClick={() => onPick(h)}
          aria-pressed={value === h}
          data-testid={`ar-hero-${h}`}
        >
          <Figure h={h} />
          <span>
            <b>{HEROES[h].name}</b>
            <small>{HEROES[h].role}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
/** The same choice as a row of faces, for screens where one athlete already fills the page. */
export function Faces({
  value,
  onPick,
  label,
  testId = 'ar-hero',
  off,
}: {
  value: HeroId;
  onPick: (h: HeroId) => void;
  label: string;
  testId?: string;
  off?: (h: HeroId) => boolean;
}) {
  return (
    <div className="am-faces" role="group" aria-label={label}>
      {HERO_IDS.map(h => (
        <button
          key={h}
          type="button"
          className={value === h ? 'on' : ''}
          style={tint(h)}
          disabled={off?.(h)}
          onClick={() => onPick(h)}
          aria-pressed={value === h}
          data-testid={`${testId}-${h}`}
        >
          <img src={portrait(h)} alt="" />
          <b>{HEROES[h].name}</b>
          {off?.(h) && <small>Taken</small>}
        </button>
      ))}
    </div>
  );
}
export const MEDAL = ['No medal', 'Bronze', 'Silver', 'Gold'] as const;
export const Medal = ({ m, className = '' }: { m: 0 | 1 | 2 | 3; className?: string }) => (
  <i className={`am-medal m${m} ${className}`} role="img" aria-label={m ? `${MEDAL[m]} medal` : 'No medal yet'}>
    <Ic n="star" size={18} />
  </i>
);
/** One value out of a few, always visible. */
export function Pick<T extends string | number>({
  label,
  value,
  options,
  onChange,
  testId,
  className = '',
  off = false,
}: {
  label: string;
  value: T;
  options: readonly { v: T; label: ReactNode; hint?: ReactNode; count?: ReactNode }[];
  onChange: (v: T) => void;
  testId?: string;
  className?: string;
  off?: boolean;
}) {
  return (
    <div className={`am-pick ${className}`} role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={o.v === value}
          className={o.v === value ? 'on' : ''}
          disabled={off}
          onClick={() => onChange(o.v)}
          data-testid={testId ? `${testId}-${o.v}` : undefined}
        >
          <b>{o.label}</b>
          {o.hint && <small>{o.hint}</small>}
          {o.count !== undefined && <em>{o.count}</em>}
        </button>
      ))}
    </div>
  );
}
