/** The page every Convergence menu stands on, and the pieces they share: tabs, choices, buttons that say why they wait, and tall slices of a unit's painting. */
import { useRef, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { defOf } from '../content/units';
import { useEscapeBack } from '../../ui/useEscapeBack';
import { unitPainting } from './kit';
import { TIER } from './data';

export const bg = (url: string): CSSProperties => ({ backgroundImage: `url(${url})` });
export const tierVar = (tier: number) => ({ '--tier': TIER[tier].c }) as CSSProperties;
interface PageProps {
  testId: string;
  label: string;
  title: string;
  sub?: ReactNode;
  scene: string;
  onBack: () => void;
  back?: string;
  backId: string;
  middle?: ReactNode;
  right?: ReactNode;
  className?: string;
  children: ReactNode;
}
export function Page({
  testId,
  label,
  title,
  sub,
  scene,
  onBack,
  back = 'Back',
  backId,
  middle,
  right,
  className = '',
  children,
}: PageProps) {
  useEscapeBack(true, onBack);
  return (
    <main className={`cm cm-page ${className}`} data-testid={testId} aria-label={label}>
      <div className="cm-bg" key={scene} style={bg(scene)} aria-hidden="true" />
      <header className="cm-head">
        <BackBtn onClick={onBack} label={back} testId={backId} />
        <div className="cm-ttl">
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {middle}
        {right && <div className="cm-right">{right}</div>}
      </header>
      {children}
    </main>
  );
}
export const BackBtn = ({ onClick, label, testId }: { onClick: () => void; label: string; testId: string }) => (
  <button type="button" className="cm-back" onClick={onClick} data-pad-cancel data-testid={testId}>
    <i aria-hidden="true" />
    {label}
  </button>
);
/** A button that explains itself instead of acting while something is missing. */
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
      className={`kz-b ${main ? 'primary' : ''} ${big ? 'cm-go' : ''} ${className}`}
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
/** One value out of a few, always visible. */
export function Pick<T extends string | number>({
  label,
  value,
  options,
  onChange,
  testId,
  className = '',
}: {
  label: string;
  value: T;
  options: readonly { v: T; label: ReactNode; hint?: ReactNode; img?: string }[];
  onChange: (v: T) => void;
  testId?: string;
  className?: string;
}) {
  return (
    <div className={`cm-pick ${className}`} role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={o.v === value}
          className={o.v === value ? 'on' : ''}
          onClick={() => onChange(o.v)}
          data-testid={testId ? `${testId}-${o.v}` : undefined}
        >
          {o.img && <img src={o.img} alt="" />}
          <b>{o.label}</b>
          {o.hint && <small>{o.hint}</small>}
        </button>
      ))}
    </div>
  );
}
export function PageTabs<T extends string>({
  value,
  tabs,
  onChange,
  label,
}: {
  value: T;
  tabs: readonly { v: T; label: string; n?: ReactNode }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const turn = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    onChange(tabs[(tabs.findIndex(t => t.v === value) + d + tabs.length) % tabs.length].v);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
  };
  return (
    <div className="cm-tabs" role="tablist" aria-label={label} ref={ref} onKeyDown={turn}>
      {tabs.map(t => (
        <button
          key={t.v}
          type="button"
          role="tab"
          id={`cv-tab-${t.v}`}
          aria-selected={t.v === value}
          tabIndex={t.v === value ? 0 : -1}
          className={t.v === value ? 'on' : ''}
          onClick={() => onChange(t.v)}
        >
          {t.label}
          {t.n !== undefined && <em>{t.n}</em>}
        </button>
      ))}
    </div>
  );
}
/** Arrow keys in a wall of tiles: the nearest tile in that direction takes the focus. */
export function moveTile(e: KeyboardEvent<HTMLElement>) {
  const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0,
    dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0,
    from = (e.target as HTMLElement).closest('button');
  if ((!dx && !dy) || !from) return;
  e.preventDefault();
  const a = from.getBoundingClientRect(),
    ax = a.left + a.width / 2,
    ay = a.top + a.height / 2;
  let best: HTMLElement | null = null,
    low = Infinity;
  for (const b of e.currentTarget.querySelectorAll('button')) {
    const r = b.getBoundingClientRect(),
      x = r.left + r.width / 2 - ax,
      y = r.top + r.height / 2 - ay,
      on = dx ? x * dx : y * dy,
      off = Math.abs(dx ? y : x);
    if (on < 4 || (dx && off > a.height / 2)) continue;
    const score = on + off * 2;
    if (score < low) {
      low = score;
      best = b;
    }
  }
  best?.focus();
}
/** A tall slice of a unit's painting with its name on it. */
export function Slice({
  def,
  i = 0,
  onClick,
  note,
  className = '',
}: {
  def: string;
  i?: number;
  onClick?: () => void;
  note?: ReactNode;
  className?: string;
}) {
  const d = defOf(def),
    body = (
      <>
        <i style={bg(unitPainting(def))} aria-hidden="true" />
        <span>
          <b>{d.name}</b>
          {note && <small>{note}</small>}
        </span>
      </>
    ),
    style = { ...tierVar(d.tier), '--i': i } as CSSProperties;
  return onClick ? (
    <button type="button" className={`cm-slice ${className}`} style={style} onClick={onClick} aria-label={`Show ${d.name}`}>
      {body}
    </button>
  ) : (
    <div className={`cm-slice ${className}`} style={style}>
      {body}
    </div>
  );
}
