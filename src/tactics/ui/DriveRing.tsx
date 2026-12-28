/** Drive as a gauge set around the portrait: cells of light that fill clockwise, a gem on the mark where the hero can transform, and in a form the turns it still lasts. */
import { useId, type CSSProperties } from 'react';
import { RULES } from '../core/rules';

const R = 49,
  CELLS = 24,
  CELL = (2 * Math.PI * R) / CELLS;
export function DriveRing({
  value,
  need,
  ready,
  turns,
  face,
  now,
  title,
}: {
  value: number;
  need: number;
  ready: boolean;
  /** turns left in a form, null in the base form */ turns: number | null;
  face: string;
  now: number;
  title: string;
}) {
  const id = useId(),
    v = Math.max(0, Math.min(1, value)),
    at = (k: number) => ({ transform: `rotate(${k * 360}deg)` }) as CSSProperties;
  return (
    <span
      className={`tb-ring ${ready ? 'ready' : ''} ${turns === null ? '' : 'in-form'}`}
      role="progressbar"
      aria-label="Drive"
      aria-valuemin={0}
      aria-valuemax={RULES.driveMax}
      aria-valuenow={now}
      title={title}
    >
      <i className="flare" aria-hidden="true" />
      <span className="tx-face" style={{ backgroundImage: `url(${face})` }} />
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff3c9" />
            <stop offset=".45" stopColor="#c08a35" />
            <stop offset=".7" stopColor="#f6d990" />
            <stop offset="1" stopColor="#6e4614" />
          </linearGradient>
          <mask id={`${id}m`}>
            <circle className="cut" cx="60" cy="60" r={R} pathLength={100} strokeDasharray={`${v * 100} 200`} />
          </mask>
        </defs>
        <circle className="bed" cx="60" cy="60" r={R} />
        <circle className="cells" cx="60" cy="60" r={R} strokeDasharray={`${CELL - 2.4} 2.4`} />
        <g mask={`url(#${id}m)`}>
          <circle className="cells lit" cx="60" cy="60" r={R} strokeDasharray={`${CELL - 2.4} 2.4`} />
          <circle className="gloss" cx="60" cy="60" r={R + 2.6} />
        </g>
        <circle className="rim" cx="60" cy="60" r="56.5" stroke={`url(#${id}g)`} />
        <circle className="rim in" cx="60" cy="60" r="42" stroke={`url(#${id}g)`} />
        {v > 0.01 && (
          <g className="turn" style={at(v)}>
            <circle className="spark" cx="60" cy={60 - R} r="4.6" />
          </g>
        )}
        {turns === null && (
          <g className={`turn gem ${v >= need ? 'on' : ''}`} style={at(need)}>
            <path d="M60 1l6 9.500-6 9.500-6-9.500z" stroke={`url(#${id}g)`} />
          </g>
        )}
      </svg>
      {turns !== null && <em title="Turns left in this form">{turns}</em>}
    </span>
  );
}
