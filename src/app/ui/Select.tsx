import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import './select.css';

export interface Choice<T extends string> { value: T; label: string; hint?: string }
/** The shared drop-down. Mouse and keyboard are handled here; for a controller the open list becomes the pad root, and left / right on the closed trigger (`kt-step`) nudges the value. */
export function Select<T extends string>({ label, value, choices, onChange, testId, note }: { label: string; value: T; choices: readonly Choice<T>[]; onChange: (value: T) => void; testId: string; note?: string }) {
  const [open, setOpen] = useState(false), id = useId();
  const box = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null);
  const at = Math.max(0, choices.findIndex(c => c.value === value)), cur = choices[at];
  const close = () => { setOpen(false); trigger.current?.focus(); };
  const pick = (v: T) => { if (v !== value) onChange(v); close(); };
  useEffect(() => {
    const el = trigger.current; if (!el) return;
    const step = (e: Event) => { const next = choices[at + (e as CustomEvent<number>).detail]; if (next) onChange(next.value); };
    el.addEventListener('kt-step', step); return () => el.removeEventListener('kt-step', step);
  });
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus(); list.current?.scrollIntoView({ block: 'nearest' });
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', away, true); return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  const key = (e: KeyboardEvent) => {
    const confirm = e.key === 'Enter' || e.key === ' ';
    if (!open) { if (confirm) { e.preventDefault(); e.stopPropagation(); setOpen(true); } return; }
    if (e.key === 'Tab') { setOpen(false); return; }
    // an open list owns every key, so the screen behind it never moves
    e.stopPropagation(); e.preventDefault();
    const items = [...(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])], i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown') items[Math.min(items.length - 1, i + 1)]?.focus();
    else if (e.key === 'ArrowUp') items[Math.max(0, i - 1)]?.focus();
    else if (e.key === 'Home') items[0]?.focus();
    else if (e.key === 'End') items[items.length - 1]?.focus();
    else if (confirm) items[i]?.click();
  };
  return <div className={`kt-select ${open ? 'open' : ''}`} ref={box} onKeyDown={key}>
    <span className="kt-label" id={`${id}l`}>{label}</span>
    <button type="button" className="kt-trigger" ref={trigger} onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`${id}l ${id}v`} data-select="" data-value={value} data-testid={testId}>
      <span id={`${id}v`}><b>{cur?.label}</b>{cur?.hint && <small>{cur.hint}</small>}</span><i aria-hidden="true"/></button>
    {open && <div className="kt-list" role="listbox" aria-labelledby={`${id}l`} ref={list} data-select-pop="" data-pad-root="">
      {choices.map(c => <button key={c.value} type="button" role="option" aria-selected={c.value === value} onClick={() => pick(c.value)} data-testid={`${testId}-${c.value}`} {...(c.value === value ? { 'data-pad-default': true } : {})}><b>{c.label}</b>{c.hint && <small>{c.hint}</small>}</button>)}
      <button type="button" hidden data-pad-cancel onClick={close}/>
    </div>}
    {note && <small className="kt-note">{note}</small>}
  </div>;
}
