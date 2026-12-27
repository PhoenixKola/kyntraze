/** Authored KYNTRAZE emblems (Pass A): two-tone 32-unit SVG marks for primary actions and destinations. Fill uses currentColor,
 *  the second tone uses var(--em2) (defaults to a translucent currentColor), so each skin colours them without new assets. */
import type { ReactNode } from 'react';

const T2 = 'var(--em2, color-mix(in srgb, currentColor 38%, transparent))';
const E: Record<string, ReactNode> = {
  // franchise title
  gate: (
    <>
      <path d="M16 3.5c-6.4 0-11 4.9-11 11.4V28.5h4.2V15.2c0-4.2 3-7.4 6.8-7.4s6.8 3.2 6.8 7.4v13.3H27V14.9C27 8.4 22.4 3.5 16 3.5z" />
      <path d="M16 10.4c-2.9 0-4.9 2.3-4.9 5.2v12.9h9.8V15.6c0-2.9-2-5.2-4.9-5.2z" fill={T2} />
      <path d="M16 12.6l1.2 3.1 3.1 1.2-3.1 1.2-1.2 3.1-1.2-3.1-3.1-1.2 3.1-1.2z" />
      <path d="M3 28.5h26v1.6H3z" />
    </>
  ),
  compass: (
    <>
      <path d="M16 2.8A13.2 13.2 0 1 0 29.2 16 13.2 13.2 0 0 0 16 2.8zm0 3.2a10 10 0 1 1-10 10A10 10 0 0 1 16 6z" />
      <path d="M16 7.6l2.6 7.8L16 16l-2.6-.6z" />
      <path d="M16 24.4l-2.6-7.8L16 16l2.6.6z" fill={T2} />
      <circle cx="16" cy="16" r="1.5" />
    </>
  ),
  settings: (
    <>
      <path
        d="M14.2 3h3.6l.8 3.4 2.4 1 3-1.9 2.5 2.5-1.9 3 1 2.4 3.4.8v3.6l-3.4.8-1 2.4 1.9 3-2.5 2.5-3-1.9-2.4 1-.8 3.4h-3.6l-.8-3.4-2.4-1-3 1.9-2.5-2.5 1.9-3-1-2.4L3 17.8v-3.6l3.4-.8 1-2.4-1.9-3 2.5-2.5 3 1.9 2.4-1z"
        fill={T2}
      />
      <circle cx="16" cy="16" r="5.2" />
      <circle cx="16" cy="16" r="2.4" fill="var(--em-hole, #0b1421)" />
    </>
  ),
  archive: (
    <>
      <path d="M6 4.5h15.5a4.5 4.5 0 0 1 4.5 4.5v18.5H10a4 4 0 0 1-4-4z" fill={T2} />
      <path d="M6 4.5v19a4 4 0 0 0 4 4h16V25H10.2A1.7 1.7 0 0 1 8.5 23.3V4.5z" />
      <path d="M13 9h9v2h-9zm0 4.5h7v1.6h-7z" />
      <path d="M19 4.5h3.4v9.5l-1.7-1.4-1.7 1.4z" />
    </>
  ),
  credits: (
    <>
      <path d="M26.5 3.5C19 5 12.6 11.4 9.6 20.2l2.2 2.2C20.6 19.4 27 13 28.5 5.5z" fill={T2} />
      <path d="M26.5 3.5c-1.4 6.6-6.7 13-13.6 16.4l-1.1-1.1C15.2 11.9 21.6 6.5 26.5 3.5z" />
      <path d="M9.6 20.2L4 28l7.8-5.6zM4 28.5h14v1.5H4z" />
    </>
  ),
  // Rush destinations
  folio: (
    <>
      <path d="M4 6.5c4.5-1.6 8.6-.9 12 1.8 3.4-2.7 7.5-3.4 12-1.8v19c-4.5-1.6-8.6-.9-12 1.8-3.4-2.7-7.5-3.4-12-1.8z" fill={T2} />
      <path
        d="M16 8.3v19M6.5 9.5c3.3-.8 5.8-.2 7.5 1.1v1.9c-1.9-1.2-4.4-1.6-7.5-.9zm19 0c-3.3-.8-5.8-.2-7.5 1.1v1.9c1.9-1.2 4.4-1.6 7.5-.9z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M16 2.5l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z" />
    </>
  ),
  crest: (
    <>
      <path d="M16 2.5l11 4v8.3c0 6.9-4.6 12.2-11 14.7C9.6 27 5 21.7 5 14.8V6.5z" fill={T2} />
      <path d="M16 2.5l11 4v8.3c0 6.9-4.6 12.2-11 14.7C9.6 27 5 21.7 5 14.8V6.5zm0 3.4L8.2 8.7v6.1c0 5 3.1 9 7.8 11.3 4.7-2.3 7.8-6.3 7.8-11.3V8.7z" />
      <path d="M16 9.5l1.9 4.3 4.6.4-3.5 3 1.1 4.6-4.1-2.5-4.1 2.5 1.1-4.6-3.5-3 4.6-.4z" />
    </>
  ),
  linked: (
    <>
      <circle cx="11" cy="16" r="7.5" fill={T2} />
      <path d="M11 7a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 3a6 6 0 1 1 0 12 6 6 0 0 1 0-12z" />
      <path d="M21 7a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 3a6 6 0 1 1 0 12 6 6 0 0 1 0-12z" />
    </>
  ),
  constellation: (
    <>
      <path d="M6 22L12 9l9 5 5-8" fill="none" stroke={T2} strokeWidth="1.6" />
      <path d="M12 9l-6 13 9.5 3.5L21 14" fill="none" stroke={T2} strokeWidth="1.6" />
      <circle cx="6" cy="22" r="2.4" />
      <circle cx="12" cy="9" r="2.8" />
      <circle cx="21" cy="14" r="2.4" />
      <circle cx="26" cy="6" r="2" />
      <circle cx="15.5" cy="25.5" r="2" />
    </>
  ),
  blade: (
    <>
      <path d="M25.5 3.5l3 3L14 21l-3-3z" fill={T2} />
      <path d="M25.5 3.5l3 3-2 .6L12.8 20.8l-1.6-1.6L25 5.5z" />
      <path d="M8.5 16.5l7 7-1.8 1.8-2.2-1.2-4.2 4.2-2.3-2.3 4.2-4.2-1.2-2.2z" />
    </>
  ),
  seal: (
    <>
      <path
        d="M16 2.8l2.8 2.2 3.5-.6 1.3 3.3 3.3 1.3-.6 3.5L28.5 16l-2.2 2.8.6 3.5-3.3 1.3-1.3 3.3-3.5-.6L16 29.2l-2.8-2.2-3.5.6-1.3-3.3-3.3-1.3.6-3.5L3.5 16l2.2-2.8-.6-3.5 3.3-1.3 1.3-3.3 3.5.6z"
        fill={T2}
      />
      <circle cx="16" cy="16" r="7.4" />
      <path
        d="M12.6 16.2l2.4 2.4 4.6-5"
        fill="none"
        stroke="var(--em-hole, #0b1421)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  tome: (
    <>
      <path d="M7 3.5h16a2 2 0 0 1 2 2v21a2 2 0 0 1-2 2H7z" fill={T2} />
      <path d="M7 3.5h3v25H7zm6 5h9v2.2h-9zm0 4.5h9v1.6h-9zm0 4h6v1.6h-6z" />
      <path d="M22 19.5l3 3v6l-3-2-3 2v-6z" />
    </>
  ),
  trophy: (
    <>
      <path d="M9 4h14v7.5a7 7 0 0 1-14 0z" fill={T2} />
      <path d="M9 4h14v1.8H9zm-4.5 2H9v2H6.5c.3 2.6 1.6 4.2 3.6 5l-.7 1.9C6.4 13.7 4.5 11 4.5 7zm23 0H23v2h2.5c-.3 2.6-1.6 4.2-3.6 5l.7 1.9c3-1.2 4.9-3.9 4.9-7.9zM14.2 18h3.6v4.5h-3.6zM10 23.5h12V28H10z" />
      <path d="M16 7.5l1 2.2 2.4.2-1.8 1.6.6 2.3-2.2-1.3-2.2 1.3.6-2.3-1.8-1.6 2.4-.2z" />
    </>
  ),
  dojo: (
    <>
      <path d="M3 11.5L16 4l13 7.5v2H3z" />
      <path d="M6 13.5h20V27H6z" fill={T2} />
      <path d="M6 13.5h2.5V27H6zm17.5 0H26V27h-2.5zM3 27h26v2H3zM13 17h6v10h-6z" />
    </>
  ),
  rival: (
    <>
      <path d="M16 4c-6.5 0-11 4.5-11 10.5 0 4 2 7.6 5.2 9.6L11 29h10l.8-4.9c3.2-2 5.2-5.6 5.2-9.6C27 8.5 22.5 4 16 4z" fill={T2} />
      <path d="M4 3.5l6.5 7-2.4 1.2zm24 0l-6.5 7 2.4 1.2zM9.5 15.5l5 1.6-.8 2.5zm13 0l-5 1.6.8 2.5zM13.5 24h5v2h-5z" />
    </>
  ),
  rift: (
    <>
      <path d="M16 2.5c5.5 3.8 9 8.4 9 13.5s-3.5 9.7-9 13.5c-5.5-3.8-9-8.4-9-13.5S10.5 6.3 16 2.5z" fill={T2} />
      <path d="M17.5 6l-3 7.5 4 1.5-4.5 11 1-8-3.5-1.5z" />
    </>
  ),
  // settings sections
  sound: (
    <>
      <path d="M4 12h5l7-6v20l-7-6H4z" fill={T2} />
      <path d="M4 12h5l7-6v20l-7-6H4zm2.8 2.6v2.8h3.2l3.2 2.7V11.9L10 14.6z" />
      <path d="M20 11.2a6.4 6.4 0 0 1 0 9.6l-1.6-1.8a4 4 0 0 0 0-6zm3.6-3.8a11.6 11.6 0 0 1 0 17.2l-1.7-1.8a9.1 9.1 0 0 0 0-13.6z" />
    </>
  ),
  play: (
    <>
      <path d="M16 3l13 13-13 13L3 16z" fill={T2} />
      <path d="M16 3l13 13-13 13L3 16zm0 4L7 16l9 9 9-9z" />
      <path d="M16 11.5l4.5 4.5-4.5 4.5-4.5-4.5z" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 16C6 9.6 10.6 6.5 16 6.5S26 9.6 29.5 16C26 22.4 21.4 25.5 16 25.5S6 22.4 2.5 16z" fill={T2} />
      <circle cx="16" cy="16" r="5.4" />
    </>
  ),
  pad: (
    <>
      <path
        d="M9.5 9h13c3.6 0 6 2.6 6.5 6.6l.9 7.2c.4 3.3-3.2 5-5.4 2.6L21.6 22H10.4l-2.9 3.4c-2.2 2.4-5.8.7-5.4-2.6l.9-7.2C3.5 11.6 5.9 9 9.5 9z"
        fill={T2}
      />
      <path d="M9 12.5h2v2.5h2.5v2H11v2.5H9V17H6.5v-2H9z" />
      <circle cx="21.5" cy="13.8" r="1.6" />
      <circle cx="24.6" cy="17" r="1.6" />
      <circle cx="18.4" cy="17" r="1.6" />
      <circle cx="21.5" cy="20.2" r="1.6" />
    </>
  ),
  // pause
  resume: (
    <>
      <circle cx="16" cy="16" r="13" fill={T2} />
      <path d="M12.5 9.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.8l-10-6.5a1 1 0 0 0-1.5.9z" />
    </>
  ),
  leave: (
    <>
      <path d="M5 4h13v6h-2.8V6.8H7.8v18.4h7.4V22H18v6H5z" fill={T2} />
      <path d="M5 4h2.8v24H5zm16.5 6.5l6 5.5-6 5.5v-3.6H13v-3.8h8.5z" />
    </>
  ),
};
export function Emblem({ n, size = 28, className }: { n: string; size?: number; className?: string }) {
  return (
    <svg
      className={`kx-emblem ${className ?? ''}`}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {E[n] ?? E.gate}
    </svg>
  );
}
