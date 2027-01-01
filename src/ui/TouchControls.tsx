import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import './touchControls.css';

const REACH = 46,
  /** how far past the edge of the stick the thumb goes for a full push */ PUSH = 1.5,
  /** a held button turns into an aim once the thumb has moved this far */ AIM_FROM = 20;

/** A stick that appears where the thumb lands. `push` is true while the thumb is well past its edge. */
export function TouchStick({ onMove, rim }: { onMove: (x: number, y: number, push: boolean) => void; rim?: string }) {
  const [at, setAt] = useState<{ x: number; y: number; kx: number; ky: number; push: boolean } | null>(null),
    id = useRef<number | null>(null),
    from = useRef({ x: 0, y: 0 }),
    move = useRef(onMove);
  move.current = onMove;
  useEffect(() => () => move.current(0, 0, false), []);
  const track = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== id.current) return;
    const dx = e.clientX - from.current.x,
      dy = e.clientY - from.current.y,
      d = Math.hypot(dx, dy),
      k = d > REACH ? REACH / d : 1,
      push = d > REACH * PUSH,
      box = e.currentTarget.getBoundingClientRect();
    setAt({ x: from.current.x - box.left, y: from.current.y - box.top, kx: dx * k, ky: dy * k, push });
    onMove((dx * k) / REACH, (dy * k) / REACH, push);
  };
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== id.current) return;
    id.current = null;
    setAt(null);
    onMove(0, 0, false);
  };
  return (
    <div
      className="tc-zone"
      data-testid="touch-stick"
      aria-hidden="true"
      onPointerDown={e => {
        if (id.current !== null) return;
        id.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, y: e.clientY };
        track(e);
      }}
      onPointerMove={track}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={e => e.preventDefault()}
    >
      <div
        className="tc-stick"
        data-on={at ? 1 : 0}
        data-push={at?.push ? 1 : 0}
        style={at ? ({ left: at.x, top: at.y, bottom: 'auto' } as CSSProperties) : undefined}
      >
        <i style={at ? { transform: `translate(${at.kx}px, ${at.ky}px)` } : undefined} />
        {rim && <span>{rim}</span>}
      </div>
    </div>
  );
}

export interface Aim {
  x: number;
  y: number;
}
export interface HoldHandlers {
  down: () => void;
  up: (aim: Aim | null) => void;
  aim?: (aim: Aim | null) => void;
}
/** Pointer handlers for a button that is held, and aimed by sliding the thumb while it is down. */
export function useHold(h: HoldHandlers) {
  const ref = useRef(h),
    live = useRef<{ id: number; x: number; y: number; aim: Aim | null } | null>(null);
  ref.current = h;
  useEffect(
    () => () => {
      if (live.current) ref.current.up(null);
    },
    [],
  );
  const end = (e: PointerEvent) => {
    const l = live.current;
    if (!l || l.id !== e.pointerId) return;
    live.current = null;
    ref.current.up(l.aim);
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (live.current || e.pointerType !== 'touch') return;
      e.currentTarget.setPointerCapture(e.pointerId);
      live.current = { id: e.pointerId, x: e.clientX, y: e.clientY, aim: null };
      ref.current.down();
    },
    onPointerMove: (e: PointerEvent) => {
      const l = live.current;
      if (!l || l.id !== e.pointerId) return;
      const dx = e.clientX - l.x,
        dy = e.clientY - l.y,
        d = Math.hypot(dx, dy);
      l.aim = d > AIM_FROM ? { x: dx / d, y: dy / d } : null;
      ref.current.aim?.(l.aim);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
  };
}

/** One round thumb button. */
export function TouchButton({
  label,
  className = '',
  children,
  style,
  data,
  ...hold
}: HoldHandlers & {
  label: string;
  className?: string;
  children: ReactNode;
  style?: CSSProperties;
  data?: Record<`data-${string}`, string | number>;
}) {
  return (
    <div role="button" tabIndex={-1} aria-label={label} className={`tc-btn ${className}`} style={style} {...data} {...useHold(hold)}>
      {children}
    </div>
  );
}
