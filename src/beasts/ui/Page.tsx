/** What every Beasts page outside the field stands on: a painted place behind, the head with its way back, paper sheets, the open book and its ribbons. */
import type { ButtonHTMLAttributes, CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { moveFocus } from '../../app/ui/useControllerNav';
import { useEscapeBack } from '../../ui/useEscapeBack';
import { SPECIES_BY_ID } from '../content/species';
import type { Creature, ZoneId } from '../core/types';
import { AFF_COLOR, CreatureImg, bArt } from './kit';

/** the painted landscape a realm fights in */
const LAND: Record<ZoneId, string> = {
  haven: 'meadow',
  canopy: 'meadow',
  ashen: 'ember',
  basin: 'water',
  spire: 'storm',
  quarry: 'stone',
  rift: 'rift',
  heart: 'rift',
};
export const landOf = (z: ZoneId) => bArt(`bg/${LAND[z]}.webp`);
export const mapOf = (z: ZoneId) => bArt(`zone/${z}.webp`);
export const pic = (url: string): CSSProperties => ({ backgroundImage: `url(${url})` });
export const affVar = (id: string) => ({ '--aff': AFF_COLOR[SPECIES_BY_ID[id].aff] }) as CSSProperties;

export const BackBtn = ({ onClick, label, testId }: { onClick: () => void; label: string; testId?: string }) => (
  <button type="button" className="bm-back" onClick={onClick} data-pad-cancel data-testid={testId}>
    <i aria-hidden="true" />
    {label}
  </button>
);
interface PageProps {
  testId: string;
  title: string;
  sub?: ReactNode;
  scene: string;
  onBack: () => void;
  back?: string;
  backId?: string;
  middle?: ReactNode;
  right?: ReactNode;
  className?: string;
  children: ReactNode;
}
export function Page({ testId, title, sub, scene, onBack, back = 'Back', backId, middle, right, className = '', children }: PageProps) {
  useEscapeBack(true, onBack);
  return (
    <main className={`bm bm-page ${className}`} data-testid={testId} aria-label={title}>
      <div className="bm-bg" key={scene} style={pic(scene)} aria-hidden="true" />
      <header className="bm-head">
        <BackBtn onClick={onBack} label={back} testId={backId} />
        <div className="bm-ttl">
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {middle}
        {right && <div className="bm-right">{right}</div>}
      </header>
      {children}
    </main>
  );
}
/** A button that says why it waits instead of acting. */
export function Act({
  main = false,
  big = false,
  why,
  className = '',
  children,
  onClick,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { main?: boolean; big?: boolean; why?: string }) {
  return (
    <button
      type="button"
      {...p}
      className={`kz-b ${main ? 'primary' : ''} ${big ? 'bm-go' : ''} ${className}`}
      aria-disabled={why ? true : undefined}
      data-why={why}
      onClick={e => {
        if (!why) onClick?.(e);
      }}
    >
      <span>{children}</span>
    </button>
  );
}
const DIR: Record<string, 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'> = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT' };
/** Arrow keys walk between the buttons of a group by where they stand. */
export const walk = (e: KeyboardEvent<HTMLElement>) => {
  const d = DIR[e.key];
  if (!d || e.target instanceof HTMLInputElement) return;
  e.preventDefault();
  moveFocus(e.currentTarget, d);
};
export function Ribbons<T extends string>({
  value,
  tabs,
  onChange,
  label,
}: {
  value: T;
  tabs: readonly { v: T; label: string; n?: ReactNode; testId?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const turn = (e: KeyboardEvent<HTMLElement>) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const at = (tabs.findIndex(t => t.v === value) + d + tabs.length) % tabs.length;
    onChange(tabs[at].v);
    (e.currentTarget.children[at] as HTMLElement).focus();
  };
  return (
    <nav className="bm-ribbons" role="tablist" aria-label={label} onKeyDown={turn}>
      {tabs.map(t => (
        <button
          key={t.v}
          type="button"
          role="tab"
          aria-selected={t.v === value}
          tabIndex={t.v === value ? 0 : -1}
          className={t.v === value ? 'on' : ''}
          onClick={() => onChange(t.v)}
          data-testid={t.testId}
        >
          <span>{t.label}</span>
          {t.n !== undefined && <em>{t.n}</em>}
        </button>
      ))}
    </nav>
  );
}
/** The open book: two paper pages and the shadow of its spine. The key turns the page. */
export const Book = ({ left, right, turn, className = '' }: { left: ReactNode; right: ReactNode; turn: string; className?: string }) => (
  <div className={`bm-book ${className}`} key={turn}>
    <section className="bm-leaf l">{left}</section>
    <section className="bm-leaf r">{right}</section>
  </div>
);
/** Creatures standing side by side on painted ground, each on its own shadow. */
export const Standing = ({ team, className = '' }: { team: readonly Pick<Creature, 'species' | 'rare'>[]; className?: string }) => (
  <span className={`bm-standing ${className}`} aria-hidden="true">
    {team.map((c, i) => (
      <span key={i} style={{ '--i': i } as CSSProperties}>
        <CreatureImg id={c.species} rare={c.rare} scale />
      </span>
    ))}
  </span>
);
