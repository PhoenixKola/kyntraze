/** 75 -> "1:15" */
export const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** 0xffcc00 -> "#ffcc00" and back */
export const cssHex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
export const hexInt = (s: string) => parseInt(s.replace('#', ''), 16);
/** The system asks for less motion. Each game also has its own setting; either one is enough. */
export const systemReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
