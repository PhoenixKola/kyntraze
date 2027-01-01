/** Fracture Arena icon set: one 24px grid, 1.8 round strokes, currentColor, so every glyph reads as part of the same family. */
import type { ReactNode } from 'react';

const P: Record<string, ReactNode> = {
  strike: (
    <>
      <circle cx="15.5" cy="8.5" r="4.500" />
      <path d="M3 21l6.500-6.500M3 15l4-4M9 21l4-4" />
    </>
  ),
  pass: (
    <>
      <path d="M3.500 16.500C7 9 12 7.500 18 9.500" />
      <path d="M14.500 5.500l4.500 4.300-5.500 3" />
      <circle cx="5" cy="19" r="1.500" />
    </>
  ),
  lift: (
    <>
      <circle cx="12" cy="7.500" r="3.500" />
      <path d="M12 21v-6M8.500 17.500L12 14l3.500 3.500M5 21h14" />
    </>
  ),
  magnet: (
    <>
      <path d="M5 4v8a7 7 0 0 0 14 0V4h-4.500v8a2.500 2.500 0 0 1-5 0V4H5z" />
      <path d="M5 8h4.500M14.500 8H19" />
    </>
  ),
  call: (
    <>
      <path d="M4 10v4h3l7 4V6l-7 4H4z" />
      <path d="M17.500 9.500a3.500 3.500 0 0 1 0 5M7.500 14v5h2.500v-3.800" />
    </>
  ),
  sound: (
    <>
      <path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6" />
      <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  graphics: (
    <>
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" />
    </>
  ),
  controls: (
    <>
      <path d="M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.6 3a2.6 2.6 0 0 1-4.4 1.3L14.6 16H9.4l-1.8 1.7a2.6 2.6 0 0 1-4.4-1.3l-.6-3A4.5 4.5 0 0 1 7 8z" />
      <path d="M8 10.5v3M6.5 12h3" />
      <circle cx="15.6" cy="11.2" r=".6" fill="currentColor" />
      <circle cx="17.6" cy="12.8" r=".6" fill="currentColor" />
    </>
  ),
  access: (
    <>
      <circle cx="12" cy="5" r="1.8" />
      <path d="M5 9l7 1.6L19 9" />
      <path d="M12 10.6V14l-2.6 6M12 14l2.6 6" />
    </>
  ),
  data: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.8" />
      <path d="M5 6v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6" />
      <path d="M5 12v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6" />
    </>
  ),
  pause: (
    <>
      <rect x="6.5" y="5" width="3.6" height="14" rx="1.2" />
      <rect x="13.9" y="5" width="3.6" height="14" rx="1.2" />
    </>
  ),
  play: <path d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.2-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5z" />,
  gear: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h5M13 12h7" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
      <circle cx="11" cy="12" r="2" />
    </>
  ),
  exit: (
    <>
      <path d="M10 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.500 1.500 0 0 0 1.500 1.500H10" />
      <path d="M14.500 8l4 4-4 4M18.500 12H9.500" />
    </>
  ),
  ball: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M12 7.500l3.600 2.600-1.400 4.200H9.800L8.400 10.100 12 7.500zM12 3.500v4M20.200 9.800l-4.600.300M17.200 18.200l-3-3.900M6.800 18.200l3-3.900M3.800 9.800l4.600.300" />
    </>
  ),
  assist: (
    <>
      <path d="M5 19L19 5" />
      <path d="M10 5h9v9" />
      <circle cx="6" cy="18" r="2" />
    </>
  ),
  shield: <path d="M12 3l7.500 2.700v5.800c0 4.500-3.100 8.100-7.500 9.500-4.400-1.400-7.500-5-7.500-9.500V5.700L12 3z" />,
  bolt: <path d="M13.500 2.500L5 13.500h6l-1 8 9-11.500h-6.200l.7-7.500z" />,
  trophy: (
    <>
      <path d="M8 4h8v5.500a4 4 0 0 1-8 0V4z" />
      <path d="M8 6H5a1 1 0 0 0-1 1c0 2.200 1.600 3.800 4.100 4M16 6h3a1 1 0 0 1 1 1c0 2.200-1.600 3.800-4.100 4" />
      <path d="M12 13.500V17M8.500 20.500h7M9.500 17h5v3.500h-5z" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <circle cx="12" cy="12" r="4.500" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>
  ),
  star: <path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.800 6.800 19.600l1-5.800L3.500 9.700l5.900-.8L12 3.500z" />,
  stadium: (
    <>
      <ellipse cx="12" cy="8" rx="8" ry="3.200" />
      <path d="M4 8v8c0 1.800 3.600 3.200 8 3.200s8-1.400 8-3.200V8" />
      <path d="M8.500 10.600v7M15.500 10.600v7" />
    </>
  ),
  medal: (
    <>
      <circle cx="12" cy="14.500" r="5.500" />
      <path d="M8.500 9.800L6 3.500h4.200L12 8l1.800-4.500H18l-2.500 6.300" />
      <path d="M12 12v5M10 14.200l2-.7" />
    </>
  ),
  check: <path d="M5 12.500l4.500 4.500L19 7.500" />,
  rotate: (
    <>
      <path d="M20 12a8 8 0 1 1-2.500-5.800" />
      <path d="M20 4v4.500h-4.500" />
    </>
  ),
  lock: (
    <>
      <rect x="5.500" y="10.500" width="13" height="9.500" rx="2" />
      <path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500" />
    </>
  ),
};

export type IconName = keyof typeof P;
export function Ic({ n, size = 18, className = '' }: { n: IconName; size?: number; className?: string }) {
  const fill = n === 'play' || n === 'pause' || n === 'bolt' || n === 'star';
  return (
    <svg
      className={`ar-svg ${className}`}
      viewBox="0 0 24 24"
      style={{ width: `calc(${size} * var(--u, 1px))`, height: `calc(${size} * var(--u, 1px))` }}
      aria-hidden
      focusable="false"
      fill={fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={fill ? 1.2 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {P[n]}
    </svg>
  );
}
