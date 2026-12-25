/** Small stroke glyphs for the Living Nexus chrome: one 24px grid, currentColor, shared by the HUD, map, quick play and panels. */
import type { ReactNode } from 'react';
const P: Record<string, ReactNode> = {
  map: (
    <>
      <path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5V6.5z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </>
  ),
  bolt: <path d="M13.5 2.5L5 13.5h6l-1 8 9-11.5h-6.2l.7-7.5z" fill="currentColor" />,
  user: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20c.8-4 3.8-6 7.500-6s6.700 2 7.500 6" />
    </>
  ),
  gear: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h5M13 12h7" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
      <circle cx="11" cy="12" r="2" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  back: <path d="M15 5l-7 7 7 7" />,
  play: <path d="M8 5.500v13a.8.8 0 0 0 1.200.7l10.200-6.500a.8.8 0 0 0 0-1.400L9.200 4.800A.8.8 0 0 0 8 5.500z" fill="currentColor" />,
  pin: (
    <>
      <path d="M12 21s-6.500-5.800-6.500-11a6.500 6.500 0 0 1 13 0c0 5.200-6.500 11-6.500 11z" />
      <circle cx="12" cy="10" r="2.400" />
    </>
  ),
  paw: (
    <>
      <circle cx="7" cy="9.500" r="1.800" />
      <circle cx="12" cy="6.500" r="1.800" />
      <circle cx="17" cy="9.500" r="1.800" />
      <path d="M12 12.500c-3 0-5 2.200-5 4.200 0 1.600 1.400 2.300 3 2 .8-.2 1.300-.5 2-.5s1.200.3 2 .5c1.600.3 3-.4 3-2 0-2-2-4.200-5-4.200z" />
    </>
  ),
  check: <path d="M5 12.500l4.500 4.500L19 7.500" />,
  lock: (
    <>
      <rect x="5.500" y="10.500" width="13" height="9.500" rx="2" />
      <path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M12 11v5.500M12 7.800v.2" />
    </>
  ),
  heart: <path d="M12 20s-7-4.400-7-10a4 4 0 0 1 7-2.500A4 4 0 0 1 19 10c0 5.600-7 10-7 10z" />,
  eye: (
    <>
      <path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" />
      <circle cx="12" cy="12" r="2.800" />
    </>
  ),
  home: <path d="M4 11l8-6.500L20 11v8.500H4V11zM10 19.500V14h4v5.500" />,
  star: <path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.800 6.800 19.600l1-5.800L3.500 9.700l5.900-.8L12 3.500z" />,
  chev: <path d="M9 5l7 7-7 7" />,
  walk: (
    <>
      <circle cx="13" cy="4.500" r="1.800" />
      <path d="M9 21l2.500-6.500L9 11.500l2-3.500 3.500 2 2.500 1.500M11.500 14.500L15 18l.5 3" />
    </>
  ),
};
export function CompassMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg className={`nx-glyph ${className}`} viewBox="0 0 48 48" width={size} height={size} aria-hidden focusable="false">
      <circle cx="24" cy="24" r="20" fill="none" stroke="#7a5a1c" strokeWidth="2" />
      <circle cx="24" cy="24" r="16.500" fill="#fff6dc" stroke="#d8a93f" strokeWidth="1.500" />
      <path
        d="M24 5l4.500 14.500L43 24l-14.500 4.500L24 43l-4.500-14.500L5 24l14.500-4.500z"
        fill="#e0b24a"
        stroke="#7a5a1c"
        strokeWidth="1.200"
        strokeLinejoin="round"
      />
      <path d="M24 11l2.400 10.600L37 24l-10.600 2.400L24 37l-2.400-10.600L11 24l10.600-2.400z" fill="#2f9f93" />
      <circle cx="24" cy="24" r="3" fill="#fff6dc" stroke="#7a5a1c" strokeWidth="1" />
    </svg>
  );
}
export type GlyphName = keyof typeof P;
export function Glyph({ n, size = 18, className = '' }: { n: GlyphName; size?: number; className?: string }) {
  return (
    <svg
      className={`nx-glyph ${className}`}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {P[n]}
    </svg>
  );
}
