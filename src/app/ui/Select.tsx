import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { markSelectClosed, typeAhead } from '../../ui/selectState';
import './select.css';

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint?: string;
}
/** The shared drop-down. The open list floats in a portal above the page, so opening it never resizes or scrolls the panel that holds it. Mouse and keyboard are handled here; for a controller the open list becomes the pad root, and left / right on the closed trigger (`kt-step`) nudges the value. */
export function Select<T extends string>({
  label,
  value,
  choices,
  onChange,
  testId,
  note,
}: {
  label: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (value: T) => void;
  testId: string;
  note?: string;
}) {
  const [open, setOpen] = useState(false),
    [place, setPlace] = useState<CSSProperties | null>(null),
    id = useId();
  const box = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    list = useRef<HTMLDivElement>(null);
  const at = Math.max(
      0,
      choices.findIndex(c => c.value === value),
    ),
    cur = choices[at];
  const close = (focus = true) => {
    markSelectClosed();
    setOpen(false);
    if (focus) trigger.current?.focus();
  };
  const pick = (v: T) => {
    if (v !== value) onChange(v);
    close();
  };
  useEffect(() => {
    const el = trigger.current;
    if (!el) return;
    const step = (e: Event) => {
      const next = choices[at + (e as CustomEvent<number>).detail];
      if (next) onChange(next.value);
    };
    el.addEventListener('kt-step', step);
    return () => el.removeEventListener('kt-step', step);
  });
  // place the list under the trigger (or above it when there is no room below), in viewport coordinates
  useLayoutEffect(() => {
    if (!open) {
      setPlace(null);
      return;
    }
    const put = () => {
      const t = trigger.current?.getBoundingClientRect();
      if (!t) return;
      const fs = parseFloat(getComputedStyle(trigger.current!).fontSize) || 16,
        want = Math.min(choices.length * fs * 2.9 + fs, window.innerHeight * 0.6);
      const below = window.innerHeight - t.bottom - 8,
        up = below < want && t.top > below;
      setPlace({
        position: 'fixed',
        left: t.left,
        width: t.width,
        fontSize: fs,
        maxHeight: Math.max(120, (up ? t.top : below) - 8),
        ...(up ? { bottom: window.innerHeight - t.top + 4 } : { top: t.bottom + 4 }),
      });
    };
    put();
    window.addEventListener('resize', put);
    window.addEventListener('scroll', put, true);
    return () => {
      window.removeEventListener('resize', put);
      window.removeEventListener('scroll', put, true);
    };
  }, [open, choices.length]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only opening and the first placement matter; following every scroll would steal the focus
  useEffect(() => {
    if (!open || !place) return;
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!box.current?.contains(n) && !list.current?.contains(n)) close(false);
    };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [open, !!place]);
  const key = (e: KeyboardEvent) => {
    const confirm = e.key === 'Enter' || e.key === ' ';
    if (!open) {
      if (confirm) {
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
    else if (confirm) items[i]?.click();
    else typeAhead(items, i, e.key);
  };
  return (
    <div className={`kt-select ${open ? 'open' : ''}`} ref={box} onKeyDown={key}>
      <span className="kt-label" id={`${id}l`}>
        {label}
      </span>
      <button
        type="button"
        className="kt-trigger"
        ref={trigger}
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}l ${id}v`}
        data-select=""
        data-value={value}
        data-testid={testId}
      >
        <span id={`${id}v`}>
          <b>{cur?.label}</b>
          {cur?.hint && <small>{cur.hint}</small>}
        </span>
        <i aria-hidden="true" />
      </button>
      {open &&
        place &&
        createPortal(
          <div
            className="kt-list kt-pop"
            role="listbox"
            aria-labelledby={`${id}l`}
            ref={list}
            style={place}
            onKeyDown={key}
            data-select-pop=""
            data-pad-root=""
          >
            {choices.map(c => (
              <button
                key={c.value}
                type="button"
                role="option"
                data-label={c.label}
                aria-selected={c.value === value}
                onClick={() => pick(c.value)}
                data-testid={`${testId}-${c.value}`}
                {...(c.value === value ? { 'data-pad-default': true } : {})}
              >
                <b>{c.label}</b>
                {c.hint && <small>{c.hint}</small>}
              </button>
            ))}
            <button type="button" hidden data-pad-cancel onClick={() => close()} />
          </div>,
          document.body,
        )}
      {note && <small className="kt-note">{note}</small>}
    </div>
  );
}
