/** The commands as an arc of emblems around the hero who acts. The same arc carries the root commands and every list under them, so the eye never leaves the hero. */
import type { CSSProperties } from 'react';

export interface Entry {
  key: string;
  testId: string;
  icon: string;
  face?: boolean;
  label: string;
  sub: string;
  cost?: number;
  lock: string | null;
  hot?: string;
  pad?: string;
  tone?: 'gold' | 'violet' | 'fire';
  run: () => void;
}
const PAD_NAME: Record<string, string> = { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: 'View', rs: 'R3' };
export const Key = ({ hot, pad, usingPad }: { hot?: string; pad?: string; usingPad: boolean }) =>
  usingPad && pad ? <kbd className={`tb-pad ${pad}`}>{PAD_NAME[pad]}</kbd> : hot ? <kbd className="tb-key">{hot}</kbd> : null;
const u = (n: number) => `calc(${n.toFixed(1)} * var(--u))`;

export function CommandFan({
  entries,
  at,
  onFocus,
  at0,
  usingPad,
  title,
  testId,
  label,
  onBack,
}: {
  entries: Entry[];
  at: number;
  onFocus: (i: number) => void;
  at0: { x: number; y: number };
  usingPad: boolean;
  title?: string;
  testId: string;
  label: string;
  onBack?: () => void;
}) {
  const n = entries.length,
    gap = title ? 58 : n > 6 ? 46 : 52,
    span = (n - 1) * gap,
    ry = Math.max(120, span / 2 + 46),
    rx = title ? 98 : 118,
    cx = at0.x + 6;
  const cy = Math.min(at0.y - 96, 590 - span / 2),
    spot = (i: number) => {
      const y = (i - (n - 1) / 2) * gap;
      return { x: cx + rx * Math.sqrt(1 - (y / ry) ** 2), y: cy + y };
    };
  const arc = Array.from({ length: 25 }, (_, i) => {
    const a = -1.42 + (2.84 * i) / 24;
    return `${i ? 'L' : 'M'}${(cx + rx * Math.cos(a)).toFixed(1)} ${(cy + ry * Math.sin(a)).toFixed(1)}`;
  }).join('');
  return (
    <section className={`tb-fan ${title ? 'sub' : ''}`} aria-label={label} data-testid={testId}>
      <svg viewBox="0 0 1280 720" aria-hidden="true">
        <path d={arc} />
      </svg>
      {title && (
        <button
          type="button"
          className="tb-fan-title"
          onClick={onBack}
          data-testid="tx-back"
          style={{ left: u(spot(0).x - 18), top: u(cy - span / 2 - 70) }}
        >
          <i aria-hidden="true">‹</i>
          {title}
          <Key hot="Esc" pad="b" usingPad={usingPad} />
        </button>
      )}
      {entries.map((e, i) => {
        const p = spot(i),
          on = at === i;
        return (
          <button
            key={e.key}
            type="button"
            className={`tb-cmd ${on ? 'on' : ''} ${e.lock ? 'locked' : ''} ${e.tone ?? ''}`}
            style={{ left: u(p.x), top: u(p.y), '--i': i } as CSSProperties}
            onClick={e.run}
            onMouseEnter={() => onFocus(i)}
            data-testid={e.testId}
            aria-label={`${e.label}${e.sub ? `: ${e.sub}` : ''}${e.lock ? `. ${e.lock}` : ''}`}
            aria-current={on || undefined}
          >
            <span className={`em ${e.face ? 'face' : ''}`}>
              <img src={e.icon} alt="" draggable={false} />
            </span>
            <Key hot={e.hot} pad={e.pad} usingPad={usingPad} />
            <span className="tx">
              <b>
                {e.label}
                {e.cost ? <em>{e.cost}</em> : null}
              </b>
              {on && <small>{e.lock ?? e.sub}</small>}
            </span>
          </button>
        );
      })}
    </section>
  );
}
