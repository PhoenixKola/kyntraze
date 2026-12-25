import type { ReactNode } from 'react';
/** The shared bar: the fill moves at once, and what was lost stays lit behind it for a moment before it drains, so the size of a hit can be read. Each game styles `className`; the draining part is themes.css. */
export function Meter({
  value,
  max,
  label,
  className = '',
  children,
}: {
  value: number;
  max: number;
  label: string;
  className?: string;
  children?: ReactNode;
}) {
  const width = `${Math.max(0, Math.min(1, max ? value / max : 0)) * 100}%`;
  return (
    <div
      className={`kz-meter ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      aria-label={label}
    >
      <u style={{ width }} />
      <i style={{ width }} />
      {children}
    </div>
  );
}
