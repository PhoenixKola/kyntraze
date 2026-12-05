import { useEffect, useId, useRef, useState } from 'react';
import './themedSelect.css';

export interface SelectOption { value: string; label: string }
/** A styled, keyboard-driven listbox in place of the browser's own drop-down. A visually hidden native select stays in step so forms, tests and assistive tools still work. */
export function ThemedSelect({ value, onChange, options, label, testId, className = '' }: { value: string; onChange: (v: string) => void; options: SelectOption[]; label: string; testId?: string; className?: string }) {
  const [open, setOpen] = useState(false), [hot, setHot] = useState(0), root = useRef<HTMLDivElement>(null), id = useId();
  const at = Math.max(0, options.findIndex(o => o.value === value)), cur = options[at];
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', away); return () => window.removeEventListener('pointerdown', away);
  }, [open]);
  useEffect(() => { if (open) root.current?.querySelector<HTMLElement>('[data-hot="true"]')?.scrollIntoView({ block: 'nearest' }); }, [open, hot]);
  const pick = (v: string) => { onChange(v); setOpen(false); root.current?.querySelector<HTMLElement>('button.ts-btn')?.focus(); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) { setHot(at); setOpen(true); } else setHot(h => Math.max(0, Math.min(options.length - 1, h + (e.key === 'ArrowDown' ? 1 : -1)))); }
    else if ((e.key === 'Enter' || e.key === ' ') && open) { e.preventDefault(); pick(options[hot].value); }
    else if (e.key === 'Home' && open) { e.preventDefault(); setHot(0); } else if (e.key === 'End' && open) { e.preventDefault(); setHot(options.length - 1); }
  };
  return <div ref={root} className={`ts ${open ? 'open' : ''} ${className}`} onKeyDown={key}>
    <button type="button" className="ts-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${cur?.label ?? ''}`} onClick={() => { setHot(at); setOpen(o => !o); }}><span>{cur?.label}</span><i aria-hidden="true"/></button>
    {open && <ul className="ts-list" role="listbox" aria-label={label} id={id}>{options.map((o, i) => <li key={o.value} role="option" aria-selected={o.value === value} data-hot={i === hot} className={o.value === value ? 'sel' : ''} onPointerEnter={() => setHot(i)} onClick={() => pick(o.value)}>{o.label}</li>)}</ul>}
    <select className="ts-native" value={value} onChange={e => onChange(e.target.value)} tabIndex={-1} aria-hidden="true" data-testid={testId}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
  </div>;
}
