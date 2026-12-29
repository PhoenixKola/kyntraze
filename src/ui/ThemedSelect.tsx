import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { markSelectClosed, typeAhead } from './selectState';
import './themedSelect.css';

export interface SelectOption {
  value: string;
  label: string;
  /** a second line in the open list */ note?: string;
  img?: string;
}
/** A styled listbox in place of the browser's own drop-down. The open list floats in a portal (so it is never clipped by a scrolling panel) and becomes the controller's pad root; left / right on the closed trigger nudges the value; letters jump within the open list. A visually hidden native select stays in step so forms, tests and assistive tools still work. */
export function ThemedSelect({
  value,
  onChange,
  options,
  label,
  testId,
  className = '',
}: {
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  label: string;
  testId?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false),
    [place, setPlace] = useState<CSSProperties | null>(null),
    id = useId();
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    list = useRef<HTMLDivElement>(null);
  const at = Math.max(
      0,
      options.findIndex(o => o.value === value),
    ),
    cur = options[at];
  const close = (focus = true) => {
    markSelectClosed();
    setOpen(false);
    if (focus) trigger.current?.focus();
  };
  const pick = (v: string) => {
    if (v !== value) onChange(v);
    close();
  };
  useEffect(() => {
    const el = trigger.current;
    if (!el) return;
    const step = (e: Event) => {
      const next = options[at + (e as CustomEvent<number>).detail];
      if (next) onChange(next.value);
    };
    el.addEventListener('kt-step', step);
    return () => el.removeEventListener('kt-step', step);
  });
  useLayoutEffect(() => {
    if (!open) {
      setPlace(null);
      return;
    }
    const put = () => {
      const t = trigger.current?.getBoundingClientRect();
      if (!t) return;
      const fs = parseFloat(getComputedStyle(trigger.current!).fontSize) || 16,
        least = fs * (options.some(o => o.note) ? 19 : 9),
        want = Math.min(options.length * fs * 2.6 + fs, fs * 18);
      const below = window.innerHeight - t.bottom - 8,
        up = below < want && t.top > below;
      const left = Math.max(8, Math.min(t.left, window.innerWidth - 8 - Math.max(t.width, least)));
      setPlace({
        position: 'fixed',
        left,
        width: Math.min(Math.max(t.width, least), window.innerWidth - left - 8),
        fontSize: fs,
        maxHeight: Math.max(fs * 6, Math.min(fs * 18, (up ? t.top : below) - 8)),
        ...(up ? { bottom: window.innerHeight - t.top + 5 } : { top: t.bottom + 5 }),
      });
    };
    put();
    window.addEventListener('resize', put);
    window.addEventListener('scroll', put, true);
    return () => {
      window.removeEventListener('resize', put);
      window.removeEventListener('scroll', put, true);
    };
  }, [open, options]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only opening and the first placement matter; following every scroll would steal the focus
  useEffect(() => {
    if (!open || !place) return;
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: false });
    const away = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!root.current?.contains(n) && !list.current?.contains(n)) close(false);
    };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [open, !!place]);
  const key = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (e.target !== trigger.current) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'Tab') {
      close(false);
      return;
    }
    // an open list owns every key, so the screen behind it never moves
    e.stopPropagation();
    e.preventDefault();
    const items = [...(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])],
      i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape' || e.key === 'Backspace') close();
    else if (e.key === 'ArrowDown') items[Math.min(items.length - 1, i + 1)]?.focus();
    else if (e.key === 'ArrowUp') items[Math.max(0, i - 1)]?.focus();
    else if (e.key === 'Home') items[0]?.focus();
    else if (e.key === 'End') items[items.length - 1]?.focus();
    else if (e.key === 'Enter' || e.key === ' ') items[i]?.click();
    else typeAhead(items, i, e.key);
  };
  return (
    <div ref={root} className={`ts ${open ? 'open' : ''} ${className}`} onKeyDown={key}>
      <button
        type="button"
        ref={trigger}
        className="ts-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${label}: ${cur?.label ?? ''}`}
        onClick={() => setOpen(o => !o)}
        data-select=""
        data-value={value}
      >
        {cur?.img && <img className="ts-pic" src={cur.img} alt="" />}
        <span>{cur?.label}</span>
        <i aria-hidden="true" />
      </button>
      {open &&
        place &&
        createPortal(
          <div
            className="ts-list"
            role="listbox"
            aria-label={label}
            id={id}
            ref={list}
            style={place}
            onKeyDown={key}
            data-select-pop=""
            data-pad-root=""
          >
            {options.map(o => (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={o.value === value}
                className={o.value === value ? 'sel' : ''}
                data-label={o.label}
                onClick={() => pick(o.value)}
                {...(o.value === value ? { 'data-pad-default': true } : {})}
              >
                {o.img && <img className="ts-pic" src={o.img} alt="" />}
                <span>
                  {o.label}
                  {o.note && <small>{o.note}</small>}
                </span>
              </button>
            ))}
            <button type="button" hidden data-pad-cancel onClick={() => close()} />
          </div>,
          document.body,
        )}
      <select
        className="ts-native"
        value={value}
        onChange={e => onChange(e.target.value)}
        tabIndex={-1}
        aria-hidden="true"
        data-testid={testId}
      >
        {options.map(o => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
